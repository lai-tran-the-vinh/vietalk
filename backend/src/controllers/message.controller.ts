import { Request, Response } from 'express';
import MessageModel from '../models/message.model';
import ConversationModel from '../models/conversation.model';
import updateConversationAfterSendMessage from '../helpers/message.hepler';

class MessageController {
    // [POST] /api/messages/direct
    static sendDirectMessage = async (request: Request, response: Response) => {
        try {
            const { recipientId, content, conversationId } = request.body;
            const senderId = request.user?._id;

            let conversation;

            if (!content) {
                return response.status(400).json({
                    message: 'Nội dung tin nhắn không được để trống.',
                });
            }

            if (conversationId) {
                conversation = await ConversationModel.findById(conversationId);
            }

            if (!conversation) {
                conversation = await ConversationModel.create({
                    type: 'direct',
                    participants: [
                        { userId: senderId, joinedAt: new Date() },
                        { userId: recipientId, joinedAt: new Date() },
                    ],
                    lastMessageAt: new Date(),
                    unreadCount: new Map(),
                });
                await conversation.save();
            }

            const message = await MessageModel.create({
                conversationId: conversation._id,
                senderId,
                content,
            });

            updateConversationAfterSendMessage(
                conversation,
                message,
                senderId?.toString()
            );

            await conversation.save();

            return response.status(201).json({ message });
        } catch (error) {
            console.error('Lỗi xảy ra khi gửi tin nhắn trực tiếp:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    static sendGroupMessage = async (request: Request, response: Response) => {
        try {
            const { conversationId, content } = request.body;
            const conversation = (request as any).conversation;
            const senderId = request.user?._id;

            if (!content) {
                return response.status(400).json({
                    message: 'Nội dung tin nhắn không được để trống.',
                });
            }

            const message = await MessageModel.create({
                conversationId: conversation._id,
                senderId,
                content,
            });

            updateConversationAfterSendMessage(
                conversation,
                message,
                senderId?.toString()
            );

            await conversation.save();

            return response.status(201).json({ message });
        } catch (error) {
            console.error('Lỗi khi lấy thông tin người dùng:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };
}

export default MessageController;
