import { Request, Response } from 'express';
import ConversationService from '../services/conversation.service';
import { getIO } from '../sockets/index.socket';

class ConversationController {
    static createConversation = async (
        request: Request,
        response: Response
    ) => {
        try {
            const { type, name, memberIds } = request.body;
            const userId = request.user?._id;

            if (
                !type ||
                (type === 'group' && !name) ||
                !memberIds ||
                !Array.isArray(memberIds) ||
                memberIds.length === 0
            ) {
                return response.status(400).json({
                    message: 'Tên nhóm và danh sách thành viên là bắt buộc.',
                });
            }

            const conversation = await ConversationService.createConversation(
                userId,
                type,
                name,
                memberIds
            );

            return response.status(201).json({ conversation });
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('Lỗi khi tạo cuộc hội thoại:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    static getAllConversations = async (
        request: Request,
        response: Response
    ) => {
        try {
            const userId = request.user?._id;
            const conversations =
                await ConversationService.getAllConversations(userId);

            return response.status(200).json({ conversations });
        } catch (error) {
            console.error('Lỗi khi lấy thông tin cuộc hội thoại:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    static getConversationMessages = async (
        request: Request,
        response: Response
    ) => {
        try {
            const { conversationId } = request.params;
            const { limit = 50, cursor } = request.query;

            const { messages, nextCursor } =
                await ConversationService.getConversationMessages(
                    conversationId,
                    Number(limit),
                    cursor as string | undefined,
                    request.user?._id?.toString()
                );

            return response.status(200).json({ messages, nextCursor });
        } catch (error) {
            console.error('Lỗi khi lấy thông tin cuộc hội thoại:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    static deleteConversation = async (
        request: Request,
        response: Response
    ) => {
        try {
            const { conversationId } = request.params;
            const userId = request.user?._id;

            if (!userId) {
                return response.status(401).json({ message: 'Chưa đăng nhập.' });
            }

            const result = await ConversationService.deleteConversation(
                conversationId,
                userId.toString()
            );

            return response.status(200).json(result);
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('Lỗi khi xóa cuộc hội thoại:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    static setConversationMuted = async (
        request: Request,
        response: Response
    ) => {
        try {
            const { conversationId } = request.params;
            const userId = request.user?._id;
            const muted = Boolean(request.body?.muted);

            if (!userId) {
                return response.status(401).json({ message: 'Chưa đăng nhập.' });
            }

            const result = await ConversationService.setConversationMuted(
                conversationId,
                userId.toString(),
                muted
            );

            // Đồng bộ trạng thái tắt/bật thông báo sang các tab khác của cùng người dùng
            try {
                const io = getIO();
                if (io) {
                    io.to(`user_${userId}`).emit(
                        'conversation_updated',
                        result.conversation
                    );
                }
            } catch {
                // Không làm gián đoạn phản hồi HTTP
            }

            return response.status(200).json({
                message: muted
                    ? 'Đã tắt thông báo cho cuộc trò chuyện này.'
                    : 'Đã bật lại thông báo cho cuộc trò chuyện này.',
                ...result,
            });
        } catch (error: any) {
            if (error?.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('Lỗi khi cập nhật tắt thông báo hội thoại:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };
}

export default ConversationController;
