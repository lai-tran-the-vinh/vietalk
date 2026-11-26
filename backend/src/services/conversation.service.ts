import { Types } from 'mongoose';
import MessageModel from '../models/message.model';
import ConversationModel from '../models/conversation.model';

const CONVERSATION_POPULATE_OPTIONS = [
    {
        path: 'participants.userId',
        select: 'displayName avatarUrl lastOnlineAt',
    },
    { path: 'seenBy', select: 'displayName avatarUrl' },
    {
        path: 'lastMessage.senderId',
        select: 'displayName avatarUrl',
    },
];

class ConversationService {
    static formatConversation = (conversation: any) => {
        const participants = (conversation.participants || []).map(
            (participant: any) => ({
                _id: participant.userId?._id || participant.userId,
                displayName: participant.userId?.displayName || '',
                avatarUrl: participant.userId?.avatarUrl ?? null,
                joinedAt: participant.joinedAt,
                lastOnlineAt: participant.userId?.lastOnlineAt,
            })
        );
        const convObj =
            typeof conversation.toObject === 'function'
                ? conversation.toObject()
                : conversation;
        return {
            ...convObj,
            unreadCount: convObj.unreadCount || {},
            participants,
        };
    };

    static createConversation = async (
        userId: Types.ObjectId | string | undefined,
        type: string,
        name: string,
        memberIds: string[]
    ) => {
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
            throw Object.assign(new Error('Conversation type không hợp lệ.'), {
                statusCode: 400,
            });
        }

        await conversation.populate(CONVERSATION_POPULATE_OPTIONS);

        const formattedParticipants = (conversation.participants || []).map(
            (participant: any) => ({
                _id: participant.userId?._id,
                displayName: participant.userId?.displayName,
                avatarUrl: participant.userId?.avatarUrl ?? null,
                joinedAt: participant.joinedAt,
                lastOnlineAt: participant.userId?.lastOnlineAt,
            })
        );

        return {
            ...conversation.toObject(),
            unreadCount: conversation.unreadCount || {},
            participants: formattedParticipants,
        };
    };

    static findOrCreateDirectConversation = async (
        userIdA: Types.ObjectId | string,
        userIdB: Types.ObjectId | string
    ) => {
        let conversation = await ConversationModel.findOne({
            type: 'direct',
            participants: {
                $all: [
                    { $elemMatch: { userId: userIdA } },
                    { $elemMatch: { userId: userIdB } },
                ],
            },
        });

        if (!conversation) {
            conversation = await ConversationModel.create({
                type: 'direct',
                participants: [
                    { userId: userIdA, joinedAt: new Date() },
                    { userId: userIdB, joinedAt: new Date() },
                ],
                lastMessageAt: new Date(),
                unreadCount: new Map(),
            });
        }

        return conversation;
    };

    static getAllConversations = async (
        userId: Types.ObjectId | string | undefined
    ) => {
        const conversations = await ConversationModel.find({
            'participants.userId': userId,
        })
            .sort({ lastMessageAt: -1, updatedAt: -1 })
            .populate([
                {
                    path: 'participants.userId',
                    select: 'displayName avatarUrl lastOnlineAt',
                },
                { path: 'seenBy', select: 'displayName avatarUrl' },
                {
                    path: 'lastMessage.senderId',
                    select: 'displayName avatarUrl',
                },
            ]);

        return conversations.map((conversation) => {
            const participants = (conversation.participants || []).map(
                (participant: any) => ({
                    _id: participant.userId?._id,
                    displayName: participant.userId?.displayName,
                    avatarUrl: participant.userId?.avatarUrl ?? null,
                    joinedAt: participant.joinedAt,
                    lastOnlineAt: participant.userId?.lastOnlineAt,
                })
            );
            return {
                ...conversation.toObject(),
                unreadCount: conversation.unreadCount || {},
                participants,
            };
        });
    };

    static getConversationMessages = async (
        conversationId: string,
        limit: number,
        cursor?: string,
        userId?: string
    ) => {
        const query: any = { conversationId };
        if (userId) {
            query.deletedFor = { $ne: userId };
        }

        if (cursor) {
            const cursorDate = new Date(cursor);
            if (!isNaN(cursorDate.getTime())) {
                query.createdAt = { $lt: cursorDate };
            }
            // Nếu cursor không hợp lệ thì bỏ qua, lấy tin nhắn mới nhất
        }

        let messages = await MessageModel.find(query)
            .sort({ createdAt: -1 })
            .limit(limit + 1);

        let nextCursor: string | null = null;

        if (messages.length > limit) {
            const nextMessage = messages[messages.length - 1];
            nextCursor = nextMessage?.createdAt.toISOString() || null;
            messages.pop();
        }

        messages = messages.reverse();

        return { messages, nextCursor };
    };

    static deleteConversation = async (
        conversationId: string,
        userId: string
    ) => {
        const conversation = await ConversationModel.findById(conversationId);

        if (!conversation) {
            throw { statusCode: 404, message: 'Không tìm thấy hội thoại.' };
        }

        const isParticipant = conversation.participants.some(
            (participant: any) =>
                participant.userId.toString() === userId.toString()
        );

        if (!isParticipant) {
            throw { statusCode: 403, message: 'Không có quyền xóa hội thoại này.' };
        }

        await MessageModel.deleteMany({ conversationId });
        await ConversationModel.findByIdAndDelete(conversationId);

        return { message: 'Đã xóa hội thoại thành công.' };
    };
}

export default ConversationService;
