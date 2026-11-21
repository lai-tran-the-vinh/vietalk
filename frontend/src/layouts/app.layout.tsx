import { Flex, Typography, Dropdown, Badge, type MenuProps } from 'antd';
import { Outlet, useNavigate, useMatch } from 'react-router';
import { useEffect, useMemo } from 'react';
import Avatar from 'react-avatar';
import useAuthenticationStore from '@/stores/authentication.store';
import useChatStore from '@/stores/chat.store';
import useFriendStore from '@/stores/friend.store';
import { getSocket } from '@/socket';
import { BookUser, MessageCircle, SquareArrowRightEnter, User } from 'lucide-react';
import CallOverlay from '@/components/ui/call-overlay.component';

const AppLayout: React.FC = () => {
  const navigate = useNavigate();
  const isChat = useMatch('/chat') !== null;
  const isFriends = useMatch('/friends') !== null;
  const isProfile = useMatch('/profile') !== null;
  const user = useAuthenticationStore((store: any) => store.user);
  const signout = useAuthenticationStore((store: any) => store.signout);
  const selectedConversation = useChatStore((store) => store.selectedConversation);

  const conversations = useChatStore((store) => store.conversations);
  const getAllConversations = useChatStore((store) => store.getAllConversations);
  const updateConversationSidebar = useChatStore((store) => store.updateConversationSidebar);
  const addNewConversation = useChatStore((store) => store.addNewConversation);
  const handleMessageSeen = useChatStore((store) => store.handleMessageSeen);

  const receivedRequests = useFriendStore((store) => store.receivedRequests);
  const fetchFriendData = useFriendStore((store) => store.fetchData);

  // Load initial conversations & friend requests globally
  useEffect(() => {
    getAllConversations();
    fetchFriendData({ silent: true });
  }, []);

  // Global socket listener for notifications
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    socket.on('new_message_notification', updateConversationSidebar);
    socket.on('marked_as_read', updateConversationSidebar);
    socket.on('message_seen', handleMessageSeen);
    socket.on('new_conversation', addNewConversation);

    const handleFriendUpdate = () => {
      fetchFriendData({ silent: true });
    };

    socket.on('friend_request_received', handleFriendUpdate);
    socket.on('friend_request_updated', handleFriendUpdate);

    return () => {
      socket.off('new_message_notification', updateConversationSidebar);
      socket.off('marked_as_read', updateConversationSidebar);
      socket.off('message_seen', handleMessageSeen);
      socket.off('new_conversation', addNewConversation);
      socket.off('friend_request_received', handleFriendUpdate);
      socket.off('friend_request_updated', handleFriendUpdate);
    };
  }, [updateConversationSidebar, handleMessageSeen, addNewConversation, fetchFriendData]);

  const totalUnreadMessages = useMemo(() => {
    if (!user?._id || !conversations) return 0;
    return conversations.reduce((sum: number, conv: any) => {
      const count = conv?.unreadCount?.[user._id] ?? 0;
      return sum + (typeof count === 'number' ? count : 0);
    }, 0);
  }, [conversations, user?._id]);

  const totalFriendRequests = useMemo(() => {
    return receivedRequests?.length ?? 0;
  }, [receivedRequests]);

  const navItems = [
    {
      key: 'chat',
      icon: (
        <Badge count={totalUnreadMessages} size="small" offset={[2, -2]} overflowCount={99}>
          <MessageCircle strokeWidth={1.75} />
        </Badge>
      ),
      label: 'Đoạn chat',
      active: isChat,
      path: '/chat',
    },
    {
      key: 'friends',
      icon: (
        <Badge count={totalFriendRequests} size="small" offset={[2, -2]} overflowCount={99}>
          <BookUser strokeWidth={1.75} />
        </Badge>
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

  const profileMenuItems: MenuProps['items'] = [
    {
      key: 'profile',
      label: 'Xem trang cá nhân',
      icon: <User strokeWidth={1.75} />,
      onClick: () => navigate('/profile'),
    },
    {
      type: 'divider',
    },
    {
      key: 'logout',
      label: 'Đăng xuất',
      icon: <SquareArrowRightEnter strokeWidth={1.75} />,
      danger: true,
      onClick: signout,
    },
  ];

  return (
    <div className="flex flex-col md:flex-row h-svh w-full overflow-hidden bg-white">
      {/* Sidebar cho Desktop */}
      <div className="hidden md:flex shrink-0 w-65 bg-white border-r border-gray-300 flex-col items-center py-10">
        <Dropdown menu={{ items: profileMenuItems }} trigger={['click']} placement="bottomRight">
          <div className="flex flex-col items-center cursor-pointer mb-30">
            <Avatar
              name={user?.displayName}
              size="40"
              round={true}
              maxInitials={2}
              src={user?.avatarUrl}
            />
          </div>
        </Dropdown>

        <div className="flex flex-col gap-8 items-center">
          <Badge count={totalUnreadMessages} offset={[-4, 4]} size="small" overflowCount={99}>
            <div
              className={`px-14 text-xl py-10 cursor-pointer text-primary border-primary/20 rounded-md transition-all ${
                isChat ? 'bg-primary/15' : 'hover:bg-gray-100'
              }`}
              onClick={() => navigate('/chat')}
            >
              <MessageCircle size={25} strokeWidth={1.75} />
            </div>
          </Badge>

          <Badge count={totalFriendRequests} offset={[-4, 4]} size="small" overflowCount={99}>
            <div
              className={`px-14 text-xl py-10 cursor-pointer text-primary border-primary/20 rounded-md transition-all ${
                isFriends ? 'bg-primary/15' : 'hover:bg-gray-100'
              }`}
              onClick={() => navigate('/friends')}
            >
              <BookUser size={25} strokeWidth={1.75} />
            </div>
          </Badge>
        </div>
      </div>

      {/* Nội dung chính */}
      <div className="flex-1 min-w-0 h-full overflow-hidden relative">
        <Outlet />
      </div>
      <CallOverlay />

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
