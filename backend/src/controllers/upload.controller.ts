import { Request, Response } from 'express';
import cloudinary from '../helpers/cloudinary.helper';

class UploadController {
    static uploadMedia = async (request: Request, response: Response) => {
        try {
            if (!request.file) {
                return response.status(400).json({ message: 'Không tìm thấy file để upload.' });
            }

            const type = request.body.type || 'image';
            
            // Cloudinary: video and audio both use resource_type: 'video'
            let resourceType: 'image' | 'video' | 'raw' | 'auto' = 'auto';
            if (type === 'video' || type === 'voice') {
                resourceType = 'video';
            } else if (type === 'image') {
                resourceType = 'image';
            }

            const uploadStream = cloudinary.uploader.upload_stream(
                {
                    resource_type: resourceType,
                    folder: 'vietalk',
                },
                (error, result) => {
                    if (error) {
                        console.error('Cloudinary upload error:', error);
                        return response.status(500).json({ message: 'Lỗi tải lên Cloudinary' });
                    }
                    if (result) {
                        // Trả về secure_url để frontend nhận được
                        return response.status(200).json({ url: result.secure_url });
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
