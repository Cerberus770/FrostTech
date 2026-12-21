import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { uploadImageToSupabase } from '@/lib/supabase-storage';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth(request);
    if (auth.error) return auth.error;

    const formData = await request.formData();
    const file = formData.get('file');
    const folderRaw = formData.get('folder');
    const folder = typeof folderRaw === 'string' ? folderRaw.trim().toLowerCase() : 'general';

    if (folder === 'products' && auth.user.role !== 'ADMIN') {
      return NextResponse.json(
        { error: 'Only administrators can upload product images.' },
        { status: 403 }
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'No image file provided.' }, { status: 400 });
    }

    if (!ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
      return NextResponse.json(
        { error: 'Unsupported file type. Please upload a JPEG, PNG, WebP, or GIF image.' },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: 'Image file is too large. Maximum size is 5 MB.' },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    try {
      const result = await uploadImageToSupabase({
        buffer,
        contentType: file.type,
        originalName: file.name || 'upload.jpg',
        folder,
        uploadedBy: Number.isInteger(Number(auth.user.id)) ? Number(auth.user.id) : null,
      });

      return NextResponse.json({
        success: true,
        url: result.url,
        storagePath: result.storagePath,
        fileName: result.fileName,
      });
    } catch (storageErr) {
      console.warn('Supabase storage unavailable, falling back to inline data URL:', storageErr);
      const dataUrl = `data:${file.type || 'image/jpeg'};base64,${buffer.toString('base64')}`;
      return NextResponse.json({
        success: true,
        url: dataUrl,
        storagePath: null,
        fileName: file.name || 'upload.jpg',
      });
    }
  } catch (err) {
    console.error('Upload API error:', err);
    const message = err instanceof Error ? err.message : 'Failed to upload image.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
