import { Prisma } from '@prisma/client';
import prisma, { isValidUuid } from '../helpers/prisma.helper';
import {
    CONVERSATION_INCLUDE,
    MESSAGE_INCLUDE,
    serializeConversation,
    serializeMessage,
} from '../helpers/serializer.helper';
import type {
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

const createMessageAndUpdateConversation = async (
    tx: Prisma.TransactionClient,
    params: {
        conversationId: string;
        senderId: string;
        type: MessageType;
        content: string;
        isEncrypted?: boolean;
        media?: MediaPayload;
        replyTo?: ReplyToInterface | null;
    }
) => {
    let replyToId: string | null = null;
    let replyToSnapshot: Prisma.InputJsonValue | undefined;

    if (params.replyTo?.messageId && isValidUuid(params.replyTo.messageId)) {
        const targetExists = await tx.message.findFirst({
            where: {
                id: params.replyTo.messageId,
                conversationId: params.conversationId,
            },
            select: { id: true },
        });
        if (targetExists) {
            replyToId = targetExists.id;
        }
        replyToSnapshot = {
            messageId: params.replyTo.messageId,
            senderId: params.replyTo.senderId,
            type: params.replyTo.type || 'text',
            content: params.replyTo.content ?? '',
            isEncrypted: !!params.replyTo.isEncrypted,
            ...(params.replyTo.fileUrl
                ? { fileUrl: params.replyTo.fileUrl }
                : {}),
            ...(params.replyTo.fileName
                ? { fileName: params.replyTo.fileName }
                : {}),
        };
    }

    const message = await tx.message.create({
        data: {
            conversationId: params.conversationId,
            senderId: params.senderId,
            type: params.type,
            status: 'sent',
            isEncrypted: !!params.isEncrypted,
            content: params.content,
            fileUrl: params.media?.fileUrl ?? null,
            fileName: params.media?.fileName ?? null,
            fileSize:
                typeof params.media?.fileSize === 'number'
                    ? params.media.fileSize
                    : null,
            mimeType: params.media?.mimeType ?? null,
            duration:
                typeof params.media?.duration === 'number'
                    ? params.media.duration
                    : null,
            replyToId,
            replyToSnapshot: replyToSnapshot ?? Prisma.JsonNull,
        },
        include: MESSAGE_INCLUDE,
    });

    await tx.conversation.update({
        where: { id: params.conversationId },
        data: {
            lastMessageId: message.id,
            lastMessageAt: message.createdAt,
        },
    });

    // Tăng unreadCount của các thành viên khác và reset unreadCount của người gửi
    await Promise.all([
        tx.conversationParticipant.updateMany({
            where: {
                conversationId: params.conversationId,
                userId: { not: params.senderId },
            },
            data: { unreadCount: { increment: 1 } },
        }),
        tx.conversationParticipant.updateMany({
            where: {
                conversationId: params.conversationId,
                userId: params.senderId,
            },
            data: {
                unreadCount: 0,
                lastReadMessageId: message.id,
            },
        }),
    ]);

    return message;
};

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
        const message = await prisma.$transaction(async (tx) => {
            let targetConversationId: string | null = null;

            if (isValidUuid(conversationId)) {
                const existing = await tx.conversation.findUnique({
                    where: { id: conversationId },
                    select: { id: true },
                });
                if (existing) {
                    targetConversationId = existing.id;
                }
            }

            if (!targetConversationId) {
                if (!isValidUuid(recipientId)) {
                    throw new Error('Người nhận không hợp lệ.');
                }

                const existingDirect = await tx.conversation.findFirst({
                    where: {
                        type: 'direct',
                        AND: [
                            { participants: { some: { userId: senderId } } },
                            { participants: { some: { userId: recipientId } } },
                        ],
                    },
                    select: { id: true },
                });

                if (existingDirect) {
                    targetConversationId = existingDirect.id;
                } else {
                    const created = await tx.conversation.create({
                        data: {
                            type: 'direct',
                            lastMessageAt: new Date(),
                            participants: {
                                create: [
                                    { userId: senderId },
                                    { userId: recipientId },
                                ],
                            },
                        },
                        select: { id: true },
                    });
                    targetConversationId = created.id;
                }
            }

            return createMessageAndUpdateConversation(tx, {
                conversationId: targetConversationId,
                senderId,
                type: type ?? media?.type ?? 'text',
                content,
                isEncrypted,
                media,
                replyTo,
            });
        });

        return serializeMessage(message);
    };

    static sendGroupMessage = async (
        conversation: { id: string },
        senderId: string,
        content: string,
        media?: MediaPayload
    ) => {
        const message = await prisma.$transaction((tx) =>
            createMessageAndUpdateConversation(tx, {
                conversationId: conversation.id,
                senderId,
                type: media?.type ?? 'text',
                content,
                media,
            })
        );

        return serializeMessage(message);
    };

    static sendMediaMessage = async (
        senderId: string,
        conversationId: string,
        media: MediaPayload,
        content?: string
    ) => {
        if (!isValidUuid(conversationId)) {
            throw Object.assign(new Error('Conversation không tồn tại.'), {
                statusCode: 404,
            });
        }

        const exists = await prisma.conversation.findUnique({
            where: { id: conversationId },
            select: { id: true },
        });
        if (!exists) {
            throw Object.assign(new Error('Conversation không tồn tại.'), {
                statusCode: 404,
            });
        }

        const message = await prisma.$transaction((tx) =>
            createMessageAndUpdateConversation(tx, {
                conversationId,
                senderId,
                type: media.type,
                content: content ?? '',
                media,
            })
        );

        return serializeMessage(message);
    };

    static toggleReaction = async (
        messageId: string,
        userId: string,
        emoji: string
    ) => {
        if (!isValidUuid(messageId)) return null;
        const cleanEmoji = emoji?.trim();
        if (!cleanEmoji || !ALLOWED_REACTIONS.has(cleanEmoji)) return null;

        const message = await prisma.message.findUnique({
            where: { id: messageId },
            select: { id: true, conversationId: true, isRecalled: true },
        });
        if (!message || message.isRecalled) return null;

        const participant = await prisma.conversationParticipant.findUnique({
            where: {
                conversationId_userId: {
                    conversationId: message.conversationId,
                    userId,
                },
            },
            select: { userId: true },
        });
        if (!participant) return null;

        const existing = await prisma.messageReaction.findUnique({
            where: { messageId_userId: { messageId, userId } },
        });

        if (existing && existing.emoji === cleanEmoji) {
            await prisma.messageReaction.delete({
                where: { messageId_userId: { messageId, userId } },
            });
        } else {
            await prisma.messageReaction.upsert({
                where: { messageId_userId: { messageId, userId } },
                create: { messageId, userId, emoji: cleanEmoji },
                update: { emoji: cleanEmoji },
            });
        }

        const updatedReactions = await prisma.messageReaction.findMany({
            where: { messageId },
            select: { userId: true, emoji: true },
            orderBy: { createdAt: 'asc' },
        });

        return {
            conversationId: message.conversationId,
            messageId: message.id,
            reactions: updatedReactions,
        };
    };

    static recallMessage = async (messageId: string, userId: string) => {
        if (!isValidUuid(messageId)) return null;

        const message = await prisma.message.findUnique({
            where: { id: messageId },
            select: {
                id: true,
                conversationId: true,
                senderId: true,
                isRecalled: true,
            },
        });
        if (!message) return null;
        if (message.senderId !== userId || message.isRecalled) return null;

        const conversation = await prisma.$transaction(async (tx) => {
            await tx.message.update({
                where: { id: messageId },
                data: {
                    isRecalled: true,
                    content: '',
                    isEncrypted: false,
                    fileUrl: null,
                    imageUrl: null,
                    fileName: null,
                    fileSize: null,
                    duration: null,
                },
            });

            await tx.messageReaction.deleteMany({
                where: { messageId },
            });

            const conv = await tx.conversation.findUnique({
                where: { id: message.conversationId },
                include: CONVERSATION_INCLUDE,
            });

            if (conv && conv.lastMessageId === messageId) {
                return conv;
            }
            return null;
        });

        return {
            conversationId: message.conversationId,
            messageId: message.id,
            updatedConversation: conversation
                ? serializeConversation(conversation)
                : null,
        };
    };

    static deleteMessageForMe = async (messageId: string, userId: string) => {
        if (!isValidUuid(messageId)) return null;

        const message = await prisma.message.findUnique({
            where: { id: messageId },
            select: { id: true, conversationId: true },
        });
        if (!message) return null;

        const participant = await prisma.conversationParticipant.findUnique({
            where: {
                conversationId_userId: {
                    conversationId: message.conversationId,
                    userId,
                },
            },
            select: { userId: true },
        });
        if (!participant) return null;

        await prisma.messageDeletion.upsert({
            where: { messageId_userId: { messageId, userId } },
            create: { messageId, userId },
            update: {},
        });

        return {
            conversationId: message.conversationId,
            messageId: message.id,
        };
    };

    static markConversationAsRead = async (
        conversationId: string,
        userId: string
    ) => {
        if (!isValidUuid(conversationId) || !isValidUuid(userId)) return null;

        return prisma.$transaction(async (tx) => {
            const conv = await tx.conversation.findUnique({
                where: { id: conversationId },
                select: {
                    id: true,
                    lastMessageId: true,
                    lastMessage: {
                        select: { id: true, senderId: true },
                    },
                },
            });

            if (!conv) return null;

            const lastMessageId = conv.lastMessage?.id ?? null;
            const senderId = conv.lastMessage?.senderId ?? null;

            if (lastMessageId && senderId && senderId !== userId) {
                await tx.message.update({
                    where: { id: lastMessageId },
                    data: { status: 'seen' },
                });
            }

            await tx.conversationParticipant.updateMany({
                where: { conversationId, userId },
                data: {
                    unreadCount: 0,
                    ...(lastMessageId
                        ? { lastReadMessageId: lastMessageId }
                        : {}),
                },
            });

            const populated = await tx.conversation.findUnique({
                where: { id: conversationId },
                include: CONVERSATION_INCLUDE,
            });

            if (!populated) return null;

            return {
                conversation: serializeConversation(populated),
                lastMessageId,
                senderId,
            };
        });
    };

    static searchMessages = async (userId: string, query: string) => {
        const trimmed = query.trim();
        if (!trimmed) return [];

        const messages = await prisma.message.findMany({
            where: {
                conversation: {
                    participants: {
                        some: { userId },
                    },
                },
                isRecalled: false,
                deletions: {
                    none: { userId },
                },
                content: {
                    contains: trimmed,
                    mode: 'insensitive',
                },
            },
            include: MESSAGE_INCLUDE,
            orderBy: { createdAt: 'desc' },
            take: 50,
        });

        return messages.map(serializeMessage);
    };
}

export default MessageService;
