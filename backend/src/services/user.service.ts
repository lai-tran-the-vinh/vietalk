import { Types } from 'mongoose';
import bcrypt from 'bcrypt';
import FriendRequestModel from '../models/friend-request.model';
import FriendModel from '../models/friend.model';
import UserModel from '../models/user.model';
import Session from '../models/session.model';
import cloudinary from '../helpers/cloudinary.helper';

export enum FriendRequestStatus {
    NONE = 'none',
    FRIEND = 'friend',
    SENT = 'sent',
    RECEIVED = 'received',
}

type UserSearchResult = {
    _id: Types.ObjectId;
    username: string;
    displayName?: string;
    avatarUrl?: string;
};

class UserService {
    static async searchUsers(keyword: string, currentUserId: string) {
        // escape regex tránh lỗi ký tự đặc biệt
        const safeKeyword = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

        // 1. tìm user
        const users = await UserModel.find({
            $or: [
                { username: { $regex: safeKeyword, $options: 'i' } },
                { displayName: { $regex: safeKeyword, $options: 'i' } },
            ],
            _id: { $ne: currentUserId },
        })
            .select('_id username displayName avatarUrl')
            .limit(10)
            .lean<UserSearchResult[]>();

        if (!users.length) return [];

        const userIds = users.map((u) => u._id);
        const currentId = currentUserId.toString();

        // 2. lấy friend
        const friends = await FriendModel.find({
            $or: [
                { userA: currentUserId, userB: { $in: userIds } },
                { userB: currentUserId, userA: { $in: userIds } },
            ],
        }).lean();

        // 3. lấy request
        const requests = await FriendRequestModel.find({
            $or: [
                { from: currentUserId, to: { $in: userIds } },
                { to: currentUserId, from: { $in: userIds } },
            ],
        }).lean<any[]>();

        // 4. build set
        const friendSet = new Set(
            friends.map((f) =>
                f.userA.toString() === currentId
                    ? f.userB.toString()
                    : f.userA.toString()
            )
        );

        const sentSet = new Set(
            requests
                .filter((r) => r.from.toString() === currentId)
                .map((r) => r.to.toString())
        );

        const receivedSet = new Set(
            requests
                .filter((r) => r.to.toString() === currentId)
                .map((r) => r.from.toString())
        );

        // 5. map kết quả
        return users.map((user) => {
            const userId = user._id.toString();

            let status: FriendRequestStatus = FriendRequestStatus.NONE;

            if (friendSet.has(userId)) {
                status = FriendRequestStatus.FRIEND;
            } else if (sentSet.has(userId)) {
                status = FriendRequestStatus.SENT;
            } else if (receivedSet.has(userId)) {
                status = FriendRequestStatus.RECEIVED;
            }

            const request = requests.find(
                (r) =>
                    (r.from.toString() === currentId &&
                        r.to.toString() === userId) ||
                    (r.to.toString() === currentId &&
                        r.from.toString() === userId)
            );

            return {
                _id: userId,
                username: user.username,
                displayName: user.displayName,
                avatarUrl: user.avatarUrl,
                status,
                requestId: request?._id.toString(),
            };
        });
    }

    static async updateAvatar(
        userId: string,
        avatarUrl: string,
        avatarId?: string
    ) {
        const existing = await UserModel.findById(userId)
            .select('avatarId')
            .lean<{ avatarId?: string } | null>();

        const updatedUser = await UserModel.findByIdAndUpdate(
            userId,
            {
                avatarUrl,
                ...(avatarId ? { avatarId } : {}),
            },
            { new: true }
        ).select('-hashedPassword');

        // Xóa ảnh đại diện cũ trên Cloudinary (best-effort) để tránh rác lưu trữ
        if (
            existing?.avatarId &&
            avatarId &&
            existing.avatarId !== avatarId
        ) {
            cloudinary.uploader.destroy(existing.avatarId).catch(() => {});
        }

        return updatedUser;
    }

    static async updateCover(
        userId: string,
        coverUrl: string,
        coverId?: string
    ) {
        const existing = await UserModel.findById(userId)
            .select('coverId')
            .lean<{ coverId?: string } | null>();

        const updatedUser = await UserModel.findByIdAndUpdate(
            userId,
            {
                coverUrl,
                ...(coverId ? { coverId } : {}),
            },
            { new: true }
        ).select('-hashedPassword -pgpKeyBackup');

        if (
            existing?.coverId &&
            coverId &&
            existing.coverId !== coverId
        ) {
            cloudinary.uploader.destroy(existing.coverId).catch(() => {});
        }

        return updatedUser;
    }

    static async updateProfile(
        userId: string,
        payload: { displayName: string; bio?: string; phone?: string }
    ) {
        const displayName = payload.displayName.trim();
        if (!displayName || displayName.length > 60) {
            throw Object.assign(
                new Error('Tên hiển thị phải từ 1 đến 60 ký tự.'),
                { statusCode: 400 }
            );
        }

        const bio = typeof payload.bio === 'string' ? payload.bio.trim() : '';
        if (bio.length > 500) {
            throw Object.assign(
                new Error('Phần giới thiệu tối đa 500 ký tự.'),
                { statusCode: 400 }
            );
        }

        const phone =
            typeof payload.phone === 'string' ? payload.phone.trim() : '';
        if (phone && !/^[0-9+\-\s]{8,20}$/.test(phone)) {
            throw Object.assign(
                new Error('Số điện thoại không đúng định dạng.'),
                { statusCode: 400 }
            );
        }

        const updateDoc: Record<string, unknown> = {
            displayName,
            bio,
        };
        const unsetDoc: Record<string, 1> = {};
        if (phone) {
            updateDoc.phone = phone;
        } else {
            unsetDoc.phone = 1;
        }

        const updatedUser = await UserModel.findByIdAndUpdate(
            userId,
            Object.keys(unsetDoc).length > 0
                ? { $set: updateDoc, $unset: unsetDoc }
                : { $set: updateDoc },
            { new: true }
        ).select('-hashedPassword');

        return updatedUser;
    }

    static async changePassword(
        userId: string,
        currentPassword: string,
        newPassword: string,
        currentRefreshToken?: string
    ) {
        if (!currentPassword || !newPassword) {
            throw Object.assign(
                new Error('Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới.'),
                { statusCode: 400 }
            );
        }

        if (newPassword.length < 6 || newPassword.length > 128) {
            throw Object.assign(
                new Error('Mật khẩu mới phải từ 6 đến 128 ký tự.'),
                { statusCode: 400 }
            );
        }

        const user = await UserModel.findById(userId);
        if (!user) {
            throw Object.assign(new Error('Không tìm thấy người dùng.'), {
                statusCode: 404,
            });
        }

        const isMatch = await bcrypt.compare(
            currentPassword,
            user.hashedPassword
        );
        if (!isMatch) {
            throw Object.assign(
                new Error('Mật khẩu hiện tại không chính xác.'),
                { statusCode: 400 }
            );
        }

        const isSameAsOld = await bcrypt.compare(
            newPassword,
            user.hashedPassword
        );
        if (isSameAsOld) {
            throw Object.assign(
                new Error('Mật khẩu mới không được trùng với mật khẩu hiện tại.'),
                { statusCode: 400 }
            );
        }

        user.hashedPassword = await bcrypt.hash(newPassword, 10);
        await user.save();

        // Thu hồi các phiên đăng nhập trên thiết bị khác sau khi đổi mật khẩu
        await Session.deleteMany({
            userId: user._id,
            ...(currentRefreshToken
                ? { refreshToken: { $ne: currentRefreshToken } }
                : {}),
        });
    }

    static async getPgpKeyBackup(userId: string) {
        const user = await UserModel.findById(userId)
            .select('pgpKeyBackup pgpPublicKey')
            .lean<{
                pgpPublicKey?: string;
                pgpKeyBackup?: {
                    encryptedPrivateKey?: string;
                    salt?: string;
                    iv?: string;
                    version?: number;
                    updatedAt?: Date;
                };
            } | null>();

        const backup = user?.pgpKeyBackup;
        const hasBackup = !!(
            backup?.encryptedPrivateKey &&
            backup?.salt &&
            backup?.iv
        );

        return {
            hasBackup,
            backup: hasBackup
                ? {
                      encryptedPrivateKey: backup!.encryptedPrivateKey!,
                      salt: backup!.salt!,
                      iv: backup!.iv!,
                      version: backup!.version ?? 1,
                      updatedAt: backup!.updatedAt ?? null,
                  }
                : null,
            pgpPublicKey: user?.pgpPublicKey || null,
        };
    }

    static async savePgpKeyBackup(
        userId: string,
        payload: {
            encryptedPrivateKey: string;
            salt: string;
            iv: string;
            version?: number;
            pgpPublicKey?: string;
        }
    ) {
        const { encryptedPrivateKey, salt, iv, version, pgpPublicKey } = payload;

        if (
            !encryptedPrivateKey ||
            typeof encryptedPrivateKey !== 'string' ||
            encryptedPrivateKey.length > 32768 ||
            !salt ||
            typeof salt !== 'string' ||
            salt.length > 256 ||
            !iv ||
            typeof iv !== 'string' ||
            iv.length > 256
        ) {
            throw Object.assign(
                new Error('Dữ liệu sao lưu khóa mã hóa không hợp lệ.'),
                { statusCode: 400 }
            );
        }

        const now = new Date();
        const updateDoc: Record<string, unknown> = {
            pgpKeyBackup: {
                encryptedPrivateKey,
                salt,
                iv,
                version: typeof version === 'number' ? version : 1,
                updatedAt: now,
            },
        };

        if (pgpPublicKey && typeof pgpPublicKey === 'string') {
            updateDoc.pgpPublicKey = pgpPublicKey;
        }

        await UserModel.findByIdAndUpdate(userId, { $set: updateDoc });

        return {
            hasBackup: true,
            updatedAt: now,
        };
    }

    static async deletePgpKeyBackup(userId: string) {
        await UserModel.findByIdAndUpdate(userId, {
            $unset: { pgpKeyBackup: 1 },
        });
    }
}

export default UserService;
