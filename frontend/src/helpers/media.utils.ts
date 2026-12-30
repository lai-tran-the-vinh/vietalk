/**
 * media.utils.ts
 * Các hàm xử lý/nén media trước khi upload
 */

export interface CompressedFile {
  blob: Blob;
  mimeType: string;
  fileName: string;
  fileSize: number;
}

export const UPLOAD_URL = import.meta.env.VITE_UPLOAD_URL ?? '/api/upload';
export const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB
export const MAX_ATTACHMENTS = 10;

export const classifyUploadFile = (file: File): 'image' | 'video' | 'file' => {
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.startsWith('video/')) return 'video';
  return 'file';
};

// ─── IMAGE ───────────────────────────────────────────────────────────────────

const SKIP_COMPRESS_MIMES = new Set(['image/gif', 'image/svg+xml']);

/**
 * Nén ảnh sang WebP (mặc định tối đa 1920px, chất lượng 0.85).
 * Tự động bỏ qua GIF/SVG để giữ nguyên ảnh động/vector và không bao giờ làm file nặng hơn bản gốc.
 */
export async function compressImage(
  file: File,
  maxDimension = 1920,
  quality = 0.85,
): Promise<CompressedFile> {
  if (SKIP_COMPRESS_MIMES.has(file.type)) {
    return {
      blob: file,
      mimeType: file.type,
      fileName: file.name,
      fileSize: file.size,
    };
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);

      let { width, height } = img;
      const isTallScreenshot = height / Math.max(width, 1) > 2.5;

      if (width > maxDimension) {
        height = Math.round((height * maxDimension) / width);
        width = maxDimension;
      }
      if (!isTallScreenshot && height > maxDimension) {
        width = Math.round((width * maxDimension) / height);
        height = maxDimension;
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return resolve({
          blob: file,
          mimeType: file.type,
          fileName: file.name,
          fileSize: file.size,
        });
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          if (!blob) return reject(new Error('Không thể nén ảnh'));
          // Nếu ảnh gốc đã nhỏ hơn bản nén (vd ảnh WebP/PNG nhẹ sẵn) và không bị resize thì giữ gốc
          if (blob.size >= file.size && width === img.width && height === img.height) {
            return resolve({
              blob: file,
              mimeType: file.type,
              fileName: file.name,
              fileSize: file.size,
            });
          }
          const baseName = file.name.replace(/\.[^.]+$/, '');
          resolve({
            blob,
            mimeType: 'image/webp',
            fileName: `${baseName}.webp`,
            fileSize: blob.size,
          });
        },
        'image/webp',
        quality,
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Không thể đọc file ảnh'));
    };
    img.src = objectUrl;
  });
}

// ─── VIDEO ────────────────────────────────────────────────────────────────────

/**
 * Lấy thông tin cơ bản của video (duration)
 */
export async function getVideoDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(Math.round(video.duration));
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0);
    };
    video.src = url;
  });
}

/**
 * Lấy thumbnail frame đầu tiên của video dưới dạng Blob WebP
 */
export async function getVideoThumbnail(file: File): Promise<Blob | null> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    video.preload = 'metadata';
    video.muted = true;
    video.currentTime = 0.5;

    video.onloadeddata = () => {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.drawImage(video, 0, 0);
      canvas.toBlob(
        (blob) => {
          URL.revokeObjectURL(url);
          resolve(blob);
        },
        'image/webp',
        0.7,
      );
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    video.src = url;
  });
}

// ─── VOICE ────────────────────────────────────────────────────────────────────

/**
 * Lấy duration của audio file (webm / mp4 / ogg…)
 */
export async function getAudioDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const audio = new Audio();
    const url = URL.createObjectURL(file);
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(isFinite(audio.duration) ? Math.round(audio.duration) : 0);
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0);
    };
    audio.src = url;
  });
}

// ─── UPLOAD với Progress ──────────────────────────────────────────────────────

/**
 * Upload file lên Cloud (bất kỳ endpoint) với callback tiến trình
 */
export function uploadWithProgress(
  url: string,
  formData: FormData,
  onProgress: (percent: number) => void,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.upload.addEventListener('progress', (e) => {
      if (e.lengthComputable) {
        const percent = Math.round((e.loaded / e.total) * 100);
        onProgress(percent);
      }
    });

    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText);
          resolve(data.url || data.fileUrl || data.secure_url || '');
        } catch {
          resolve('');
        }
      } else {
        reject(new Error(`Upload thất bại: ${xhr.status}`));
      }
    });

    xhr.addEventListener('error', () => reject(new Error('Network error')));
    xhr.open('POST', url);
    xhr.send(formData);
  });
}

// ─── BACKGROUND CACHING ───────────────────────────────────────────────────────

/**
 * Tải file từ URL về và lưu vào IndexedDB dưới dạng Blob
 */
export async function cacheMediaBlob(messageId: string, fileUrl: string): Promise<void> {
  try {
    const { default: database } = await import('@/database/index.database');
    const existing = await database.messages.get(messageId);
    if (!existing || existing.fileBlob) return; // Đã có blob rồi

    const response = await fetch(fileUrl);
    if (!response.ok) throw new Error(`Fetch failed: ${response.status}`);
    const blob = await response.blob();

    await database.messages.update(messageId, { fileBlob: blob });
  } catch (err) {
    // Không throw – background caching là best-effort
    console.warn('[cacheMediaBlob] Lỗi cache:', messageId, err);
  }
}

// ─── HELPERS ──────────────────────────────────────────────────────────────────

/** Format file size sang KB / MB */
export function formatFileSize(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Format duration giây → mm:ss */
export function formatDuration(seconds?: number): string {
  if (!seconds) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/**
 * Trả về ảnh bìa video nếu là URL Cloudinary cũ; với R2/S3 trả về undefined
 * để trình duyệt tự dựng frame đầu tiên từ luồng video.
 */
export function getVideoPosterUrl(url?: string): string | undefined {
  if (!url) return undefined;
  if (url.includes('res.cloudinary.com')) {
    return url.replace(/\.[^/.]+$/, '.jpg');
  }
  return undefined;
}

/**
 * Thêm fragment `#t=0.1` cho video từ R2/HTTP không có poster riêng
 * để Chrome/Safari/Firefox hiển thị ngay khung hình đầu thay vì nền đen.
 */
export function getVideoPreviewSrc(url?: string | null): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('blob:') || url.includes('#') || url.includes('res.cloudinary.com')) {
    return url;
  }
  return `${url}#t=0.1`;
}
