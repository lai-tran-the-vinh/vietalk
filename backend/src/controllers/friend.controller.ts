import { Request, Response } from 'express';
import FriendService from '../services/friend.service';
import { getIO, isUserOnline } from '../sockets/index.socket';
import { sendPushToUser } from '../helpers/push.helper';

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

            const senderName =
                request.user?.displayName ||
                request.user?.username ||
                'Ai đó';
            const senderAvatar = request.user?.avatarUrl;

            try {
                const io = getIO();
                if (io) {
                    io.to(`user_${to}`).emit('friend_request_received', {
                        ...friendRequest,
                        senderName,
                        senderAvatar,
                    });
                }
            } catch (socketErr) {
                console.error(
                    'Lỗi bắn socket friend_request_received:',
                    socketErr
                );
            }

            if (!isUserOnline(to)) {
                void sendPushToUser(to, {
                    title: 'Lời mời kết bạn mới',
                    body: `${senderName} đã gửi lời mời kết bạn cho bạn`,
                    icon: senderAvatar || '/logo-1-1.svg',
                    tag: `friend_req_${friendRequest._id}`,
                    url: '/friends',
                    type: 'friend_request',
                    senderId: from,
                });
            }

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

            const { fromUser, conversation, fromId, toId } =
                await FriendService.acceptFriendRequest(requestId, userId);

            const formattedConversation = conversation;

            const accepterName =
                request.user?.displayName ||
                request.user?.username ||
                'Bạn bè mới';
            const accepterAvatar = request.user?.avatarUrl;

            // Bắn socket thông báo cuộc hội thoại mới cho cả 2 người dùng
            try {
                const io = getIO();
                if (io) {
                    io.to(`user_${fromId}`).emit(
                        'new_conversation',
                        formattedConversation
                    );
                    io.to(`user_${toId}`).emit(
                        'new_conversation',
                        formattedConversation
                    );
                    io.to(`user_${fromId}`).emit('friend_request_updated');
                    io.to(`user_${toId}`).emit('friend_request_updated');
                    io.to(`user_${fromId}`).emit('friend_request_accepted', {
                        accepter: {
                            _id: toId,
                            displayName: accepterName,
                            avatarUrl: accepterAvatar,
                        },
                        conversationId: formattedConversation._id,
                    });
                }
            } catch (socketErr) {
                console.error('Lỗi bắn socket new_conversation:', socketErr);
            }

            if (!isUserOnline(fromId)) {
                void sendPushToUser(fromId, {
                    title: 'Lời mời kết bạn được chấp nhận',
                    body: `${accepterName} đã chấp nhận lời mời kết bạn của bạn`,
                    icon: accepterAvatar || '/logo-1-1.svg',
                    tag: `friend_accept_${toId}`,
                    url: `/chat?conversationId=${formattedConversation._id}`,
                    type: 'friend_accepted',
                    conversationId: formattedConversation._id,
                    senderId: toId,
                });
            }

            return response.status(200).json({
                message: 'Đã chấp nhận lời mời kết bạn.',
                newFriend: {
                    _id: fromUser._id,
                    displayName: fromUser.displayName,
                    avatarUrl: fromUser.avatarUrl,
                },
                conversation: formattedConversation,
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

            const { fromId, toId } = await FriendService.declineFriendRequest(
                requestId,
                userId
            );

            try {
                const io = getIO();
                if (io) {
                    io.to(`user_${fromId}`).emit('friend_request_updated');
                    io.to(`user_${toId}`).emit('friend_request_updated');
                }
            } catch (socketErr) {
                console.error('Lỗi bắn socket friend_request_updated:', socketErr);
            }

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

            const { fromId, toId } = await FriendService.cancelFriendRequest(
                requestId,
                userId
            );

            try {
                const io = getIO();
                if (io) {
                    io.to(`user_${fromId}`).emit('friend_request_updated');
                    io.to(`user_${toId}`).emit('friend_request_updated');
                }
            } catch (socketErr) {
                console.error('Lỗi bắn socket friend_request_updated:', socketErr);
            }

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

            try {
                const io = getIO();
                if (io) {
                    io.to(`user_${targetUserId}`).emit(
                        'friend_request_updated',
                        { userId: currentUserId }
                    );
                }
            } catch (socketErr) {
                console.error('Lỗi bắn socket khi xóa bạn:', socketErr);
            }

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
