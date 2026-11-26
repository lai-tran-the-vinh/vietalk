import { create } from 'zustand';
import ConversationService from '@/services/conversation.service';
import { getSocket } from '@/socket';
import type {
  ConversationInterface,
  ParticipantInterface,
} from '@/interfaces/conversation.interface';
import useAuthenticationStore from './authentication.store';
import useMessageStore from './message.store';
import database from '@/database/index.database';
import type {
  MessageInterface,
  MessageReaction,
  ReplyToMessage,
} from '@/interfaces/message.interface';
import type { ChatStoreInterface, PendingAttachment } from '@/interfaces/chat.interface';
import {
  compressImage,
  getVideoDuration,
  getAudioDuration,
  cacheMediaBlob,
  classifyUploadFile,
  MAX_ATTACHMENTS,
  MAX_FILE_SIZE,
  UPLOAD_URL,
} from '@/helpers/media.utils';
import E2EEService from '@/services/e2ee.service';

const validateUploadFiles = (files: File[]): File[] => {
  const valid: File[] = [];
  const oversizedNames: string[] = [];
  for (const file of files) {
    if (file.size > MAX_FILE_SIZE) {
      oversizedNames.push(file.name);
    } else {
      valid.push(file);
    }
  }
  if (oversizedNames.length > 0) {
    useMessageStore
      .getState()
      .error(`Tập tin vượt quá giới hạn 50MB: ${oversizedNames.slice(0, 2).join(', ')}`);
  }
  return valid;
};

const revokeAttachmentUrls = (items: PendingAttachment[]) => {
  items.forEach((item) => {
    if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
  });
};

const typingTimeouts = new Map<string, ReturnType<typeof setTimeout>>();

const buildReplySnapshots = async (
  replyingMessage: MessageInterface | null,
  conversationId: string,
  recipientId: string,
): Promise<{ localReplyTo: ReplyToMessage | null; socketReplyTo: ReplyToMessage | null }> => {
  if (!replyingMessage || replyingMessage.conversationId !== conversationId) {
    return { localReplyTo: null, socketReplyTo: null };
  }

  const baseReply: ReplyToMessage = {
    messageId: replyingMessage._id,
    senderId: String(replyingMessage.senderId),
    type: replyingMessage.type || 'text',
    content: (replyingMessage.content || '').slice(0, 200),
    isEncrypted: false,
    fileUrl: replyingMessage.fileUrl || replyingMessage.imageUrl,
    fileName: replyingMessage.fileName,
  };

  let socketReply: ReplyToMessage = { ...baseReply };

  if (recipientId && baseReply.content && E2EEService.isInitialized()) {
    const latestUser = useAuthenticationStore.getState().user;
    const encrypted = await E2EEService.encryptMessage(
      baseReply.content,
      recipientId,
      latestUser?._id || '',
    );
    socketReply = {
      ...baseReply,
      content: encrypted.ciphertext,
      isEncrypted: encrypted.isEncrypted,
    };
  }

  return { localReplyTo: baseReply, socketReplyTo: socketReply };
};

const decryptMessageIfNeeded = async (msg: any): Promise<any> => {
  if (!msg || !E2EEService.isInitialized()) return msg;

  let next = msg;

  if (
    next.content &&
    (next.isEncrypted || next.content.includes('-----BEGIN PGP MESSAGE-----'))
  ) {
    try {
      const decrypted = await E2EEService.decryptMessage(next.content);
      next = { ...next, content: decrypted, isEncrypted: false };
    } catch {
      // Giữ nguyên nếu không giải mã được
    }
  }

  if (
    next.replyTo?.content &&
    (next.replyTo.isEncrypted ||
      next.replyTo.content.includes('-----BEGIN PGP MESSAGE-----'))
  ) {
    try {
      const decryptedReply = await E2EEService.decryptMessage(next.replyTo.content);
      next = {
        ...next,
        replyTo: { ...next.replyTo, content: decryptedReply, isEncrypted: false },
      };
    } catch {
      // Giữ nguyên nếu không giải mã được
    }
  }

  return next;
};

const decryptMessages = async (msgs: any[]): Promise<any[]> => {
  if (!E2EEService.isInitialized() || !msgs || msgs.length === 0) return msgs;
  return Promise.all(msgs.map((m) => decryptMessageIfNeeded(m)));
};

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
  searchOpen: false,
  infoOpen: false,
  pendingAttachments: [],
  replyingMessage: null,
  typingUsers: {},

  setSelectedConversation: async (conversation: ConversationInterface) => {
    get().clearPendingFiles();
    set({ replyingMessage: null });

    if (!conversation) {
      set({
        selectedConversation: null,
        messages: [],
        nextCursor: null,
        hasMore: true,
        searchOpen: false,
        infoOpen: false,
      });
      return;
    }

    const conversationId = conversation._id;

    // 1. Render local data NGAY LẬP TỨC — không chờ API
    const localMessages = await database.messages
      .where('conversationId')
      .equals(conversationId)
      .reverse()
      .limit(20)
      .toArray();

    const normalizedLocal = await decryptMessages(
      localMessages.reverse().map((m) => ({ ...m, type: m.type || 'text' })),
    );

    // Nếu local DB còn tin nhắn dạng PGP đã giải mã thành công → cập nhật lại để search nhanh & sạch
    const newlyDecryptedLocal = normalizedLocal.filter(
      (m, idx) =>
        E2EEService.isCiphertext(localMessages[idx]?.content) &&
        !E2EEService.isCiphertext(m.content) &&
        m.content !== E2EEService.UNDECRYPTABLE_TEXT,
    );
    if (newlyDecryptedLocal.length > 0) {
      database.messages.bulkPut(newlyDecryptedLocal).catch(() => {});
    }

    const localNextCursor = (() => {
      const d = normalizedLocal[0]?.createdAt ? new Date(normalizedLocal[0].createdAt) : null;
      return d && !isNaN(d.getTime()) ? d.toISOString() : null;
    })();

    // Set state ngay với local data — UI hiện ra tin nhắn ngay lập tức
    set({
      selectedConversation: conversation,
      messages: normalizedLocal,
      nextCursor: localNextCursor,
      hasMore: localMessages.length >= 20,
      syncing: true, // indicator nhỏ để biết đang sync ngầm
      messagesLoading: false,
    });

    // 2. Sync API ngầm — không block UI
    const lastMessageId = conversation.lastMessage?._id;
    const isLocalUpToDate = !lastMessageId || normalizedLocal.some((m) => m._id === lastMessageId);

    try {
      const data = await ConversationService.getConversationMessages(conversationId, null);
      const normalizedRemote = await decryptMessages(
        data.messages.map((m: any) => ({
          ...m,
          type: m.type || 'text',
        })),
      );

      if (normalizedRemote.length > 0) {
        await database.messages.bulkPut(normalizedRemote);
      }

      // Chỉ cập nhật UI nếu người dùng vẫn đang xem hội thoại này
      const currentState = get();
      if (currentState.selectedConversation?._id !== conversationId) return;

      if (!isLocalUpToDate) {
        // Local thiếu tin mới → replace toàn bộ
        set({
          messages: normalizedRemote,
          nextCursor: data.nextCursor,
          hasMore: !!data.nextCursor,
          syncing: false,
        });
      } else {
        // Local đã cập nhật → chỉ merge tin bị sót (nếu có)
        const newMsgs = normalizedRemote.filter(
          (remoteMessage: MessageInterface) =>
            !currentState.messages.some(
              (currentMessage: MessageInterface) => currentMessage._id === remoteMessage._id,
            ),
        );
        if (newMsgs.length > 0) {
          const allMessages = [...currentState.messages, ...newMsgs];
          allMessages.sort(
            (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
          );
          set({ messages: allMessages, nextCursor: data.nextCursor, hasMore: !!data.nextCursor });
        }
        set({ syncing: false });
      }
    } catch (syncError) {
      console.error('Lỗi đồng bộ tin nhắn ngầm:', syncError);
      set({ syncing: false });
    }
  },

  targetMessageId: null,
  setTargetMessageId: (id: string | null) => {
    set({ targetMessageId: id });
  },

  loadToMessage: async (conversationId: string, messageId: string) => {
    // 1. Nếu tin nhắn đã có sẵn trong state thì không làm gì
    if (get().messages.some((m) => m._id === messageId)) return;

    // 2. Load thêm tin nhắn cũ (local -> server) cho đến khi tìm thấy tin nhắn mục tiêu
    let currentNextCursor = get().nextCursor;
    let found = false;
    let attempts = 0;

    while (!found && currentNextCursor && attempts < 50) {
      await get().getConversationMessages(conversationId, currentNextCursor);
      const state = get();
      found = state.messages.some((m) => m._id === messageId);
      if (state.nextCursor === currentNextCursor) break;
      currentNextCursor = state.nextCursor;
      attempts++;
    }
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

  setSearchOpen: (open: boolean) => {
    set((state) => ({
      searchOpen: open,
      infoOpen: open ? false : state.infoOpen,
    }));
  },

  setInfoOpen: (open: boolean) => {
    set((state) => ({
      infoOpen: open,
      searchOpen: open ? false : state.searchOpen,
    }));
  },

  setReplyingMessage: (message: MessageInterface | null) => {
    set({ replyingMessage: message });
  },

  toggleReaction: (messageId: string, emoji: string) => {
    const currentUserId = useAuthenticationStore.getState().user?._id;
    const socket = getSocket();
    if (!currentUserId || !messageId || !emoji) return;

    // Optimistic UI: cập nhật ngay cảm xúc trên máy mình trước khi server phản hồi
    set((state) => ({
      messages: state.messages.map((msg: MessageInterface) => {
        if (msg._id !== messageId || msg.isRecalled) return msg;
        const nextReactions: MessageReaction[] = [...(msg.reactions || [])];
        const existingIdx = nextReactions.findIndex(
          (r) => String(r.userId) === String(currentUserId),
        );
        if (existingIdx >= 0) {
          if (nextReactions[existingIdx].emoji === emoji) {
            nextReactions.splice(existingIdx, 1);
          } else {
            nextReactions[existingIdx] = { userId: String(currentUserId), emoji };
          }
        } else {
          nextReactions.push({ userId: String(currentUserId), emoji });
        }
        return { ...msg, reactions: nextReactions };
      }),
    }));

    socket?.emit('toggle_reaction', { messageId, emoji });
  },

  handleReactionUpdated: async ({ conversationId, messageId, reactions }) => {
    await database.messages.update(messageId, { reactions }).catch(() => {});

    if (get().selectedConversation?._id === conversationId) {
      set((state) => ({
        messages: state.messages.map((msg: MessageInterface) =>
          msg._id === messageId ? { ...msg, reactions } : msg,
        ),
      }));
    }
  },

  recallMessage: (messageId: string) => {
    const socket = getSocket();
    if (!messageId) return;

    // Optimistic UI: đánh dấu thu hồi ngay
    set((state) => ({
      replyingMessage:
        state.replyingMessage?._id === messageId ? null : state.replyingMessage,
      messages: state.messages.map((msg: MessageInterface) =>
        msg._id === messageId
          ? {
              ...msg,
              isRecalled: true,
              content: '',
              fileUrl: undefined,
              imageUrl: undefined,
              fileName: undefined,
              reactions: [],
            }
          : msg,
      ),
    }));

    socket?.emit('recall_message', { messageId });
  },

  handleMessageRecalled: async ({ conversationId, messageId }) => {
    await database.messages
      .update(messageId, {
        isRecalled: true,
        content: '',
        fileUrl: undefined,
        imageUrl: undefined,
        fileName: undefined,
        reactions: [],
      })
      .catch(() => {});

    set((state) => ({
      replyingMessage:
        state.replyingMessage?._id === messageId ? null : state.replyingMessage,
      messages:
        state.selectedConversation?._id === conversationId
          ? state.messages.map((msg: MessageInterface) =>
              msg._id === messageId
                ? {
                    ...msg,
                    isRecalled: true,
                    content: '',
                    fileUrl: undefined,
                    imageUrl: undefined,
                    fileName: undefined,
                    reactions: [],
                  }
                : msg,
            )
          : state.messages,
    }));
  },

  deleteMessageForMe: (messageId: string) => {
    const socket = getSocket();
    if (!messageId) return;

    database.messages.delete(messageId).catch(() => {});
    set((state) => ({
      replyingMessage:
        state.replyingMessage?._id === messageId ? null : state.replyingMessage,
      messages: state.messages.filter((msg: MessageInterface) => msg._id !== messageId),
    }));

    socket?.emit('delete_message_for_me', { messageId });
  },

  handleMessageDeletedForMe: async ({ conversationId, messageId }) => {
    await database.messages.delete(messageId).catch(() => {});

    if (get().selectedConversation?._id === conversationId) {
      set((state) => ({
        replyingMessage:
          state.replyingMessage?._id === messageId ? null : state.replyingMessage,
        messages: state.messages.filter((msg: MessageInterface) => msg._id !== messageId),
      }));
    }
  },

  emitTyping: (conversationId: string) => {
    if (!conversationId) return;
    getSocket()?.emit('typing', { conversationId });
  },

  emitStopTyping: (conversationId: string) => {
    if (!conversationId) return;
    getSocket()?.emit('stop_typing', { conversationId });
  },

  handleUserTyping: ({ conversationId, userId }) => {
    const currentUserId = useAuthenticationStore.getState().user?._id;
    if (!conversationId || !userId || String(userId) === String(currentUserId)) return;

    const key = `${conversationId}:${userId}`;
    const existingTimer = typingTimeouts.get(key);
    if (existingTimer) clearTimeout(existingTimer);

    // Tự động ẩn sau 5s nếu người kia mất mạng đột ngột không kịp gửi stop_typing
    typingTimeouts.set(
      key,
      setTimeout(() => {
        typingTimeouts.delete(key);
        get().handleUserStopTyping({ conversationId, userId });
      }, 5000),
    );

    set((state) => {
      const current = state.typingUsers[conversationId] || [];
      if (current.includes(userId)) return state;
      return {
        typingUsers: {
          ...state.typingUsers,
          [conversationId]: [...current, userId],
        },
      };
    });
  },

  handleUserStopTyping: ({ conversationId, userId }) => {
    if (!conversationId || !userId) return;
    const key = `${conversationId}:${userId}`;
    const existingTimer = typingTimeouts.get(key);
    if (existingTimer) {
      clearTimeout(existingTimer);
      typingTimeouts.delete(key);
    }

    set((state) => {
      const current = state.typingUsers[conversationId];
      if (!current || !current.includes(userId)) return state;
      return {
        typingUsers: {
          ...state.typingUsers,
          [conversationId]: current.filter((id) => id !== userId),
        },
      };
    });
  },

  addPendingFiles: (files: File[], forcedType?: 'image' | 'video' | 'file') => {
    const valid = validateUploadFiles(files);
    if (valid.length === 0) return;

    set((state) => {
      const remaining = MAX_ATTACHMENTS - state.pendingAttachments.length;
      if (remaining <= 0) {
        useMessageStore
          .getState()
          .warning(`Tối đa ${MAX_ATTACHMENTS} tập tin trong một lần gửi.`);
        return state;
      }
      const accepted = valid.slice(0, remaining);
      if (valid.length > remaining) {
        useMessageStore
          .getState()
          .warning(`Chỉ thêm được tối đa ${MAX_ATTACHMENTS} tập tin mỗi lần gửi.`);
      }
      const nextItems: PendingAttachment[] = accepted.map((file) => {
        const type = forcedType || classifyUploadFile(file);
        return {
          id: crypto.randomUUID(),
          file,
          type,
          previewUrl: type === 'image' || type === 'video' ? URL.createObjectURL(file) : undefined,
        };
      });
      return { pendingAttachments: [...state.pendingAttachments, ...nextItems] };
    });
  },

  removePendingFile: (id: string) => {
    set((state) => {
      const target = state.pendingAttachments.find((item) => item.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return { pendingAttachments: state.pendingAttachments.filter((item) => item.id !== id) };
    });
  },

  clearPendingFiles: () => {
    const current = get().pendingAttachments;
    if (current.length === 0) return;
    revokeAttachmentUrls(current);
    set({ pendingAttachments: [] });
  },

  quickSendDroppedFiles: (files: File[], conversationId: string, recipientId: string) => {
    const valid = validateUploadFiles(files);
    if (valid.length === 0) return;

    const toSend = valid.slice(0, MAX_ATTACHMENTS);
    if (valid.length > MAX_ATTACHMENTS) {
      useMessageStore
        .getState()
        .warning(`Chỉ gửi nhanh tối đa ${MAX_ATTACHMENTS} tập tin cùng lúc.`);
    }

    for (const file of toSend) {
      get().handleSendMedia({
        file,
        type: classifyUploadFile(file),
        uploadUrl: UPLOAD_URL,
        conversationId,
        recipientId,
      });
    }
  },

  sendPendingAttachments: async (conversationId: string, recipientId: string, rawText: string) => {
    const text = rawText.trim();
    const attachmentsToSend = [...get().pendingAttachments];
    if (!text && attachmentsToSend.length === 0) return;

    if (attachmentsToSend.length > 0) {
      get().clearPendingFiles();
    }

    if (attachmentsToSend.length === 1 && attachmentsToSend[0].type !== 'file') {
      const item = attachmentsToSend[0];
      await get().handleSendMedia({
        file: item.file,
        type: item.type,
        uploadUrl: UPLOAD_URL,
        conversationId,
        recipientId,
        caption: text || undefined,
      });
    } else if (attachmentsToSend.length > 0) {
      for (const item of attachmentsToSend) {
        await get().handleSendMedia({
          file: item.file,
          type: item.type,
          uploadUrl: UPLOAD_URL,
          conversationId,
          recipientId,
        });
      }
      if (text) {
        await get().handleSendDirectMessage(recipientId, text, conversationId);
      }
    } else if (text) {
      await get().handleSendDirectMessage(recipientId, text, conversationId);
    }
  },

  getAllConversations: async (force = false) => {
    if (get().isInitialized && !force) return;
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
      if (E2EEService.isInitialized()) {
        for (const conv of remoteConversations) {
          if (
            conv.lastMessage?.content &&
            (conv.lastMessage.isEncrypted ||
              conv.lastMessage.content.includes('-----BEGIN PGP MESSAGE-----'))
          ) {
            conv.lastMessage.content = await E2EEService.decryptMessage(conv.lastMessage.content);
            conv.lastMessage.isEncrypted = false;
          }
        }
      }

      set({ conversations: remoteConversations });
      await database.conversations.clear();
      await database.conversations.bulkPut(remoteConversations);
    } catch (error) {
      console.error('Có lỗi xảy ra khi lấy các đoạn hội thoại:', error);
    } finally {
      set({ loading: false, isInitialized: true });
    }
  },

  addNewConversation: async (conversation: any) => {
    if (!conversation?._id) return;

    if (
      conversation.lastMessage?.content &&
      (conversation.lastMessage.isEncrypted ||
        conversation.lastMessage.content.includes('-----BEGIN PGP MESSAGE-----')) &&
      E2EEService.isInitialized()
    ) {
      conversation.lastMessage.content = await E2EEService.decryptMessage(
        conversation.lastMessage.content,
      );
      conversation.lastMessage.isEncrypted = false;
    }

    await database.conversations.put(conversation);

    set((state) => {
      let isExist = false;
      const updatedConversations = state.conversations.map((c: any) => {
        if (c._id === conversation._id) {
          isExist = true;
          return conversation;
        }
        return c;
      });

      if (!isExist) {
        updatedConversations.unshift(conversation);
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
      // Chỉ hiện loading spinner ở trên đầu nếu đang load thêm tin nhắn cũ (lazy load)
      if (cursor) {
        set({ messagesLoading: true });
      }

      // 1. Thử lấy từ Local Database trước
      let localMessages: any[] = [];
      if (!cursor) {
        // Load 20 tin mới nhất từ local
        localMessages = await database.messages
          .where('conversationId')
          .equals(conversationId)
          .reverse()
          .limit(20)
          .toArray();
      } else {
        // cursor là ISO date string, lọc tin nhắn cũ hơn mốc thời gian đó
        const cursorDate = new Date(cursor);
        if (!isNaN(cursorDate.getTime())) {
          localMessages = await database.messages
            .where('conversationId')
            .equals(conversationId)
            .and((m) => new Date(m.createdAt) < cursorDate)
            .reverse()
            .limit(20)
            .toArray();
        }
      }

      if (localMessages.length > 0) {
        const normalizedLocal = await decryptMessages(
          localMessages.reverse().map((m) => ({ ...m, type: m.type || 'text' })),
        );
        const newMessages = cursor ? [...normalizedLocal, ...get().messages] : normalizedLocal;

        set({
          messages: newMessages,
          // cursor là ISO date của tin nhắn cũ nhất, cần validate trước khi gửi lên API
          nextCursor: (() => {
            const d = normalizedLocal[0]?.createdAt ? new Date(normalizedLocal[0].createdAt) : null;
            return d && !isNaN(d.getTime()) ? d.toISOString() : null;
          })(),
          // Nếu local trả về ít hơn 20 tin thì chắc chắn không còn tin cũ hơn
          hasMore: localMessages.length >= 20,
          syncing: false,
          messagesLoading: false,
        });

        // Nếu là load lần đầu (!cursor), sync với server trong khi vẫn hiển thị data local
        if (!cursor) {
          try {
            const data = await ConversationService.getConversationMessages(conversationId, null);
            const normalizedRemote = await decryptMessages(
              data.messages.map((m: any) => ({
                ...m,
                type: m.type || 'text',
              })),
            );
            set({
              messages: normalizedRemote,
              nextCursor: data.nextCursor,
              hasMore: !!data.nextCursor,
              syncing: false,
            });
            await database.messages.bulkPut(normalizedRemote);
          } catch (syncError) {
            console.error('Lỗi đồng bộ tin nhắn:', syncError);
            set({ syncing: false });
          }
        } else {
          set({ syncing: false });
        }
        return;
      }

      // 2. Nếu local không có hoặc đang load tiếp, lúc này mới gọi API và hiện loading nếu cần
      if (!cursor) {
        set({ messagesLoading: true });
      }

      const data = await ConversationService.getConversationMessages(conversationId, cursor);
      const normalizedMessages = await decryptMessages(
        data.messages.map((m: any) => ({
          ...m,
          type: m.type || 'text',
        })),
      );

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

    const currentReplying = get().replyingMessage;
    const { localReplyTo, socketReplyTo } = await buildReplySnapshots(
      currentReplying,
      conversationId,
      recipientId,
    );
    if (localReplyTo) {
      set({ replyingMessage: null });
    }

    const tempMessage: MessageInterface = {
      _id: tempId,
      conversationId,
      content,
      type: 'text',
      senderId: currentUser?._id as string,
      replyTo: localReplyTo,
      reactions: [],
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
        .map((conv: ConversationInterface) =>
          conv._id === conversationId
            ? {
                ...conv,
                lastMessage: tempMessage,
                lastMessageAt: tempMessage.createdAt,
              }
            : conv,
        )
        .sort(
          (a: ConversationInterface, b: ConversationInterface) =>
            new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime(),
        ),
    }));

    try {
      // Encrypt content if E2EE available (only for direct messages - recipientId exists)
      let encryptedContent = content;
      let isEncrypted = false;
      const latestUser = useAuthenticationStore.getState().user;
      if (recipientId && !E2EEService.isInitialized() && latestUser) {
        await E2EEService.initialize(
          latestUser._id,
          latestUser.email,
          latestUser.displayName,
        ).catch(console.error);
      }
      if (recipientId && E2EEService.isInitialized()) {
        const result = await E2EEService.encryptMessage(
          content,
          recipientId,
          latestUser?._id || '',
        );
        encryptedContent = result.ciphertext;
        isEncrypted = result.isEncrypted;
      }
      socket?.emit('send_message', {
        recipientId,
        content: encryptedContent,
        conversationId,
        tempId,
        type: 'text',
        isEncrypted,
        ...(socketReplyTo ? { replyTo: socketReplyTo } : {}),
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

  // ─── Gửi Sticker tức thì (không cần upload) ────────────────────────────────
  handleSendSticker: async (recipientId: string, stickerUrl: string, conversationId: string) => {
    const currentUser = useAuthenticationStore.getState().user;
    const tempId = crypto.randomUUID();
    const socket = getSocket();
    if (!stickerUrl || !conversationId) return;

    const currentReplying = get().replyingMessage;
    const { localReplyTo, socketReplyTo } = await buildReplySnapshots(
      currentReplying,
      conversationId,
      recipientId,
    );
    if (localReplyTo) {
      set({ replyingMessage: null });
    }

    const tempMessage: MessageInterface = {
      _id: tempId,
      conversationId,
      content: '',
      type: 'sticker',
      fileUrl: stickerUrl,
      senderId: currentUser?._id as string,
      replyTo: localReplyTo,
      reactions: [],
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
        .map((conv: ConversationInterface) =>
          conv._id === conversationId
            ? {
                ...conv,
                lastMessage: tempMessage,
                lastMessageAt: tempMessage.createdAt,
              }
            : conv,
        )
        .sort(
          (a: ConversationInterface, b: ConversationInterface) =>
            new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime(),
        ),
    }));

    try {
      socket?.emit('send_message', {
        recipientId,
        content: '',
        conversationId,
        tempId,
        type: 'sticker',
        fileUrl: stickerUrl,
        ...(socketReplyTo ? { replyTo: socketReplyTo } : {}),
      });
    } catch (error) {
      console.error('Không thể gửi sticker:', error);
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
  handleSendMedia: async ({
    file,
    type,
    uploadUrl,
    conversationId,
    recipientId,
    caption,
    duration: initialDuration,
  }) => {
    const currentUser = useAuthenticationStore.getState().user;
    const tempId = crypto.randomUUID();
    const socket = getSocket();

    // 1. Compressing – tạo tempMessage với status 'compressing'
    const currentReplying = get().replyingMessage;
    const { localReplyTo, socketReplyTo } = await buildReplySnapshots(
      currentReplying,
      conversationId,
      recipientId,
    );
    if (localReplyTo) {
      set({ replyingMessage: null });
    }

    let compressedBlob: Blob = file;
    let mimeType = file.type;
    let fileName = file.name;
    let duration: number | undefined = initialDuration;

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
      replyTo: localReplyTo,
      reactions: [],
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
        const detectedDuration = await getAudioDuration(file);
        duration = detectedDuration > 0 ? detectedDuration : initialDuration || 1;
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
        const failedMsg: Partial<MessageInterface> = {
          status: 'failed',
          uploadProgress: undefined,
        };
        await database.messages.update(tempId, failedMsg);
        set((state) => ({
          messages: state.messages.map((m) => (m._id === tempId ? { ...m, ...failedMsg } : m)),
        }));
        return;
      }

      // 4. Gửi qua socket với Cloud URL
      const sendingMsg = {
        status: 'sending' as const,
        uploadProgress: undefined,
      };
      await database.messages.update(tempId, sendingMsg);
      set((state) => ({
        messages: state.messages.map((m) => (m._id === tempId ? { ...m, ...sendingMsg } : m)),
      }));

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
        ...(socketReplyTo ? { replyTo: socketReplyTo } : {}),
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

    // Ẩn ngay trạng thái "đang soạn tin..." khi nhận được tin nhắn mới từ người đó
    if (realMessage.conversationId && realMessage.senderId) {
      get().handleUserStopTyping({
        conversationId: String(realMessage.conversationId),
        userId: String(realMessage.senderId),
      });
    }

    // Decrypt E2EE content & quoted reply preview
    const decryptedMsg = await decryptMessageIfNeeded(realMessage);
    Object.assign(realMessage, decryptedMsg);

    let conversationExists = true;

    await database.transaction('rw', [database.messages, database.conversations], async () => {
      let tempMsg = undefined;
      if (tempId) {
        tempMsg = await database.messages.get(tempId);
        await database.messages.delete(tempId);
      }
      await database.messages.put({ ...tempMsg, ...realMessage, status: 'sent' });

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
      // Force refresh — bypass isInitialized guard vì conversation chưa có trong local DB
      set({ isInitialized: false });
      get().getAllConversations(); // fire-and-forget, không block UI update
      // KHÔNG return sớm — vẫn cần update messages state bên dưới
    }

    if (message.conversationId === get().selectedConversation?._id) {
      set((state) => {
        const hasTempMessage = tempId && state.messages.some((m: any) => m._id === tempId);
        const hasRealMessage = state.messages.some((m: any) => m._id === realMessage._id);

        let newMessages = state.messages;

        if (hasTempMessage) {
          newMessages = state.messages.map((m: any) =>
            m._id === tempId ? { ...m, ...realMessage, status: 'sent' } : m,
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

  handleMessageSeen: async ({ messageId, conversationId, seenBy }) => {
    await database.transaction('rw', [database.messages, database.conversations], async () => {
      await database.messages.update(messageId, { status: 'seen' });
      if (seenBy) {
        await database.conversations.update(conversationId, { seenBy });
      }
    });

    set((state) => ({
      messages: state.messages.map((msg: any) =>
        msg._id === messageId ? { ...msg, status: 'seen' } : msg,
      ),
      conversations: state.conversations.map((conv: any) =>
        conv._id === conversationId ? { ...conv, seenBy: seenBy ?? conv.seenBy } : conv,
      ),
      selectedConversation:
        state.selectedConversation?._id === conversationId
          ? { ...state.selectedConversation, seenBy: seenBy ?? state.selectedConversation.seenBy }
          : state.selectedConversation,
    }));
  },

  updateConversationSidebar: async (conversationNeedToUpdate: any) => {
    // Ghi lastMessage vào database.messages ngay khi nhận notification
    const lastMsg = conversationNeedToUpdate?.lastMessage;
    if (lastMsg?._id) {
      if (
        lastMsg.content &&
        (lastMsg.isEncrypted || lastMsg.content.includes('-----BEGIN PGP MESSAGE-----')) &&
        E2EEService.isInitialized()
      ) {
        lastMsg.content = await E2EEService.decryptMessage(lastMsg.content);
        lastMsg.isEncrypted = false;
      }

      await database.messages.put({
        ...lastMsg,
        conversationId: lastMsg.conversationId || conversationNeedToUpdate._id,
        type: lastMsg.type || 'text',
        status: lastMsg.status || 'sent',
      });
    }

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

  handleDeleteConversation: async (conversationId: string) => {
    try {
      await ConversationService.deleteConversation(conversationId);

      await database.transaction('rw', [database.messages, database.conversations], async () => {
        await database.conversations.delete(conversationId);
        await database.messages.where('conversationId').equals(conversationId).delete();
      });

      set((state) => ({
        conversations: state.conversations.filter((c) => c._id !== conversationId),
        selectedConversation:
          state.selectedConversation?._id === conversationId ? null : state.selectedConversation,
        messages: state.selectedConversation?._id === conversationId ? [] : state.messages,
      }));
    } catch (error) {
      console.error('Lỗi khi xóa hội thoại:', error);
      throw error;
    }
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
      // Ghi vào IndexedDB ngay để handleReceiveMessage tìm thấy khi nhận tin nhắn đầu tiên
      await database.conversations.put(existing);
      set((state) => ({
        conversations: [existing, ...state.conversations],
      }));
    }

    await get().setSelectedConversation(existing);
  },

  clearState: () => {
    get().clearPendingFiles();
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
      searchOpen: false,
      infoOpen: false,
      pendingAttachments: [],
      replyingMessage: null,
      typingUsers: {},
    });
  },
}));

export default useChatStore;
