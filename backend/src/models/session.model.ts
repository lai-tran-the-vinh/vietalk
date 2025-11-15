import mongoose from 'mongoose';
import { SessionInterface } from '../interfaces/session.interface';

const sessionSchema = new mongoose.Schema<SessionInterface>(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            required: true,
            ref: 'User',
            index: true,
        },
        refreshToken: {
            type: String,
            required: true,
            unique: true,
        },
        expiresAt: {
            type: Date,
            required: true,
        },
    },
    { timestamps: true }
);

// Tự động xóa session khi hết hạn
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const SessionModel =
    mongoose.models.SessionModel ||
    mongoose.model<SessionInterface>('Session', sessionSchema);

export default SessionModel;
