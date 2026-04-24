import { Request, Response } from 'express';
import UserModel from '../models/user.model';
import FriendModel from '../models/friend.model';
import UserInterface from '../interfaces/user.interface';
import FriendRequestModel from '../models/friend-request.model';
import FriendRequestInterface from '../interfaces/friend-request.interface';
import ConversationModel from '../models/conversation.model';

class FriendController {
    // [POST] /api/friend/request
    static sendFriendRequest = async (request: Request, response: Response) => {
        try {
            const { to, message } = request.body;
            const from = request.user?._id;

            if (from === to) {
                return response.status(400).json({
                    message:
                        'Bạn không thể gửi lời mời kết bạn cho chính mình.',
                });
            }

            const userExist = await UserModel.exists({ _id: to });

            if (!userExist) {
                return response
                    .status(404)
                    .json({ message: 'Người dùng không tồn tại.' });
            }

            let userA = from?.toString();
            let userB = to.toString();

            if (userA) {
                if (userA > userB) {
                    [userA, userB] = [userB, userA];
                }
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
                return response
                    .status(400)
                    .json({ message: 'Bạn đã là bạn bè với người dùng này.' });
            }

            if (existingRequest) {
                return response.status(400).json({
                    message:
                        'Đã có lời mời kết bạn đang chờ xử lý giữa hai người dùng.',
                });
            }

            const friendRequest: FriendRequestInterface =
                await FriendRequestModel.create({
                    from,
                    to,
                    message,
                });

            return response
                .status(201)
                .json({ message: 'Đã gửi lời mời kết bạn.', friendRequest });
        } catch (error) {
            console.error('Lỗi khi gửi yêu cầu kết bạn:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    // [POST] /api/friend/request/:requestId/accept
    static acceptFriendRequest = async (
        request: Request,
        response: Response
    ) => {
        try {
            const { requestId } = request.params;
            const userId = request.user?._id;
            const requestData = await FriendRequestModel.findById(requestId);

            if (!requestData) {
                return response
                    .status(404)
                    .json({ message: 'Yêu cầu kết bạn không tồn tại.' });
            }

            if (requestData.to.toString() !== userId?.toString()) {
                return response.status(403).json({
                    message: 'Bạn không có quyền chấp nhận yêu cầu này.',
                });
            }

            const [friend] = await Promise.all([
                FriendModel.create({
                    userA: requestData.from,
                    userB: requestData.to,
                }),
                FriendRequestModel.findByIdAndDelete(requestId),
            ]);

            // Tìm hoặc tạo cuộc hội thoại direct giữa 2 người
            let conversation = await ConversationModel.findOne({
                type: 'direct',
                participants: {
                    $all: [
                        { $elemMatch: { userId: requestData.from } },
                        { $elemMatch: { userId: requestData.to } },
                    ],
                },
            });

            if (!conversation) {
                conversation = await ConversationModel.create({
                    type: 'direct',
                    participants: [
                        { userId: requestData.from, joinedAt: new Date() },
                        { userId: requestData.to, joinedAt: new Date() },
                    ],
                    lastMessageAt: new Date(),
                    unreadCount: new Map(),
                });
            }

            await conversation.populate([
                {
                    path: 'participants.userId',
                    select: 'displayName avatarUrl',
                },
            ]);

            const fromUser = (await UserModel.findById(requestData.from)
                .select('_id displayName avatarUrl')
                .lean()) as Partial<UserInterface> | null;

            if (!fromUser) {
                return response
                    .status(404)
                    .json({ message: 'Người dùng không tồn tại.' });
            }

            return response.status(200).json({
                message: 'Đã chấp nhận lời mời kết bạn.',
                newFriend: {
                    _id: fromUser._id,
                    displayName: fromUser.displayName,
                    avatarUrl: fromUser.avatarUrl,
                },
            });
        } catch (error) {
            console.error('Lỗi khi chấp nhận lời mời kết bạn:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };


    // [POST] /api/friend/request/:requestId/decline
    static declineFriendRequest = async (
        request: Request,
        response: Response
    ) => {
        try {
            const { requestId } = request.params;
            const userId = request.user?._id;
            const requestData = await FriendRequestModel.findById(requestId);

            if (!requestData) {
                return response
                    .status(404)
                    .json({ message: 'Yêu cầu kết bạn không tồn tại.' });
            }

            if (requestData.to.toString() !== userId?.toString()) {
                return response.status(403).json({
                    message: 'Bạn không có quyền từ chối yêu cầu này.',
                });
            }

            await FriendRequestModel.findByIdAndDelete(requestId);

            return response.status(204);
        } catch (error) {
            console.error('Lỗi khi từ chối lời mời kết bạn:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    // [DELETE] /api/friend/request/:requestId
    static cancelFriendRequest = async (
        request: Request,
        response: Response
    ) => {
        try {
            const { requestId } = request.params;
            const userId = request.user?._id;

            const requestData = await FriendRequestModel.findById(requestId);

            if (!requestData) {
                return response.status(404).json({
                    message: 'Yêu cầu kết bạn không tồn tại.',
                });
            }

            // chỉ người gửi mới được hủy
            if (requestData.from.toString() !== userId?.toString()) {
                return response.status(403).json({
                    message: 'Bạn không có quyền hủy yêu cầu này.',
                });
            }

            await FriendRequestModel.findByIdAndDelete(requestId);

            return response.status(200).json({
                message: 'Đã hủy lời mời kết bạn.',
            });
        } catch (error) {
            console.error('Lỗi khi hủy lời mời kết bạn:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    // [DELETE] /api/friend/:userId
    static removeFriend = async (request: Request, response: Response) => {
        try {
            const { userId: targetUserId } = request.params;
            const currentUserId = request.user?._id;

            let userA = currentUserId?.toString();
            let userB = targetUserId.toString();

            if (userA && userA > userB) {
                [userA, userB] = [userB, userA];
            }

            const friend = await FriendModel.findOne({ userA, userB });

            if (!friend) {
                return response.status(404).json({
                    message: 'Hai người chưa là bạn bè.',
                });
            }

            await FriendModel.deleteOne({ _id: friend._id });

            return response.status(200).json({
                message: 'Đã hủy kết bạn.',
            });
        } catch (error) {
            console.error('Lỗi khi hủy kết bạn:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    // [GET] /api/friend
    static getAllFriends = async (request: Request, response: Response) => {
        try {
            const userId = request.user?._id;

            const friendShips = await FriendModel.find({
                $or: [{ userA: userId }, { userB: userId }],
            })
                .populate('userA userB', '_id displayName avatarUrl username')
                .lean();

            if (friendShips.length === 0) {
                return response.status(200).json({ friends: [] });
            }

            const friends = friendShips.map((friendShip) => {
                const friend =
                    friendShip.userA._id.toString() === userId?.toString()
                        ? friendShip.userB
                        : friendShip.userA;
                return friend;
            });

            return response.status(200).json({ friends });
        } catch (error) {
            console.error('Lỗi khi lấy danh sách bạn bè:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    // [GET] /api/friend/requests
    static getAllFriendRequests = async (
        request: Request,
        response: Response
    ) => {
        try {
            const userId = request.user?._id;
            const populateFields = '_id username displayName avatarUrl';
            const [sent, received] = await Promise.all([
                FriendRequestModel.find({ from: userId })
                    .populate('to', populateFields)
                    .lean(),
                FriendRequestModel.find({ to: userId })
                    .populate('from', populateFields)
                    .lean(),
            ]);

            return response.status(200).json({
                sent,
                received,
            });
        } catch (error) {
            console.error('Lỗi khi lấy danh sách yêu cầu kết bạn:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };
}

export default FriendController;
