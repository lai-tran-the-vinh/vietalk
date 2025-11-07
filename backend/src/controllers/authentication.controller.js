import User from "../models/user.model.js";
import Session from "../models/session.model.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import crypto from "crypto";

const ACCESS_TOKEN_TTL = '30m';
const REFRESH_TOKEN_TTL = 14 * 24 * 60 * 60 * 1000; // 14 ngày theo mili giây

class AuthenticationController {
    // [POST] /authentication/signup
    static signup = async (req, res) => {
        try {
            // Lấy thông tin đăng ký
            const { username, password, email, firstName, lastName } = req.body;

            if (!username || !password || !email || !firstName || !lastName) {
                return res.status(400).json({ message: 'Không thể thiếu tên đăng nhập, mật khẩu, email, họ và tên.' });
            }

            // Kiểm tra username có tồn tại chưa
            const duplicate = await User.findOne({ username });
            if (duplicate) {
                return res.status(409).json({ message: 'Tên đăng nhập đã tồn tại.' });
            }

            // Mã hóa mật khẩu
            const hashedPassword = await bcrypt.hash(password, 10);

            // Tạp nguời dùng mới
            await User.create({
                username,
                hashedPassword,
                email,
                displayName: `${firstName} ${lastName}`,
            });

            return res.sendStatus(204);
        } catch (error) {
            console.error('Lỗi đăng ký người dùng:', error);
            return res.status(500).json({ message: 'Lỗi hệ thống' });
        }
    };

    // [POST] /authentication/signin
    static signin = async (req, res) => {
        try {
            // Lấy thông tin đăng nhập
            const { username, password } = req.body;
            if (!username || !password) {
                return res.status(400).json({ message: 'Không thể thiếu tên đăng nhập hoặc mật khẩu.' });
            }

            // Lấy thông tin người dùng từ cơ sở dữ liệu
            const user = await User.findOne({ username });
            if (!user) {
                return res.status(401).json({ message: 'Tên đăng nhập hoặc mật khẩu không chính xác.' });
            }

            // Kiểm tra mật khẩu
            const isPasswordCorrect = await bcrypt.compare(password, user.hashedPassword);
            if (!isPasswordCorrect) {
                return res.status(401).json({ message: 'Tên đăng nhập hoặc mật khẩu không chính xác.' });
            }

            // Tạo access token với jwt
            const accessToken = jwt.sign({ userId: user._id }, process.env.ACCESS_TOKEN_SECRET, { expiresIn: ACCESS_TOKEN_TTL });

            // Tạo refresh token
            const refreshToken = crypto.randomBytes(40).toString('hex');

            // Tạo session mới để lưu refresh token
            await Session.create({
                userId: user._id,
                refreshToken,
                expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL)
            });

            // Trả refresh toeken thông qua cookie
            res.cookie('refreshToken', refreshToken, {
                httpOnly: true,
                secure: true,
                samsite: 'None',
                maxAge: REFRESH_TOKEN_TTL
            });

            // Trả về access token
            res.status(200).json({ message: 'Đăng nhập thành công.', accessToken });
        } catch (error) {
            console.error('Lỗi khi đăng nhập:', error);
            return res.status(500).json({ message: 'Lỗi hệ thống' });
        }
    };

    // [POST] /authentication/signout
    static signout = async (req, res) => {
        try {
            // Lấy refresh token từ cookie
            const refreshToken = req.cookies?.refreshToken;

            if (refreshToken) {
                // Xóa refresh token trong session
                await Session.deleteOne({ refreshToken });

                // Xóa cookie
                res.clearCookie('refreshToken');
            }
            return res.sendStatus(204);

        } catch (error) {
            console.error('Lỗi khi đăng xuất:', error);
            return res.status(500).json({ message: 'Lỗi hệ thống' });
        }
    };
};

export default AuthenticationController;