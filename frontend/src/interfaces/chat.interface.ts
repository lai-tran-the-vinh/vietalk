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

  clearState: () => void;
  setMessages: (messages: any[]) => void;
  setHasMore: (hasMore: boolean) => void;
  getAllConversations: () => Promise<void>;
  setNewMessage: (newMessage: string) => void;
  handleReceiveMessage: (message: any) => void;
  setNextCursor: (nextCursor: string | null) => void;
  setSelectedConversation: (conversation: any) => void;
  handleMarkAsRead: (conversationId: string) => Promise<void>;
  updateConversationSidebar: (conversationNeedToUpdate: any) => void;
  openOrCreateDirectConversation: (friendId: string) => Promise<void>;
  handleMessageSeen: (data: { messageId: string; conversationId: string }) => void;
  updateUserStatus: (userId: string, isOnline: boolean, lastOnlineAt?: Date) => void;
  getConversationMessages: (conversationId: string, cursor: string | null) => Promise<void>;
  handleSendDirectMessage: (
    recipientId: string,
    content: string,
    conversationId: string,
  ) => Promise<void>;
}
