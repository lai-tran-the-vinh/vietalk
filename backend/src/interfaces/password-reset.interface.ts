import { Document, Types } from 'mongoose';

interface PasswordResetInterface extends Document {
    userId: Types.ObjectId;
    email: string;
    otpHash: string;
    otpExpiresAt: Date;
    lastSentAt: Date;
    resendCount: number;
    attempts: number;
    expiresAt: Date;
    createdAt: Date;
    updatedAt: Date;
}

export default PasswordResetInterface;
