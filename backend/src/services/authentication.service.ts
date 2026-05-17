import crypto from 'crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import UserModel from '../models/user.model';
import Session from '../models/session.model';

const ACCESS_TOKEN_TTL = '10000000000000s';
const REFRESH_TOKEN_TTL = 14 * 24 * 60 * 60 * 1000; // 14 ngày theo mili giây

class AuthenticationService {
    static signup = async (
        username: string,
        password: string,
        email: string,
        firstName: string,
        lastName: string,
        avatarUrl?: string
    ) => {
        const duplicate = await UserModel.findOne({ username });
        if (duplicate) {
            throw Object.assign(new Error('Tên đăng nhập đã tồn tại.'), {
                statusCode: 409,
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        await UserModel.create({
            username,
            hashedPassword,
            email,
            displayName: `${firstName} ${lastName}`,
            avatarUrl,
        });
    };

    static signin = async (username: string, password: string) => {
        const user = await UserModel.findOne({ username });
        if (!user) {
            throw Object.assign(
                new Error('Tên đăng nhập hoặc mật khẩu không chính xác.'),
                { statusCode: 401 }
            );
        }

        const isPasswordCorrect = await bcrypt.compare(
            password,
            user.hashedPassword
        );
        if (!isPasswordCorrect) {
            throw Object.assign(
                new Error('Tên đăng nhập hoặc mật khẩu không chính xác.'),
                { statusCode: 401 }
            );
        }

        const accessToken = jwt.sign(
            { userId: user._id },
            process.env.ACCESS_TOKEN_SECRET as string,
            { expiresIn: ACCESS_TOKEN_TTL }
        );

        const refreshToken = crypto.randomBytes(40).toString('hex');

        await Session.create({
            userId: user._id,
            refreshToken,
            expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL),
        });

        return {
            accessToken,
            refreshToken,
            refreshTokenTTL: REFRESH_TOKEN_TTL,
        };
    };

    static signout = async (refreshToken: string) => {
        await Session.deleteOne({ refreshToken });
    };

    static refreshAccessToken = async (token: string) => {
        const session = await Session.findOne({ refreshToken: token });
        if (!session) {
            throw Object.assign(
                new Error('Token không hợp lệ hoặc đã hết hạn.'),
                { statusCode: 403 }
            );
        }

        if (session.expiresAt < new Date()) {
            throw Object.assign(new Error('Token đã hết hạn.'), {
                statusCode: 403,
            });
        }

        const accessToken = jwt.sign(
            { userId: session.userId },
            process.env.ACCESS_TOKEN_SECRET as string,
            { expiresIn: ACCESS_TOKEN_TTL }
        );

        return { accessToken };
    };
}

export default AuthenticationService;
