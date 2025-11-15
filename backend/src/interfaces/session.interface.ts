import mongoose, { Document } from 'mongoose';

export interface SessionInterface extends Document {
    userId: mongoose.Types.ObjectId;
    refreshToken: string;
    expiresAt: Date;
    createdAt: Date;
    updatedAt: Date;
}
