export interface PgpKeyBackupInterface {
    encryptedPrivateKey: string;
    salt: string;
    iv: string;
    version: number;
    updatedAt: Date | null;
}

export interface UserInterface {
    _id: string;
    username: string;
    email: string;
    displayName: string;
    lastOnlineAt: Date;
    avatarUrl?: string;
    coverUrl?: string;
    bio?: string;
    phone?: string;
    createdAt: Date;
    updatedAt: Date;
}

export default UserInterface;
