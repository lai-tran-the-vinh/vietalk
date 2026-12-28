import { getSocket } from '@/socket';
import { useEffect } from 'react';
import Sidebar from '@/components/ui/chat-sidebar.component';
import useChatStore from '@/stores/chat.store';
import ChatContent from '@/components/ui/chat-content.component';
import ChatSearchPanel from '@/components/ui/chat-search-panel.component';
import ChatInfoPanel from '@/components/ui/chat-info-panel.component';
import type { MessageInterface } from '@/interfaces/message.interface';

const Chat = () => {
  const socket = getSocket();
  const getAllConversations = useChatStore((store) => store.getAllConversations);
  const handleReceiveMessage = useChatStore((store) => store.handleReceiveMessage);
  const handleReactionUpdated = useChatStore((store) => store.handleReactionUpdated);
  const handleMessageRecalled = useChatStore((store) => store.handleMessageRecalled);
  const handleMessageDeletedForMe = useChatStore((store) => store.handleMessageDeletedForMe);
  const handleUserTyping = useChatStore((store) => store.handleUserTyping);
  const handleUserStopTyping = useChatStore((store) => store.handleUserStopTyping);

  // Realtime message interactions (các sự kiện sidebar & thông báo đã đăng ký tập trung tại AppLayout)
  useEffect(() => {
    if (!socket) return;

    socket.on('message_reaction_updated', handleReactionUpdated);
    socket.on('message_recalled', handleMessageRecalled);
    socket.on('message_deleted_for_me', handleMessageDeletedForMe);
    socket.on('user_typing', handleUserTyping);
    socket.on('user_stop_typing', handleUserStopTyping);

    return () => {
      socket.off('message_reaction_updated', handleReactionUpdated);
      socket.off('message_recalled', handleMessageRecalled);
      socket.off('message_deleted_for_me', handleMessageDeletedForMe);
      socket.off('user_typing', handleUserTyping);
      socket.off('user_stop_typing', handleUserStopTyping);
    };
  }, [
    socket,
    handleReactionUpdated,
    handleMessageRecalled,
    handleMessageDeletedForMe,
    handleUserTyping,
    handleUserStopTyping,
  ]);

  useEffect(() => {
    if (!socket) return;

    const onReceiveMessage = (message: MessageInterface) => {
      handleReceiveMessage(message);
    };

    socket.on('receive_message', onReceiveMessage);

    return () => {
      socket.off('receive_message', onReceiveMessage);
    };
  }, [socket, handleReceiveMessage]);

  useEffect(() => {
    if (!socket) return;

    const onConnect = () => {
      const currentConversation = useChatStore.getState().selectedConversation;
      if (currentConversation) {
        socket.emit('join_room', currentConversation._id);
      }
    };

    socket.on('connect', onConnect);

    return () => {
      socket.off('connect', onConnect);
    };
  }, [socket]);

  useEffect(() => {
    const currentConversations = useChatStore.getState().conversations;
    getAllConversations(currentConversations.length === 0);
  }, [getAllConversations]);

  useEffect(() => {
    if (!socket) return;

    const { updateUserStatus, syncOnlineUsers } = useChatStore.getState();

    const handleUserOnline = ({ userId }: { userId: string }) => {
      updateUserStatus(userId, true);
    };

    const handleUserOffline = ({
      userId,
      lastOnlineAt,
    }: {
      userId: string;
      lastOnlineAt?: string | Date;
    }) => {
      updateUserStatus(userId, false, lastOnlineAt ? new Date(lastOnlineAt) : new Date());
    };

    const handleOnlineUsersSync = ({ userIds }: { userIds: string[] }) => {
      if (Array.isArray(userIds)) {
        syncOnlineUsers(userIds);
      }
    };

    socket.on('user_online', handleUserOnline);
    socket.on('user_offline', handleUserOffline);
    socket.on('online_users_sync', handleOnlineUsersSync);

    return () => {
      socket.off('user_online', handleUserOnline);
      socket.off('user_offline', handleUserOffline);
      socket.off('online_users_sync', handleOnlineUsersSync);
    };
  }, [socket]);

  return (
    <div className="flex w-full h-full overflow-hidden">
      <Sidebar />
      <div className="flex-1 flex relative min-w-0 h-full">
        <ChatContent />
        <ChatSearchPanel />
        <ChatInfoPanel />
      </div>
    </div>
  );
};

export default Chat;
