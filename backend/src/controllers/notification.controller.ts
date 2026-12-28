import { Request, Response } from 'express';
import NotificationService from '../services/notification.service';

class NotificationController {
    // [GET] /api/notification/vapid-public-key
    static getVapidPublicKey = async (_req: Request, res: Response) => {
        const config = NotificationService.getVapidConfig();
        return res.status(200).json(config);
    };

    // [POST] /api/notification/subscribe
    static subscribe = async (req: Request, res: Response) => {
        try {
            const userId = req.user?._id;
            if (!userId) {
                return res.status(401).json({ message: 'Chưa đăng nhập.' });
            }

            const result = await NotificationService.subscribe(
                userId,
                req.body?.subscription || req.body,
                req.headers['user-agent']
            );

            return res.status(200).json({
                message: 'Đã bật thông báo đẩy trên thiết bị này.',
                ...result,
            });
        } catch (error: any) {
            if (error?.statusCode) {
                return res
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('[NotificationController.subscribe] Lỗi:', error);
            return res.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    // [DELETE] /api/notification/unsubscribe
    static unsubscribe = async (req: Request, res: Response) => {
        try {
            const userId = req.user?._id;
            if (!userId) {
                return res.status(401).json({ message: 'Chưa đăng nhập.' });
            }

            const result = await NotificationService.unsubscribe(
                userId,
                req.body?.endpoint
            );

            return res.status(200).json({
                message: 'Đã tắt thông báo đẩy trên thiết bị này.',
                ...result,
            });
        } catch (error: any) {
            if (error?.statusCode) {
                return res
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('[NotificationController.unsubscribe] Lỗi:', error);
            return res.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    // [POST] /api/notification/test
    static sendTest = async (req: Request, res: Response) => {
        try {
            const userId = req.user?._id;
            if (!userId) {
                return res.status(401).json({ message: 'Chưa đăng nhập.' });
            }

            const result =
                await NotificationService.sendTestNotification(userId);

            if (result.sent === 0) {
                return res.status(400).json({
                    message:
                        'Chưa có đăng ký thông báo đẩy nào đang hoạt động cho tài khoản này.',
                    ...result,
                });
            }

            return res.status(200).json({
                message: 'Đã gửi thông báo đẩy thử nghiệm.',
                ...result,
            });
        } catch (error: any) {
            if (error?.statusCode) {
                return res
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('[NotificationController.sendTest] Lỗi:', error);
            return res.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };
}

export default NotificationController;
