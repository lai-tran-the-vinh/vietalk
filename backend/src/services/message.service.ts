import mongoose from 'mongoose';
import MessageModel from '../models/message.model';
import ConversationModel from '../models/conversation.model';
import updateConversationAfterSendMessage from '../helpers/message.hepler';
import type {
    MessageReactionInterface,
    MessageType,
    ReplyToInterface,
} from '../interfaces/message.interface';

export interface MediaPayload {
    type: MessageType;
    fileUrl?: string;
    fileName?: string;
    fileSize?: number;
    mimeType?: string;
    duration?: number;
}

const ALLOWED_REACTIONS = new Set(['❤️', '👍', '😂', '😮', '😢', '😡']);

class MessageService {
    static sendDirectMessage = async (
        senderId: string,
        recipientId: string,
        content: string,
        conversationId: string,
        media?: MediaPayload,
        type?: MessageType,
        isEncrypted?: boolean,
        replyTo?: ReplyToInterface | null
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

        if (replyTo?.messageId && mongoose.isValidObjectId(replyTo.messageId)) {
            messageData.replyTo = {
                messageId: replyTo.messageId,
                senderId: replyTo.senderId,
                type: replyTo.type || 'text',
                content: replyTo.content ?? '',
                isEncrypted: !!replyTo.isEncrypted,
                fileUrl: replyTo.fileUrl,
                fileName: replyTo.fileName,
            };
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

    static toggleReaction = async (
        messageId: string,
        userId: string,
        emoji: string
    ) => {
        if (!mongoose.isValidObjectId(messageId)) return null;
        const cleanEmoji = emoji?.trim();
        if (!cleanEmoji || !ALLOWED_REACTIONS.has(cleanEmoji)) return null;

        const message = await MessageModel.findById(messageId);
        if (!message || message.isRecalled) return null;

        const isParticipant = await ConversationModel.exists({
            _id: message.conversationId,
            'participants.userId': userId,
        });
        if (!isParticipant) return null;

        const currentReactions: Array<{ userId: string; emoji: string }> = (
            message.reactions || []
        ).map((r: MessageReactionInterface) => ({
            userId: r.userId.toString(),
            emoji: r.emoji,
        }));

        const existingIndex = currentReactions.findIndex(
            (r) => r.userId === userId.toString()
        );

        if (existingIndex >= 0) {
            if (currentReactions[existingIndex].emoji === cleanEmoji) {
                // Bấm lại đúng cảm xúc đã thả -> gỡ bỏ
                currentReactions.splice(existingIndex, 1);
            } else {
                // Đổi sang cảm xúc mới
                currentReactions[existingIndex].emoji = cleanEmoji;
            }
        } else {
            currentReactions.push({ userId: userId.toString(), emoji: cleanEmoji });
        }

        message.reactions = currentReactions as any;
        await message.save();

        return {
            conversationId: message.conversationId.toString(),
            messageId: message._id.toString(),
            reactions: currentReactions,
        };
    };

    static recallMessage = async (messageId: string, userId: string) => {
        if (!mongoose.isValidObjectId(messageId)) return null;

        const message = await MessageModel.findById(messageId);
        if (!message) return null;

        // Chỉ người gửi mới được thu hồi tin nhắn của mình
        if (message.senderId.toString() !== userId.toString()) return null;
        if (message.isRecalled) return null;

        message.isRecalled = true;
        message.content = '';
        message.isEncrypted = false;
        message.fileUrl = undefined;
        message.imageUrl = undefined;
        message.fileName = undefined;
        message.fileSize = undefined;
        message.duration = undefined;
        message.reactions = [];
        await message.save();

        const conversationId = message.conversationId.toString();
        let updatedConversation: any = null;

        const conversation: any = await ConversationModel.findById(conversationId);
        if (
            conversation &&
            conversation.lastMessage?._id?.toString() === message._id.toString()
        ) {
            conversation.lastMessage.content = 'Tin nhắn đã được thu hồi';
            conversation.lastMessage.type = 'text';
            await conversation.save();

            const populated: any = await ConversationModel.findById(conversationId)
                .populate('participants.userId')
                .lean();
            if (populated) {
                populated.participants = populated.participants.map((p: any) => ({
                    ...p.userId,
                    joinedAt: p.joinedAt,
                }));
                updatedConversation = populated;
            }
        }

        return {
            conversationId,
            messageId: message._id.toString(),
            updatedConversation,
        };
    };

    static deleteMessageForMe = async (messageId: string, userId: string) => {
        if (!mongoose.isValidObjectId(messageId)) return null;

        const message = await MessageModel.findById(messageId).select('conversationId');
        if (!message) return null;

        const isParticipant = await ConversationModel.exists({
            _id: message.conversationId,
            'participants.userId': userId,
        });
        if (!isParticipant) return null;

        await MessageModel.updateOne(
            { _id: messageId },
            { $addToSet: { deletedFor: userId } }
        );

        return {
            conversationId: message.conversationId.toString(),
            messageId: message._id.toString(),
        };
    };

    static searchMessages = async (userId: string, query: string) => {
        // Tìm các cuộc hội thoại mà user tham gia
        const conversations = await ConversationModel.find({
            'participants.userId': userId,
        }).select('_id');
        const conversationIds = conversations.map((c) => c._id);

        // Tìm tin nhắn chưa thu hồi & chưa xóa phía mình
        const messages = await MessageModel.find({
            conversationId: { $in: conversationIds },
            isRecalled: { $ne: true },
            deletedFor: { $ne: userId },
            content: { $regex: query, $options: 'i' },
        })
            .sort({ createdAt: -1 })
            .limit(50);

        return messages;
    };
}

export default MessageService;
