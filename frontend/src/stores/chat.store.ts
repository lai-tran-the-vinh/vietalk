import { create } from 'zustand';
import ConversationService from '@/services/conversation.service';
import { getSocket } from '@/socket';
import type {
    ConversationInterface,
    ParticipantInterface,
} from '@/interfaces/conversation.interface';
import useAuthenticationStore from './authentication.store';

export interface ChatStoreInterface {
    hasMore: boolean;
    loading: boolean;
    messagesLoading: boolean;
    messages: any[];
    lastMessageRef: any;
    newMessage: string;
    conversations: any[];
    nextCursor: string | null;
    selectedConversation: any | null;
    isInitialized: boolean;

    setMessages: (messages: any[]) => void;
    setNewMessage: (newMessage: string) => void;
    setHasMore: (hasMore: boolean) => void;
    setNextCursor: (nextCursor: string | null) => void;
    setSelectedConversation: (conversation: any) => void;
    getAllConversations: () => Promise<void>;
    updateUserStatus: (
        userId: string,
        isOnline: boolean,
        lastOnlineAt?: Date
    ) => void;
    getConversationMessages: (
        conversationId: string,
        cursor: string | null
    ) => Promise<void>;
    handleSendDirectMessage: (
        recipientId: string,
        content: string,
        conversationId: string
    ) => Promise<void>;
    handleReceiveMessage: (message: any) => void;
    handleMarkAsRead: (conversationId: string) => Promise<void>;
    handleMessageSeen: (data: {
        messageId: string;
        conversationId: string;
    }) => void;
    updateConversationSidebar: (conversationNeedToUpdate: any) => void;
    openOrCreateDirectConversation: (friendId: string) => Promise<void>;
    clearState: () => void;
}

const useChatStore = create<ChatStoreInterface>((set, get) => ({
    hasMore: true,
    loading: false,
    messagesLoading: false,
    lastMessageRef: null,
    messages: [],
    newMessage: '',
    conversations: [],
    nextCursor: null,
    selectedConversation: null,
    isInitialized: false,

    setSelectedConversation: (conversation: any) => {
        set({ selectedConversation: conversation });
    },

    setMessages: (messages: any[]) => {
        set({ messages });
    },

    setNewMessage: (newMessage: string) => {
        set({ newMessage });
    },

    setHasMore: (hasMore: boolean) => {
        set({ hasMore });
    },

    setNextCursor: (nextCursor: string | null) => {
        set({ nextCursor });
    },

    getAllConversations: async () => {
        set({ loading: true });
        try {
            const conversations =
                await ConversationService.getAllConversations();
            set({ conversations });
        } catch (error) {
            console.error('Có lỗi xảy ra khi lấy các đoạn hội thoại:', error);
        } finally {
            set({ loading: false, isInitialized: true });
        }
    },

    updateUserStatus: (userId, isOnline, lastOnlineAt) => {
        set((state) => ({
            conversations: state.conversations.map(
                (conversation: ConversationInterface) => ({
                    ...conversation,
                    participants: conversation.participants.map(
                        (participant: ParticipantInterface) =>
                            participant._id === userId
                                ? {
                                      ...participant,
                                      isOnline,
                                      lastOnlineAt: isOnline
                                          ? participant.lastOnlineAt
                                          : lastOnlineAt || new Date(),
                                  }
                                : participant
                    ),
                })
            ),
            selectedConversation: state.selectedConversation && {
                ...state.selectedConversation,
                participants: state.selectedConversation.participants.map(
                    (participant: ParticipantInterface) =>
                        participant._id === userId
                            ? {
                                  ...participant,
                                  isOnline,
                                  lastOnlineAt: isOnline
                                      ? participant.lastOnlineAt
                                      : lastOnlineAt || new Date(),
                              }
                            : participant
                ),
            },
        }));
    },

    getConversationMessages: async (
        conversationId: string,
        cursor: string | null = null
    ) => {
        if (!conversationId || get().messagesLoading) return;
        set({ messagesLoading: true });
        try {
            const data = await ConversationService.getConversationMessages(
                conversationId,
                cursor
            );
            set({ lastMessageRef: data.messages[data.messages.length - 1] });
            (set((state) => ({
                messages: cursor
                    ? [...data.messages, ...state.messages]
                    : data.messages,
            })),
                set({ nextCursor: data.nextCursor }));

            set({ hasMore: !!data.nextCursor });
        } catch (error) {
            console.error('Có lỗi xảy ra khi lấy tin nhắn:', error);
        } finally {
            set({ messagesLoading: false });
        }
    },

    handleSendDirectMessage: async (
        recipientId: string,
        content: string,
        conversationId: string
    ) => {
        const currentUser = useAuthenticationStore.getState().user;
        const tempId = crypto.randomUUID();
        const socket = getSocket();
        if (!get().newMessage.trim() || !get().selectedConversation?._id)
            return;

        set({ newMessage: '' });

        const tempMessage = {
            _id: tempId,
            conversationId,
            content,
            senderId: currentUser?._id,
            createdAt: new Date(),
            status: 'sending',
        };

        set((state) => ({
            messages: [...state.messages, tempMessage],
        }));

        try {
            socket?.emit('send_message', {
                recipientId,
                content,
                conversationId,
                tempId,
            });
        } catch (error) {
            console.error('Không thể gửi tin nhắn:', error);
        }
    },

    handleReceiveMessage: (message: any) => {
        const { tempId, ...realMessage } = message;
        if (message.conversationId === get().selectedConversation?._id) {
            set((state) => {
                const hasTempMessage =
                    tempId && state.messages.some((m: any) => m._id === tempId);
                const hasRealMessage = state.messages.some(
                    (m: any) => m._id === realMessage._id
                );

                let newMessages = state.messages;

                if (hasTempMessage) {
                    newMessages = state.messages.map((m: any) =>
                        m._id === tempId
                            ? { ...realMessage, status: 'sent' }
                            : m
                    );
                } else if (!hasRealMessage) {
                    newMessages = [...state.messages, realMessage];
                }

                return {
                    messages: newMessages,
                    conversations: state.conversations
                        .map((conversation: ConversationInterface) => {
                            if (conversation._id === message.conversationId) {
                                return {
                                    ...conversation,
                                    lastMessage: realMessage,
                                    lastMessageAt: realMessage.createdAt,
                                };
                            }
                            return conversation;
                        })
                        .sort(
                            (
                                a: ConversationInterface,
                                b: ConversationInterface
                            ) =>
                                new Date(b.lastMessageAt).getTime() -
                                new Date(a.lastMessageAt).getTime()
                        ),

                    selectedConversation: {
                        ...state.selectedConversation,
                        lastMessage: realMessage,
                        lastMessageAt: realMessage.createdAt,
                    },
                };
            });

            const currentUser = useAuthenticationStore.getState().user;
            if (realMessage.senderId !== currentUser?._id) {
                get().handleMarkAsRead(message.conversationId);
            }
        }
    },

    handleMarkAsRead: async (conversationId: string) => {
        const socket = getSocket();
        if (!conversationId) return;
        if (!socket) return;

        socket.emit('mark_as_read', conversationId);
    },

    handleMessageSeen: ({ messageId, conversationId }) => {
        // Chỉ cập nhật nếu đang xem đúng cuộc trò chuyện
        if (conversationId !== get().selectedConversation?._id) return;
        set((state) => ({
            messages: state.messages.map((msg: any) =>
                msg._id === messageId ? { ...msg, status: 'seen' } : msg
            ),
        }));
    },

    updateConversationSidebar: (conversationNeedToUpdate: any) => {
        set((state) => {
            let isExist = false;
            const updatedConversations = state.conversations.map(
                (conversation: any) => {
                    if (conversation._id === conversationNeedToUpdate._id) {
                        isExist = true;
                        return conversationNeedToUpdate;
                    }
                    return conversation;
                }
            );

            if (!isExist) {
                updatedConversations.push(conversationNeedToUpdate);
            }

            return {
                conversations: updatedConversations.sort(
                    (a: any, b: any) =>
                        new Date(b.lastMessageAt || b.updatedAt).getTime() -
                        new Date(a.lastMessageAt || a.updatedAt).getTime()
                ),
            };
        });
    },

    openOrCreateDirectConversation: async (friendId: string) => {
        const currentUser = useAuthenticationStore.getState().user;

        // Tìm trong danh sách conversation đã load
        let existing = get().conversations.find(
            (conv: any) =>
                conv.type === 'direct' &&
                conv.participants.some(
                    (p: any) => (p._id ?? p.userId) === friendId
                ) &&
                conv.participants.some(
                    (p: any) => (p._id ?? p.userId) === currentUser?._id
                )
        );

        if (!existing) {
            // Gọi API để tạo mới (backend sẽ tìm hoặc tạo)
            existing = await ConversationService.createConversation('direct', [
                friendId,
            ]);

            // Thêm vào danh sách nếu chưa có
            set((state) => ({
                conversations: [existing, ...state.conversations],
            }));
        }

        set({ selectedConversation: existing });
    },
    clearState: () => {
        set({
            hasMore: true,
            loading: false,
            lastMessageRef: null,
            messages: [],
            newMessage: '',
            conversations: [],
            nextCursor: null,
            selectedConversation: null,
            isInitialized: false,
        });
    },
}));

export default useChatStore;
