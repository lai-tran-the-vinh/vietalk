import Dexie, { type Table } from 'dexie';
import type { UserInterface } from '../interfaces/user.interface';
import type { MessageInterface } from '../interfaces/message.interface';
import type { ConversationInterface } from '../interfaces/conversation.interface';
import type { FriendRequestInterface } from '../interfaces/friend-request.interface';
import type { FriendInterface } from '../interfaces/friend.interface';
import type { SessionInterface } from '../interfaces/session.interface';
import type { MessageType } from '../types/message.type';

// --- Khai báo Database ---

export class VietalkDatabase extends Dexie {
  messages!: Table<MessageInterface>;
  conversations!: Table<ConversationInterface>;
  users!: Table<UserInterface>;
  friendRequests!: Table<FriendRequestInterface>;
  friends!: Table<FriendInterface>;
  sessions!: Table<SessionInterface>;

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
