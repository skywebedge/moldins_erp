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
  const trimmed = String(url).trim().replace(/^["']|["']$/g, '');
  if (!trimmed) return '';
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return trimmed;
  }
  // Normalize any absolute localhost/remote URLs pointing to /uploads/ or /api/uploads/
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    const match = trimmed.match(/\/(?:api\/)?uploads\/(.+)$/i);
    if (match && match[1]) {
      return `/api/uploads/${match[1]}`;
    }
    return trimmed;
  }
  if (trimmed.startsWith('/api/uploads/')) {
    return trimmed;
  }
  if (trimmed.startsWith('/uploads/')) {
    return `/api${trimmed}`;
  }
  if (trimmed.startsWith('uploads/')) {
    return `/api/${trimmed}`;
  }
  if (trimmed.startsWith('/')) return trimmed;
  return `/api/uploads/${trimmed}`;
}

export function resolveMediaUrl(url?: string | null): string {
  const list = parseMediaUrls(url);
  return list[0] || '';
}

export async function compressImageForUpload(
  file: File,
  maxDimension = 1280,
  quality = 0.8
): Promise<File> {
  if (
    typeof window === 'undefined' ||
    !file.type.startsWith('image/') ||
    file.type === 'image/svg+xml' ||
    file.size <= 180 * 1024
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

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

function extractUploadedUrl(json: any): string {
  return (
    json?.url ||
    json?.data?.fileUrl ||
    json?.data?.url ||
    json?.fileUrl ||
    json?.files?.[0]?.url ||
    ''
  );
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
  const authHeaders: Record<string, string> = {};
  if (token) authHeaders['Authorization'] = `Bearer ${token}`;

  let lastError = 'Failed to upload image.';
  let shouldTryBase64Fallback = false;

  for (let attempt = 1; attempt <= 2; attempt++) {
    const fd = new FormData();
    fd.append('file', preparedFile);
    fd.append('category', category);

    const res = await fetch('/api/upload', {
      method: 'POST',
      headers: authHeaders,
      credentials: 'include',
      cache: 'no-store',
      body: fd,
    });

    const rawText = await res.text().catch(() => '');
    let json: any = {};
    try {
      json = rawText ? JSON.parse(rawText) : {};
    } catch {
      json = {};
    }
    const uploadedUrl = extractUploadedUrl(json);
    if (res.ok && json?.success && uploadedUrl) {
      return uploadedUrl;
    }

    const rawMsg = json?.error || json?.message || '';
    const isMissingBodyOrProxyIssue =
      !rawText.trim() ||
      Object.keys(json).length === 0 ||
      rawMsg.toLowerCase() === 'success' ||
      res.status >= 500;

    if (isMissingBodyOrProxyIssue) {
      shouldTryBase64Fallback = true;
    }

    lastError =
      rawMsg && rawMsg.toLowerCase() !== 'success'
        ? rawMsg
        : `Image upload failed (HTTP ${res.status}). Please retry.`;

    // Retry once if server/proxy dropped the response body
    if (attempt < 2 && isMissingBodyOrProxyIssue) {
      await new Promise((r) => setTimeout(r, 350));
      continue;
    }
    break;
  }

  // Fallback to JSON base64 upload if multipart response was stripped/corrupted by proxy (works for images, PDFs & docs up to 15 MB)
  if (shouldTryBase64Fallback && preparedFile.size <= 15 * 1024 * 1024) {
    try {
      const base64 = await fileToBase64(preparedFile);
      const res = await fetch('/api/upload/base64', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        credentials: 'include',
        cache: 'no-store',
        body: JSON.stringify({
          fileName: preparedFile.name || 'file',
          mimeType: preparedFile.type || 'application/octet-stream',
          base64,
          category,
        }),
      });
      const rawText = await res.text().catch(() => '');
      const json = rawText ? JSON.parse(rawText) : {};
      const uploadedUrl = extractUploadedUrl(json);
      if (res.ok && json?.success && uploadedUrl) {
        return uploadedUrl;
      }
      if (json?.error || json?.message) {
        lastError = json.error || json.message;
      }
    } catch {
      // Keep original error message
    }
  }

  throw new Error(lastError);
}
