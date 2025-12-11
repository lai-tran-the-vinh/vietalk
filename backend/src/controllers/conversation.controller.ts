import { Request, Response } from 'express';
import MessageModel from '../models/message.model';
import ConversationModel from '../models/conversation.model';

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

            let conversation;

            if (type === 'direct') {
                const participantId = memberIds[0];
                conversation = await ConversationModel.findOne({
                    type: 'direct',
                    participants: {
                        $all: [
                            { $elemMatch: { userId: userId } },
                            { $elemMatch: { userId: participantId } },
                        ],
                    },
                });

                if (!conversation) {
                    conversation = await ConversationModel.create({
                        type: 'direct',
                        participants: [
                            { userId: userId, joinedAt: new Date() },
                            { userId: participantId, joinedAt: new Date() },
                        ],
                        lastMessageAt: new Date(),
                        unreadCount: new Map(),
                    });
                    await conversation.save();
                }
            }

            if (type === 'group') {
                conversation = await ConversationModel.create({
                    type: 'group',
                    participants: [
                        { userId: userId, joinedAt: new Date() },
                        ...memberIds.map((id: string) => ({
                            userId: id,
                            joinedAt: new Date(),
                        })),
                    ],
                    group: { name, createdBy: userId },
                    lastMessageAt: new Date(),
                    unreadCount: new Map(),
                });
                await conversation.save();
            }

            if (!conversation) {
                return response
                    .status(400)
                    .json({ message: 'Conversation type không hợp lệ.' });
            }

            await conversation.populate([
                {
                    path: 'participants.userId',
                    select: 'displayName avatarUrl',
                },
                { path: 'seenBy', select: 'displayName avatarUrl' },
                { path: 'lastMessage.senderId', select: 'displayName avatarUrl' }
            ]);

            return response.status(201).json({ conversation });
        } catch (error) {
            console.error('Lỗi khi tạo cuộc hội thoại:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    static getAllConversations = async (
        request: Request,
        response: Response
    ) => {
        try {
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
        } catch (error) {
            console.error('Lỗi khi lấy thông tin cuộc hội thoại:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };
}

export default ConversationController;
