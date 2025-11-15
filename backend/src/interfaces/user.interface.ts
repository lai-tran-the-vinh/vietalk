import { Document } from 'mongoose';

export interface UserInterface extends Document {
    username: string;
    hashedPassword: string;
    email: string;
    displayName: string;
    avatarUrl?: string;
    avatarId?: string;
    bio?: string;
    phone?: string;
    createdAt: Date;
    updatedAt: Date;
}
