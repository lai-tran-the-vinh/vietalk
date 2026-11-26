import jwt from 'jsonwebtoken';
import User from '../models/user.model';
import { CustomJwtPayloadInterface } from '../interfaces/jwt.interface';
import { NextFunction, Request, Response } from 'express';

const protectedRoute = async (
    request: Request,
    response: Response,
    next: NextFunction
) => {
    try {
        // Lấy token từ header
        const header = request.headers['authorization'];
        const accessToken = header && header.split(' ')[1];
        if (!accessToken) {
            return response
                .status(401)
                .json({ message: 'Không tìm thấy token.' });
        }

        // Xác nhận token hợp lệ
        jwt.verify(
            accessToken,
            process.env.ACCESS_TOKEN_SECRET as string,
            async (error, payload) => {
                if (error) {
                    console.error('Lỗi xác minh JWT:', error);
                    return response.status(403).json({
                        message: 'Access token không hợp lệ hoặc đã hết hạn.',
                    });
                }

                // Lấy thông tin người dùng từ cơ sở dữ liệu
                const user = await User.findById(
                    (payload as CustomJwtPayloadInterface)?.userId
                ).select('-hashedPassword -pgpKeyBackup');
                if (!user) {
                    return response
                        .status(404)
                        .json({ message: 'Người dùng không tồn tại.' });
                }

                // Trả thông tin người dùng vào req.user
                request.user = user;
                next();
            }
        );
    } catch (error) {
        console.error('Lỗi khi xác minh JWT:', error);
        return response.status(500).json({ message: 'Lỗi hệ thống' });
    }
};

export default protectedRoute;
