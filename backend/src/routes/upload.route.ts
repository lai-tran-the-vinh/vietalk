import express from 'express';
import multer from 'multer';
import UploadController from '../controllers/upload.controller';

const router = express.Router();

// Sử dụng memory storage để upload trực tiếp lên Cloudinary (không lưu vào ổ cứng local)
const storage = multer.memoryStorage();
const upload = multer({ 
    storage,
    limits: { fileSize: 50 * 1024 * 1024 } // Giới hạn 50MB
});

// Endpoint: POST /api/upload
// "file" là tên field trong FormData từ frontend
router.post('/', upload.single('file'), UploadController.uploadMedia);

export default router;
