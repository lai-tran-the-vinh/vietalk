import crypto from 'crypto';
import {
    S3Client,
    PutObjectCommand,
    DeleteObjectCommand,
    HeadBucketCommand,
} from '@aws-sdk/client-s3';
import cloudinary from './cloudinary.helper';

const ROOT_PROJECT_FOLDER = 'vietalk';

/**
 * Cấu trúc thư mục chuẩn bên trong bucket R2:
 * vietalk/
 * ├── avatars/
 * ├── covers/
 * ├── stories/images/
 * ├── stories/videos/
 * ├── posts/images/
 * ├── posts/videos/
 * ├── chat/images/
 * ├── chat/videos/
 * ├── chat/audios/
 * ├── chat/files/
 * └── others/
 */
export const R2_FOLDER_MAP: Record<string, string> = {
    avatar: `${ROOT_PROJECT_FOLDER}/avatars`,
    cover: `${ROOT_PROJECT_FOLDER}/covers`,
    story_image: `${ROOT_PROJECT_FOLDER}/stories/images`,
    story_video: `${ROOT_PROJECT_FOLDER}/stories/videos`,
    post_image: `${ROOT_PROJECT_FOLDER}/posts/images`,
    post_video: `${ROOT_PROJECT_FOLDER}/posts/videos`,
    image: `${ROOT_PROJECT_FOLDER}/chat/images`,
    video: `${ROOT_PROJECT_FOLDER}/chat/videos`,
    voice: `${ROOT_PROJECT_FOLDER}/chat/audios`,
    file: `${ROOT_PROJECT_FOLDER}/chat/files`,
};

const MIME_TO_EXT: Record<string, string> = {
    'image/webp': 'webp',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/png': 'png',
    'image/gif': 'gif',
    'image/avif': 'avif',
    'image/svg+xml': 'svg',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/quicktime': 'mov',
    'video/x-matroska': 'mkv',
    'video/ogg': 'ogv',
    'audio/webm': 'webm',
    'audio/ogg': 'ogg',
    'audio/mpeg': 'mp3',
    'audio/mp4': 'm4a',
    'audio/x-m4a': 'm4a',
    'audio/aac': 'aac',
    'audio/wav': 'wav',
    'application/pdf': 'pdf',
    'application/zip': 'zip',
};

let cachedClient: S3Client | null = null;

export const isR2Configured = (): boolean =>
    Boolean(
        process.env.R2_ENDPOINT &&
            process.env.R2_BUCKET_NAME &&
            process.env.R2_PUBLIC_URL &&
            process.env.R2_ACCESS_KEY_ID &&
            process.env.R2_SECRET_ACCESS_KEY
    );

export const getR2Client = (): S3Client => {
    if (!isR2Configured()) {
        throw new Error(
            'Chưa cấu hình đầy đủ biến môi trường Cloudflare R2 (R2_ENDPOINT, R2_BUCKET_NAME, R2_PUBLIC_URL, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY).'
        );
    }

    if (!cachedClient) {
        cachedClient = new S3Client({
            region: 'auto',
            endpoint: process.env.R2_ENDPOINT!.trim(),
            credentials: {
                accessKeyId: process.env.R2_ACCESS_KEY_ID!.trim(),
                secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!.trim(),
            },
        });
    }

    return cachedClient;
};

const sanitizeFilename = (name: string): string => {
    const cleaned = name
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_+|_+$/g, '');

    if (!cleaned) return `file_${Date.now()}`;
    return cleaned.slice(-120);
};

const resolveExtension = (originalName: string, mimeType: string): string => {
    const normalizedMime = (mimeType || '').split(';')[0].trim().toLowerCase();
    if (MIME_TO_EXT[normalizedMime]) {
        return MIME_TO_EXT[normalizedMime];
    }

    const dotIdx = originalName.lastIndexOf('.');
    if (dotIdx > 0 && dotIdx < originalName.length - 1) {
        const ext = originalName
            .slice(dotIdx + 1)
            .toLowerCase()
            .replace(/[^a-z0-9]/g, '');
        if (ext && ext.length <= 10) {
            return ext;
        }
    }

    return 'bin';
};

export const buildR2ObjectKey = (
    type: string,
    originalName: string,
    mimeType: string
): { folder: string; key: string } => {
    const folder = R2_FOLDER_MAP[type] || `${ROOT_PROJECT_FOLDER}/others`;
    const uniquePrefix = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;

    if (type === 'file') {
        const safeName = sanitizeFilename(originalName || 'attachment');
        return {
            folder,
            key: `${folder}/${uniquePrefix}_${safeName}`,
        };
    }

    const ext = resolveExtension(originalName || '', mimeType || '');
    return {
        folder,
        key: `${folder}/${uniquePrefix}.${ext}`,
    };
};

export const uploadBufferToR2 = async (params: {
    buffer: Buffer;
    type: string;
    originalName: string;
    mimeType: string;
}): Promise<{ url: string; publicId: string; folder: string }> => {
    const client = getR2Client();
    const bucket = process.env.R2_BUCKET_NAME!.trim();
    const publicBase = process.env.R2_PUBLIC_URL!.trim().replace(/\/+$/, '');
    const contentType =
        (params.mimeType || '').trim() || 'application/octet-stream';

    const { folder, key } = buildR2ObjectKey(
        params.type,
        params.originalName,
        contentType
    );

    await client.send(
        new PutObjectCommand({
            Bucket: bucket,
            Key: key,
            Body: params.buffer,
            ContentType: contentType,
            CacheControl: 'public, max-age=31536000, immutable',
        })
    );

    return {
        url: `${publicBase}/${key}`,
        publicId: key,
        folder,
    };
};

/**
 * Xóa media theo key/publicId (tự nhận diện R2 hoặc ảnh/video Cloudinary cũ để dọn sạch).
 */
export const deleteStoredMedia = async (
    publicId: string | null | undefined,
    options?: {
        mediaUrl?: string | null;
        resourceType?: 'image' | 'video' | 'raw';
    }
): Promise<void> => {
    const key = (publicId || '').trim();
    if (!key) return;

    const url = (options?.mediaUrl || '').trim();
    const isCloudinaryLegacy =
        url.includes('res.cloudinary.com') ||
        (!url && !/\.[a-z0-9]{2,10}$/i.test(key));

    if (isCloudinaryLegacy) {
        if (
            process.env.CLOUDINARY_CLOUD_NAME &&
            process.env.CLOUDINARY_API_KEY &&
            process.env.CLOUDINARY_API_SECRET
        ) {
            await cloudinary.uploader
                .destroy(key, {
                    resource_type: options?.resourceType || 'image',
                })
                .catch((err) => {
                    console.warn(
                        '[Storage] Không thể xóa media cũ trên Cloudinary:',
                        err?.message
                    );
                });
        }
        return;
    }

    if (!isR2Configured()) return;

    try {
        const client = getR2Client();
        await client.send(
            new DeleteObjectCommand({
                Bucket: process.env.R2_BUCKET_NAME!.trim(),
                Key: key,
            })
        );
    } catch (err) {
        console.warn(
            '[R2] Không thể xóa object:',
            key,
            err instanceof Error ? err.message : err
        );
    }
};

export const verifyR2Connection = async (): Promise<boolean> => {
    const client = getR2Client();
    await client.send(
        new HeadBucketCommand({
            Bucket: process.env.R2_BUCKET_NAME!.trim(),
        })
    );
    return true;
};
