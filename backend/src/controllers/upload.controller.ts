import { Request, Response } from 'express';
import cloudinary from '../helpers/cloudinary.helper';

class UploadController {
    static uploadMedia = async (request: Request, response: Response) => {
        try {
            if (!request.file) {
                return response
                    .status(400)
                    .json({ message: 'Không tìm thấy file để upload.' });
            }

            const type = request.body.type || 'image';

            // Cloudinary: video and audio both use resource_type: 'video'
            let resourceType: 'image' | 'video' | 'raw' | 'auto' = 'auto';
            let folderName = 'vietalk/others';

            if (type === 'video') {
                resourceType = 'video';
                folderName = 'vietalk/video';
            } else if (type === 'voice') {
                resourceType = 'video';
                folderName = 'vietalk/audio';
            } else if (type === 'image') {
                resourceType = 'image';
                folderName = 'vietalk/image';
            } else if (type === 'avatar') {
                resourceType = 'image';
                folderName = 'vietalk/avatar';
            } else if (type === 'cover') {
                resourceType = 'image';
                folderName = 'vietalk/cover';
            } else if (type === 'story_image') {
                resourceType = 'image';
                folderName = 'vietalk/stories/image';
            } else if (type === 'story_video') {
                resourceType = 'video';
                folderName = 'vietalk/stories/video';
            } else if (type === 'file') {
                resourceType = 'raw';
                folderName = 'vietalk/files';
            }

            const uploadOptions: Record<string, unknown> = {
                resource_type: resourceType,
                folder: folderName,
            };

            if (resourceType === 'raw') {
                const originalName = request.file.originalname || `file_${Date.now()}`;
                const safeName = originalName
                    .normalize('NFD')
                    .replace(/[\u0300-\u036f]/g, '')
                    .replace(/[^a-zA-Z0-9._-]/g, '_');
                uploadOptions.public_id = `${Date.now()}_${safeName}`;
            }

            const uploadStream = cloudinary.uploader.upload_stream(
                uploadOptions,
                (error, result) => {
                    if (error) {
                        console.error('Cloudinary upload error:', error);
                        return response
                            .status(500)
                            .json({ message: 'Lỗi tải lên Cloudinary' });
                    }
                    if (result) {
                        // Trả về secure_url và public_id để frontend & backend quản lý ảnh sạch sẽ
                        return response.status(200).json({
                            url: result.secure_url,
                            publicId: result.public_id,
                        });
                    }
                }
            );

            // Gửi buffer từ multer vào stream của Cloudinary
            uploadStream.end(request.file.buffer);
        } catch (error) {
            console.error('Upload controller error:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };
}

export default UploadController;
