import bcrypt from 'bcrypt';
import prisma, { isValidUuid } from '../helpers/prisma.helper';
import {
    serializePublicUser,
    USER_PUBLIC_SELECT,
} from '../helpers/serializer.helper';
import { deleteStoredMedia } from '../helpers/r2.helper';

export enum FriendRequestStatus {
    NONE = 'none',
    FRIEND = 'friend',
    SENT = 'sent',
    RECEIVED = 'received',
}

class UserService {
    static async getUserProfile(targetUserId: string, viewerId: string) {
        if (!isValidUuid(targetUserId)) return null;

        const target = await prisma.user.findUnique({
            where: { id: targetUserId },
            select: {
                id: true,
                username: true,
                displayName: true,
                email: true,
                avatarUrl: true,
                coverUrl: true,
                bio: true,
                phone: true,
                createdAt: true,
                lastOnlineAt: true,
            },
        });

        if (!target) return null;

        const isSelf = target.id === viewerId;
        let friendStatus: 'self' | 'friend' | 'sent' | 'received' | 'none' =
            isSelf ? 'self' : 'none';
        let friendRequestId: string | undefined;

        if (!isSelf && isValidUuid(viewerId)) {
            const [userAId, userBId] =
                target.id < viewerId
                    ? [target.id, viewerId]
                    : [viewerId, target.id];

            const [friendship, request] = await Promise.all([
                prisma.friend.findUnique({
                    where: { userAId_userBId: { userAId, userBId } },
                    select: { id: true },
                }),
                prisma.friendRequest.findFirst({
                    where: {
                        OR: [
                            { fromId: viewerId, toId: target.id },
                            { fromId: target.id, toId: viewerId },
                        ],
                    },
                    select: { id: true, fromId: true },
                }),
            ]);

            if (friendship) {
                friendStatus = 'friend';
            } else if (request) {
                friendStatus =
                    request.fromId === viewerId ? 'sent' : 'received';
                friendRequestId = request.id;
            }
        }

        const postVisibilityWhere = isSelf
            ? { authorId: target.id }
            : friendStatus === 'friend'
              ? {
                    authorId: target.id,
                    privacy: { in: ['public' as const, 'friends' as const] },
                }
              : {
                    authorId: target.id,
                    privacy: 'public' as const,
                };

        const [friendCount, postCount] = await Promise.all([
            prisma.friend.count({
                where: {
                    OR: [{ userAId: target.id }, { userBId: target.id }],
                },
            }),
            prisma.post.count({ where: postVisibilityWhere }),
        ]);

        return {
            _id: target.id,
            username: target.username,
            displayName: target.displayName,
            avatarUrl: target.avatarUrl ?? undefined,
            coverUrl: target.coverUrl ?? undefined,
            bio: target.bio ?? '',
            email: isSelf ? target.email : undefined,
            phone:
                isSelf || friendStatus === 'friend'
                    ? (target.phone ?? undefined)
                    : undefined,
            createdAt: target.createdAt,
            lastOnlineAt: target.lastOnlineAt,
            isSelf,
            friendStatus,
            friendRequestId,
            friendCount,
            postCount,
        };
    }

    static async searchUsers(keyword: string, currentUserId: string) {
        const trimmed = keyword.trim();
        if (!trimmed) return [];

        // 1. Tìm user bằng ILIKE (case-insensitive) của PostgreSQL
        const users = await prisma.user.findMany({
            where: {
                id: { not: currentUserId },
                OR: [
                    { username: { contains: trimmed, mode: 'insensitive' } },
                    { displayName: { contains: trimmed, mode: 'insensitive' } },
                ],
            },
            select: {
                id: true,
                username: true,
                displayName: true,
                avatarUrl: true,
            },
            take: 10,
        });

        if (!users.length) return [];

        const userIds = users.map((u) => u.id);

        // 2. Truy vấn song song quan hệ bạn bè và lời mời kết bạn
        const [friends, requests] = await Promise.all([
            prisma.friend.findMany({
                where: {
                    OR: [
                        { userAId: currentUserId, userBId: { in: userIds } },
                        { userBId: currentUserId, userAId: { in: userIds } },
                    ],
                },
                select: { userAId: true, userBId: true },
            }),
            prisma.friendRequest.findMany({
                where: {
                    OR: [
                        { fromId: currentUserId, toId: { in: userIds } },
                        { toId: currentUserId, fromId: { in: userIds } },
                    ],
                },
                select: { id: true, fromId: true, toId: true },
            }),
        ]);

        const friendSet = new Set(
            friends.map((f) =>
                f.userAId === currentUserId ? f.userBId : f.userAId
            )
        );

        const sentSet = new Set(
            requests
                .filter((r) => r.fromId === currentUserId)
                .map((r) => r.toId)
        );

        const receivedSet = new Set(
            requests
                .filter((r) => r.toId === currentUserId)
                .map((r) => r.fromId)
        );

        return users.map((user) => {
            let status: FriendRequestStatus = FriendRequestStatus.NONE;
            if (friendSet.has(user.id)) {
                status = FriendRequestStatus.FRIEND;
            } else if (sentSet.has(user.id)) {
                status = FriendRequestStatus.SENT;
            } else if (receivedSet.has(user.id)) {
                status = FriendRequestStatus.RECEIVED;
            }

            const request = requests.find(
                (r) =>
                    (r.fromId === currentUserId && r.toId === user.id) ||
                    (r.toId === currentUserId && r.fromId === user.id)
            );

            return {
                _id: user.id,
                username: user.username,
                displayName: user.displayName,
                avatarUrl: user.avatarUrl ?? undefined,
                status,
                requestId: request?.id,
            };
        });
    }

    static async savePgpKey(userId: string, pgpPublicKey: string) {
        await prisma.user.update({
            where: { id: userId },
            data: { pgpPublicKey },
        });
    }

    static async getPgpKey(userId: string) {
        if (!isValidUuid(userId)) return null;
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { pgpPublicKey: true },
        });
        return user;
    }

    static async updateAvatar(
        userId: string,
        avatarUrl: string,
        avatarId?: string
    ) {
        const existing = await prisma.user.findUnique({
            where: { id: userId },
            select: { avatarId: true, avatarUrl: true },
        });
        if (!existing) return null;

        const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: {
                avatarUrl,
                ...(avatarId ? { avatarId } : {}),
            },
            select: USER_PUBLIC_SELECT,
        });

        if (
            existing.avatarId &&
            avatarId &&
            existing.avatarId !== avatarId
        ) {
            deleteStoredMedia(existing.avatarId, {
                mediaUrl: existing.avatarUrl,
                resourceType: 'image',
            }).catch(() => {});
        }

        return serializePublicUser(updatedUser);
    }

    static async updateCover(
        userId: string,
        coverUrl: string,
        coverId?: string
    ) {
        const existing = await prisma.user.findUnique({
            where: { id: userId },
            select: { coverId: true, coverUrl: true },
        });
        if (!existing) return null;

        const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: {
                coverUrl,
                ...(coverId ? { coverId } : {}),
            },
            select: USER_PUBLIC_SELECT,
        });

        if (existing.coverId && coverId && existing.coverId !== coverId) {
            deleteStoredMedia(existing.coverId, {
                mediaUrl: existing.coverUrl,
                resourceType: 'image',
            }).catch(() => {});
        }

        return serializePublicUser(updatedUser);
    }

    static async deleteAvatar(userId: string) {
        const existing = await prisma.user.findUnique({
            where: { id: userId },
            select: { avatarId: true, avatarUrl: true },
        });
        if (!existing) return null;

        const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: {
                avatarUrl: null,
                avatarId: null,
            },
            select: USER_PUBLIC_SELECT,
        });

        if (existing.avatarId) {
            deleteStoredMedia(existing.avatarId, {
                mediaUrl: existing.avatarUrl,
                resourceType: 'image',
            }).catch(() => {});
        }

        return serializePublicUser(updatedUser);
    }

    static async deleteCover(userId: string) {
        const existing = await prisma.user.findUnique({
            where: { id: userId },
            select: { coverId: true, coverUrl: true },
        });
        if (!existing) return null;

        const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: {
                coverUrl: null,
                coverId: null,
            },
            select: USER_PUBLIC_SELECT,
        });

        if (existing.coverId) {
            deleteStoredMedia(existing.coverId, {
                mediaUrl: existing.coverUrl,
                resourceType: 'image',
            }).catch(() => {});
        }

        return serializePublicUser(updatedUser);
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

        const existing = await prisma.user.findUnique({
            where: { id: userId },
            select: { id: true },
        });
        if (!existing) return null;

        const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: {
                displayName,
                bio,
                phone: phone || null,
            },
            select: USER_PUBLIC_SELECT,
        });

        return serializePublicUser(updatedUser);
    }

    static async changePassword(
        userId: string,
        currentPassword: string,
        newPassword: string,
        currentRefreshToken?: string
    ) {
        if (!currentPassword || !newPassword) {
            throw Object.assign(
                new Error(
                    'Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới.'
                ),
                { statusCode: 400 }
            );
        }

        if (newPassword.length < 6 || newPassword.length > 128) {
            throw Object.assign(
                new Error('Mật khẩu mới phải từ 6 đến 128 ký tự.'),
                { statusCode: 400 }
            );
        }

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, hashedPassword: true },
        });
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
                new Error(
                    'Mật khẩu mới không được trùng với mật khẩu hiện tại.'
                ),
                { statusCode: 400 }
            );
        }

        const newHashedPassword = await bcrypt.hash(newPassword, 10);

        // ACID Transaction: cập nhật mật khẩu + thu hồi mọi phiên trên thiết bị khác
        await prisma.$transaction([
            prisma.user.update({
                where: { id: user.id },
                data: { hashedPassword: newHashedPassword },
            }),
            prisma.session.deleteMany({
                where: {
                    userId: user.id,
                    ...(currentRefreshToken
                        ? { refreshToken: { not: currentRefreshToken } }
                        : {}),
                },
            }),
        ]);
    }

    static async getPgpKeyBackup(userId: string) {
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: {
                pgpPublicKey: true,
                pgpBackupEncryptedKey: true,
                pgpBackupSalt: true,
                pgpBackupIv: true,
                pgpBackupVersion: true,
                pgpBackupUpdatedAt: true,
            },
        });

        const hasBackup = !!(
            user?.pgpBackupEncryptedKey &&
            user?.pgpBackupSalt &&
            user?.pgpBackupIv
        );

        return {
            hasBackup,
            backup: hasBackup
                ? {
                      encryptedPrivateKey: user!.pgpBackupEncryptedKey!,
                      salt: user!.pgpBackupSalt!,
                      iv: user!.pgpBackupIv!,
                      version: user!.pgpBackupVersion ?? 1,
                      updatedAt: user!.pgpBackupUpdatedAt ?? null,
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
        await prisma.user.update({
            where: { id: userId },
            data: {
                pgpBackupEncryptedKey: encryptedPrivateKey,
                pgpBackupSalt: salt,
                pgpBackupIv: iv,
                pgpBackupVersion: typeof version === 'number' ? version : 1,
                pgpBackupUpdatedAt: now,
                ...(pgpPublicKey && typeof pgpPublicKey === 'string'
                    ? { pgpPublicKey }
                    : {}),
            },
        });

        return {
            hasBackup: true,
            updatedAt: now,
        };
    }

    static async deletePgpKeyBackup(userId: string) {
        await prisma.user.update({
            where: { id: userId },
            data: {
                pgpBackupEncryptedKey: null,
                pgpBackupSalt: null,
                pgpBackupIv: null,
                pgpBackupVersion: null,
                pgpBackupUpdatedAt: null,
            },
        });
    }
}

export default UserService;
