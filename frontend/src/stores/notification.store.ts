import { create } from 'zustand';
import NotificationService, { playNotificationSound } from '@/services/notification.service';
import type { ConversationInterface, ParticipantInterface } from '@/interfaces/conversation.interface';
import type { MessageInterface } from '@/interfaces/message.interface';
import useMessageStore from './message.store';

const PREFS_STORAGE_KEY = 'vietalk_notification_prefs';
const TOAST_AUTO_DISMISS_MS = 4500;
const MAX_VISIBLE_TOASTS = 3;

interface NotificationPrefs {
  desktopEnabled: boolean;
  soundEnabled: boolean;
  showPreview: boolean;
}

const loadStoredPrefs = (): NotificationPrefs => {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) {
      return { desktopEnabled: true, soundEnabled: true, showPreview: true };
    }
    const parsed = JSON.parse(raw) as Partial<NotificationPrefs>;
    return {
      desktopEnabled: parsed.desktopEnabled ?? true,
      soundEnabled: parsed.soundEnabled ?? true,
      showPreview: parsed.showPreview ?? true,
    };
  } catch {
    return { desktopEnabled: true, soundEnabled: true, showPreview: true };
  }
};

const saveStoredPrefs = (prefs: NotificationPrefs) => {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Bỏ qua nếu localStorage bị giới hạn
  }
};

export interface InAppNotificationItem {
  id: string;
  tag: string;
  title: string;
  body: string;
  avatarUrl?: string;
  type: 'message' | 'friend_request' | 'friend_accepted';
  conversationId?: string;
  createdAt: number;
  onClick?: () => void;
}

interface NotificationStoreState extends NotificationPrefs {
  permission: NotificationPermission | 'unsupported';
  isPushSubscribed: boolean;
  swWarning: string | null;
  pushBusy: boolean;
  toasts: InAppNotificationItem[];

  initForSession: () => Promise<void>;
  setDesktopEnabled: (enabled: boolean) => Promise<void>;
  setSoundEnabled: (enabled: boolean) => void;
  setShowPreview: (enabled: boolean) => void;
  sendTestNotification: () => Promise<void>;
  pushToast: (item: Omit<InAppNotificationItem, 'id' | 'createdAt'>) => void;
  dismissToast: (id: string) => void;
  clearToasts: () => void;
  cleanupOnSignout: () => Promise<void>;

  notifyIncomingMessage: (params: {
    conversation: ConversationInterface;
    message?: MessageInterface | ConversationInterface['lastMessage'];
    currentUserId: string;
    activeConversationId?: string | null;
    isOnChatPage: boolean;
    onOpenConversation: (conversation: ConversationInterface) => void;
  }) => void;

  notifyFriendEvent: (params: {
    tag: string;
    type: 'friend_request' | 'friend_accepted';
    title: string;
    body: string;
    avatarUrl?: string;
    url: string;
    onClick: () => void;
  }) => void;

  notifyIncomingCall: (params: {
    callerName: string;
    callerAvatar?: string;
    callType: 'voice' | 'video';
    conversationId?: string;
  }) => void;
}

const toastTimers = new Map<string, ReturnType<typeof setTimeout>>();

const formatMessagePreview = (
  msg: MessageInterface | ConversationInterface['lastMessage'] | undefined,
  showPreview: boolean,
  isGroup: boolean,
  senderName?: string,
): string => {
  if (!showPreview) return 'Bạn có tin nhắn mới';
  const prefix = isGroup && senderName ? `${senderName}: ` : '';
  if (!msg) return `${prefix}Đã gửi một tin nhắn mới`;
  if (msg.isRecalled) return `${prefix}Tin nhắn đã được thu hồi`;

  const type = msg.type || 'text';
  if (type === 'image') return `${prefix}Đã gửi một hình ảnh`;
  if (type === 'video') return `${prefix}Đã gửi một video`;
  if (type === 'voice') return `${prefix}Đã gửi một tin nhắn thoại`;
  if (type === 'sticker') return `${prefix}Đã gửi một nhãn dán`;
  if (type === 'file') return `${prefix}Đã gửi một tệp đính kèm`;
  if (type === 'call') return msg.content || `${prefix}Cuộc gọi`;

  const text = (msg.content || '').trim();
  if (!text || text.includes('-----BEGIN PGP MESSAGE-----')) {
    return `${prefix}Đã gửi một tin nhắn mới`;
  }
  const clipped = text.length > 80 ? `${text.slice(0, 80)}...` : text;
  return `${prefix}${clipped}`;
};

const initialPrefs = loadStoredPrefs();

const useNotificationStore = create<NotificationStoreState>((set, get) => ({
  ...initialPrefs,
  permission: NotificationService.getPermissionState(),
  isPushSubscribed: false,
  swWarning: null,
  pushBusy: false,
  toasts: [],

  initForSession: async () => {
    const permission = NotificationService.getPermissionState();
    set({ permission });

    if (get().desktopEnabled && permission === 'granted') {
      const res = await NotificationService.enableWebPush(false);
      set({
        permission: res.permission,
        isPushSubscribed: res.pushSubscribed,
        swWarning: res.warning ?? null,
      });
    }
  },

  setDesktopEnabled: async (enabled: boolean) => {
    const toastApi = useMessageStore.getState();
    set({ pushBusy: true });

    try {
      if (enabled) {
        const res = await NotificationService.enableWebPush(true);
        if (!res.ok) {
          set({
            desktopEnabled: false,
            permission: res.permission,
            isPushSubscribed: false,
            swWarning: res.error ?? null,
          });
          saveStoredPrefs({
            desktopEnabled: false,
            soundEnabled: get().soundEnabled,
            showPreview: get().showPreview,
          });
          if (res.error) toastApi.warning(res.error);
          return;
        }

        set({
          desktopEnabled: true,
          permission: res.permission,
          isPushSubscribed: res.pushSubscribed,
          swWarning: res.warning ?? null,
        });
        saveStoredPrefs({
          desktopEnabled: true,
          soundEnabled: get().soundEnabled,
          showPreview: get().showPreview,
        });
        toastApi.success(
          res.pushSubscribed
            ? 'Đã bật thông báo đẩy (kể cả khi tắt trình duyệt).'
            : 'Đã bật thông báo trên trình duyệt.',
        );
      } else {
        await NotificationService.disableWebPush();
        set({
          desktopEnabled: false,
          isPushSubscribed: false,
          swWarning: null,
        });
        saveStoredPrefs({
          desktopEnabled: false,
          soundEnabled: get().soundEnabled,
          showPreview: get().showPreview,
        });
        toastApi.success('Đã tắt thông báo đẩy trên thiết bị này.');
      }
    } finally {
      set({ pushBusy: false });
    }
  },

  setSoundEnabled: (soundEnabled: boolean) => {
    set({ soundEnabled });
    saveStoredPrefs({
      desktopEnabled: get().desktopEnabled,
      soundEnabled,
      showPreview: get().showPreview,
    });
    if (soundEnabled) {
      playNotificationSound(true);
    }
  },

  setShowPreview: (showPreview: boolean) => {
    set({ showPreview });
    saveStoredPrefs({
      desktopEnabled: get().desktopEnabled,
      soundEnabled: get().soundEnabled,
      showPreview,
    });
  },

  sendTestNotification: async () => {
    const toastApi = useMessageStore.getState();
    const state = get();
    if (state.soundEnabled) {
      playNotificationSound(true);
    }

    if (state.isPushSubscribed) {
      try {
        await NotificationService.sendTestPush();
        toastApi.success('Đã gửi thông báo đẩy thử nghiệm qua máy chủ!');
        return;
      } catch {
        // Fallback sang thông báo trình duyệt cục bộ
      }
    }

    if (NotificationService.getPermissionState() === 'granted') {
      await NotificationService.showBrowserNotification({
        title: 'Vietalk',
        body: 'Thông báo trình duyệt đang hoạt động bình thường.',
        tag: 'vietalk-local-test',
        url: '/chat',
        type: 'test',
      });
      toastApi.success('Đã gửi thông báo thử trên trình duyệt.');
    } else {
      get().pushToast({
        tag: 'vietalk-inapp-test',
        title: 'Vietalk',
        body: 'Thông báo trong ứng dụng đang hoạt động bình thường.',
        type: 'message',
      });
    }
  },

  pushToast: (item) => {
    const existing = get().toasts.find((t) => t.tag === item.tag);
    if (existing) {
      const oldTimer = toastTimers.get(existing.id);
      if (oldTimer) {
        clearTimeout(oldTimer);
        toastTimers.delete(existing.id);
      }
    }

    const id = crypto.randomUUID();
    const nextItem: InAppNotificationItem = {
      ...item,
      id,
      createdAt: Date.now(),
    };

    set((state) => {
      const withoutDup = state.toasts.filter((t) => t.tag !== item.tag);
      const nextList = [nextItem, ...withoutDup].slice(0, MAX_VISIBLE_TOASTS);
      return { toasts: nextList };
    });

    const timer = setTimeout(() => {
      toastTimers.delete(id);
      get().dismissToast(id);
    }, TOAST_AUTO_DISMISS_MS);
    toastTimers.set(id, timer);
  },

  dismissToast: (id: string) => {
    const timer = toastTimers.get(id);
    if (timer) {
      clearTimeout(timer);
      toastTimers.delete(id);
    }
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    }));
  },

  clearToasts: () => {
    toastTimers.forEach((timer) => clearTimeout(timer));
    toastTimers.clear();
    set({ toasts: [] });
  },

  cleanupOnSignout: async () => {
    get().clearToasts();
    if (get().isPushSubscribed) {
      await NotificationService.disableWebPush();
    }
    set({ isPushSubscribed: false, swWarning: null });
  },

  notifyIncomingMessage: ({
    conversation,
    message,
    currentUserId,
    activeConversationId,
    isOnChatPage,
    onOpenConversation,
  }) => {
    const msg = message || conversation.lastMessage;
    if (!msg) return;

    // Bỏ qua tin do chính mình gửi
    if (String(msg.senderId) === String(currentUserId)) return;

    // Bỏ qua nếu hội thoại đang bị tắt thông báo (Mute)
    if (conversation.mutedBy?.[currentUserId]) return;

    const isTabHidden = typeof document !== 'undefined' && document.hidden;
    const isViewingThisConversation =
      !isTabHidden && isOnChatPage && activeConversationId === conversation._id;

    // Đang mở trực tiếp đúng cuộc trò chuyện này và nhìn trên màn hình -> không làm phiền
    if (isViewingThisConversation) return;

    const { desktopEnabled, soundEnabled, showPreview } = get();
    const isGroup = conversation.type === 'group';
    const sender = conversation.participants?.find(
      (p: ParticipantInterface) => String(p._id) === String(msg.senderId),
    );
    const peer = !isGroup
      ? conversation.participants?.find(
          (p: ParticipantInterface) => String(p._id) !== String(currentUserId),
        )
      : undefined;

    const title = isGroup
      ? conversation.group?.name || 'Nhóm trò chuyện'
      : sender?.displayName || peer?.displayName || 'Tin nhắn mới';
    const avatarUrl = isGroup ? undefined : sender?.avatarUrl || peer?.avatarUrl;
    const body = formatMessagePreview(msg, showPreview, isGroup, sender?.displayName);

    if (soundEnabled) {
      playNotificationSound();
    }

    if (isTabHidden) {
      if (desktopEnabled && NotificationService.getPermissionState() === 'granted') {
        void NotificationService.showBrowserNotification({
          title,
          body,
          icon: avatarUrl || '/logo-1-1.svg',
          tag: `conv_${conversation._id}`,
          url: `/chat?conversationId=${conversation._id}`,
          conversationId: conversation._id,
          type: 'message',
          onClick: () => onOpenConversation(conversation),
        });
      }
      return;
    }

    get().pushToast({
      tag: `conv_${conversation._id}`,
      title,
      body,
      avatarUrl,
      type: 'message',
      conversationId: conversation._id,
      onClick: () => onOpenConversation(conversation),
    });
  },

  notifyFriendEvent: ({ tag, type, title, body, avatarUrl, url, onClick }) => {
    const { desktopEnabled, soundEnabled } = get();
    const isTabHidden = typeof document !== 'undefined' && document.hidden;

    if (soundEnabled) {
      playNotificationSound();
    }

    if (isTabHidden) {
      if (desktopEnabled && NotificationService.getPermissionState() === 'granted') {
        void NotificationService.showBrowserNotification({
          title,
          body,
          icon: avatarUrl || '/logo-1-1.svg',
          tag,
          url,
          type,
          onClick,
        });
      }
      return;
    }

    get().pushToast({
      tag,
      title,
      body,
      avatarUrl,
      type,
      onClick,
    });
  },

  notifyIncomingCall: ({ callerName, callerAvatar, callType, conversationId }) => {
    const { desktopEnabled } = get();
    const isTabHidden = typeof document !== 'undefined' && document.hidden;
    if (!isTabHidden || !desktopEnabled) return;
    if (NotificationService.getPermissionState() !== 'granted') return;

    void NotificationService.showBrowserNotification({
      title: callerName,
      body: callType === 'video' ? 'Cuộc gọi video đến...' : 'Cuộc gọi thoại đến...',
      icon: callerAvatar || '/logo-1-1.svg',
      tag: 'vietalk-incoming-call',
      url: conversationId ? `/chat?conversationId=${conversationId}` : '/chat',
      conversationId,
      type: 'call',
    });
  },
}));

export default useNotificationStore;
