import MessageModel from '../models/message.model';
import ConversationModel from '../models/conversation.model';
import updateConversationAfterSendMessage from '../helpers/message.hepler';
import type { MessageType } from '../interfaces/message.interface';

export interface MediaPayload {
    type: MessageType;
    fileUrl?: string;
    fileName?: string;
    fileSize?: number;
    mimeType?: string;
    duration?: number;
}

class MessageService {
    static sendDirectMessage = async (
        senderId: string,
        recipientId: string,
        content: string,
        conversationId: string,
        media?: MediaPayload,
        type?: MessageType,
        isEncrypted?: boolean
    ) => {
        let conversation;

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

        const messageData: any = {
            conversationId: conversation._id,
            senderId,
            type: type ?? media?.type ?? 'text',
            content,
            status: 'sent',
            isEncrypted: !!isEncrypted,
        };

        if (media) {
            messageData.fileUrl = media.fileUrl;
            messageData.fileName = media.fileName;
            messageData.fileSize = media.fileSize;
            messageData.mimeType = media.mimeType;
            messageData.duration = media.duration;
        }

        const message = await MessageModel.create(messageData);

        updateConversationAfterSendMessage(
            conversation,
            message,
            senderId?.toString()
        );

        await conversation.save();

        return message;
    };

    static sendGroupMessage = async (
        conversation: any,
        senderId: string,
        content: string,
        media?: MediaPayload
    ) => {
        const messageData: any = {
            conversationId: conversation._id,
            senderId,
            type: media?.type ?? 'text',
            content,
            status: 'sent',
        };

        if (media) {
            messageData.fileUrl = media.fileUrl;
            messageData.fileName = media.fileName;
            messageData.fileSize = media.fileSize;
            messageData.mimeType = media.mimeType;
            messageData.duration = media.duration;
        }

        const message = await MessageModel.create(messageData);

        updateConversationAfterSendMessage(
            conversation,
            message,
            senderId?.toString()
        );

        await conversation.save();

        return message;
    };

    /**
     * Upload endpoint helper: tạo tin nhắn media từ REST API
     * (dùng khi upload qua HTTP thay vì socket)
     */
    static sendMediaMessage = async (
        senderId: string,
        conversationId: string,
        media: MediaPayload,
        content?: string
    ) => {
        const conversation = await ConversationModel.findById(conversationId);
        if (!conversation) {
            throw new Error('Conversation not found');
        }

        const message = await MessageModel.create({
            conversationId,
            senderId,
            type: media.type,
            content: content ?? '',
            fileUrl: media.fileUrl,
            fileName: media.fileName,
            fileSize: media.fileSize,
            mimeType: media.mimeType,
            duration: media.duration,
            status: 'sent',
        });

        updateConversationAfterSendMessage(conversation, message, senderId);

        await conversation.save();
        return message;
    };

    static searchMessages = async (userId: string, query: string) => {
        // Tìm các cuộc hội thoại mà user tham gia
        const conversations = await ConversationModel.find({
            'participants.userId': userId,
        }).select('_id');
        const conversationIds = conversations.map((c) => c._id);

        // Tìm tin nhắn trong các cuộc hội thoại đó có nội dung khớp query
        // Sử dụng regex case-insensitive
        const messages = await MessageModel.find({
            conversationId: { $in: conversationIds },
            content: { $regex: query, $options: 'i' },
        })
            .sort({ createdAt: -1 })
            .limit(50);

        return messages;
    };
}

export default MessageService;
