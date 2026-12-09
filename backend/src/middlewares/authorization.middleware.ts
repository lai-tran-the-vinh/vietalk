import jwt from 'jsonwebtoken';
import { NextFunction, Request, Response } from 'express';
import prisma, { isValidUuid } from '../helpers/prisma.helper';
import {
    serializePublicUser,
    USER_PUBLIC_SELECT,
} from '../helpers/serializer.helper';
import { CustomJwtPayloadInterface } from '../interfaces/jwt.interface';

const protectedRoute = async (
    request: Request,
    response: Response,
    next: NextFunction
) => {
    try {
        const header = request.headers['authorization'];
        const accessToken = header && header.split(' ')[1];
        if (!accessToken) {
            return response
                .status(401)
                .json({ message: 'Không tìm thấy token.' });
        }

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

                const userId = (payload as CustomJwtPayloadInterface)?.userId;
                if (!isValidUuid(userId)) {
                    return response
                        .status(401)
                        .json({ message: 'Phiên đăng nhập không hợp lệ.' });
                }

                try {
                    const user = await prisma.user.findUnique({
                        where: { id: userId },
                        select: USER_PUBLIC_SELECT,
                    });

                    if (!user) {
                        return response
                            .status(404)
                            .json({ message: 'Người dùng không tồn tại.' });
                    }

                    request.user = serializePublicUser(user);
                    next();
                } catch (dbError) {
                    console.error('Lỗi truy vấn user trong protectedRoute:', dbError);
                    return response
                        .status(500)
                        .json({ message: 'Lỗi hệ thống' });
                }
            }
        );
    } catch (error) {
        console.error('Lỗi khi xác minh JWT:', error);
        return response.status(500).json({ message: 'Lỗi hệ thống' });
    }
};

export default protectedRoute;
