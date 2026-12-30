import { Request, Response } from 'express';
import { isR2Configured, uploadBufferToR2 } from '../helpers/r2.helper';

const MB = 1024 * 1024;

// Giới hạn dung lượng & định dạng cho từng loại tệp để tránh lạm dụng dung lượng R2
const UPLOAD_RULES: Record<
    string,
    { maxBytes: number; allowedMimePrefixes?: string[] }
> = {
    avatar: { maxBytes: 10 * MB, allowedMimePrefixes: ['image/'] },
    cover: { maxBytes: 10 * MB, allowedMimePrefixes: ['image/'] },
    image: { maxBytes: 25 * MB, allowedMimePrefixes: ['image/'] },
    story_image: { maxBytes: 15 * MB, allowedMimePrefixes: ['image/'] },
    post_image: { maxBytes: 20 * MB, allowedMimePrefixes: ['image/'] },
    voice: {
        maxBytes: 15 * MB,
        allowedMimePrefixes: ['audio/', 'video/webm', 'application/ogg'],
    },
    video: { maxBytes: 50 * MB, allowedMimePrefixes: ['video/'] },
    story_video: { maxBytes: 50 * MB, allowedMimePrefixes: ['video/'] },
    post_video: { maxBytes: 50 * MB, allowedMimePrefixes: ['video/'] },
    file: { maxBytes: 50 * MB },
};

// Rate limit theo user trong bộ nhớ: tối đa 40 lượt upload / 5 phút
const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_MAX_UPLOADS = 40;
const uploadRateMap = new Map<string, number[]>();

const checkUploadRateLimit = (userKey: string): boolean => {
    const now = Date.now();
    const cutoff = now - RATE_WINDOW_MS;
    const recent = (uploadRateMap.get(userKey) || []).filter((ts) => ts > cutoff);

    if (recent.length >= RATE_MAX_UPLOADS) {
        uploadRateMap.set(userKey, recent);
        return false;
    }

    recent.push(now);
    uploadRateMap.set(userKey, recent);

    // Dọn map nhẹ nhàng nếu có quá nhiều khóa cũ
    if (uploadRateMap.size > 2000) {
        for (const [k, timestamps] of uploadRateMap.entries()) {
            const valid = timestamps.filter((ts) => ts > cutoff);
            if (valid.length === 0) uploadRateMap.delete(k);
            else uploadRateMap.set(k, valid);
        }
    }

    return true;
};

class UploadController {
    static uploadMedia = async (request: Request, response: Response) => {
        try {
            if (!request.file) {
                return response
                    .status(400)
                    .json({ message: 'Không tìm thấy file để upload.' });
            }

            if (!isR2Configured()) {
                return response.status(503).json({
                    message:
                        'Dịch vụ lưu trữ Cloudflare R2 chưa được cấu hình trên máy chủ.',
                });
            }

            const userKey = request.user?._id || request.ip || 'anonymous';
            if (!checkUploadRateLimit(userKey)) {
                return response.status(429).json({
                    message:
                        'Bạn đang tải tệp lên quá nhanh. Vui lòng thử lại sau ít phút.',
                });
            }

            const type = String(request.body.type || 'image').trim();
            const rule = UPLOAD_RULES[type] || { maxBytes: 15 * MB };
            const mimeType = (request.file.mimetype || '').toLowerCase();

            if (request.file.size > rule.maxBytes) {
                const maxMb = Math.round(rule.maxBytes / MB);
                return response.status(413).json({
                    message: `Dung lượng tệp vượt quá giới hạn cho phép (${maxMb}MB).`,
                });
            }

            if (
                rule.allowedMimePrefixes &&
                !rule.allowedMimePrefixes.some((prefix) =>
                    mimeType.startsWith(prefix)
                )
            ) {
                return response.status(400).json({
                    message: 'Định dạng tệp không phù hợp với mục tải lên này.',
                });
            }

            const result = await uploadBufferToR2({
                buffer: request.file.buffer,
                type,
                originalName: request.file.originalname,
                mimeType: request.file.mimetype,
            });

            return response.status(200).json({
                url: result.url,
                publicId: result.publicId,
                folder: result.folder,
            });
        } catch (error) {
            console.error('[R2] Upload controller error:', error);
            return response
                .status(500)
                .json({ message: 'Lỗi tải tệp lên Cloudflare R2.' });
        }
    };
}

export default UploadController;
