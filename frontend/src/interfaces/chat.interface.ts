import type { MessageType } from '../types/message.type';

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

  clearState: () => void;
  setSearchOpen: (open: boolean) => void;
  setInfoOpen: (open: boolean) => void;
  addPendingFiles: (files: File[], forcedType?: 'image' | 'video' | 'file') => void;
  removePendingFile: (id: string) => void;
  clearPendingFiles: () => void;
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
  updateConversationSidebar: (conversationNeedToUpdate: any) => void;
  openOrCreateDirectConversation: (friendId: string) => Promise<void>;
  handleMessageSeen: (data: { messageId: string; conversationId: string; seenBy?: any[] }) => void;
  handleDeleteConversation: (conversationId: string) => Promise<void>;
  updateUserStatus: (userId: string, isOnline: boolean, lastOnlineAt?: Date) => void;
  updateUploadProgress: (tempId: string, progress: number) => void;
  getConversationMessages: (conversationId: string, cursor: string | null) => Promise<void>;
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
