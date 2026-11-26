import crypto from 'crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import UserModel from '../models/user.model';
import Session from '../models/session.model';
import PendingSignupModel from '../models/pending-signup.model';
import PasswordResetModel from '../models/password-reset.model';
import IdentityBloomRegistry from '../helpers/bloom-filter.helper';
import MailHelper from '../helpers/mail.helper';

const ACCESS_TOKEN_TTL = '10000000000000s';
const REFRESH_TOKEN_TTL = 14 * 24 * 60 * 60 * 1000; // 14 ngày theo mili giây

const OTP_TTL_MS = 5 * 60 * 1000; // Mã OTP có hiệu lực 5 phút
const PENDING_SIGNUP_TTL_MS = 15 * 60 * 1000; // Phiên đăng ký tạm tự xóa sau 15 phút
const RESEND_COOLDOWN_MS = 60 * 1000; // Chờ 60 giây giữa 2 lần gửi OTP
const MAX_RESEND_COUNT = 5;
const MAX_OTP_ATTEMPTS = 5;

const USERNAME_REGEX = /^[a-z0-9._]{3,30}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

interface HttpError extends Error {
    statusCode?: number;
    retryAfter?: number;
}

const createHttpError = (
    message: string,
    statusCode: number,
    retryAfter?: number
): HttpError => {
    const err: HttpError = new Error(message);
    err.statusCode = statusCode;
    if (retryAfter !== undefined) err.retryAfter = retryAfter;
    return err;
};

const normalizeUsername = (value: string) => value.trim().toLowerCase();
const normalizeEmail = (value: string) => value.trim().toLowerCase();

const validateUsernameFormat = (username: string): string | null => {
    if (!USERNAME_REGEX.test(username)) {
        return 'Tên đăng nhập dài 3–30 ký tự, chỉ gồm chữ thường không dấu, số, dấu chấm (.) hoặc gạch dưới (_).';
    }
    if (
        username.startsWith('.') ||
        username.endsWith('.') ||
        username.includes('..')
    ) {
        return 'Tên đăng nhập không được bắt đầu/kết thúc bằng dấu chấm hoặc có 2 dấu chấm liên tiếp.';
    }
    return null;
};

const validateEmailFormat = (email: string): string | null => {
    if (!EMAIL_REGEX.test(email)) {
        return 'Địa chỉ email không đúng định dạng.';
    }
    return null;
};

const generateOtpCode = (): string =>
    crypto.randomInt(100000, 1000000).toString();

const hashOtp = (email: string, otp: string): string =>
    crypto.createHash('sha256').update(`${email}:${otp}`).digest('hex');

const verifyOtpHash = (
    email: string,
    otp: string,
    expectedHash: string
): boolean => {
    const actualBuf = Buffer.from(hashOtp(email, otp), 'hex');
    const expectedBuf = Buffer.from(expectedHash, 'hex');
    if (actualBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(actualBuf, expectedBuf);
};

const issueSessionTokens = async (userId: unknown) => {
    const accessToken = jwt.sign(
        { userId },
        process.env.ACCESS_TOKEN_SECRET as string,
        { expiresIn: ACCESS_TOKEN_TTL }
    );

    const refreshToken = crypto.randomBytes(40).toString('hex');

    await Session.create({
        userId,
        refreshToken,
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL),
    });

    return {
        accessToken,
        refreshToken,
        refreshTokenTTL: REFRESH_TOKEN_TTL,
    };
};

export interface AvailabilityResult {
    username?: {
        valid: boolean;
        available: boolean;
        message?: string;
    };
    email?: {
        valid: boolean;
        available: boolean;
        message?: string;
    };
}

class AuthenticationService {
    /**
     * Kiểm tra username & email tồn tại theo kiến trúc 2 tầng:
     * Tầng 1: Bloom Filter trên RAM (false => chắc chắn 100% khả dụng, 0 query DB)
     * Tầng 2: Chỉ khi Bloom Filter trả true mới tra Unique Index trong MongoDB
     */
    static checkAvailability = async (params: {
        username?: string;
        email?: string;
    }): Promise<AvailabilityResult> => {
        const result: AvailabilityResult = {};

        if (params.username !== undefined) {
            const normalized = normalizeUsername(params.username);
            const formatError = validateUsernameFormat(normalized);

            if (formatError) {
                result.username = {
                    valid: false,
                    available: false,
                    message: formatError,
                };
            } else if (!IdentityBloomRegistry.mightContainUsername(normalized)) {
                result.username = { valid: true, available: true };
            } else {
                const existed = await UserModel.exists({
                    username: normalized,
                });
                result.username = {
                    valid: true,
                    available: !existed,
                    message: existed
                        ? 'Tên đăng nhập đã được sử dụng.'
                        : undefined,
                };
            }
        }

        if (params.email !== undefined) {
            const normalized = normalizeEmail(params.email);
            const formatError = validateEmailFormat(normalized);

            if (formatError) {
                result.email = {
                    valid: false,
                    available: false,
                    message: formatError,
                };
            } else if (!IdentityBloomRegistry.mightContainEmail(normalized)) {
                result.email = { valid: true, available: true };
            } else {
                const existed = await UserModel.exists({ email: normalized });
                result.email = {
                    valid: true,
                    available: !existed,
                    message: existed
                        ? 'Email này đã được đăng ký tài khoản.'
                        : undefined,
                };
            }
        }

        return result;
    };

    /**
     * Bước 1 đăng ký: Validate, kiểm tra trùng username/email, lưu phiên tạm PendingSignup
     * và gửi mã OTP 6 số về email để xác thực chống spam.
     */
    static requestSignupOtp = async (payload: {
        username: string;
        password: string;
        email: string;
        firstName: string;
        lastName: string;
    }) => {
        const username = normalizeUsername(payload.username);
        const email = normalizeEmail(payload.email);
        const firstName = payload.firstName.trim();
        const lastName = payload.lastName.trim();
        const password = payload.password;

        if (!firstName || !lastName) {
            throw createHttpError('Họ và tên không được để trống.', 400);
        }

        const usernameError = validateUsernameFormat(username);
        if (usernameError) throw createHttpError(usernameError, 400);

        const emailError = validateEmailFormat(email);
        if (emailError) throw createHttpError(emailError, 400);

        if (password.length < 6 || password.length > 128) {
            throw createHttpError('Mật khẩu phải có từ 6 đến 128 ký tự.', 400);
        }

        const [existingUsername, existingEmail] = await Promise.all([
            UserModel.exists({ username }),
            UserModel.exists({ email }),
        ]);

        if (existingUsername) {
            throw createHttpError('Tên đăng nhập đã tồn tại.', 409);
        }
        if (existingEmail) {
            throw createHttpError('Email này đã được đăng ký tài khoản.', 409);
        }

        const now = Date.now();
        const existingPending = await PendingSignupModel.findOne({ email });

        if (existingPending) {
            const elapsed = now - existingPending.lastSentAt.getTime();
            if (elapsed < RESEND_COOLDOWN_MS) {
                const retryAfter = Math.ceil(
                    (RESEND_COOLDOWN_MS - elapsed) / 1000
                );
                throw createHttpError(
                    `Vui lòng chờ ${retryAfter} giây trước khi gửi lại mã xác thực.`,
                    429,
                    retryAfter
                );
            }
            if (existingPending.resendCount >= MAX_RESEND_COUNT) {
                throw createHttpError(
                    'Bạn đã yêu cầu gửi mã quá nhiều lần. Vui lòng thử lại sau 15 phút.',
                    429
                );
            }
        }

        const otp = generateOtpCode();
        const otpHash = hashOtp(email, otp);
        const hashedPassword = await bcrypt.hash(password, 10);
        const displayName = `${firstName} ${lastName}`;

        await PendingSignupModel.findOneAndUpdate(
            { email },
            {
                email,
                username,
                hashedPassword,
                displayName,
                otpHash,
                otpExpiresAt: new Date(now + OTP_TTL_MS),
                lastSentAt: new Date(now),
                resendCount: existingPending
                    ? existingPending.resendCount + 1
                    : 1,
                attempts: 0,
                expiresAt: new Date(now + PENDING_SIGNUP_TTL_MS),
            },
            { upsert: true, new: true }
        );

        const mailResult = await MailHelper.sendSignupOtpEmail(
            email,
            displayName,
            otp
        );

        return {
            email,
            cooldownSeconds: Math.round(RESEND_COOLDOWN_MS / 1000),
            otpExpiresInSeconds: Math.round(OTP_TTL_MS / 1000),
            devFallback: mailResult.devFallback,
        };
    };

    /**
     * Gửi lại mã OTP mới cho phiên đăng ký tạm đang mở (có cooldown 60s & giới hạn 5 lần)
     */
    static resendSignupOtp = async (rawEmail: string) => {
        const email = normalizeEmail(rawEmail);
        const emailError = validateEmailFormat(email);
        if (emailError) throw createHttpError(emailError, 400);

        const pending = await PendingSignupModel.findOne({ email });
        if (!pending) {
            throw createHttpError(
                'Phiên đăng ký đã hết hạn. Vui lòng điền lại thông tin đăng ký.',
                404
            );
        }

        const now = Date.now();
        const elapsed = now - pending.lastSentAt.getTime();
        if (elapsed < RESEND_COOLDOWN_MS) {
            const retryAfter = Math.ceil(
                (RESEND_COOLDOWN_MS - elapsed) / 1000
            );
            throw createHttpError(
                `Vui lòng chờ ${retryAfter} giây trước khi gửi lại mã.`,
                429,
                retryAfter
            );
        }

        if (pending.resendCount >= MAX_RESEND_COUNT) {
            throw createHttpError(
                'Bạn đã gửi lại mã quá nhiều lần. Vui lòng thử lại sau 15 phút.',
                429
            );
        }

        const otp = generateOtpCode();
        pending.otpHash = hashOtp(email, otp);
        pending.otpExpiresAt = new Date(now + OTP_TTL_MS);
        pending.lastSentAt = new Date(now);
        pending.resendCount += 1;
        pending.attempts = 0;
        pending.expiresAt = new Date(now + PENDING_SIGNUP_TTL_MS);
        await pending.save();

        const mailResult = await MailHelper.sendSignupOtpEmail(
            email,
            pending.displayName,
            otp
        );

        return {
            email,
            cooldownSeconds: Math.round(RESEND_COOLDOWN_MS / 1000),
            otpExpiresInSeconds: Math.round(OTP_TTL_MS / 1000),
            devFallback: mailResult.devFallback,
        };
    };

    /**
     * Bước 2 đăng ký: Xác thực mã OTP 6 số, tạo tài khoản User chính thức,
     * nạp username & email vào Bloom Filter và đăng nhập tự động.
     */
    static verifySignupOtp = async (payload: {
        email: string;
        otp: string;
        avatarUrl?: string;
    }) => {
        const email = normalizeEmail(payload.email);
        const otp = payload.otp.trim();

        if (!/^\d{6}$/.test(otp)) {
            throw createHttpError('Mã xác thực phải gồm đúng 6 chữ số.', 400);
        }

        const pending = await PendingSignupModel.findOne({ email });
        if (!pending) {
            throw createHttpError(
                'Phiên đăng ký không tồn tại hoặc đã hết hạn. Vui lòng đăng ký lại.',
                404
            );
        }

        if (pending.otpExpiresAt.getTime() < Date.now()) {
            throw createHttpError(
                'Mã xác thực đã hết hạn. Vui lòng bấm gửi lại mã mới.',
                400
            );
        }

        if (pending.attempts >= MAX_OTP_ATTEMPTS) {
            throw createHttpError(
                'Bạn đã nhập sai quá 5 lần. Vui lòng bấm gửi lại mã mới.',
                429
            );
        }

        const isMatch = verifyOtpHash(email, otp, pending.otpHash);
        if (!isMatch) {
            pending.attempts += 1;
            await pending.save();
            const remaining = MAX_OTP_ATTEMPTS - pending.attempts;
            throw createHttpError(
                remaining > 0
                    ? `Mã xác thực không chính xác (còn ${remaining} lần thử).`
                    : 'Bạn đã nhập sai quá 5 lần. Vui lòng bấm gửi lại mã mới.',
                remaining > 0 ? 400 : 429
            );
        }

        // Chốt chặn cuối chống race condition nếu có người khác vừa lấy trùng username/email
        const [existingUsername, existingEmail] = await Promise.all([
            UserModel.exists({ username: pending.username }),
            UserModel.exists({ email: pending.email }),
        ]);

        if (existingUsername) {
            await PendingSignupModel.deleteOne({ _id: pending._id });
            throw createHttpError(
                'Tên đăng nhập vừa có người khác đăng ký. Vui lòng chọn tên khác.',
                409
            );
        }
        if (existingEmail) {
            await PendingSignupModel.deleteOne({ _id: pending._id });
            throw createHttpError('Email này đã được đăng ký tài khoản.', 409);
        }

        let createdUser;
        try {
            createdUser = await UserModel.create({
                username: pending.username,
                hashedPassword: pending.hashedPassword,
                email: pending.email,
                displayName: pending.displayName,
                avatarUrl: payload.avatarUrl || undefined,
            });
        } catch (err: any) {
            if (err?.code === 11000) {
                const isEmailDup = Boolean(err?.keyPattern?.email);
                throw createHttpError(
                    isEmailDup
                        ? 'Email này đã được đăng ký tài khoản.'
                        : 'Tên đăng nhập đã tồn tại.',
                    409
                );
            }
            throw err;
        }

        // Nạp ngay vào Bloom Filter để các lần kiểm tra tiếp theo chặn tức thì
        IdentityBloomRegistry.addUsername(createdUser.username);
        IdentityBloomRegistry.addEmail(createdUser.email);

        await PendingSignupModel.deleteOne({ _id: pending._id });

        return issueSessionTokens(createdUser._id);
    };

    static signup = async (
        rawUsername: string,
        password: string,
        rawEmail: string,
        firstName: string,
        lastName: string,
        avatarUrl?: string
    ) => {
        const username = normalizeUsername(rawUsername);
        const email = normalizeEmail(rawEmail);

        const usernameError = validateUsernameFormat(username);
        if (usernameError) throw createHttpError(usernameError, 400);

        const emailError = validateEmailFormat(email);
        if (emailError) throw createHttpError(emailError, 400);

        const [duplicateUsername, duplicateEmail] = await Promise.all([
            UserModel.exists({ username }),
            UserModel.exists({ email }),
        ]);
        if (duplicateUsername) {
            throw createHttpError('Tên đăng nhập đã tồn tại.', 409);
        }
        if (duplicateEmail) {
            throw createHttpError('Email này đã được đăng ký tài khoản.', 409);
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        await UserModel.create({
            username,
            hashedPassword,
            email,
            displayName: `${firstName.trim()} ${lastName.trim()}`,
            avatarUrl,
        });

        IdentityBloomRegistry.addUsername(username);
        IdentityBloomRegistry.addEmail(email);
    };

    static signin = async (rawUsername: string, password: string) => {
        const username = normalizeUsername(rawUsername);
        const user = await UserModel.findOne({ username });
        if (!user) {
            throw createHttpError(
                'Tên đăng nhập hoặc mật khẩu không chính xác.',
                401
            );
        }

        const isPasswordCorrect = await bcrypt.compare(
            password,
            user.hashedPassword
        );
        if (!isPasswordCorrect) {
            throw createHttpError(
                'Tên đăng nhập hoặc mật khẩu không chính xác.',
                401
            );
        }

        return issueSessionTokens(user._id);
    };

    static signout = async (refreshToken: string) => {
        await Session.deleteOne({ refreshToken });
    };

    static refreshAccessToken = async (token: string) => {
        const session = await Session.findOne({ refreshToken: token });
        if (!session) {
            throw createHttpError('Token không hợp lệ hoặc đã hết hạn.', 403);
        }

        if (session.expiresAt < new Date()) {
            throw createHttpError('Token đã hết hạn.', 403);
        }

        const accessToken = jwt.sign(
            { userId: session.userId },
            process.env.ACCESS_TOKEN_SECRET as string,
            { expiresIn: ACCESS_TOKEN_TTL }
        );

        return { accessToken };
    };

    /**
     * Bước 1 Quên mật khẩu: kiểm tra email tồn tại, tạo OTP 6 số và gửi mail.
     */
    static requestPasswordResetOtp = async (rawEmail: string) => {
        const email = normalizeEmail(rawEmail);
        const emailErr = validateEmailFormat(email);
        if (emailErr) throw createHttpError(emailErr, 400);

        const user = await UserModel.findOne({ email });
        if (!user) {
            throw createHttpError(
                'Không tìm thấy tài khoản nào được đăng ký với email này.',
                404
            );
        }

        const now = Date.now();
        const existing = await PasswordResetModel.findOne({ email });
        if (existing) {
            const elapsedMs = now - existing.lastSentAt.getTime();
            if (elapsedMs < RESEND_COOLDOWN_MS) {
                const retryAfter = Math.ceil(
                    (RESEND_COOLDOWN_MS - elapsedMs) / 1000
                );
                throw createHttpError(
                    `Vui lòng chờ ${retryAfter} giây trước khi gửi lại mã xác thực.`,
                    429,
                    retryAfter
                );
            }
            if (existing.resendCount >= MAX_RESEND_COUNT) {
                throw createHttpError(
                    'Bạn đã yêu cầu gửi mã quá nhiều lần. Vui lòng thử lại sau 15 phút.',
                    429
                );
            }
        }

        const otp = generateOtpCode();
        const otpHash = hashOtp(email, otp);

        await PasswordResetModel.findOneAndUpdate(
            { email },
            {
                userId: user._id,
                email,
                otpHash,
                otpExpiresAt: new Date(now + OTP_TTL_MS),
                lastSentAt: new Date(now),
                resendCount: existing ? existing.resendCount + 1 : 1,
                attempts: 0,
                expiresAt: new Date(now + PENDING_SIGNUP_TTL_MS),
            },
            { upsert: true, new: true }
        );

        const mailResult = await MailHelper.sendPasswordResetOtpEmail(
            email,
            user.displayName,
            otp
        );

        return {
            email,
            cooldownSeconds: Math.floor(RESEND_COOLDOWN_MS / 1000),
            otpExpiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
            devFallback: mailResult.devFallback,
        };
    };

    /**
     * Gửi lại mã OTP đặt lại mật khẩu
     */
    static resendPasswordResetOtp = async (rawEmail: string) => {
        const email = normalizeEmail(rawEmail);
        const emailErr = validateEmailFormat(email);
        if (emailErr) throw createHttpError(emailErr, 400);

        const record = await PasswordResetModel.findOne({ email });
        if (!record) {
            throw createHttpError(
                'Phiên đặt lại mật khẩu đã hết hạn. Vui lòng yêu cầu lại.',
                404
            );
        }

        const user = await UserModel.findById(record.userId);
        if (!user) {
            await PasswordResetModel.deleteOne({ _id: record._id });
            throw createHttpError('Tài khoản không tồn tại.', 404);
        }

        const now = Date.now();
        const elapsedMs = now - record.lastSentAt.getTime();
        if (elapsedMs < RESEND_COOLDOWN_MS) {
            const retryAfter = Math.ceil(
                (RESEND_COOLDOWN_MS - elapsedMs) / 1000
            );
            throw createHttpError(
                `Vui lòng chờ ${retryAfter} giây trước khi gửi lại mã.`,
                429,
                retryAfter
            );
        }

        if (record.resendCount >= MAX_RESEND_COUNT) {
            throw createHttpError(
                'Bạn đã gửi lại mã quá số lần quy định. Vui lòng thử lại sau ít phút.',
                429
            );
        }

        const otp = generateOtpCode();
        record.otpHash = hashOtp(email, otp);
        record.otpExpiresAt = new Date(now + OTP_TTL_MS);
        record.lastSentAt = new Date(now);
        record.resendCount += 1;
        record.attempts = 0;
        record.expiresAt = new Date(now + PENDING_SIGNUP_TTL_MS);
        await record.save();

        const mailResult = await MailHelper.sendPasswordResetOtpEmail(
            email,
            user.displayName,
            otp
        );

        return {
            email,
            cooldownSeconds: Math.floor(RESEND_COOLDOWN_MS / 1000),
            otpExpiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
            devFallback: mailResult.devFallback,
        };
    };

    /**
     * Bước 2 Quên mật khẩu: xác thực OTP 6 số, cập nhật mật khẩu mới và thu hồi các phiên cũ.
     */
    static resetPasswordWithOtp = async (payload: {
        email: string;
        otp: string;
        newPassword: string;
    }) => {
        const email = normalizeEmail(payload.email);
        const otp = payload.otp.trim();
        const newPassword = payload.newPassword;

        if (!/^\d{6}$/.test(otp)) {
            throw createHttpError('Mã xác thực phải gồm đúng 6 chữ số.', 400);
        }

        if (
            !newPassword ||
            newPassword.length < 6 ||
            newPassword.length > 128
        ) {
            throw createHttpError(
                'Mật khẩu mới phải dài từ 6 đến 128 ký tự.',
                400
            );
        }

        const record = await PasswordResetModel.findOne({ email });
        if (!record) {
            throw createHttpError(
                'Mã xác thực đã hết hạn hoặc không tồn tại. Vui lòng yêu cầu lại.',
                400
            );
        }

        if (record.otpExpiresAt.getTime() < Date.now()) {
            throw createHttpError(
                'Mã xác thực đã hết hạn (quá 5 phút). Vui lòng bấm gửi lại mã mới.',
                400
            );
        }

        if (record.attempts >= MAX_OTP_ATTEMPTS) {
            throw createHttpError(
                'Bạn đã nhập sai mã quá nhiều lần. Vui lòng yêu cầu gửi lại mã mới.',
                429
            );
        }

        const isValid = verifyOtpHash(email, otp, record.otpHash);
        if (!isValid) {
            record.attempts += 1;
            await record.save();
            const remaining = MAX_OTP_ATTEMPTS - record.attempts;
            throw createHttpError(
                remaining > 0
                    ? `Mã xác thực không chính xác. Còn ${remaining} lần thử.`
                    : 'Bạn đã nhập sai mã quá 5 lần. Vui lòng bấm gửi lại mã mới.',
                400
            );
        }

        const user = await UserModel.findById(record.userId);
        if (!user) {
            await PasswordResetModel.deleteOne({ _id: record._id });
            throw createHttpError('Tài khoản không tồn tại.', 404);
        }

        user.hashedPassword = await bcrypt.hash(newPassword, 10);
        await user.save();

        // Thu hồi toàn bộ refresh token cũ để đảm bảo an toàn sau khi đặt lại mật khẩu
        await Session.deleteMany({ userId: user._id });
        await PasswordResetModel.deleteOne({ _id: record._id });
    };
}

export default AuthenticationService;
