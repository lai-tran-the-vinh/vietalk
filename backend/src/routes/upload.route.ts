import express, { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import UploadController from '../controllers/upload.controller';

const router = express.Router();

// Sử dụng memory storage để upload trực tiếp lên Cloudflare R2 (không lưu file tạm xuống ổ đĩa)
const storage = multer.memoryStorage();
const upload = multer({
    storage,
    limits: { fileSize: 50 * 1024 * 1024 }, // Giới hạn tối đa 50MB
});

const handleSingleUpload = (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    upload.single('file')(req, res, (err: unknown) => {
        if (err instanceof multer.MulterError) {
            if (err.code === 'LIMIT_FILE_SIZE') {
                return res.status(413).json({
                    message: 'Dung lượng tệp vượt quá giới hạn 50MB.',
                });
            }
            return res.status(400).json({
                message: `Lỗi nhận tệp tải lên: ${err.message}`,
            });
        }
        if (err) {
            return res.status(400).json({
                message: 'Không thể xử lý tệp tải lên.',
            });
        }
        next();
    });
};

// Endpoint: POST /api/upload (đã được bảo vệ bởi protectedRoute)
// "file" là tên field trong FormData từ frontend
router.post('/', handleSingleUpload, UploadController.uploadMedia);

export default router;
