import mongoose from 'mongoose';
import PasswordResetInterface from '../interfaces/password-reset.interface';

const passwordResetSchema = new mongoose.Schema<PasswordResetInterface>(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        email: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            lowercase: true,
        },
        otpHash: { type: String, required: true },
        otpExpiresAt: { type: Date, required: true },
        lastSentAt: { type: Date, required: true },
        resendCount: { type: Number, default: 1 },
        attempts: { type: Number, default: 0 },
        // TTL index: MongoDB tự động xóa yêu cầu đặt lại mật khẩu khi hết hạn (15 phút)
        expiresAt: { type: Date, required: true, expires: 0 },
    },
    { timestamps: true }
);

const PasswordResetModel =
    mongoose.models.PasswordReset ||
    mongoose.model<PasswordResetInterface>('PasswordReset', passwordResetSchema);

export default PasswordResetModel;
