export type UploadFolder = 'products' | 'downpayments' | 'proofs' | 'feedback' | 'general';

/**
 * Compresses an image file on a client canvas and uploads it to Supabase via /api/upload.
 * Returns the public Supabase URL.
 */
export async function compressAndUploadImage(
  file: File,
  folder: UploadFolder,
  maxDimension = 800
): Promise<string> {
  const compressedBlob = await compressImageToBlob(file, maxDimension);

  const formData = new FormData();
  const safeName = file.name ? file.name.replace(/\.[^/.]+$/, '.jpg') : 'upload.jpg';
  formData.append('file', compressedBlob, safeName);
  formData.append('folder', folder);

  const res = await fetch('/api/upload', {
    method: 'POST',
    body: formData,
  });

  const data = await res.json();
  if (!res.ok || !data?.url) {
    throw new Error(data?.error || 'Failed to upload image.');
  }

  return data.url as string;
}

function compressImageToBlob(file: File, maxDimension: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          let { width, height } = img;

          if (width > maxDimension || height > maxDimension) {
            if (width > height) {
              height = Math.round((height * maxDimension) / width);
              width = maxDimension;
            } else {
              width = Math.round((width * maxDimension) / height);
              height = maxDimension;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, width, height);

          canvas.toBlob(
            (blob) => {
              if (!blob) {
                reject(new Error('Image compression failed.'));
                return;
              }
              resolve(blob);
            },
            'image/jpeg',
            0.8
          );
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Image compression failed.'));
        }
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}
