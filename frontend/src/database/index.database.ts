import Dexie, { type Table } from 'dexie';

// --- Interfaces ---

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

export type MessageType = 'text' | 'image' | 'video' | 'voice' | 'call';

export interface IMessage {
  _id: string;
  conversationId: string;
  senderId: string;
  /** Loại tin nhắn – default 'text' để tương thích ngược */
  type: MessageType;
  content?: string;
  /** Legacy field từ version cũ */
  imageUrl?: string;
  // Multimedia fields
  fileUrl?: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  duration?: number;
  /** Blob lưu local để xem offline (KHÔNG sync lên cloud) */
  fileBlob?: Blob;
  status: 'compressing' | 'uploading' | 'sending' | 'sent' | 'seen' | 'failed';
  /** Tiến trình upload 0-100 */
  uploadProgress?: number;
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
    content?: string;
    type?: MessageType;
    senderId: string;
    createdAt: Date | string | number;
  };
  unreadCount: Record<string, number>;
}

export interface IFriendRequest {
  _id: string;
  from?: IUser | string;
  to?: IUser | string;
  message?: string;
  createdAt: Date | string | number;
}

export interface IFriend {
  _id: string;
  displayName?: string;
  username?: string;
  avatarUrl?: string;
  createdAt?: Date | string | number;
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

    // Version 2 – schema gốc (không thay đổi schema cũ)
    this.version(2).stores({
      messages: '_id, conversationId, createdAt',
      conversations: '_id, lastMessageAt',
      users: '_id, username, email',
      friendRequests: '_id',
      friends: '_id, username',
      sessions: '_id, userId, expiresAt',
    });

    // Version 3 – thêm index type cho messages
    this.version(3)
      .stores({
        messages: '_id, conversationId, createdAt, type',
        conversations: '_id, lastMessageAt',
        users: '_id, username, email',
        friendRequests: '_id',
        friends: '_id, username',
        sessions: '_id, userId, expiresAt',
      })
      .upgrade(async (tx) => {
        // Migration: gán type = 'text' cho tất cả tin nhắn cũ
        await tx
          .table('messages')
          .toCollection()
          .modify((msg: any) => {
            if (!msg.type) {
              msg.type = 'text';
            }
          });
      });
  }
}

const database = new VietalkDatabase();

/**
 * Chạy khi App khởi động: đảm bảo tin nhắn local không bị thiếu `type`
 * (lớp bảo vệ thêm ngoài Dexie upgrade transaction)
 */
export async function migrateLocalMessages(): Promise<void> {
  try {
    const messagesWithoutType = await database.messages.filter((msg) => !msg.type).toArray();

    if (messagesWithoutType.length === 0) return;

    await database.messages.bulkPut(
      messagesWithoutType.map((msg) => ({ ...msg, type: 'text' as MessageType })),
    );

    console.log(`[VietalkDB] Đã cập nhật ${messagesWithoutType.length} tin nhắn cũ → type: 'text'`);
  } catch (err) {
    console.error('[VietalkDB] Lỗi migration local messages:', err);
  }
}

export default database;
