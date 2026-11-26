import { Request, Response } from 'express';
import AuthenticationService from '../services/authentication.service';

class AuthenticationController {
    // [GET] /authentication/check-availability?username=...&email=...
    static checkAvailability = async (request: Request, response: Response) => {
        try {
            const username =
                typeof request.query.username === 'string'
                    ? request.query.username
                    : undefined;
            const email =
                typeof request.query.email === 'string'
                    ? request.query.email
                    : undefined;

            if (username === undefined && email === undefined) {
                return response.status(400).json({
                    message: 'Vui lòng cung cấp username hoặc email cần kiểm tra.',
                });
            }

            const data = await AuthenticationService.checkAvailability({
                username,
                email,
            });

            return response.status(200).json(data);
        } catch (error) {
            console.error('Lỗi kiểm tra khả dụng:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống' });
        }
    };

    // [POST] /authentication/signup/request-otp
    static requestSignupOtp = async (request: Request, response: Response) => {
        try {
            const { username, password, email, firstName, lastName } =
                request.body;

            if (!username || !password || !email || !firstName || !lastName) {
                return response.status(400).json({
                    message:
                        'Không thể thiếu tên đăng nhập, mật khẩu, email, họ và tên.',
                });
            }

            const result = await AuthenticationService.requestSignupOtp({
                username,
                password,
                email,
                firstName,
                lastName,
            });

            return response.status(200).json({
                message: result.devFallback
                    ? 'Đã tạo mã xác thực (kiểm tra terminal backend vì chưa cấu hình SMTP).'
                    : 'Đã gửi mã xác thực 6 chữ số đến email của bạn.',
                ...result,
            });
        } catch (error: any) {
            if (error.statusCode) {
                return response.status(error.statusCode).json({
                    message: error.message,
                    ...(error.retryAfter !== undefined
                        ? { retryAfter: error.retryAfter }
                        : {}),
                });
            }
            console.error('Lỗi gửi mã OTP đăng ký:', error);
            return response.status(500).json({
                message: 'Không thể gửi email xác thực. Vui lòng thử lại sau.',
            });
        }
    };

    // [POST] /authentication/signup/resend-otp
    static resendSignupOtp = async (request: Request, response: Response) => {
        try {
            const { email } = request.body;
            if (!email) {
                return response
                    .status(400)
                    .json({ message: 'Thiếu địa chỉ email.' });
            }

            const result = await AuthenticationService.resendSignupOtp(email);
            return response.status(200).json({
                message: result.devFallback
                    ? 'Đã tạo mã mới (kiểm tra terminal backend vì chưa cấu hình SMTP).'
                    : 'Đã gửi lại mã xác thực mới đến email của bạn.',
                ...result,
            });
        } catch (error: any) {
            if (error.statusCode) {
                return response.status(error.statusCode).json({
                    message: error.message,
                    ...(error.retryAfter !== undefined
                        ? { retryAfter: error.retryAfter }
                        : {}),
                });
            }
            console.error('Lỗi gửi lại OTP:', error);
            return response.status(500).json({
                message: 'Không thể gửi lại email xác thực.',
            });
        }
    };

    // [POST] /authentication/signup/verify-otp
    static verifySignupOtp = async (request: Request, response: Response) => {
        try {
            const { email, otp, avatarUrl } = request.body;
            if (!email || !otp) {
                return response.status(400).json({
                    message: 'Thiếu email hoặc mã xác thực OTP.',
                });
            }

            const { accessToken, refreshToken, refreshTokenTTL } =
                await AuthenticationService.verifySignupOtp({
                    email,
                    otp,
                    avatarUrl,
                });

            response.cookie('refreshToken', refreshToken, {
                httpOnly: true,
                secure: true,
                sameSite: 'none',
                maxAge: refreshTokenTTL,
            });

            return response.status(201).json({
                message: 'Đăng ký và xác thực email thành công!',
                accessToken,
            });
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('Lỗi xác thực OTP đăng ký:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống' });
        }
    };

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
            }

            response.clearCookie('refreshToken', {
                httpOnly: true,
                secure: true,
                sameSite: 'none',
            });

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

    // [POST] /authentication/forgot-password/request-otp
    static requestPasswordResetOtp = async (
        request: Request,
        response: Response
    ) => {
        try {
            const { email } = request.body;
            if (!email || typeof email !== 'string') {
                return response
                    .status(400)
                    .json({ message: 'Vui lòng nhập địa chỉ email.' });
            }

            const result =
                await AuthenticationService.requestPasswordResetOtp(email);
            return response.status(200).json({
                message: result.devFallback
                    ? 'Đã tạo mã đặt lại mật khẩu (kiểm tra terminal backend).'
                    : 'Đã gửi mã xác thực 6 chữ số đến email của bạn.',
                ...result,
            });
        } catch (error: any) {
            if (error.statusCode) {
                return response.status(error.statusCode).json({
                    message: error.message,
                    ...(error.retryAfter !== undefined
                        ? { retryAfter: error.retryAfter }
                        : {}),
                });
            }
            console.error('Lỗi gửi OTP quên mật khẩu:', error);
            return response.status(500).json({
                message: 'Không thể gửi email xác thực. Vui lòng thử lại sau.',
            });
        }
    };

    // [POST] /authentication/forgot-password/resend-otp
    static resendPasswordResetOtp = async (
        request: Request,
        response: Response
    ) => {
        try {
            const { email } = request.body;
            if (!email || typeof email !== 'string') {
                return response
                    .status(400)
                    .json({ message: 'Thiếu địa chỉ email.' });
            }

            const result =
                await AuthenticationService.resendPasswordResetOtp(email);
            return response.status(200).json({
                message: result.devFallback
                    ? 'Đã tạo mã mới (kiểm tra terminal backend).'
                    : 'Đã gửi lại mã xác thực mới đến email của bạn.',
                ...result,
            });
        } catch (error: any) {
            if (error.statusCode) {
                return response.status(error.statusCode).json({
                    message: error.message,
                    ...(error.retryAfter !== undefined
                        ? { retryAfter: error.retryAfter }
                        : {}),
                });
            }
            console.error('Lỗi gửi lại OTP quên mật khẩu:', error);
            return response.status(500).json({
                message: 'Không thể gửi lại email xác thực.',
            });
        }
    };

    // [POST] /authentication/forgot-password/reset
    static resetPasswordWithOtp = async (
        request: Request,
        response: Response
    ) => {
        try {
            const { email, otp, newPassword } = request.body;
            if (!email || !otp || !newPassword) {
                return response.status(400).json({
                    message:
                        'Vui lòng nhập đầy đủ email, mã xác thực và mật khẩu mới.',
                });
            }

            await AuthenticationService.resetPasswordWithOtp({
                email,
                otp,
                newPassword,
            });

            return response.status(200).json({
                message:
                    'Đặt lại mật khẩu thành công! Bạn có thể đăng nhập bằng mật khẩu mới.',
            });
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('Lỗi đặt lại mật khẩu:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống' });
        }
    };
}

export default AuthenticationController;
