import { Request, Response } from 'express';
import FriendService from '../services/friend.service';

class FriendController {
    // [POST] /api/friend/request
    static sendFriendRequest = async (request: Request, response: Response) => {
        try {
            const { to, message } = request.body;
            const from = request.user?._id;

            const friendRequest = await FriendService.sendFriendRequest(
                from,
                to,
                message
            );

            return response
                .status(201)
                .json({ message: 'Đã gửi lời mời kết bạn.', friendRequest });
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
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

            const { fromUser } = await FriendService.acceptFriendRequest(
                requestId,
                userId
            );

            const user = fromUser as any;

            return response.status(200).json({
                message: 'Đã chấp nhận lời mời kết bạn.',
                newFriend: {
                    _id: user._id,
                    displayName: user.displayName,
                    avatarUrl: user.avatarUrl,
                },
            });
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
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

            await FriendService.declineFriendRequest(requestId, userId);

            return response.sendStatus(204);
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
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

            await FriendService.cancelFriendRequest(requestId, userId);

            return response
                .status(200)
                .json({ message: 'Đã hủy lời mời kết bạn.' });
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('Lỗi khi hủy lời mời kết bạn:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    // [DELETE] /api/friend/:userId
    static removeFriend = async (request: Request, response: Response) => {
        try {
            const { userId: targetUserId } = request.params;
            const currentUserId = request.user?._id;

            await FriendService.removeFriend(currentUserId, targetUserId);

            return response.status(200).json({ message: 'Đã hủy kết bạn.' });
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('Lỗi khi hủy kết bạn:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    // [GET] /api/friend
    static getAllFriends = async (request: Request, response: Response) => {
        try {
            const userId = request.user?._id;
            const friends = await FriendService.getAllFriends(userId);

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
            const { sent, received } =
                await FriendService.getAllFriendRequests(userId);

            return response.status(200).json({ sent, received });
        } catch (error) {
            console.error('Lỗi khi lấy danh sách yêu cầu kết bạn:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };
}

export default FriendController;
