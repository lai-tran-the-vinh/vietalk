import { Prisma } from '@prisma/client';
import { isUserOnline } from './presence.helper';

export const USER_PUBLIC_SELECT = {
    id: true,
    username: true,
    email: true,
    displayName: true,
    avatarUrl: true,
    coverUrl: true,
    bio: true,
    phone: true,
    lastOnlineAt: true,
    createdAt: true,
    updatedAt: true,
} as const satisfies Prisma.UserSelect;

export const USER_SUMMARY_SELECT = {
    id: true,
    username: true,
    displayName: true,
    avatarUrl: true,
    lastOnlineAt: true,
} as const satisfies Prisma.UserSelect;

export const MESSAGE_INCLUDE = {
    reactions: {
        select: {
            userId: true,
            emoji: true,
        },
        orderBy: { createdAt: 'asc' },
    },
} as const satisfies Prisma.MessageInclude;

export const CONVERSATION_INCLUDE = {
    participants: {
        include: {
            user: {
                select: USER_SUMMARY_SELECT,
            },
        },
        orderBy: { joinedAt: 'asc' },
    },
    lastMessage: {
        select: {
            id: true,
            content: true,
            senderId: true,
            type: true,
            isRecalled: true,
            createdAt: true,
        },
    },
} as const satisfies Prisma.ConversationInclude;

export type PublicUserRecord = Prisma.UserGetPayload<{
    select: typeof USER_PUBLIC_SELECT;
}>;

export type SummaryUserRecord = Prisma.UserGetPayload<{
    select: typeof USER_SUMMARY_SELECT;
}>;

export type MessageWithRelations = Prisma.MessageGetPayload<{
    include: typeof MESSAGE_INCLUDE;
}>;

export type ConversationWithRelations = Prisma.ConversationGetPayload<{
    include: typeof CONVERSATION_INCLUDE;
}>;

export const serializePublicUser = (user: PublicUserRecord) => ({
    _id: user.id,
    username: user.username,
    email: user.email,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl ?? undefined,
    coverUrl: user.coverUrl ?? undefined,
    bio: user.bio ?? undefined,
    phone: user.phone ?? undefined,
    lastOnlineAt: user.lastOnlineAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
});

export const serializeUserSummary = (user: {
    id: string;
    username?: string;
    displayName: string;
    avatarUrl: string | null;
    lastOnlineAt?: Date;
}) => ({
    _id: user.id,
    ...(user.username !== undefined ? { username: user.username } : {}),
    displayName: user.displayName,
    avatarUrl: user.avatarUrl ?? undefined,
    ...(user.lastOnlineAt !== undefined
        ? { lastOnlineAt: user.lastOnlineAt }
        : {}),
});

export const serializeMessage = (message: MessageWithRelations) => ({
    _id: message.id,
    conversationId: message.conversationId,
    senderId: message.senderId,
    type: message.type,
    status: message.status,
    isEncrypted: message.isEncrypted,
    content: message.content ?? '',
    imageUrl: message.imageUrl ?? undefined,
    fileUrl: message.fileUrl ?? undefined,
    fileName: message.fileName ?? undefined,
    fileSize: message.fileSize ?? undefined,
    mimeType: message.mimeType ?? undefined,
    duration: message.duration ?? undefined,
    isRecalled: message.isRecalled,
    replyTo: (message.replyToSnapshot as Record<string, unknown> | null) ?? null,
    reactions: (message.reactions || []).map((r) => ({
        userId: r.userId,
        emoji: r.emoji,
    })),
    createdAt: message.createdAt,
    updatedAt: message.updatedAt,
});

export const serializeConversation = (
    conversation: ConversationWithRelations
) => {
    const participants = conversation.participants.map((p) => ({
        _id: p.user.id,
        username: p.user.username,
        displayName: p.user.displayName,
        avatarUrl: p.user.avatarUrl ?? null,
        joinedAt: p.joinedAt,
        lastOnlineAt: p.user.lastOnlineAt,
        isOnline: isUserOnline(p.user.id),
    }));

    const unreadCount: Record<string, number> = {};
    const lastReadMessage: Record<string, string> = {};
    const mutedBy: Record<string, boolean> = {};

    for (const p of conversation.participants) {
        unreadCount[p.userId] = p.unreadCount;
        mutedBy[p.userId] = p.isMuted;
        if (p.lastReadMessageId) {
            lastReadMessage[p.userId] = p.lastReadMessageId;
        }
    }

    const lastMsg = conversation.lastMessage;
    const seenBy = lastMsg
        ? conversation.participants
              .filter(
                  (p) =>
                      p.lastReadMessageId === lastMsg.id &&
                      p.userId !== lastMsg.senderId
              )
              .map((p) => ({
                  _id: p.user.id,
                  displayName: p.user.displayName,
                  avatarUrl: p.user.avatarUrl ?? null,
              }))
        : [];

    return {
        _id: conversation.id,
        type: conversation.type,
        ...(conversation.type === 'group'
            ? {
                  group: {
                      name: conversation.groupName ?? '',
                      createdBy: conversation.groupCreatedById ?? undefined,
                  },
              }
            : {}),
        participants,
        lastMessageAt: conversation.lastMessageAt,
        lastMessage: lastMsg
            ? {
                  _id: lastMsg.id,
                  content: lastMsg.isRecalled
                      ? 'Tin nhắn đã được thu hồi'
                      : (lastMsg.content ?? null),
                  senderId: lastMsg.senderId,
                  type: lastMsg.isRecalled ? 'text' : lastMsg.type,
                  isRecalled: lastMsg.isRecalled,
                  createdAt: lastMsg.createdAt,
              }
            : null,
        unreadCount,
        mutedBy,
        lastReadMessage,
        seenBy,
        createdAt: conversation.createdAt,
        updatedAt: conversation.updatedAt,
    };
};
