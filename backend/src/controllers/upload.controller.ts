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
            }

            const uploadStream = cloudinary.uploader.upload_stream(
                {
                    resource_type: resourceType,
                    folder: folderName,
                },
                (error, result) => {
                    if (error) {
                        console.error('Cloudinary upload error:', error);
                        return response
                            .status(500)
                            .json({ message: 'Lỗi tải lên Cloudinary' });
                    }
                    if (result) {
                        // Trả về secure_url để frontend nhận được
                        return response
                            .status(200)
                            .json({ url: result.secure_url });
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
