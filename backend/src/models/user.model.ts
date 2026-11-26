import mongoose from 'mongoose';
import UserInterface from '../interfaces/user.interface';

const userSchema = new mongoose.Schema<UserInterface>(
    {
        username: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            lowercase: true,
        },
        hashedPassword: { type: String, required: true },
        email: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            lowercase: true,
        },
        displayName: { type: String, required: true, trim: true },
        lastOnlineAt: { type: Date, default: Date.now },
        avatarUrl: { type: String },
        avatarId: { type: String },
        coverUrl: { type: String },
        coverId: { type: String },
        bio: { type: String, maxLength: 500 },
        phone: { type: String, sparse: true },
        pgpPublicKey: { type: String },
        pgpKeyBackup: {
            encryptedPrivateKey: { type: String },
            salt: { type: String },
            iv: { type: String },
            version: { type: Number, default: 1 },
            updatedAt: { type: Date },
        },
    },
    { timestamps: true }
);

const UserModel =
    mongoose.models.UserModel ||
    mongoose.model<UserInterface>('User', userSchema);

export default UserModel;
