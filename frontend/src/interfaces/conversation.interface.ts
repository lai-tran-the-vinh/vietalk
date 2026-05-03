export interface ParticipantInterface {
  _id: string;
  userId: string;
  joinedAt: Date;
  avatarUrl?: string;
  lastOnlineAt?: Date;
  displayName?: string;
}

interface LastMessageInterface {
  _id: string;
  senderId: string;
  content: string;
  type?: 'text' | 'image' | 'video' | 'voice';
  createdAt: Date;
}

export interface ConversationInterface {
  _id: string;
  participants: ParticipantInterface[];
  lastMessageAt: Date;
  seenBy?: any[];
  lastMessage: LastMessageInterface;
  unreadCount: Record<string, number>;
  createdAt: Date;
  updatedAt: Date;
}
