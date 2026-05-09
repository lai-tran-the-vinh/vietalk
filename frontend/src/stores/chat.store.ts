import { create } from 'zustand';
import ConversationService from '@/services/conversation.service';
import { getSocket } from '@/socket';
import type {
  ConversationInterface,
  ParticipantInterface,
} from '@/interfaces/conversation.interface';
import useAuthenticationStore from './authentication.store';
import database from '@/database/index.database';
import type { MessageInterface } from '@/interfaces/message.interface';
import type { MessageType } from '@/types/message.type';
import {
  compressImage,
  getVideoDuration,
  getAudioDuration,
  cacheMediaBlob,
} from '@/helpers/media.utils';

// ─── Interfaces ───────────────────────────────────────────────────────────────

export interface SendMediaOptions {
  file: File;
  type: MessageType;
  /** Upload URL (endpoint REST hoặc Cloud storage signed URL) */
  uploadUrl: string;
  conversationId: string;
  recipientId: string;
  caption?: string;
}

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
  syncing: boolean;
  targetMessageId: string | null;
  setTargetMessageId: (id: string | null) => void;

  setMessages: (messages: any[]) => void;
  setNewMessage: (newMessage: string) => void;
  setHasMore: (hasMore: boolean) => void;
  setNextCursor: (nextCursor: string | null) => void;
  setSelectedConversation: (conversation: any) => void;
  getAllConversations: () => Promise<void>;
  updateUserStatus: (userId: string, isOnline: boolean, lastOnlineAt?: Date) => void;
  getConversationMessages: (conversationId: string, cursor: string | null) => Promise<void>;
  handleSendDirectMessage: (
    recipientId: string,
    content: string,
    conversationId: string,
  ) => Promise<void>;
  /** Gửi media (ảnh/video/voice) với optimistic UI + progress bar */
  handleSendMedia: (options: SendMediaOptions) => Promise<void>;
  handleReceiveMessage: (message: any) => void;
  handleMarkAsRead: (conversationId: string) => Promise<void>;
  handleMessageSeen: (data: { messageId: string; conversationId: string }) => void;
  updateConversationSidebar: (conversationNeedToUpdate: any) => void;
  openOrCreateDirectConversation: (friendId: string) => Promise<void>;
  /** Cập nhật tiến trình upload của một tin nhắn tạm */
  updateUploadProgress: (tempId: string, progress: number) => void;
  clearState: () => void;
}

// ─── Store ────────────────────────────────────────────────────────────────────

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
  syncing: false,

  setSelectedConversation: (conversation: any) => {
    set({ selectedConversation: conversation });
  },

  targetMessageId: null,
  setTargetMessageId: (id: string | null) => {
    set({ targetMessageId: id });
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
    if (get().isInitialized) return;
    try {
      const localConversations = await database.conversations
        .orderBy('lastMessageAt')
        .reverse()
        .toArray();

      if (localConversations.length > 0) {
        set({ conversations: localConversations });
      } else {
        set({ loading: true });
      }

      const remoteConversations = await ConversationService.getAllConversations();

      set({ conversations: remoteConversations });
      await database.conversations.clear();
      await database.conversations.bulkPut(remoteConversations);
    } catch (error) {
      console.error('Có lỗi xảy ra khi lấy các đoạn hội thoại:', error);
    } finally {
      set({ loading: false, isInitialized: true });
    }
  },

  updateUserStatus: (userId, isOnline, lastOnlineAt) => {
    set((state) => ({
      conversations: state.conversations.map((conversation: ConversationInterface) => ({
        ...conversation,
        participants: conversation.participants.map((participant: ParticipantInterface) =>
          participant._id === userId
            ? {
                ...participant,
                isOnline,
                lastOnlineAt: isOnline ? participant.lastOnlineAt : lastOnlineAt || new Date(),
              }
            : participant,
        ),
      })),
      selectedConversation: state.selectedConversation && {
        ...state.selectedConversation,
        participants: state.selectedConversation.participants.map(
          (participant: ParticipantInterface) =>
            participant._id === userId
              ? {
                  ...participant,
                  isOnline,
                  lastOnlineAt: isOnline ? participant.lastOnlineAt : lastOnlineAt || new Date(),
                }
              : participant,
        ),
      },
    }));
  },

  getConversationMessages: async (conversationId: string, cursor: string | null = null) => {
    if (!conversationId || get().messagesLoading) return;

    try {
      if (!cursor) {
        const localMessages = await database.messages
          .where('conversationId')
          .equals(conversationId)
          .reverse()
          .limit(20)
          .toArray();

        if (localMessages.length > 0) {
          // Fallback: đảm bảo type luôn có giá trị khi hiển thị
          set({
            messages: localMessages.reverse().map((m) => ({ ...m, type: m.type || 'text' })),
            syncing: true,
          });
        } else {
          set({ messagesLoading: true });
        }
      } else {
        set({ messagesLoading: true });
      }

      const data = await ConversationService.getConversationMessages(conversationId, cursor);

      // Normalize type cho messages từ API
      const normalizedMessages = data.messages.map((m: any) => ({
        ...m,
        type: m.type || 'text',
      }));

      const newMessages = cursor ? [...normalizedMessages, ...get().messages] : normalizedMessages;

      set({
        messages: newMessages,
        lastMessageRef: data.messages[data.messages.length - 1],
        nextCursor: data.nextCursor,
        hasMore: !!data.nextCursor,
      });

      if (normalizedMessages.length > 0) {
        await database.messages.bulkPut(normalizedMessages);
      }
    } catch (error) {
      console.error('Có lỗi xảy ra khi lấy tin nhắn:', error);
    } finally {
      set({ messagesLoading: false, syncing: false });
    }
  },

  // ─── Gửi tin nhắn văn bản ──────────────────────────────────────────────────
  handleSendDirectMessage: async (recipientId: string, content: string, conversationId: string) => {
    const currentUser = useAuthenticationStore.getState().user;
    const tempId = crypto.randomUUID();
    const socket = getSocket();
    if (!content.trim() || !conversationId) return;

    const tempMessage: MessageInterface = {
      _id: tempId,
      conversationId,
      content,
      type: 'text',
      senderId: currentUser?._id as string,
      createdAt: new Date(),
      status: 'sending',
    };

    await database.transaction('rw', [database.messages, database.conversations], async () => {
      await database.messages.add(tempMessage);
      await database.conversations.update(conversationId, {
        lastMessage: tempMessage,
        lastMessageAt: tempMessage.createdAt,
      });
    });

    set((state) => ({
      messages: [...state.messages, tempMessage],
      conversations: state.conversations
        .map((conv: any) =>
          conv._id === conversationId
            ? {
                ...conv,
                lastMessage: tempMessage,
                lastMessageAt: tempMessage.createdAt,
              }
            : conv,
        )
        .sort(
          (a: any, b: any) =>
            new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime(),
        ),
    }));

    try {
      socket?.emit('send_message', {
        recipientId,
        content,
        conversationId,
        tempId,
        type: 'text',
      });
    } catch (error) {
      console.error('Không thể gửi tin nhắn:', error);
      const failedMessage = { ...tempMessage, status: 'failed' as const };
      await database.messages.put(failedMessage);
      set((state) => ({
        messages: state.messages.map((m) => (m._id === tempId ? failedMessage : m)),
      }));
    }
  },

  // ─── Cập nhật tiến trình upload ────────────────────────────────────────────
  updateUploadProgress: (tempId: string, progress: number) => {
    set((state) => ({
      messages: state.messages.map((m) =>
        m._id === tempId ? { ...m, uploadProgress: progress } : m,
      ),
    }));
  },

  // ─── Gửi multimedia (Optimistic UI + Background Upload) ───────────────────
  handleSendMedia: async ({ file, type, uploadUrl, conversationId, recipientId, caption }) => {
    const currentUser = useAuthenticationStore.getState().user;
    const tempId = crypto.randomUUID();
    const socket = getSocket();

    // 1. Compressing – tạo tempMessage với status 'compressing'
    let compressedBlob: Blob = file;
    let mimeType = file.type;
    let fileName = file.name;
    let duration: number | undefined;

    const compressingMsg: MessageInterface = {
      _id: tempId,
      conversationId,
      senderId: currentUser?._id as string,
      type,
      content: caption ?? '',
      status: 'compressing',
      fileBlob: file,
      fileName: file.name,
      fileSize: file.size,
      mimeType: file.type,
      createdAt: new Date(),
      uploadProgress: 0,
    };

    // Hiển thị ngay lập tức
    await database.messages.add(compressingMsg);
    set((state) => ({
      messages: [...state.messages, compressingMsg],
      conversations: state.conversations
        .map((conv: any) =>
          conv._id === conversationId
            ? { ...conv, lastMessage: compressingMsg, lastMessageAt: compressingMsg.createdAt }
            : conv,
        )
        .sort(
          (a: any, b: any) =>
            new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime(),
        ),
    }));

    try {
      // 2. Nén file
      if (type === 'image') {
        const compressed = await compressImage(file);
        compressedBlob = compressed.blob;
        mimeType = compressed.mimeType;
        fileName = compressed.fileName;
      } else if (type === 'video') {
        duration = await getVideoDuration(file);
        // Video: giữ nguyên, chỉ lấy metadata
        compressedBlob = file;
      } else if (type === 'voice') {
        duration = await getAudioDuration(file);
        compressedBlob = file;
      }

      // Cập nhật blob đã nén vào local
      // const localUrl = URL.createObjectURL(compressedBlob);
      const updatedCompressing: Partial<MessageInterface> = {
        status: 'uploading',
        fileBlob: compressedBlob,
        mimeType,
        fileName,
        duration,
        uploadProgress: 0,
      };

      await database.messages.update(tempId, updatedCompressing);
      set((state) => ({
        messages: state.messages.map((m) =>
          m._id === tempId ? { ...m, ...updatedCompressing, fileBlob: compressedBlob } : m,
        ),
      }));

      // 3. Upload lên Cloud với progress
      let cloudUrl = '';
      try {
        const formData = new FormData();
        formData.append('file', compressedBlob, fileName);
        formData.append('type', type);

        cloudUrl = await new Promise<string>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.upload.addEventListener('progress', (e) => {
            if (e.lengthComputable) {
              const percent = Math.round((e.loaded / e.total) * 100);
              get().updateUploadProgress(tempId, percent);
              database.messages.update(tempId, { uploadProgress: percent });
            }
          });
          xhr.addEventListener('load', () => {
            if (xhr.status >= 200 && xhr.status < 300) {
              try {
                const data = JSON.parse(xhr.responseText);
                resolve(data.url || data.fileUrl || data.secure_url || '');
              } catch {
                resolve('');
              }
            } else {
              reject(new Error(`Upload failed: ${xhr.status}`));
            }
          });
          xhr.addEventListener('error', () => reject(new Error('Network error')));
          xhr.open('POST', uploadUrl);

          const token = useAuthenticationStore.getState().accessToken;
          if (token) {
            xhr.setRequestHeader('Authorization', `Bearer ${token}`);
          }

          xhr.send(formData);
        });
      } catch (_uploadErr) {
        // Upload thất bại – đánh dấu failed nhưng vẫn giữ blob local
        const failedMsg: Partial<MessageInterface> = { status: 'failed', uploadProgress: undefined };
        await database.messages.update(tempId, failedMsg);
        set((state) => ({
          messages: state.messages.map((m) => (m._id === tempId ? { ...m, ...failedMsg } : m)),
        }));
        return;
      }

      // 4. Gửi qua socket với Cloud URL
      socket?.emit('send_message', {
        recipientId,
        conversationId,
        tempId,
        content: caption ?? '',
        type,
        fileUrl: cloudUrl,
        fileName,
        fileSize: compressedBlob.size,
        mimeType,
        duration,
      });
    } catch (error) {
      console.error('[handleSendMedia] Lỗi:', error);
      const failedMsg: Partial<MessageInterface> = { status: 'failed' };
      await database.messages.update(tempId, failedMsg);
      set((state) => ({
        messages: state.messages.map((m) => (m._id === tempId ? { ...m, status: 'failed' } : m)),
      }));
    }
  },

  // ─── Nhận tin nhắn (có cache background cho media) ────────────────────────
  handleReceiveMessage: async (message: any) => {
    const { tempId, ...realMessage } = message;

    // Normalize type
    if (!realMessage.type) realMessage.type = 'text';

    let conversationExists = true;

    await database.transaction('rw', [database.messages, database.conversations], async () => {
      if (tempId) {
        await database.messages.delete(tempId);
      }
      await database.messages.put({ ...realMessage, status: 'sent' });

      const conversation = await database.conversations.get(message.conversationId);
      if (conversation) {
        await database.conversations.update(message.conversationId, {
          lastMessage: realMessage,
          lastMessageAt: realMessage.createdAt,
        });
      } else {
        conversationExists = false;
      }
    });

    // Background caching media từ người khác
    if (realMessage.fileUrl && realMessage._id) {
      cacheMediaBlob(realMessage._id, realMessage.fileUrl);
    }

    if (!conversationExists) {
      await get().getAllConversations();
      return;
    }

    if (message.conversationId === get().selectedConversation?._id) {
      set((state) => {
        const hasTempMessage = tempId && state.messages.some((m: any) => m._id === tempId);
        const hasRealMessage = state.messages.some((m: any) => m._id === realMessage._id);

        let newMessages = state.messages;

        if (hasTempMessage) {
          newMessages = state.messages.map((m: any) =>
            m._id === tempId ? { ...realMessage, status: 'sent' } : m,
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
              (a: ConversationInterface, b: ConversationInterface) =>
                new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime(),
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
    } else {
      set((state) => ({
        conversations: state.conversations
          .map((conversation: any) => {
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
            (a: any, b: any) =>
              new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime(),
          ),
      }));
    }
  },

  handleMarkAsRead: async (conversationId: string) => {
    const socket = getSocket();
    if (!conversationId) return;
    if (!socket) return;
    socket.emit('mark_as_read', conversationId);
  },

  handleMessageSeen: async ({ messageId, conversationId }) => {
    await database.transaction('rw', [database.messages, database.conversations], async () => {
      await database.messages.update(messageId, { status: 'seen' });
    });

    if (conversationId !== get().selectedConversation?._id) return;
    set((state) => ({
      messages: state.messages.map((msg: any) =>
        msg._id === messageId ? { ...msg, status: 'seen' } : msg,
      ),
    }));
  },

  updateConversationSidebar: async (conversationNeedToUpdate: any) => {
    await database.conversations.put(conversationNeedToUpdate);

    set((state) => {
      let isExist = false;
      const updatedConversations = state.conversations.map((conversation: any) => {
        if (conversation._id === conversationNeedToUpdate._id) {
          isExist = true;
          return conversationNeedToUpdate;
        }
        return conversation;
      });

      if (!isExist) {
        updatedConversations.push(conversationNeedToUpdate);
      }

      return {
        conversations: updatedConversations.sort(
          (a: any, b: any) =>
            new Date(b.lastMessageAt || b.updatedAt).getTime() -
            new Date(a.lastMessageAt || a.updatedAt).getTime(),
        ),
      };
    });
  },

  openOrCreateDirectConversation: async (friendId: string) => {
    const currentUser = useAuthenticationStore.getState().user;

    let existing = get().conversations.find(
      (conv: any) =>
        conv.type === 'direct' &&
        conv.participants.some((p: any) => (p._id ?? p.userId) === friendId) &&
        conv.participants.some((p: any) => (p._id ?? p.userId) === currentUser?._id),
    );

    if (!existing) {
      existing = await ConversationService.createConversation('direct', [friendId]);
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
