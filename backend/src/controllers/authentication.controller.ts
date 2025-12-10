import crypto from 'crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { Request, Response } from 'express';
import UserModel from '../models/user.model';
import Session from '../models/session.model';

const ACCESS_TOKEN_TTL = '1000s';
const REFRESH_TOKEN_TTL = 14 * 24 * 60 * 60 * 1000; // 14 ngày theo mili giây

class AuthenticationController {
    // [POST] /authentication/signup
    static signup = async (request: Request, response: Response) => {
        try {
            // Lấy thông tin đăng ký
            const { username, password, email, firstName, lastName } =
                request.body;

            console.log(request.body);

            if (!username || !password || !email || !firstName || !lastName) {
                return response.status(400).json({
                    message:
                        'Không thể thiếu tên đăng nhập, mật khẩu, email, họ và tên.',
                });
            }

            // Kiểm tra username có tồn tại chưa
            const duplicate = await UserModel.findOne({ username });
            if (duplicate) {
                return response
                    .status(409)
                    .json({ message: 'Tên đăng nhập đã tồn tại.' });
            }

            // Mã hóa mật khẩu
            const hashedPassword = await bcrypt.hash(password, 10);

            // Tạo nguời dùng mới
            await UserModel.create({
                username,
                hashedPassword,
                email,
                displayName: `${firstName} ${lastName}`,
            });

            return response.sendStatus(204);
        } catch (error) {
            console.error('Lỗi đăng ký người dùng:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống' });
        }
    };

    // [POST] /authentication/signin
    static signin = async (request: Request, response: Response) => {
        try {
            // Lấy thông tin đăng nhập
            const { username, password } = request.body;
            if (!username || !password) {
                return response.status(400).json({
                    message: 'Không thể thiếu tên đăng nhập hoặc mật khẩu.',
                });
            }

            // Lấy thông tin người dùng từ cơ sở dữ liệu
            const user = await UserModel.findOne({ username });
            if (!user) {
                return response.status(401).json({
                    message: 'Tên đăng nhập hoặc mật khẩu không chính xác.',
                });
            }

            // Kiểm tra mật khẩu
            const isPasswordCorrect = await bcrypt.compare(
                password,
                user.hashedPassword
            );
            if (!isPasswordCorrect) {
                return response.status(401).json({
                    message: 'Tên đăng nhập hoặc mật khẩu không chính xác.',
                });
            }

            // Tạo access token với jwt
            const accessToken = jwt.sign(
                { userId: user._id },
                process.env.ACCESS_TOKEN_SECRET as string,
                { expiresIn: ACCESS_TOKEN_TTL }
            );

            // Tạo refresh token
            const refreshToken = crypto.randomBytes(40).toString('hex');

            // Tạo session mới để lưu refresh token
            await Session.create({
                userId: user._id,
                refreshToken,
                expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL),
            });

            // Trả refresh toeken thông qua cookie
            response.cookie('refreshToken', refreshToken, {
                httpOnly: true,
                secure: true,
                sameSite: 'none',
                maxAge: REFRESH_TOKEN_TTL,
            });

            // Trả về access token
            response
                .status(200)
                .json({ message: 'Đăng nhập thành công.', accessToken });
        } catch (error) {
            console.error('Lỗi khi đăng nhập:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống' });
        }
    };

    // [POST] /authentication/signout
    static signout = async (request: Request, response: Response) => {
        try {
            // Lấy refresh token từ cookie
            const refreshToken = request.cookies?.refreshToken;

            if (refreshToken) {
                // Xóa refresh token trong session
                await Session.deleteOne({ refreshToken });

                // Xóa cookie
                response.clearCookie('refreshToken');
            }
            return response.sendStatus(204);
        } catch (error) {
            console.error('Lỗi khi đăng xuất:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống' });
        }
    };

    // [POST] /authentication/refresh
    static refreshToken = async (request: Request, response: Response) => {
        try {
            // Lấy refresh token từ cookie
            const token = request.cookies.refreshToken;
            if (!token) {
                return response
                    .status(401)
                    .json({ message: 'Token không tồn tại.' });
            }

            // So sánh với refresh token trong cơ sở dữ liệu
            const session = await Session.findOne({ refreshToken: token });
            if (!session) {
                return response
                    .status(403)
                    .json({ message: 'Token không hợp lệ hoặc đã hết hạn.' });
            }

            // Kiểm tra token hết hạn chưa
            if (session.expiresAt < new Date()) {
                return response
                    .status(403)
                    .json({ message: 'Token đã hết hạn.' });
            }

            // Tạo access token mới
            const accessToken = jwt.sign(
                { userId: session.userId },
                process.env.ACCESS_TOKEN_SECRET as string,
                { expiresIn: ACCESS_TOKEN_TTL }
            );

            // Trả token mới về cho người dùng
            return response.status(200).json({ accessToken });
        } catch (error) {
            console.error(error);
            return response.status(500);
        }
    };
}

export default AuthenticationController;
