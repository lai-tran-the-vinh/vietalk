import mongoose, { Document } from 'mongoose';

interface UserInterface extends Document {
    _id: string | mongoose.Types.ObjectId;
    username: string;
    hashedPassword: string;
    email: string;
    displayName: string;
    lastOnlineAt: Date;
    avatarUrl?: string;
    avatarId?: string;
    bio?: string;
    phone?: string;
    createdAt: Date;
    updatedAt: Date;
}

export default UserInterface;
