import Dexie, { type Table } from 'dexie';

// --- Interfaces đầy đủ theo Schema của bạn ---

export interface IUser {
    _id: string;
    username: string;
    displayName: string;
    email: string;
    avatarUrl?: string;
    lastOnlineAt?: Date | string;
    bio?: string;
    phone?: string;
}

export interface IMessage {
    _id: string;
    conversationId: string;
    senderId: string;
    content: string;
    imageUrl?: string;
    status: 'sending' | 'sent' | 'seen' | 'failed';
    createdAt: Date | string | number;
}

export interface IConversation {
    _id: string;
    type: 'direct' | 'group';
    participants: Array<{
        _id: string;
        userId: string;
        displayName?: string;
        avatarUrl?: string;
        joinedAt: Date | string;
    }>;
    group?: {
        name?: string;
        createdBy?: string;
    };
    lastMessageAt: Date | string | number;
    lastMessage?: {
        _id: string;
        content: string;
        senderId: string;
        createdAt: Date | string | number;
    };
    unreadCount: Record<string, number>;
}

export interface IFriendRequest {
    _id: string;
    from: string; // userId
    to: string;   // userId
    message?: string;
    createdAt: Date | string | number;
}

export interface IFriend {
    _id: string;
    userA: string; // userId
    userB: string; // userId
    createdAt: Date | string | number;
}

export interface ISession {
    _id: string;
    userId: string;
    refreshToken: string;
    expiresAt: Date | string;
    createdAt: Date | string;
}

// --- Khai báo Database ---

export class VietalkDatabase extends Dexie {
    messages!: Table<IMessage>;
    conversations!: Table<IConversation>;
    users!: Table<IUser>;
    friendRequests!: Table<IFriendRequest>;
    friends!: Table<IFriend>;
    sessions!: Table<ISession>;

    constructor() {
        super('VietalkDB');

        this.version(1).stores({
            // _id là khóa chính từ MongoDB
            messages: '_id, conversationId, createdAt',
            conversations: '_id, lastMessageAt',
            users: '_id, username, email',
            friendRequests: '_id, from, to',
            friends: '_id, userA, userB',
            sessions: '_id, userId, expiresAt'
        });
    }
}

const database = new VietalkDatabase();

export default database;