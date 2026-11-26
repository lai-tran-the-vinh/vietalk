import mongoose from 'mongoose';
import PendingSignupInterface from '../interfaces/pending-signup.interface';

const pendingSignupSchema = new mongoose.Schema<PendingSignupInterface>(
    {
        email: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            lowercase: true,
        },
        username: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
            index: true,
        },
        hashedPassword: { type: String, required: true },
        displayName: { type: String, required: true, trim: true },
        otpHash: { type: String, required: true },
        otpExpiresAt: { type: Date, required: true },
        lastSentAt: { type: Date, required: true },
        resendCount: { type: Number, default: 1 },
        attempts: { type: Number, default: 0 },
        // TTL index: MongoDB tự động xóa bản ghi tạm khi hết hạn (15 phút) -> không rác DB
        expiresAt: { type: Date, required: true, expires: 0 },
    },
    { timestamps: true }
);

const PendingSignupModel =
    mongoose.models.PendingSignup ||
    mongoose.model<PendingSignupInterface>('PendingSignup', pendingSignupSchema);

export default PendingSignupModel;
