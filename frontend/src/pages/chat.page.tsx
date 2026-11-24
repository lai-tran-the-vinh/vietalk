import { getSocket } from '@/socket';
import { useEffect } from 'react';
import Sidebar from '@/components/ui/chat-sidebar.component';
import useChatStore from '@/stores/chat.store';
import ChatContent from '@/components/ui/chat-content.component';
import ChatSearchPanel from '@/components/ui/chat-search-panel.component';
import ChatInfoPanel from '@/components/ui/chat-info-panel.component';

const Chat = () => {
  const socket = getSocket();
  const getAllConversations = useChatStore((store) => store.getAllConversations);
  const updateConversationSidebar = useChatStore((store) => store.updateConversationSidebar);
  const handleReceiveMessage = useChatStore((store) => store.handleReceiveMessage);
  const handleMessageSeen = useChatStore((store) => store.handleMessageSeen);
  const addNewConversation = useChatStore((store) => store.addNewConversation);

  // Reset unread count
  useEffect(() => {
    if (!socket) return;

    socket.on('marked_as_read', updateConversationSidebar);
    socket.on('new_message_notification', updateConversationSidebar);
    socket.on('message_seen', handleMessageSeen);
    socket.on('new_conversation', addNewConversation);

    return () => {
      socket.off('marked_as_read', updateConversationSidebar);
      socket.off('new_message_notification', updateConversationSidebar);
      socket.off('message_seen', handleMessageSeen);
      socket.off('new_conversation', addNewConversation);
    };
  }, [socket, updateConversationSidebar, handleMessageSeen, addNewConversation]);

  useEffect(() => {
    if (!socket) return;

    const onReceiveMessage = (message: any) => {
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
  }, []);

  useEffect(() => {
    if (!socket) return;

    const { updateUserStatus } = useChatStore.getState();

    const handleUserOnline = ({ userId }: { userId: string }) => {
      updateUserStatus(userId, true);
    };

    const handleUserOffline = ({ userId }: { userId: string }) => {
      updateUserStatus(userId, false, new Date());
    };

    socket.on('user_online', handleUserOnline);
    socket.on('user_offline', handleUserOffline);

    return () => {
      socket.off('user_online', handleUserOnline);
      socket.off('user_offline', handleUserOffline);
    };
  }, [socket]);

  return (
    <div className="flex w-full h-svh overflow-hidden">
      <Sidebar />
      <div className="flex-1 flex relative min-w-0 h-svh">
        <ChatContent />
        <ChatSearchPanel />
        <ChatInfoPanel />
      </div>
    </div>
  );
};

export default Chat;
