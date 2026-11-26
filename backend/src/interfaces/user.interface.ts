import mongoose, { Document } from 'mongoose';

export interface PgpKeyBackupInterface {
    encryptedPrivateKey: string;
    salt: string;
    iv: string;
    version: number;
    updatedAt: Date;
}

interface UserInterface extends Document {
    _id: string | mongoose.Types.ObjectId;
    username: string;
    hashedPassword: string;
    email: string;
    displayName: string;
    lastOnlineAt: Date;
    avatarUrl?: string;
    avatarId?: string;
    coverUrl?: string;
    coverId?: string;
    bio?: string;
    phone?: string;
    pgpPublicKey?: string;
    pgpKeyBackup?: PgpKeyBackupInterface;
    createdAt: Date;
    updatedAt: Date;
}

export default UserInterface;
