import prisma, { isValidUuid } from '../helpers/prisma.helper';
import {
    CONVERSATION_INCLUDE,
    MESSAGE_INCLUDE,
    serializeConversation,
    serializeMessage,
} from '../helpers/serializer.helper';

class ConversationService {
    static getConversationById = async (conversationId: string) => {
        if (!isValidUuid(conversationId)) return null;
        const conversation = await prisma.conversation.findUnique({
            where: { id: conversationId },
            include: CONVERSATION_INCLUDE,
        });
        return conversation ? serializeConversation(conversation) : null;
    };

    static createConversation = async (
        userId: string | undefined,
        type: string,
        name: string,
        memberIds: string[]
    ) => {
        if (!userId) {
            throw Object.assign(new Error('Chưa đăng nhập.'), {
                statusCode: 401,
            });
        }

        if (type === 'direct') {
            const participantId = memberIds[0];
            if (!isValidUuid(participantId)) {
                throw Object.assign(new Error('Người nhận không hợp lệ.'), {
                    statusCode: 400,
                });
            }

            let conversation = await prisma.conversation.findFirst({
                where: {
                    type: 'direct',
                    AND: [
                        { participants: { some: { userId } } },
                        { participants: { some: { userId: participantId } } },
                    ],
                },
                include: CONVERSATION_INCLUDE,
            });

            if (!conversation) {
                conversation = await prisma.conversation.create({
                    data: {
                        type: 'direct',
                        lastMessageAt: new Date(),
                        participants: {
                            create: [{ userId }, { userId: participantId }],
                        },
                    },
                    include: CONVERSATION_INCLUDE,
                });
            }

            return serializeConversation(conversation);
        }

        if (type === 'group') {
            const uniqueMemberIds = Array.from(
                new Set([userId, ...memberIds.filter(isValidUuid)])
            );

            const conversation = await prisma.conversation.create({
                data: {
                    type: 'group',
                    groupName: name?.trim() || 'Nhóm mới',
                    groupCreatedById: userId,
                    lastMessageAt: new Date(),
                    participants: {
                        create: uniqueMemberIds.map((id) => ({ userId: id })),
                    },
                },
                include: CONVERSATION_INCLUDE,
            });

            return serializeConversation(conversation);
        }

        throw Object.assign(new Error('Conversation type không hợp lệ.'), {
            statusCode: 400,
        });
    };

    static findOrCreateDirectConversation = async (
        userIdA: string,
        userIdB: string
    ) => {
        let conversation = await prisma.conversation.findFirst({
            where: {
                type: 'direct',
                AND: [
                    { participants: { some: { userId: userIdA } } },
                    { participants: { some: { userId: userIdB } } },
                ],
            },
            include: CONVERSATION_INCLUDE,
        });

        if (!conversation) {
            conversation = await prisma.conversation.create({
                data: {
                    type: 'direct',
                    lastMessageAt: new Date(),
                    participants: {
                        create: [{ userId: userIdA }, { userId: userIdB }],
                    },
                },
                include: CONVERSATION_INCLUDE,
            });
        }

        return serializeConversation(conversation);
    };

    static getAllConversations = async (userId: string | undefined) => {
        if (!userId) return [];

        const conversations = await prisma.conversation.findMany({
            where: {
                participants: {
                    some: { userId },
                },
            },
            orderBy: [{ lastMessageAt: 'desc' }, { updatedAt: 'desc' }],
            include: CONVERSATION_INCLUDE,
        });

        return conversations.map(serializeConversation);
    };

    static getConversationMessages = async (
        conversationId: string,
        limit: number,
        cursor?: string,
        userId?: string
    ) => {
        if (!isValidUuid(conversationId)) {
            return { messages: [], nextCursor: null };
        }

        const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
        let cursorDate: Date | undefined;
        if (cursor) {
            const parsed = new Date(cursor);
            if (!Number.isNaN(parsed.getTime())) {
                cursorDate = parsed;
            }
        }

        const rows = await prisma.message.findMany({
            where: {
                conversationId,
                ...(cursorDate ? { createdAt: { lt: cursorDate } } : {}),
                ...(userId
                    ? {
                          deletions: {
                              none: { userId },
                          },
                      }
                    : {}),
            },
            include: MESSAGE_INCLUDE,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: safeLimit + 1,
        });

        let nextCursor: string | null = null;
        if (rows.length > safeLimit) {
            rows.pop();
            const oldestReturned = rows[rows.length - 1];
            nextCursor = oldestReturned?.createdAt.toISOString() || null;
        }

        const messages = rows.reverse().map(serializeMessage);
        return { messages, nextCursor };
    };

    static deleteConversation = async (
        conversationId: string,
        userId: string
    ) => {
        if (!isValidUuid(conversationId)) {
            throw { statusCode: 404, message: 'Không tìm thấy hội thoại.' };
        }

        const conversation = await prisma.conversation.findUnique({
            where: { id: conversationId },
            include: {
                participants: { select: { userId: true } },
            },
        });

        if (!conversation) {
            throw { statusCode: 404, message: 'Không tìm thấy hội thoại.' };
        }

        const isParticipant = conversation.participants.some(
            (p) => p.userId === userId
        );

        if (!isParticipant) {
            throw {
                statusCode: 403,
                message: 'Không có quyền xóa hội thoại này.',
            };
        }

        // ACID Transaction: gỡ liên kết lastMessageId trước khi xóa hội thoại (CASCADE tự dọn messages, reactions, participants)
        await prisma.$transaction([
            prisma.conversation.update({
                where: { id: conversationId },
                data: { lastMessageId: null },
            }),
            prisma.conversation.delete({
                where: { id: conversationId },
            }),
        ]);

        return { message: 'Đã xóa hội thoại thành công.' };
    };

    static setConversationMuted = async (
        conversationId: string,
        userId: string,
        muted: boolean
    ) => {
        if (!isValidUuid(conversationId) || !isValidUuid(userId)) {
            throw { statusCode: 404, message: 'Không tìm thấy hội thoại.' };
        }

        const participant = await prisma.conversationParticipant.findUnique({
            where: {
                conversationId_userId: { conversationId, userId },
            },
            select: { conversationId: true },
        });

        if (!participant) {
            throw {
                statusCode: 403,
                message: 'Bạn không phải thành viên của hội thoại này.',
            };
        }

        await prisma.conversationParticipant.update({
            where: {
                conversationId_userId: { conversationId, userId },
            },
            data: { isMuted: muted },
        });

        const updated = await prisma.conversation.findUnique({
            where: { id: conversationId },
            include: CONVERSATION_INCLUDE,
        });

        if (!updated) {
            throw { statusCode: 404, message: 'Không tìm thấy hội thoại.' };
        }

        return {
            conversation: serializeConversation(updated),
            isMuted: muted,
        };
    };
}

export default ConversationService;
