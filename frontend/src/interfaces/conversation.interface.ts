import type { MessageType } from '../types/message.type';
import type { ConversationType } from '../types/conversation.type';

export interface ParticipantInterface {
  _id: string;
  userId: string;
  username?: string;
  displayName?: string;
  avatarUrl?: string;
  isOnline?: boolean;
  joinedAt: Date | string;
  lastOnlineAt?: Date | string;
}

export interface LastMessageInterface {
  _id: string;
  content?: string;
  type?: MessageType;
  isRecalled?: boolean;
  senderId: string;
  createdAt: Date | string | number;
}

export interface ConversationInterface {
  _id: string;
  type: ConversationType;
  participants: ParticipantInterface[];
  group?: {
    name?: string;
    createdBy?: string;
  };
  lastMessageAt: Date | string | number;
  lastMessage?: LastMessageInterface;
  unreadCount: Record<string, number>;
  mutedBy?: Record<string, boolean>;
  seenBy?: string[];
  createdAt?: Date | string | number;
  updatedAt?: Date | string | number;
}
