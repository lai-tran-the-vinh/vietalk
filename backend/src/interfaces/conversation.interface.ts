export interface ParticipantInterface {
    _id: string;
    username?: string;
    displayName: string;
    avatarUrl?: string | null;
    joinedAt: Date;
    lastOnlineAt?: Date;
}

export interface GroupInterface {
    name: string;
    createdBy?: string;
}

export interface LastMessageInterface {
    _id: string;
    content: string | null;
    senderId: string;
    type: string;
    isRecalled?: boolean;
    createdAt: Date;
}

export interface ConversationInterface {
    _id: string;
    type: 'direct' | 'group';
    participants: ParticipantInterface[];
    group?: GroupInterface;
    lastMessageAt: Date;
    seenBy: Array<{
        _id: string;
        displayName: string;
        avatarUrl?: string | null;
    }>;
    lastMessage: LastMessageInterface | null;
    unreadCount: Record<string, number>;
    lastReadMessage?: Record<string, string>;
    createdAt: Date;
    updatedAt: Date;
}

export default ConversationInterface;
