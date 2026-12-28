import { Flex, Typography, Popover } from 'antd';
import { Outlet, useLocation, useNavigate, useMatch } from 'react-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Avatar from 'react-avatar';
import {
  Bell,
  ChevronRight,
  Cloud,
  KeyRound,
  Loader2,
  LogOut,
  UserRound,
  Wifi,
  WifiOff,
} from 'lucide-react';
import useAuthenticationStore from '@/stores/authentication.store';
import useChatStore from '@/stores/chat.store';
import useFriendStore from '@/stores/friend.store';
import useNetworkStore from '@/stores/network.store';
import useNotificationStore from '@/stores/notification.store';
import { forceReconnectSocket, getSocket } from '@/socket';
import CallOverlay from '@/components/ui/call-overlay.component';
import { ChangePasswordModal, ProfileModal } from '@/components/ui/profile-modal.component';
import { E2EEBackupModal, E2EERestoreModal } from '@/components/ui/e2ee-backup-modal.component';
import NotificationToastStack from '@/components/ui/notification-toast.component';
import NotificationSettingsModal from '@/components/ui/notification-settings-modal.component';
import { ChatNavIcon, ContactsNavIcon, SettingsNavIcon } from '@/components/ui/nav-icons.component';
import type { ConversationInterface } from '@/interfaces/conversation.interface';

const AppLayout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const isChat = useMatch('/chat') !== null;
  const isFriends = useMatch('/friends') !== null;
  const isProfile = useMatch('/profile') !== null;
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);
  const [settingOpen, setSettingOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [e2eeBackupModalOpen, setE2eeBackupModalOpen] = useState(false);
  const [e2eeRestoreModalOpen, setE2eeRestoreModalOpen] = useState(false);
  const [notificationModalOpen, setNotificationModalOpen] = useState(false);
  const user = useAuthenticationStore((store) => store.user);
  const signout = useAuthenticationStore((store) => store.signout);
  const e2eeStatus = useAuthenticationStore((store) => store.e2eeStatus);
  const selectedConversation = useChatStore((store) => store.selectedConversation);

  const conversations = useChatStore((store) => store.conversations);
  const getAllConversations = useChatStore((store) => store.getAllConversations);
  const updateConversationSidebar = useChatStore((store) => store.updateConversationSidebar);
  const addNewConversation = useChatStore((store) => store.addNewConversation);
  const handleMessageSeen = useChatStore((store) => store.handleMessageSeen);
  const syncAfterReconnect = useChatStore((store) => store.syncAfterReconnect);
  const retryPendingMessages = useChatStore((store) => store.retryPendingMessages);
  const syncOnlineUsers = useChatStore((store) => store.syncOnlineUsers);
  const setSelectedConversation = useChatStore((store) => store.setSelectedConversation);
  const handleMarkAsRead = useChatStore((store) => store.handleMarkAsRead);

  const isBrowserOnline = useNetworkStore((store) => store.isBrowserOnline);
  const socketState = useNetworkStore((store) => store.socketState);
  const showReconnectedBanner = useNetworkStore((store) => store.showReconnectedBanner);
  const hasConnectedOnceRef = useRef(false);
  const isChatRef = useRef(isChat);
  isChatRef.current = isChat;

  const initNotificationsForSession = useNotificationStore((s) => s.initForSession);
  const notifyIncomingMessage = useNotificationStore((s) => s.notifyIncomingMessage);
  const notifyFriendEvent = useNotificationStore((s) => s.notifyFriendEvent);

  const receivedRequests = useFriendStore((store) => store.receivedRequests);
  const fetchFriendData = useFriendStore((store) => store.fetchData);

  const openConversationFromNotification = useCallback(
    (conversation: ConversationInterface) => {
      void setSelectedConversation(conversation);
      void handleMarkAsRead(conversation._id);
      navigate('/chat');
    },
    [setSelectedConversation, handleMarkAsRead, navigate],
  );

  // Khởi tạo quyền thông báo & đồng bộ Web Push subscription sau khi đăng nhập
  useEffect(() => {
    if (user?._id) {
      void initNotificationsForSession();
    }
  }, [user?._id, initNotificationsForSession]);

  // Xử lý khi người dùng bấm vào Web Push notification (từ Service Worker khi tab đang mở ngầm)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

    const handleSwMessage = (event: MessageEvent) => {
      const payload = event.data as {
        type?: string;
        url?: string;
        conversationId?: string | null;
      };
      if (payload?.type !== 'VIETALK_NOTIFICATION_CLICK') return;

      if (payload.conversationId) {
        const target = useChatStore
          .getState()
          .conversations.find((c: ConversationInterface) => c._id === payload.conversationId);
        if (target) {
          openConversationFromNotification(target);
          return;
        }
        navigate(`/chat?conversationId=${payload.conversationId}`);
        return;
      }

      if (payload.url) {
        navigate(payload.url);
      }
    };

    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, [navigate, openConversationFromNotification]);

  // Xử lý deep-link ?conversationId=... khi mở tab mới từ Web Push notification
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const targetConvId = params.get('conversationId');
    if (!targetConvId || !conversations || conversations.length === 0) return;

    const matched = conversations.find((c: ConversationInterface) => c._id === targetConvId);
    if (matched) {
      openConversationFromNotification(matched);
      navigate(location.pathname, { replace: true });
    }
  }, [location.search, location.pathname, conversations, openConversationFromNotification, navigate]);

  // Tự động mở modal khôi phục khóa E2EE khi đăng nhập trên thiết bị/trình duyệt mới
  useEffect(() => {
    if (e2eeStatus === 'needs_restore') {
      setE2eeRestoreModalOpen(true);
    } else {
      setE2eeRestoreModalOpen(false);
    }
  }, [e2eeStatus]);

  const openE2eeModal = () => {
    if (e2eeStatus === 'needs_restore') {
      setE2eeRestoreModalOpen(true);
    } else {
      setE2eeBackupModalOpen(true);
    }
  };

  // Load initial conversations & friend requests globally
  useEffect(() => {
    getAllConversations();
    fetchFriendData({ silent: true });
  }, [getAllConversations, fetchFriendData]);

  // Global socket listener for notifications & reconnect catch-up
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    if (socket.connected) {
      hasConnectedOnceRef.current = true;
    }

    const handleNewMessageNotification = async (incomingConversation: ConversationInterface) => {
      const updated = (await updateConversationSidebar(incomingConversation)) || incomingConversation;
      const currentUserId = useAuthenticationStore.getState().user?._id;
      if (!currentUserId || !updated?._id) return;

      const activeConvId = useChatStore.getState().selectedConversation?._id ?? null;
      notifyIncomingMessage({
        conversation: updated,
        message: updated.lastMessage,
        currentUserId,
        activeConversationId: activeConvId,
        isOnChatPage: isChatRef.current,
        onOpenConversation: openConversationFromNotification,
      });
    };

    const handleConversationUpdated = (updatedConversation: ConversationInterface) => {
      void updateConversationSidebar(updatedConversation);
    };

    socket.on('new_message_notification', handleNewMessageNotification);
    socket.on('marked_as_read', updateConversationSidebar);
    socket.on('conversation_updated', handleConversationUpdated);
    socket.on('message_seen', handleMessageSeen);
    socket.on('new_conversation', addNewConversation);

    const handleFriendRequestReceived = (payload?: {
      _id?: string;
      senderName?: string;
      senderAvatar?: string;
      message?: string;
    }) => {
      void fetchFriendData({ silent: true });
      const senderName = payload?.senderName || 'Ai đó';
      notifyFriendEvent({
        tag: `friend_req_${payload?._id || Date.now()}`,
        type: 'friend_request',
        title: 'Lời mời kết bạn mới',
        body: `${senderName} đã gửi lời mời kết bạn cho bạn`,
        avatarUrl: payload?.senderAvatar,
        url: '/friends',
        onClick: () => navigate('/friends'),
      });
    };

    const handleFriendRequestAccepted = (payload?: {
      accepter?: { _id?: string; displayName?: string; avatarUrl?: string };
      conversationId?: string;
    }) => {
      void fetchFriendData({ silent: true });
      const accepterName = payload?.accepter?.displayName || 'Bạn bè mới';
      const targetConvId = payload?.conversationId;
      notifyFriendEvent({
        tag: `friend_accept_${payload?.accepter?._id || Date.now()}`,
        type: 'friend_accepted',
        title: 'Lời mời kết bạn được chấp nhận',
        body: `${accepterName} đã chấp nhận lời mời kết bạn của bạn`,
        avatarUrl: payload?.accepter?.avatarUrl,
        url: targetConvId ? `/chat?conversationId=${targetConvId}` : '/chat',
        onClick: () => {
          if (targetConvId) {
            const target = useChatStore
              .getState()
              .conversations.find((c: ConversationInterface) => c._id === targetConvId);
            if (target) {
              openConversationFromNotification(target);
              return;
            }
          }
          navigate('/chat');
        },
      });
    };

    const handleFriendUpdate = () => {
      fetchFriendData({ silent: true });
    };

    const handleOnlineUsersSync = ({ userIds }: { userIds: string[] }) => {
      if (Array.isArray(userIds)) {
        syncOnlineUsers(userIds);
      }
    };

    const handleSocketConnect = () => {
      if (hasConnectedOnceRef.current) {
        // Reconnect sau khi mất mạng: đồng bộ lại hội thoại, tin nhắn bị lỡ, lời mời kết bạn & gửi lại tin chờ
        void syncAfterReconnect();
        void fetchFriendData({ silent: true });
      } else {
        hasConnectedOnceRef.current = true;
        void retryPendingMessages();
      }
    };

    socket.on('friend_request_received', handleFriendRequestReceived);
    socket.on('friend_request_accepted', handleFriendRequestAccepted);
    socket.on('friend_request_updated', handleFriendUpdate);
    socket.on('online_users_sync', handleOnlineUsersSync);
    socket.on('connect', handleSocketConnect);

    return () => {
      socket.off('new_message_notification', handleNewMessageNotification);
      socket.off('marked_as_read', updateConversationSidebar);
      socket.off('conversation_updated', handleConversationUpdated);
      socket.off('message_seen', handleMessageSeen);
      socket.off('new_conversation', addNewConversation);
      socket.off('friend_request_received', handleFriendRequestReceived);
      socket.off('friend_request_accepted', handleFriendRequestAccepted);
      socket.off('friend_request_updated', handleFriendUpdate);
      socket.off('online_users_sync', handleOnlineUsersSync);
      socket.off('connect', handleSocketConnect);
    };
  }, [
    updateConversationSidebar,
    handleMessageSeen,
    addNewConversation,
    fetchFriendData,
    syncAfterReconnect,
    retryPendingMessages,
    syncOnlineUsers,
    notifyIncomingMessage,
    notifyFriendEvent,
    openConversationFromNotification,
    navigate,
  ]);

  const totalUnreadMessages = useMemo(() => {
    if (!user?._id || !conversations) return 0;
    return conversations.reduce((sum, conv) => {
      const count = conv?.unreadCount?.[user._id] ?? 0;
      return sum + (typeof count === 'number' ? count : 0);
    }, 0);
  }, [conversations, user?._id]);

  // Đếm riêng các thông báo chưa bị Mute để hiển thị trên tiêu đề tab trình duyệt
  const totalUnmutedAlerts = useMemo(() => {
    if (!user?._id || !conversations) return receivedRequests?.length ?? 0;
    const unmutedUnread = conversations.reduce((sum, conv) => {
      if (conv?.mutedBy?.[user._id]) return sum;
      const count = conv?.unreadCount?.[user._id] ?? 0;
      return sum + (typeof count === 'number' ? count : 0);
    }, 0);
    return unmutedUnread + (receivedRequests?.length ?? 0);
  }, [conversations, user?._id, receivedRequests]);

  useEffect(() => {
    document.title = totalUnmutedAlerts > 0 ? `(${totalUnmutedAlerts > 99 ? '99+' : totalUnmutedAlerts}) Vietalk` : 'Vietalk';
    return () => {
      document.title = 'Vietalk';
    };
  }, [totalUnmutedAlerts]);

  const totalFriendRequests = useMemo(() => {
    return receivedRequests?.length ?? 0;
  }, [receivedRequests]);

  const navItems = [
    {
      key: 'chat',
      icon: (
        <div className="relative inline-flex items-center justify-center">
          <ChatNavIcon filled={isChat} size={22} />
          {totalUnreadMessages > 0 && (
            <span className="absolute -top-6 -right-10 min-w-19 h-19 px-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-white leading-none shadow-xs pointer-events-none select-none">
              {totalUnreadMessages > 99 ? '99+' : totalUnreadMessages}
            </span>
          )}
        </div>
      ),
      label: 'Đoạn chat',
      active: isChat,
      path: '/chat',
    },
    {
      key: 'friends',
      icon: (
        <div className="relative inline-flex items-center justify-center">
          <ContactsNavIcon filled={isFriends} size={22} />
          {totalFriendRequests > 0 && (
            <span className="absolute -top-6 -right-10 min-w-19 h-19 px-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-white leading-none shadow-xs pointer-events-none select-none">
              {totalFriendRequests > 99 ? '99+' : totalFriendRequests}
            </span>
          )}
        </div>
      ),
      label: 'Bạn bè',
      active: isFriends,
      path: '/friends',
    },
    {
      key: 'profile',
      icon: (
        <Avatar
          size="24"
          round={true}
          src={user?.avatarUrl}
          name={user?.displayName}
          maxInitials={2}
        />
      ),
      label: 'Cá nhân',
      active: isProfile,
      path: '/profile',
    },
  ];

  const displayName = user?.displayName || user?.username || 'Người dùng';

  const popoverContainerStyle: React.CSSProperties = {
    padding: 0,
    borderRadius: 12,
    overflow: 'hidden',
    border: '1px solid rgba(15, 23, 42, 0.08)',
    boxShadow: '0 12px 32px rgba(15, 23, 42, 0.14), 0 2px 8px rgba(15, 23, 42, 0.06)',
  };

  const avatarPopoverContent = (
    <div className="w-268 bg-white select-none">
      {/* Thẻ thông tin người dùng — bấm mở nhanh Hồ sơ */}
      <button
        type="button"
        onClick={() => {
          setAvatarMenuOpen(false);
          setProfileModalOpen(true);
        }}
        className="w-full px-14 py-13 flex items-center gap-11 hover:bg-[#F7F8FA] transition-colors cursor-pointer text-left"
      >
        <div className="relative shrink-0">
          <div className="w-42 h-42 rounded-full overflow-hidden ring-1 ring-black/8 bg-gray-100 flex items-center justify-center">
            {user?.avatarUrl ? (
              <img src={user.avatarUrl} alt={displayName} className="w-full h-full object-cover" />
            ) : (
              <Avatar
                name={displayName}
                size="42"
                round={true}
                maxInitials={2}
                color="var(--color-primary)"
              />
            )}
          </div>
          <span className="absolute -bottom-1 -right-1 w-12 h-12 rounded-full bg-emerald-500 border-2 border-white" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="text-[14.5px] font-semibold text-[#111827] truncate leading-snug">
            {displayName}
          </div>
          <div className="text-[12.5px] text-[#6B7280] truncate leading-snug mt-1">
            {user?.username ? `@${user.username}` : user?.email || ''}
          </div>
        </div>

        <ChevronRight size={16} className="text-gray-400 shrink-0" />
      </button>

      <div className="h-1 bg-gray-100 mx-10" />

      <div className="p-6 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => {
            setAvatarMenuOpen(false);
            setProfileModalOpen(true);
          }}
          className="w-full h-38 px-10 rounded-8 flex items-center gap-10 text-[13.5px] font-normal text-[#1F2937] hover:bg-[#F3F4F6] transition-colors cursor-pointer text-left"
        >
          <UserRound size={16} strokeWidth={1.8} className="text-gray-500 shrink-0" />
          <span>Hồ sơ của bạn</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setAvatarMenuOpen(false);
            setPasswordModalOpen(true);
          }}
          className="w-full h-38 px-10 rounded-8 flex items-center gap-10 text-[13.5px] font-normal text-[#1F2937] hover:bg-[#F3F4F6] transition-colors cursor-pointer text-left"
        >
          <KeyRound size={16} strokeWidth={1.8} className="text-gray-500 shrink-0" />
          <span>Đổi mật khẩu</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setAvatarMenuOpen(false);
            openE2eeModal();
          }}
          className="w-full h-38 px-10 rounded-8 flex items-center justify-between gap-10 text-[13.5px] font-normal text-[#1F2937] hover:bg-[#F3F4F6] transition-colors cursor-pointer text-left"
        >
          <span className="flex items-center gap-10 min-w-0">
            <Cloud size={16} strokeWidth={1.8} className="text-gray-500 shrink-0" />
            <span className="truncate">Sao lưu tin nhắn</span>
          </span>
          {e2eeStatus === 'needs_restore' && (
            <span className="text-[11.5px] text-amber-600 shrink-0">Khôi phục</span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setAvatarMenuOpen(false);
            setNotificationModalOpen(true);
          }}
          className="w-full h-38 px-10 rounded-8 flex items-center gap-10 text-[13.5px] font-normal text-[#1F2937] hover:bg-[#F3F4F6] transition-colors cursor-pointer text-left"
        >
          <Bell size={16} strokeWidth={1.8} className="text-gray-500 shrink-0" />
          <span>Cài đặt thông báo</span>
        </button>
      </div>

      <div className="h-1 bg-gray-100 mx-10" />

      <div className="p-6">
        <button
          type="button"
          onClick={() => {
            setAvatarMenuOpen(false);
            signout();
          }}
          className="w-full h-38 px-10 rounded-8 flex items-center gap-10 text-[13.5px] font-normal text-red-600 hover:bg-red-50 transition-colors cursor-pointer text-left"
        >
          <LogOut size={16} strokeWidth={1.8} className="text-red-500 shrink-0" />
          <span>Đăng xuất</span>
        </button>
      </div>
    </div>
  );

  const settingPopoverContent = (
    <div className="w-244 bg-white select-none">
      <div className="p-6 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => {
            setSettingOpen(false);
            setProfileModalOpen(true);
          }}
          className="w-full h-38 px-10 rounded-8 flex items-center gap-10 text-[13.5px] font-normal text-[#1F2937] hover:bg-[#F3F4F6] transition-colors cursor-pointer text-left"
        >
          <UserRound size={16} strokeWidth={1.8} className="text-gray-500 shrink-0" />
          <span>Thông tin tài khoản</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSettingOpen(false);
            setPasswordModalOpen(true);
          }}
          className="w-full h-38 px-10 rounded-8 flex items-center gap-10 text-[13.5px] font-normal text-[#1F2937] hover:bg-[#F3F4F6] transition-colors cursor-pointer text-left"
        >
          <KeyRound size={16} strokeWidth={1.8} className="text-gray-500 shrink-0" />
          <span>Đổi mật khẩu</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSettingOpen(false);
            openE2eeModal();
          }}
          className="w-full h-38 px-10 rounded-8 flex items-center justify-between gap-10 text-[13.5px] font-normal text-[#1F2937] hover:bg-[#F3F4F6] transition-colors cursor-pointer text-left"
        >
          <span className="flex items-center gap-10 min-w-0">
            <Cloud size={16} strokeWidth={1.8} className="text-gray-500 shrink-0" />
            <span className="truncate">Sao lưu tin nhắn</span>
          </span>
          {e2eeStatus === 'needs_restore' && (
            <span className="text-[11.5px] text-amber-600 shrink-0">Khôi phục</span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setSettingOpen(false);
            setNotificationModalOpen(true);
          }}
          className="w-full h-38 px-10 rounded-8 flex items-center gap-10 text-[13.5px] font-normal text-[#1F2937] hover:bg-[#F3F4F6] transition-colors cursor-pointer text-left"
        >
          <Bell size={16} strokeWidth={1.8} className="text-gray-500 shrink-0" />
          <span>Cài đặt thông báo</span>
        </button>
      </div>

      <div className="h-1 bg-gray-100 mx-10" />

      <div className="p-6">
        <button
          type="button"
          onClick={() => {
            setSettingOpen(false);
            signout();
          }}
          className="w-full h-38 px-10 rounded-8 flex items-center gap-10 text-[13.5px] font-normal text-red-600 hover:bg-red-50 transition-colors cursor-pointer text-left"
        >
          <LogOut size={16} strokeWidth={1.8} className="text-red-500 shrink-0" />
          <span>Đăng xuất</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col md:flex-row h-svh w-full overflow-hidden bg-white">
      {/* Sidebar cho Desktop */}
      <div className="hidden md:flex shrink-0 w-65 bg-primary flex-col items-center py-12 select-none z-20">
        {/* Avatar người dùng trên cùng — bấm mở popover sang phải giống Zalo PC */}
        <Popover
          content={avatarPopoverContent}
          trigger="click"
          placement="rightTop"
          arrow={false}
          align={{ offset: [10, 0] }}
          open={avatarMenuOpen}
          onOpenChange={setAvatarMenuOpen}
          styles={{ container: popoverContainerStyle }}
        >
          <div
            className={`relative flex items-center justify-center cursor-pointer mb-24 rounded-full w-44 h-44 border-[1.5px] border-white/95 shadow-[0_2px_6px_rgba(0,0,0,0.2)] transition-all overflow-hidden ${
              avatarMenuOpen || profileModalOpen
                ? 'ring-2 ring-white/45 scale-[1.03]'
                : 'hover:border-white hover:brightness-105'
            }`}
            title={displayName}
          >
            {user?.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={displayName}
                className="w-full h-full object-cover"
              />
            ) : (
              <Avatar name={displayName} size="40" round={true} maxInitials={2} />
            )}
          </div>
        </Popover>

        <div className="flex flex-col gap-8 items-center">
          {/* Icon Đoạn chat */}
          <div className="relative">
            <div
              className={`w-50 h-50 cursor-pointer rounded-lg transition-all flex items-center justify-center text-white ${
                isChat ? 'bg-black/25' : 'hover:bg-black/12'
              }`}
              onClick={() => navigate('/chat')}
              title="Đoạn chat"
            >
              <ChatNavIcon filled={isChat} size={25} className="text-white" />
            </div>
            {totalUnreadMessages > 0 && (
              <span className="absolute -top-3 -right-3 min-w-22 h-22 px-6 bg-red-500 text-white text-[12px] font-bold rounded-full flex items-center justify-center border-2 border-white shadow-sm pointer-events-none select-none leading-none">
                {totalUnreadMessages > 99 ? '99+' : totalUnreadMessages}
              </span>
            )}
          </div>

          {/* Icon Bạn bè */}
          <div className="relative">
            <div
              className={`w-50 h-50 cursor-pointer rounded-lg transition-all flex items-center justify-center text-white ${
                isFriends ? 'bg-black/25' : 'hover:bg-black/12'
              }`}
              onClick={() => navigate('/friends')}
              title="Danh bạ bạn bè"
            >
              <ContactsNavIcon filled={isFriends} size={25} className="text-white" />
            </div>
            {totalFriendRequests > 0 && (
              <span className="absolute -top-3 -right-3 min-w-22 h-22 px-6 bg-red-500 text-white text-[12px] font-bold rounded-full flex items-center justify-center border-2 border-white shadow-sm pointer-events-none select-none leading-none">
                {totalFriendRequests > 99 ? '99+' : totalFriendRequests}
              </span>
            )}
          </div>
        </div>

        {/* Nút Cài đặt ở dưới cùng giống Zalo */}
        <div className="mt-auto">
          <Popover
            content={settingPopoverContent}
            trigger="click"
            placement="rightBottom"
            arrow={false}
            align={{ offset: [10, 0] }}
            open={settingOpen}
            onOpenChange={setSettingOpen}
            styles={{ container: popoverContainerStyle }}
          >
            <div
              className={`w-50 h-50 cursor-pointer rounded-lg transition-all flex items-center justify-center text-white ${
                settingOpen || isProfile ? 'bg-black/25' : 'hover:bg-black/12'
              }`}
              title="Cài đặt"
            >
              <SettingsNavIcon filled={settingOpen || isProfile} size={25} className="text-white" />
            </div>
          </Popover>
        </div>
      </div>

      {/* Nội dung chính */}
      <div className="flex-1 min-w-0 h-full overflow-hidden relative flex flex-col">
        {!isBrowserOnline ? (
          <div className="shrink-0 px-12 py-6 bg-[#FEF2F2] text-[#B91C1C] border-b border-[#FECACA] text-[12.5px] flex items-center justify-center gap-8 select-none z-30">
            <WifiOff size={14} className="shrink-0" />
            <span>Không có kết nối mạng. Tin nhắn sẽ tự động gửi lại khi có mạng.</span>
          </div>
        ) : socketState === 'reconnecting' || socketState === 'disconnected' ? (
          <div className="shrink-0 px-12 py-6 bg-[#FFFBEB] text-[#B45309] border-b border-[#FDE68A] text-[12.5px] flex items-center justify-center gap-8 select-none z-30">
            <Loader2 size={14} className="shrink-0 animate-spin" />
            <span>Kết nối không ổn định, đang kết nối lại...</span>
            <button
              type="button"
              onClick={forceReconnectSocket}
              className="underline hover:opacity-80 cursor-pointer ml-4"
            >
              Thử ngay
            </button>
          </div>
        ) : showReconnectedBanner ? (
          <div className="shrink-0 px-12 py-6 bg-[#ECFDF5] text-[#047857] border-b border-[#A7F3D0] text-[12.5px] flex items-center justify-center gap-6 select-none z-30">
            <Wifi size={14} className="shrink-0" />
            <span>Đã kết nối lại</span>
          </div>
        ) : null}

        <div className="flex-1 min-h-0 overflow-hidden relative">
          <Outlet />
        </div>
      </div>
      <CallOverlay />
      <ProfileModal open={profileModalOpen} onClose={() => setProfileModalOpen(false)} />
      <ChangePasswordModal
        open={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
      />
      <E2EEBackupModal
        open={e2eeBackupModalOpen}
        onClose={() => setE2eeBackupModalOpen(false)}
      />
      <E2EERestoreModal
        open={e2eeRestoreModalOpen}
        onClose={() => setE2eeRestoreModalOpen(false)}
      />
      <NotificationSettingsModal
        open={notificationModalOpen}
        onClose={() => setNotificationModalOpen(false)}
      />
      <NotificationToastStack />

      {/* Bottom Navigation cho Mobile */}
      {!selectedConversation && (
        <div className="flex md:hidden bg-white border-t border-gray-200 pb-safe shadow-[0_-2px_10px_rgba(0,0,0,0.05)]">
          <Flex className="w-full h-65" justify="space-around" align="center">
            {navItems.map((item) => (
              <div
                key={item.key}
                className={`flex flex-col items-center justify-center gap-1 w-full h-full cursor-pointer transition-colors ${
                  item.active ? 'text-primary' : 'text-gray-400'
                }`}
                onClick={() => navigate(item.path)}
              >
                <div className="text-xl flex items-center justify-center h-28">{item.icon}</div>
                <Typography.Text
                  className={`text-[11px] transition-colors ${
                    item.active ? 'text-primary!' : 'text-gray-400!'
                  }`}
                >
                  {item.label}
                </Typography.Text>
              </div>
            ))}
          </Flex>
        </div>
      )}
    </div>
  );
};

export default AppLayout;
