import type { MessageType } from '../types/message.type';
import type { MessageStatusType } from '../types/message-status.type';

export interface MessageReaction {
  userId: string;
  emoji: string;
}

export interface ReplyToMessage {
  messageId: string;
  senderId: string;
  type: MessageType;
  content?: string;
  isEncrypted?: boolean;
  fileUrl?: string;
  fileName?: string;
}

export interface MessageInterface {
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
  status: MessageStatusType;
  /** Tiến trình upload 0-100 */
  uploadProgress?: number;
  /** Tin nhắn đã được mã hóa E2EE */
  isEncrypted?: boolean;
  /** Trích dẫn tin nhắn được trả lời */
  replyTo?: ReplyToMessage | null;
  /** Danh sách cảm xúc bày tỏ trên tin nhắn */
  reactions?: MessageReaction[];
  /** Tin nhắn đã bị người gửi thu hồi */
  isRecalled?: boolean;
  /** Thông tin cục bộ phục vụ gửi lại khi mất mạng (không gửi lên DB) */
  recipientId?: string;
  retryable?: boolean;
  createdAt: Date | string | number;
  updatedAt?: Date | string | number;
}
