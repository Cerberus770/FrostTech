import { randomUUID } from 'crypto';

const ALLOWED_FOLDERS = new Set(['products', 'downpayments', 'proofs', 'feedback', 'general']);

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export interface SupabaseUploadInput {
  buffer: Buffer;
  contentType: string;
  originalName: string;
  folder?: string;
  uploadedBy?: number | null;
}

export interface SupabaseUploadResult {
  url: string;
  storagePath: string;
  fileName: string;
}

export async function uploadImageToSupabase(
  input: SupabaseUploadInput
): Promise<SupabaseUploadResult> {
  const cleanEnv = (val?: string) => val?.trim().replace(/^["']|["']$/g, '').trim();
  const supabaseUrl = cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL)?.replace(/\/+$/, '');
  const serviceKey = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const bucket = cleanEnv(process.env.SUPABASE_IMAGE_BUCKET) || 'frostech-images';

  if (!supabaseUrl || !serviceKey) {
    throw new Error('Supabase storage environment variables are not configured.');
  }

  const folder = input.folder && ALLOWED_FOLDERS.has(input.folder) ? input.folder : 'general';
  const ext = MIME_TO_EXT[input.contentType.toLowerCase()] || 'jpg';
  const safeBase = input.originalName
    .replace(/\.[^/.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 40) || 'image';
  const fileName = `${Date.now()}-${randomUUID().slice(0, 8)}-${safeBase}.${ext}`;
  const storagePath = `${folder}/${fileName}`;

  let uploadRes: Response;
  try {
    uploadRes = await fetch(`${supabaseUrl}/storage/v1/object/${bucket}/${storagePath}`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': input.contentType,
        'x-upsert': 'true',
        'User-Agent': 'FrostTech-Server/1.0',
      },
      body: new Uint8Array(input.buffer),
    });
  } catch (fetchErr: any) {
    const causeMsg = fetchErr?.cause?.message || fetchErr?.cause?.code || '';
    throw new Error(
      `Cannot reach Supabase Storage (${supabaseUrl}): ${fetchErr?.message || 'fetch failed'}${causeMsg ? ` (${causeMsg})` : ''}`
    );
  }

  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    throw new Error(`Supabase storage upload failed (${uploadRes.status}): ${errText}`);
  }

  const publicUrl = `${supabaseUrl}/storage/v1/object/public/${bucket}/${storagePath}`;

  // Record metadata in public.images table (non-blocking if table insert fails)
  try {
    const metaRes = await fetch(`${supabaseUrl}/rest/v1/images`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
        'User-Agent': 'FrostTech-Server/1.0',
      },
      body: JSON.stringify({
        file_name: fileName,
        folder,
        storage_path: storagePath,
        public_url: publicUrl,
        mime_type: input.contentType,
        size_bytes: input.buffer.length,
        uploaded_by: input.uploadedBy ?? null,
      }),
    });
    if (!metaRes.ok) {
      console.warn('Supabase images metadata insert warning:', metaRes.status, await metaRes.text());
    }
  } catch (metaErr) {
    console.warn('Supabase images metadata insert failed:', metaErr);
  }

  return {
    url: publicUrl,
    storagePath,
    fileName,
  };
}
