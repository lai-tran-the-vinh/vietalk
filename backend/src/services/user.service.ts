import { Types } from 'mongoose';
import FriendRequestModel from '../models/friend-request.model';
import FriendModel from '../models/friend.model';
import UserModel from '../models/user.model';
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
}

export default UserService;
