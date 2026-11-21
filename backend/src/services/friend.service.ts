import { Types } from 'mongoose';
import UserModel from '../models/user.model';
import FriendModel from '../models/friend.model';
import FriendRequestModel from '../models/friend-request.model';
import ConversationService from './conversation.service';

class FriendService {
    static sendFriendRequest = async (
        from: Types.ObjectId | string | undefined,
        to: string,
        message?: string
    ) => {
        if (!message || message.trim() === '') {
            throw Object.assign(
                new Error('Vui lòng nhập lời nhắn kết bạn.'),
                { statusCode: 400 }
            );
        }

        if (from?.toString() === to) {
            throw Object.assign(
                new Error('Bạn không thể gửi lời mời kết bạn cho chính mình.'),
                { statusCode: 400 }
            );
        }

        const userExist = await UserModel.exists({ _id: to });
        if (!userExist) {
            throw Object.assign(new Error('Người dùng không tồn tại.'), {
                statusCode: 404,
            });
        }

        let userA = from?.toString();
        let userB = to.toString();
        if (userA && userA > userB) {
            [userA, userB] = [userB, userA];
        }

        const [alreadyFriend, existingRequest] = await Promise.all([
            FriendModel.findOne({ userA, userB }),
            FriendRequestModel.findOne({
                $or: [
                    { from, to },
                    { from: to, to: from },
                ],
            }),
        ]);

        if (alreadyFriend) {
            throw Object.assign(
                new Error('Bạn đã là bạn bè với người dùng này.'),
                { statusCode: 400 }
            );
        }

        if (existingRequest) {
            throw Object.assign(
                new Error(
                    'Đã có lời mời kết bạn đang chờ xử lý giữa hai người dùng.'
                ),
                { statusCode: 400 }
            );
        }

        const friendRequest = await FriendRequestModel.create({
            from,
            to,
            message,
        });

        return friendRequest;
    };

    static acceptFriendRequest = async (
        requestId: string,
        userId: Types.ObjectId | string | undefined
    ) => {
        const requestData = await FriendRequestModel.findById(requestId);

        if (!requestData) {
            throw Object.assign(new Error('Yêu cầu kết bạn không tồn tại.'), {
                statusCode: 404,
            });
        }

        if (requestData.to.toString() !== userId?.toString()) {
            throw Object.assign(
                new Error('Bạn không có quyền chấp nhận yêu cầu này.'),
                { statusCode: 403 }
            );
        }

        const [friend] = await Promise.all([
            FriendModel.create({
                userA: requestData.from,
                userB: requestData.to,
            }),
            FriendRequestModel.findByIdAndDelete(requestId),
        ]);

        const conversation =
            await ConversationService.findOrCreateDirectConversation(
                requestData.from,
                requestData.to
            );

        await conversation.populate([
            {
                path: 'participants.userId',
                select: 'displayName avatarUrl lastOnlineAt',
            },
        ]);

        const fromUser = await UserModel.findById(requestData.from)
            .select('_id displayName avatarUrl')
            .lean();

        if (!fromUser) {
            throw Object.assign(new Error('Người dùng không tồn tại.'), {
                statusCode: 404,
            });
        }

        return {
            friend,
            conversation,
            fromUser,
            fromId: requestData.from,
            toId: requestData.to,
        };
    };

    static declineFriendRequest = async (
        requestId: string,
        userId: Types.ObjectId | string | undefined
    ) => {
        const requestData = await FriendRequestModel.findById(requestId);

        if (!requestData) {
            throw Object.assign(new Error('Yêu cầu kết bạn không tồn tại.'), {
                statusCode: 404,
            });
        }

        if (requestData.to.toString() !== userId?.toString()) {
            throw Object.assign(
                new Error('Bạn không có quyền từ chối yêu cầu này.'),
                { statusCode: 403 }
            );
        }

        await FriendRequestModel.findByIdAndDelete(requestId);
        return { fromId: requestData.from, toId: requestData.to };
    };

    static cancelFriendRequest = async (
        requestId: string,
        userId: Types.ObjectId | string | undefined
    ) => {
        const requestData = await FriendRequestModel.findById(requestId);

        if (!requestData) {
            throw Object.assign(new Error('Yêu cầu kết bạn không tồn tại.'), {
                statusCode: 404,
            });
        }

        if (requestData.from.toString() !== userId?.toString()) {
            throw Object.assign(
                new Error('Bạn không có quyền hủy yêu cầu này.'),
                { statusCode: 403 }
            );
        }

        await FriendRequestModel.findByIdAndDelete(requestId);
        return { fromId: requestData.from, toId: requestData.to };
    };

    static removeFriend = async (
        currentUserId: Types.ObjectId | string | undefined,
        targetUserId: string
    ) => {
        let userA = currentUserId?.toString();
        let userB = targetUserId.toString();

        if (userA && userA > userB) {
            [userA, userB] = [userB, userA];
        }

        const friend = await FriendModel.findOne({ userA, userB });

        if (!friend) {
            throw Object.assign(new Error('Hai người chưa là bạn bè.'), {
                statusCode: 404,
            });
        }

        await FriendModel.deleteOne({ _id: friend._id });
    };

    static getAllFriends = async (
        userId: Types.ObjectId | string | undefined
    ) => {
        const friendShips = await FriendModel.find({
            $or: [{ userA: userId }, { userB: userId }],
        })
            .populate('userA userB', '_id displayName avatarUrl username')
            .lean();

        return friendShips.map((friendShip) => {
            return (friendShip.userA as any)._id.toString() ===
                userId?.toString()
                ? friendShip.userB
                : friendShip.userA;
        });
    };

    static getAllFriendRequests = async (
        userId: Types.ObjectId | string | undefined
    ) => {
        const populateFields = '_id username displayName avatarUrl';
        const [sent, received] = await Promise.all([
            FriendRequestModel.find({ from: userId })
                .populate('from', populateFields)
                .populate('to', populateFields)
                .lean(),
            FriendRequestModel.find({ to: userId })
                .populate('from', populateFields)
                .populate('to', populateFields)
                .lean(),
        ]);

        return { sent, received };
    };
}

export default FriendService;
