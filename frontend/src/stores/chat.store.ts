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

interface SendMessageAckResponse {
  ok: boolean;
  message?: MessageInterface & { tempId?: string };
  error?: string;
  retryable?: boolean;
}

const isRetryableError = (error: unknown): boolean => {
  if (typeof error === 'object' && error !== null && 'retryable' in error) {
    return (error as { retryable?: boolean }).retryable !== false;
  }
  return true;
};

const SEND_ACK_TIMEOUT_MS = 10_000;
const UPLOAD_TIMEOUT_MS = 60_000;
const AUTO_RETRY_WINDOW_MS = 10 * 60 * 1000;
const STALE_PENDING_THRESHOLD_MS = 15_000;

const retryingMessageIds = new Set<string>();
let isFlushingPending = false;
let isSyncingReconnect = false;

const isLocalUnsentStatus = (status?: string) =>
  status === 'failed' || status === 'sending' || status === 'uploading' || status === 'compressing';

const isSocketOnline = () => {
  const socket = getSocket();
  const browserOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  return browserOnline && !!socket && socket.connected;
};

const emitMessageWithAck = (
  payload: Record<string, unknown>,
): Promise<MessageInterface & { tempId?: string }> => {
  const socket = getSocket();
  if (!isSocketOnline() || !socket) {
    return Promise.reject(Object.assign(new Error('OFFLINE'), { retryable: true }));
  }

  return new Promise((resolve, reject) => {
    socket
      .timeout(SEND_ACK_TIMEOUT_MS)
      .emit('send_message', payload, (err: Error | null, res?: SendMessageAckResponse) => {
        if (err) {
          reject(Object.assign(new Error('TIMEOUT'), { retryable: true }));
          return;
        }
        if (!res?.ok || !res.message) {
          reject(
            Object.assign(new Error(res?.error || 'SEND_FAILED'), {
              retryable: res?.retryable ?? true,
            }),
          );
          return;
        }
        resolve(res.message);
      });
  });
};

const uploadBlobWithProgress = (params: {
  blob: Blob;
  fileName: string;
  type: string;
  uploadUrl: string;
  onProgress: (percent: number) => void;
}): Promise<string> => {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return Promise.reject(Object.assign(new Error('OFFLINE'), { retryable: true }));
  }

  const formData = new FormData();
  formData.append('file', params.blob, params.fileName);
  formData.append('type', params.type);

  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.timeout = UPLOAD_TIMEOUT_MS;
    xhr.upload.addEventListener('progress', (e) => {
      if (e.lengthComputable) {
        params.onProgress(Math.round((e.loaded / e.total) * 100));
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
        reject(
          Object.assign(new Error(`Upload failed: ${xhr.status}`), {
            retryable: xhr.status >= 500 || xhr.status === 429,
          }),
        );
      }
    });
    xhr.addEventListener('error', () =>
      reject(Object.assign(new Error('Network error'), { retryable: true })),
    );
    xhr.addEventListener('timeout', () =>
      reject(Object.assign(new Error('Upload timeout'), { retryable: true })),
    );
    xhr.addEventListener('abort', () =>
      reject(Object.assign(new Error('Upload aborted'), { retryable: true })),
    );
    xhr.open('POST', params.uploadUrl);

    const token = useAuthenticationStore.getState().accessToken;
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    xhr.send(formData);
  });
};

const compareMessagesChronologically = (a: MessageInterface, b: MessageInterface): number => {
  const timeA = new Date(a.createdAt).getTime();
  const timeB = new Date(b.createdAt).getTime();
  const safeA = Number.isNaN(timeA) ? 0 : timeA;
  const safeB = Number.isNaN(timeB) ? 0 : timeB;
  if (safeA !== safeB) return safeA - safeB;
  return String(a._id || '').localeCompare(String(b._id || ''));
};

const sortAndDedupeMessages = (messages: MessageInterface[]): MessageInterface[] => {
  const map = new Map<string, MessageInterface>();
  for (const msg of messages) {
    if (!msg?._id) continue;
    const prev = map.get(msg._id);
    if (!prev) {
      map.set(msg._id, msg);
    } else {
      map.set(msg._id, {
        ...prev,
        ...msg,
        fileBlob: msg.fileBlob ?? prev.fileBlob,
      });
    }
  }
  return Array.from(map.values()).sort(compareMessagesChronologically);
};

const loadLocalConversationMessages = async (
  conversationId: string,
  options?: { beforeDate?: Date; limit?: number },
): Promise<{ items: MessageInterface[]; hasMoreLocal: boolean }> => {
  const limit = options?.limit ?? 50;
  const beforeMs = options?.beforeDate?.getTime();
  const allInConv = await database.messages
    .where('conversationId')
    .equals(conversationId)
    .toArray();

  const sorted = allInConv
    .filter((m) => {
      if (beforeMs === undefined || Number.isNaN(beforeMs)) return true;
      const ts = new Date(m.createdAt).getTime();
      return !Number.isNaN(ts) && ts < beforeMs;
    })
    .sort(compareMessagesChronologically);

  const hasMoreLocal = sorted.length > limit;
  return {
    items: sorted.slice(-limit),
    hasMoreLocal,
  };
};

const mergeRemoteWithLocalUnsent = (
  remoteMessages: MessageInterface[],
  currentMessages: MessageInterface[],
): MessageInterface[] => {
  const blobById = new Map<string, Blob>();
  for (const msg of currentMessages) {
    if (msg._id && msg.fileBlob) blobById.set(msg._id, msg.fileBlob);
  }

  const enrichedRemote = remoteMessages.map((m) =>
    !m.fileBlob && blobById.has(m._id) ? { ...m, fileBlob: blobById.get(m._id) } : m,
  );

  const remoteIds = new Set(enrichedRemote.map((m) => m._id));
  const localUnsent = currentMessages.filter(
    (m) => isLocalUnsentStatus(m.status) && !remoteIds.has(m._id),
  );

  return sortAndDedupeMessages([...enrichedRemote, ...localUnsent]);
};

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
  sendImageHD: false,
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

    // 1. Render local data NGAY LẬP TỨC theo đúng thứ tự thời gian createdAt
    const { items: localMessages, hasMoreLocal } = await loadLocalConversationMessages(
      conversationId,
      { limit: 50 },
    );

    const nowMs = Date.now();
    const staleFixedMessages: MessageInterface[] = [];
    const preparedLocal = localMessages.map((m) => {
      const normalized = { ...m, type: m.type || 'text' };
      const createdMs = new Date(normalized.createdAt).getTime();
      const isStalePending =
        (normalized.status === 'sending' ||
          normalized.status === 'uploading' ||
          normalized.status === 'compressing') &&
        !retryingMessageIds.has(normalized._id) &&
        (!isSocketOnline() || nowMs - createdMs > STALE_PENDING_THRESHOLD_MS);

      if (isStalePending) {
        const failedVersion: MessageInterface = {
          ...normalized,
          status: 'failed',
          retryable: normalized.retryable ?? true,
          uploadProgress: undefined,
        };
        staleFixedMessages.push(failedVersion);
        return failedVersion;
      }
      return normalized;
    });

    if (staleFixedMessages.length > 0) {
      database.messages.bulkPut(staleFixedMessages).catch(() => {});
    }

    const normalizedLocal = await decryptMessages(preparedLocal);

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
      hasMore: hasMoreLocal || localMessages.length >= 20,
      syncing: true, // indicator nhỏ để biết đang sync ngầm
      messagesLoading: false,
    });

    // 2. Sync API ngầm — không block UI, luôn chuẩn hóa thứ tự & trạng thái theo server
    try {
      const data = await ConversationService.getConversationMessages(conversationId, null);
      const normalizedRemote = sortAndDedupeMessages(
        await decryptMessages(
          data.messages.map((m: any) => ({
            ...m,
            type: m.type || 'text',
          })),
        ),
      );

      if (normalizedRemote.length > 0) {
        await database.messages.bulkPut(normalizedRemote);
      }

      // Chỉ cập nhật UI nếu người dùng vẫn đang xem hội thoại này
      const currentState = get();
      if (currentState.selectedConversation?._id !== conversationId) return;

      const oldestRemoteMs = normalizedRemote[0]?.createdAt
        ? new Date(normalizedRemote[0].createdAt).getTime()
        : Number.POSITIVE_INFINITY;
      // Giữ lại các tin cũ hơn mà người dùng đã kịp cuộn lên tải trước khi sync xong
      const olderLoaded = currentState.messages.filter((m: MessageInterface) => {
        const ts = new Date(m.createdAt).getTime();
        return !Number.isNaN(ts) && ts < oldestRemoteMs && !isLocalUnsentStatus(m.status);
      });

      const merged = mergeRemoteWithLocalUnsent(
        [...olderLoaded, ...normalizedRemote],
        currentState.messages,
      );

      set({
        messages: merged,
        nextCursor: olderLoaded.length > 0 ? currentState.nextCursor : data.nextCursor,
        hasMore: olderLoaded.length > 0 ? currentState.hasMore : !!data.nextCursor,
        syncing: false,
      });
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

  setSendImageHD: (hd: boolean) => {
    set({ sendImageHD: hd });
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
    const hd = get().sendImageHD;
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
        hd: item.type === 'image' ? hd : undefined,
      });
    } else if (attachmentsToSend.length > 0) {
      for (const item of attachmentsToSend) {
        await get().handleSendMedia({
          file: item.file,
          type: item.type,
          uploadUrl: UPLOAD_URL,
          conversationId,
          recipientId,
          hd: item.type === 'image' ? hd : undefined,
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

  syncOnlineUsers: (onlineUserIds: string[]) => {
    const onlineSet = new Set(onlineUserIds);
    set((state) => ({
      conversations: state.conversations.map((conversation: ConversationInterface) => ({
        ...conversation,
        participants: conversation.participants.map((participant: ParticipantInterface) => ({
          ...participant,
          isOnline: onlineSet.has(participant._id),
        })),
      })),
      selectedConversation: state.selectedConversation && {
        ...state.selectedConversation,
        participants: state.selectedConversation.participants.map(
          (participant: ParticipantInterface) => ({
            ...participant,
            isOnline: onlineSet.has(participant._id),
          }),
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

      // 1. Thử lấy từ Local Database theo đúng thứ tự thời gian createdAt
      let localMessages: MessageInterface[] = [];
      if (!cursor) {
        const res = await loadLocalConversationMessages(conversationId, { limit: 50 });
        localMessages = res.items;
      } else {
        const cursorDate = new Date(cursor);
        if (!isNaN(cursorDate.getTime())) {
          const res = await loadLocalConversationMessages(conversationId, {
            beforeDate: cursorDate,
            limit: 20,
          });
          // Chỉ dùng local cho trang cũ nếu local có đủ 20 tin (tránh sót khoảng trống trên server)
          if (res.items.length >= 20) {
            localMessages = res.items;
          }
        }
      }

      if (localMessages.length > 0) {
        const normalizedLocal = await decryptMessages(
          localMessages.map((m) => ({ ...m, type: m.type || 'text' })),
        );
        const newMessages = cursor
          ? sortAndDedupeMessages([...normalizedLocal, ...get().messages])
          : sortAndDedupeMessages(normalizedLocal);

        set({
          messages: newMessages,
          nextCursor: (() => {
            const oldest = newMessages[0]?.createdAt ? new Date(newMessages[0].createdAt) : null;
            return oldest && !isNaN(oldest.getTime()) ? oldest.toISOString() : null;
          })(),
          hasMore: true,
          syncing: false,
          messagesLoading: false,
        });

        // Nếu là load lần đầu (!cursor), sync với server trong khi vẫn hiển thị data local
        if (!cursor) {
          try {
            const data = await ConversationService.getConversationMessages(conversationId, null);
            const normalizedRemote = sortAndDedupeMessages(
              await decryptMessages(
                data.messages.map((m: any) => ({
                  ...m,
                  type: m.type || 'text',
                })),
              ),
            );
            set((state) => ({
              messages: mergeRemoteWithLocalUnsent(normalizedRemote, state.messages),
              nextCursor: data.nextCursor,
              hasMore: !!data.nextCursor,
              syncing: false,
            }));
            if (normalizedRemote.length > 0) {
              await database.messages.bulkPut(normalizedRemote);
            }
          } catch (syncError) {
            console.error('Lỗi đồng bộ tin nhắn:', syncError);
            set({ syncing: false });
          }
        } else {
          set({ syncing: false });
        }
        return;
      }

      // 2. Nếu local không đủ hoặc đang load tiếp, gọi API và merge đúng thứ tự
      if (!cursor) {
        set({ messagesLoading: true });
      }

      const data = await ConversationService.getConversationMessages(conversationId, cursor);
      const normalizedMessages = sortAndDedupeMessages(
        await decryptMessages(
          data.messages.map((m: any) => ({
            ...m,
            type: m.type || 'text',
          })),
        ),
      );

      const newMessages = cursor
        ? sortAndDedupeMessages([...normalizedMessages, ...get().messages])
        : mergeRemoteWithLocalUnsent(normalizedMessages, get().messages);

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
    if (!content.trim() || !conversationId) return;

    const currentReplying = get().replyingMessage;
    const onlineNow = isSocketOnline();
    const { localReplyTo, socketReplyTo } = onlineNow
      ? await buildReplySnapshots(currentReplying, conversationId, recipientId)
      : {
          localReplyTo:
            currentReplying && currentReplying.conversationId === conversationId
              ? {
                  messageId: currentReplying._id,
                  senderId: String(currentReplying.senderId),
                  type: currentReplying.type || 'text',
                  content: (currentReplying.content || '').slice(0, 200),
                  isEncrypted: false,
                  fileUrl: currentReplying.fileUrl || currentReplying.imageUrl,
                  fileName: currentReplying.fileName,
                }
              : null,
          socketReplyTo: null,
        };
    if (localReplyTo) {
      set({ replyingMessage: null });
    }

    const tempMessage: MessageInterface = {
      _id: tempId,
      conversationId,
      recipientId,
      content,
      type: 'text',
      senderId: currentUser?._id as string,
      replyTo: localReplyTo,
      reactions: [],
      createdAt: new Date(),
      status: onlineNow ? 'sending' : 'failed',
      retryable: true,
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

    // Nếu đang mất mạng, giữ trạng thái failed (retryable: true) để tự gửi lại ngay khi có mạng
    if (!onlineNow) return;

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

      const ackMessage = await emitMessageWithAck({
        recipientId,
        content: encryptedContent,
        conversationId,
        tempId,
        type: 'text',
        isEncrypted,
        ...(socketReplyTo ? { replyTo: socketReplyTo } : {}),
      });
      await get().handleReceiveMessage(ackMessage);
    } catch (error: unknown) {
      console.error('Không thể gửi tin nhắn:', error);
      const failedMessage: MessageInterface = {
        ...tempMessage,
        status: 'failed',
        retryable: isRetryableError(error),
      };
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
    if (!stickerUrl || !conversationId) return;

    const currentReplying = get().replyingMessage;
    const onlineNow = isSocketOnline();
    const { localReplyTo, socketReplyTo } = onlineNow
      ? await buildReplySnapshots(currentReplying, conversationId, recipientId)
      : {
          localReplyTo:
            currentReplying && currentReplying.conversationId === conversationId
              ? {
                  messageId: currentReplying._id,
                  senderId: String(currentReplying.senderId),
                  type: currentReplying.type || 'text',
                  content: (currentReplying.content || '').slice(0, 200),
                  isEncrypted: false,
                  fileUrl: currentReplying.fileUrl || currentReplying.imageUrl,
                  fileName: currentReplying.fileName,
                }
              : null,
          socketReplyTo: null,
        };
    if (localReplyTo) {
      set({ replyingMessage: null });
    }

    const tempMessage: MessageInterface = {
      _id: tempId,
      conversationId,
      recipientId,
      content: '',
      type: 'sticker',
      fileUrl: stickerUrl,
      senderId: currentUser?._id as string,
      replyTo: localReplyTo,
      reactions: [],
      createdAt: new Date(),
      status: onlineNow ? 'sending' : 'failed',
      retryable: true,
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

    if (!onlineNow) return;

    try {
      const ackMessage = await emitMessageWithAck({
        recipientId,
        content: '',
        conversationId,
        tempId,
        type: 'sticker',
        fileUrl: stickerUrl,
        ...(socketReplyTo ? { replyTo: socketReplyTo } : {}),
      });
      await get().handleReceiveMessage(ackMessage);
    } catch (error: unknown) {
      console.error('Không thể gửi sticker:', error);
      const failedMessage: MessageInterface = {
        ...tempMessage,
        status: 'failed',
        retryable: isRetryableError(error),
      };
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
    hd,
  }) => {
    const currentUser = useAuthenticationStore.getState().user;
    const tempId = crypto.randomUUID();

    // 1. Compressing – tạo tempMessage với status 'compressing'
    const currentReplying = get().replyingMessage;
    const onlineNow = isSocketOnline();
    const { localReplyTo, socketReplyTo } = onlineNow
      ? await buildReplySnapshots(currentReplying, conversationId, recipientId)
      : {
          localReplyTo:
            currentReplying && currentReplying.conversationId === conversationId
              ? {
                  messageId: currentReplying._id,
                  senderId: String(currentReplying.senderId),
                  type: currentReplying.type || 'text',
                  content: (currentReplying.content || '').slice(0, 200),
                  isEncrypted: false,
                  fileUrl: currentReplying.fileUrl || currentReplying.imageUrl,
                  fileName: currentReplying.fileName,
                }
              : null,
          socketReplyTo: null,
        };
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
      recipientId,
      senderId: currentUser?._id as string,
      type,
      content: caption ?? '',
      status: 'compressing',
      retryable: true,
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
      // 2. Nén file (chế độ HD giữ nguyên ảnh gốc 4K không nén)
      if (type === 'image') {
        if (hd) {
          compressedBlob = file;
        } else {
          const compressed = await compressImage(file);
          compressedBlob = compressed.blob;
          mimeType = compressed.mimeType;
          fileName = compressed.fileName;
        }
      } else if (type === 'video') {
        duration = await getVideoDuration(file);
        compressedBlob = file;
      } else if (type === 'voice') {
        const detectedDuration = await getAudioDuration(file);
        duration = detectedDuration > 0 ? detectedDuration : initialDuration || 1;
        compressedBlob = file;
      }

      if (!isSocketOnline()) {
        const offlineMsg: Partial<MessageInterface> = {
          status: 'failed',
          retryable: true,
          fileBlob: compressedBlob,
          fileSize: compressedBlob.size,
          mimeType,
          fileName,
          duration,
          uploadProgress: undefined,
        };
        await database.messages.update(tempId, offlineMsg);
        set((state) => ({
          messages: state.messages.map((m) => (m._id === tempId ? { ...m, ...offlineMsg } : m)),
        }));
        return;
      }

      const updatedCompressing: Partial<MessageInterface> = {
        status: 'uploading',
        fileBlob: compressedBlob,
        fileSize: compressedBlob.size,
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

      // 3. Upload lên Cloud với progress & timeout
      let cloudUrl = '';
      try {
        cloudUrl = await uploadBlobWithProgress({
          blob: compressedBlob,
          fileName,
          type,
          uploadUrl,
          onProgress: (percent) => {
            get().updateUploadProgress(tempId, percent);
            database.messages.update(tempId, { uploadProgress: percent });
          },
        });
      } catch (uploadErr: unknown) {
        const failedMsg: Partial<MessageInterface> = {
          status: 'failed',
          retryable: isRetryableError(uploadErr),
          uploadProgress: undefined,
        };
        await database.messages.update(tempId, failedMsg);
        set((state) => ({
          messages: state.messages.map((m) => (m._id === tempId ? { ...m, ...failedMsg } : m)),
        }));
        return;
      }

      // 4. Lưu cloudUrl trước khi emit socket để nếu retry sẽ không phải upload lại Cloudinary
      const sendingMsg: Partial<MessageInterface> = {
        status: 'sending',
        fileUrl: cloudUrl,
        uploadProgress: undefined,
      };
      await database.messages.update(tempId, sendingMsg);
      set((state) => ({
        messages: state.messages.map((m) => (m._id === tempId ? { ...m, ...sendingMsg } : m)),
      }));

      const ackMessage = await emitMessageWithAck({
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
      await get().handleReceiveMessage(ackMessage);
    } catch (error: unknown) {
      console.error('[handleSendMedia] Lỗi:', error);
      const failedMsg: Partial<MessageInterface> = {
        status: 'failed',
        retryable: isRetryableError(error),
        uploadProgress: undefined,
      };
      await database.messages.update(tempId, failedMsg);
      set((state) => ({
        messages: state.messages.map((m) => (m._id === tempId ? { ...m, ...failedMsg } : m)),
      }));
    }
  },

  // ─── Gửi lại một tin nhắn bị lỗi mạng ─────────────────────────────────────
  retryMessage: async (messageId: string, options?: { silent?: boolean }) => {
    if (!messageId || retryingMessageIds.has(messageId)) return;

    const stored =
      (await database.messages.get(messageId)) ||
      get().messages.find((m: MessageInterface) => m._id === messageId);
    if (!stored || stored.status !== 'failed') return;

    if (!isSocketOnline()) {
      if (!options?.silent) {
        useMessageStore.getState().warning('Chưa có kết nối mạng, vui lòng thử lại khi có mạng.');
      }
      return;
    }

    retryingMessageIds.add(messageId);
    const currentUser = useAuthenticationStore.getState().user;

    try {
      // Xác định recipientId nếu là hội thoại 1-1
      let recipientId = stored.recipientId || '';
      if (!recipientId) {
        const conv: ConversationInterface | undefined =
          get().conversations.find(
            (c: ConversationInterface) => c._id === stored.conversationId,
          ) || (await database.conversations.get(stored.conversationId));
        if (conv?.type === 'direct') {
          const peer = conv.participants?.find(
            (p: ParticipantInterface & { userId?: string }) =>
              (p._id ?? p.userId) !== currentUser?._id,
          );
          recipientId = peer?._id ?? (peer as { userId?: string } | undefined)?.userId ?? '';
        }
      }

      // Chuẩn bị lại replyTo (mã hóa nếu là chat 1-1 có E2EE)
      let socketReplyTo: ReplyToMessage | null = stored.replyTo ? { ...stored.replyTo } : null;
      if (
        socketReplyTo?.content &&
        !socketReplyTo.isEncrypted &&
        recipientId &&
        E2EEService.isInitialized()
      ) {
        const encReply = await E2EEService.encryptMessage(
          socketReplyTo.content,
          recipientId,
          currentUser?._id || '',
        );
        socketReplyTo = {
          ...socketReplyTo,
          content: encReply.ciphertext,
          isEncrypted: encReply.isEncrypted,
        };
      }

      const setLocalStatus = async (patch: Partial<MessageInterface>) => {
        await database.messages.update(messageId, patch).catch(() => {});
        set((state) => ({
          messages: state.messages.map((m) => (m._id === messageId ? { ...m, ...patch } : m)),
        }));
      };

      if (stored.type === 'text') {
        await setLocalStatus({ status: 'sending' });

        let encryptedContent = stored.content ?? '';
        let isEncrypted = false;
        if (recipientId && !E2EEService.isInitialized() && currentUser) {
          await E2EEService.initialize(
            currentUser._id,
            currentUser.email,
            currentUser.displayName,
          ).catch(console.error);
        }
        if (recipientId && E2EEService.isInitialized() && encryptedContent) {
          const result = await E2EEService.encryptMessage(
            encryptedContent,
            recipientId,
            currentUser?._id || '',
          );
          encryptedContent = result.ciphertext;
          isEncrypted = result.isEncrypted;
        }

        const ackMessage = await emitMessageWithAck({
          recipientId,
          content: encryptedContent,
          conversationId: stored.conversationId,
          tempId: messageId,
          type: 'text',
          isEncrypted,
          ...(socketReplyTo ? { replyTo: socketReplyTo } : {}),
        });
        await get().handleReceiveMessage(ackMessage);
        return;
      }

      if (stored.type === 'sticker') {
        await setLocalStatus({ status: 'sending' });
        const ackMessage = await emitMessageWithAck({
          recipientId,
          content: '',
          conversationId: stored.conversationId,
          tempId: messageId,
          type: 'sticker',
          fileUrl: stored.fileUrl,
          ...(socketReplyTo ? { replyTo: socketReplyTo } : {}),
        });
        await get().handleReceiveMessage(ackMessage);
        return;
      }

      // Media: nếu đã có fileUrl (đã upload thành công trước đó) thì gửi socket luôn, không upload lại
      let cloudUrl = stored.fileUrl || '';
      if (!cloudUrl) {
        if (!stored.fileBlob) {
          await setLocalStatus({ status: 'failed', retryable: false });
          if (!options?.silent) {
            useMessageStore
              .getState()
              .error('Tệp gốc không còn trong bộ nhớ đệm, vui lòng chọn tệp để gửi lại.');
          }
          return;
        }

        await setLocalStatus({ status: 'uploading', uploadProgress: 0 });
        cloudUrl = await uploadBlobWithProgress({
          blob: stored.fileBlob,
          fileName: stored.fileName || 'attachment',
          type: stored.type,
          uploadUrl: UPLOAD_URL,
          onProgress: (percent) => {
            get().updateUploadProgress(messageId, percent);
            database.messages.update(messageId, { uploadProgress: percent }).catch(() => {});
          },
        });
        await setLocalStatus({ fileUrl: cloudUrl, uploadProgress: undefined });
      }

      await setLocalStatus({ status: 'sending', uploadProgress: undefined });
      const ackMessage = await emitMessageWithAck({
        recipientId,
        conversationId: stored.conversationId,
        tempId: messageId,
        content: stored.content ?? '',
        type: stored.type,
        fileUrl: cloudUrl,
        fileName: stored.fileName,
        fileSize: stored.fileSize ?? stored.fileBlob?.size,
        mimeType: stored.mimeType,
        duration: stored.duration,
        ...(socketReplyTo ? { replyTo: socketReplyTo } : {}),
      });
      await get().handleReceiveMessage(ackMessage);
    } catch (error: unknown) {
      console.error('[retryMessage] Lỗi gửi lại:', error);
      const patch: Partial<MessageInterface> = {
        status: 'failed',
        retryable: isRetryableError(error),
        uploadProgress: undefined,
      };
      await database.messages.update(messageId, patch).catch(() => {});
      set((state) => ({
        messages: state.messages.map((m) => (m._id === messageId ? { ...m, ...patch } : m)),
      }));
    } finally {
      retryingMessageIds.delete(messageId);
    }
  },

  // ─── Tự động gửi lại hàng đợi tin nhắn lỗi mạng khi kết nối lại ────────────
  retryPendingMessages: async () => {
    if (isFlushingPending || !isSocketOnline()) return;
    const currentUserId = useAuthenticationStore.getState().user?._id;
    if (!currentUserId) return;

    isFlushingPending = true;
    try {
      const cutoff = Date.now() - AUTO_RETRY_WINDOW_MS;
      const pending = await database.messages
        .filter(
          (m) =>
            m.senderId === currentUserId &&
            m.status === 'failed' &&
            m.retryable !== false &&
            new Date(m.createdAt).getTime() >= cutoff,
        )
        .toArray();

      pending.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

      for (const msg of pending) {
        if (!isSocketOnline()) break;
        await get().retryMessage(msg._id, { silent: true });
      }
    } catch (error) {
      console.error('[retryPendingMessages] Lỗi:', error);
    } finally {
      isFlushingPending = false;
    }
  },

  // ─── Đồng bộ lại hội thoại & tin nhắn bị lỡ sau khi rớt mạng ───────────────
  syncAfterReconnect: async () => {
    if (isSyncingReconnect || !isSocketOnline()) return;
    isSyncingReconnect = true;

    try {
      // 1. Làm mới danh sách hội thoại + số tin chưa đọc
      await get().getAllConversations(true);

      // 2. Đồng bộ tin nhắn mới nhất của phòng đang mở (giữ nguyên tin đang lỗi ở máy)
      const selected = get().selectedConversation;
      if (selected?._id) {
        const conversationId = selected._id;
        try {
          const data = await ConversationService.getConversationMessages(conversationId, null);
          const normalizedRemote = await decryptMessages(
            (data.messages as MessageInterface[]).map((m) => ({
              ...m,
              type: m.type || 'text',
            })),
          );

          if (normalizedRemote.length > 0) {
            await database.messages.bulkPut(normalizedRemote);
          }

          const latestState = get();
          if (latestState.selectedConversation?._id === conversationId) {
            const refreshedConv =
              latestState.conversations.find(
                (c: ConversationInterface) => c._id === conversationId,
              ) || latestState.selectedConversation;
            set({
              selectedConversation: refreshedConv,
              messages: mergeRemoteWithLocalUnsent(normalizedRemote, latestState.messages),
              nextCursor: data.nextCursor,
              hasMore: !!data.nextCursor,
              syncing: false,
            });
          }
        } catch (err) {
          console.error('[syncAfterReconnect] Lỗi đồng bộ tin nhắn phòng hiện tại:', err);
        }
      }

      // 3. Tự động gửi lại các tin nhắn đang nằm hàng đợi lỗi mạng
      await get().retryPendingMessages();
    } finally {
      isSyncingReconnect = false;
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
      const existingReal = realMessage._id ? await database.messages.get(realMessage._id) : undefined;
      let tempMsg = undefined;
      if (tempId) {
        tempMsg = await database.messages.get(tempId);
        await database.messages.delete(tempId);
      }
      await database.messages.put({
        ...existingReal,
        ...tempMsg,
        ...realMessage,
        status: existingReal?.status === 'seen' ? 'seen' : 'sent',
        retryable: undefined,
      });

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
          newMessages = sortAndDedupeMessages(
            state.messages.map((m: any) =>
              m._id === tempId ? { ...m, ...realMessage, status: 'sent' } : m,
            ),
          );
        } else if (!hasRealMessage) {
          newMessages = sortAndDedupeMessages([...state.messages, realMessage]);
        } else {
          newMessages = sortAndDedupeMessages(
            state.messages.map((m: any) =>
              m._id === realMessage._id
                ? {
                    ...m,
                    ...realMessage,
                    status: m.status === 'seen' ? 'seen' : (realMessage.status ?? m.status),
                  }
                : m,
            ),
          );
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
        selectedConversation:
          state.selectedConversation?._id === conversationNeedToUpdate._id
            ? {
                ...state.selectedConversation,
                ...conversationNeedToUpdate,
              }
            : state.selectedConversation,
      };
    });

    return conversationNeedToUpdate;
  },

  toggleConversationMute: async (conversationId: string, muted: boolean) => {
    const currentUserId = useAuthenticationStore.getState().user?._id;
    const toast = useMessageStore.getState();
    if (!currentUserId || !conversationId) return;

    const applyMuteLocal = (nextMuted: boolean) => {
      set((state) => ({
        conversations: state.conversations.map((c: ConversationInterface) =>
          c._id === conversationId
            ? { ...c, mutedBy: { ...(c.mutedBy || {}), [currentUserId]: nextMuted } }
            : c,
        ),
        selectedConversation:
          state.selectedConversation?._id === conversationId
            ? {
                ...state.selectedConversation,
                mutedBy: {
                  ...(state.selectedConversation.mutedBy || {}),
                  [currentUserId]: nextMuted,
                },
              }
            : state.selectedConversation,
      }));
    };

    // Optimistic UI
    applyMuteLocal(muted);

    try {
      const res = await ConversationService.setConversationMuted(conversationId, muted);
      if (res?.conversation) {
        await database.conversations.put(res.conversation).catch(() => {});
        set((state) => ({
          conversations: state.conversations.map((c: ConversationInterface) =>
            c._id === conversationId ? { ...c, mutedBy: res.conversation.mutedBy } : c,
          ),
          selectedConversation:
            state.selectedConversation?._id === conversationId
              ? { ...state.selectedConversation, mutedBy: res.conversation.mutedBy }
              : state.selectedConversation,
        }));
      }
      toast.success(muted ? 'Đã tắt thông báo cuộc trò chuyện.' : 'Đã bật lại thông báo.');
    } catch (error) {
      console.error('Lỗi khi cập nhật trạng thái tắt thông báo:', error);
      applyMuteLocal(!muted);
      toast.error('Không thể cập nhật cài đặt thông báo cho hội thoại này.');
    }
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
      sendImageHD: false,
      replyingMessage: null,
      typingUsers: {},
    });
  },
}));

export default useChatStore;
