import { Request, Response } from 'express';
import AuthenticationService from '../services/authentication.service';

class AuthenticationController {
    // [POST] /authentication/signup
    static signup = async (request: Request, response: Response) => {
        try {
            const { username, password, email, firstName, lastName, avatarUrl } =
                request.body;

            if (!username || !password || !email || !firstName || !lastName) {
                return response.status(400).json({
                    message:
                        'Không thể thiếu tên đăng nhập, mật khẩu, email, họ và tên.',
                });
            }

            await AuthenticationService.signup(
                username,
                password,
                email,
                firstName,
                lastName,
                avatarUrl
            );

            return response.sendStatus(204);
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('Lỗi đăng ký người dùng:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống' });
        }
    };

    // [POST] /authentication/signin
    static signin = async (request: Request, response: Response) => {
        try {
            const { username, password } = request.body;
            if (!username || !password) {
                return response.status(400).json({
                    message: 'Không thể thiếu tên đăng nhập hoặc mật khẩu.',
                });
            }

            const { accessToken, refreshToken, refreshTokenTTL } =
                await AuthenticationService.signin(username, password);

            // Trả refresh token thông qua cookie
            response.cookie('refreshToken', refreshToken, {
                httpOnly: true,
                secure: true,
                sameSite: 'none',
                maxAge: refreshTokenTTL,
            });

            return response
                .status(200)
                .json({ message: 'Đăng nhập thành công.', accessToken });
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('Lỗi khi đăng nhập:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống' });
        }
    };

    // [POST] /authentication/signout
    static signout = async (request: Request, response: Response) => {
        try {
            const refreshToken = request.cookies?.refreshToken;

            if (refreshToken) {
                await AuthenticationService.signout(refreshToken);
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
            const token = request.cookies.refreshToken;
            if (!token) {
                return response
                    .status(401)
                    .json({ message: 'Token không tồn tại.' });
            }

            const { accessToken } =
                await AuthenticationService.refreshAccessToken(token);

            return response.status(200).json({ accessToken });
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error(error);
            return response.status(500).json({ message: 'Lỗi hệ thống' });
        }
    };
}

export default AuthenticationController;
