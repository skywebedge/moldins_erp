/**
 * Shared client-side image compression, upload, and URL resolution helpers.
 */

export function parseMediaUrls(url?: string | null): string[] {
  if (!url) return [];
  const trimmed = String(url).trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    try {
      const arr = JSON.parse(trimmed);
      if (Array.isArray(arr)) {
        return arr.map((u) => resolveSingleMediaUrl(String(u))).filter(Boolean);
      }
    } catch {
      // fall through
    }
  }
  if (trimmed.startsWith('data:')) return [trimmed];
  return trimmed
    .split(',')
    .map((s) => resolveSingleMediaUrl(s))
    .filter(Boolean);
}

function resolveSingleMediaUrl(url?: string | null): string {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  if (trimmed.startsWith('/')) return trimmed;
  if (trimmed.startsWith('uploads/')) return `/${trimmed}`;
  return `/uploads/${trimmed}`;
}

export function resolveMediaUrl(url?: string | null): string {
  const list = parseMediaUrls(url);
  return list[0] || '';
}

export async function compressImageForUpload(
  file: File,
  maxDimension = 1280,
  quality = 0.82
): Promise<File> {
  if (
    typeof window === 'undefined' ||
    !file.type.startsWith('image/') ||
    file.type === 'image/svg+xml' ||
    file.size <= 350 * 1024
  ) {
    return file;
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob || blob.size >= file.size) {
              resolve(file);
              return;
            }
            const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
            resolve(new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' }));
          },
          'image/jpeg',
          quality
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}

export async function uploadImageFile(
  file: File,
  category = 'PRODUCT_IMAGE'
): Promise<string> {
  const preparedFile = await compressImageForUpload(file);

  const token =
    typeof window !== 'undefined'
      ? localStorage.getItem('moldins_token') || localStorage.getItem('token')
      : null;
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  let lastError = 'Failed to upload image.';
  for (let attempt = 1; attempt <= 2; attempt++) {
    const fd = new FormData();
    fd.append('file', preparedFile);
    fd.append('category', category);

    const res = await fetch('/api/upload', {
      method: 'POST',
      headers,
      credentials: 'include',
      cache: 'no-store',
      body: fd,
    });

    const json = await res.json();
    const uploadedUrl = json?.url || json?.data?.fileUrl || json?.files?.[0]?.url;
    if (res.ok && json?.success && uploadedUrl) {
      return uploadedUrl;
    }

    const rawMsg = json?.error || json?.message || '';
    lastError =
      rawMsg && rawMsg.toLowerCase() !== 'success'
        ? rawMsg
        : `Image upload failed (HTTP ${res.status}). Please retry.`;

    // Retry once if server/proxy dropped the response body
    if (attempt < 2 && (!rawMsg || rawMsg.toLowerCase() === 'success' || res.status >= 500)) {
      await new Promise((r) => setTimeout(r, 350));
      continue;
    }
    throw new Error(lastError);
  }

  throw new Error(lastError);
}
