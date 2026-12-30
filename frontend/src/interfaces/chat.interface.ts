import type { MessageType } from '../types/message.type';
import type { MessageInterface, MessageReaction } from './message.interface';

export const QUICK_REACTIONS = ['❤️', '👍', '😂', '😮', '😢', '😡'] as const;

export interface PendingAttachment {
  id: string;
  file: File;
  type: 'image' | 'video' | 'file';
  previewUrl?: string;
}

export interface SendMediaOptions {
  file: File;
  type: MessageType;
  uploadUrl: string;
  conversationId: string;
  recipientId: string;
  caption?: string;
  duration?: number;
  hd?: boolean;
}

export interface ChatStoreInterface {
  hasMore: boolean;
  loading: boolean;
  messages: any[];
  newMessage: string;
  lastMessageRef: any;
  conversations: any[];
  isInitialized: boolean;
  messagesLoading: boolean;
  nextCursor: string | null;
  selectedConversation: any | null;
  syncing: boolean;
  targetMessageId: string | null;
  searchOpen: boolean;
  infoOpen: boolean;
  pendingAttachments: PendingAttachment[];
  sendImageHD: boolean;
  replyingMessage: MessageInterface | null;
  typingUsers: Record<string, string[]>;

  clearState: () => void;
  setSearchOpen: (open: boolean) => void;
  setInfoOpen: (open: boolean) => void;
  setReplyingMessage: (message: MessageInterface | null) => void;
  toggleReaction: (messageId: string, emoji: string) => void;
  handleReactionUpdated: (data: {
    conversationId: string;
    messageId: string;
    reactions: MessageReaction[];
  }) => Promise<void>;
  recallMessage: (messageId: string) => void;
  handleMessageRecalled: (data: { conversationId: string; messageId: string }) => Promise<void>;
  deleteMessageForMe: (messageId: string) => void;
  handleMessageDeletedForMe: (data: { conversationId: string; messageId: string }) => Promise<void>;
  emitTyping: (conversationId: string) => void;
  emitStopTyping: (conversationId: string) => void;
  handleUserTyping: (data: { conversationId: string; userId: string }) => void;
  handleUserStopTyping: (data: { conversationId: string; userId: string }) => void;
  addPendingFiles: (files: File[], forcedType?: 'image' | 'video' | 'file') => void;
  removePendingFile: (id: string) => void;
  clearPendingFiles: () => void;
  setSendImageHD: (hd: boolean) => void;
  quickSendDroppedFiles: (files: File[], conversationId: string, recipientId: string) => void;
  sendPendingAttachments: (
    conversationId: string,
    recipientId: string,
    text: string,
  ) => Promise<void>;
  setTargetMessageId: (id: string | null) => void;
  loadToMessage: (conversationId: string, messageId: string) => Promise<void>;
  setMessages: (messages: any[]) => void;
  setHasMore: (hasMore: boolean) => void;
  getAllConversations: (force?: boolean) => Promise<void>;
  addNewConversation: (conversation: any) => Promise<void>;
  setNewMessage: (newMessage: string) => void;
  handleReceiveMessage: (message: any) => void;
  setNextCursor: (nextCursor: string | null) => void;
  setSelectedConversation: (conversation: any) => void;
  handleMarkAsRead: (conversationId: string) => Promise<void>;
  updateConversationSidebar: (conversationNeedToUpdate: any) => Promise<any>;
  toggleConversationMute: (conversationId: string, muted: boolean) => Promise<void>;
  openOrCreateDirectConversation: (friendId: string) => Promise<void>;
  handleMessageSeen: (data: { messageId: string; conversationId: string; seenBy?: any[] }) => void;
  handleDeleteConversation: (conversationId: string) => Promise<void>;
  updateUserStatus: (userId: string, isOnline: boolean, lastOnlineAt?: Date) => void;
  syncOnlineUsers: (onlineUserIds: string[]) => void;
  updateUploadProgress: (tempId: string, progress: number) => void;
  getConversationMessages: (conversationId: string, cursor: string | null) => Promise<void>;
  retryMessage: (messageId: string, options?: { silent?: boolean }) => Promise<void>;
  retryPendingMessages: () => Promise<void>;
  syncAfterReconnect: () => Promise<void>;
  handleSendMedia: (options: SendMediaOptions) => Promise<void>;
  handleSendSticker: (
    recipientId: string,
    stickerUrl: string,
    conversationId: string,
  ) => Promise<void>;
  handleSendDirectMessage: (
    recipientId: string,
    content: string,
    conversationId: string,
  ) => Promise<void>;
}
