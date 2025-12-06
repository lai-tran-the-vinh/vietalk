import mongoose, { Document } from 'mongoose';

interface SessionInterface extends Document {
    userId: mongoose.Types.ObjectId;
    refreshToken: string;
    expiresAt: Date;
    createdAt: Date;
    updatedAt: Date;
}

export default SessionInterface;
