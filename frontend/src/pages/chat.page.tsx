import { getSocket } from '@/socket';
import { useEffect } from 'react';
import Sidebar from '@/components/ui/chat-sidebar.component';
import useChatStore from '@/stores/chat.store';
import ChatContent from '@/components/ui/chat-content.component';
import { Spin } from 'antd';

const Chat = () => {
    const socket = getSocket();
    const getAllConversations = useChatStore(
        (store) => store.getAllConversations
    );
    const updateConversationSidebar = useChatStore(
        (store) => store.updateConversationSidebar
    );
    const handleReceiveMessage = useChatStore(
        (store) => store.handleReceiveMessage
    );
    const handleMessageSeen = useChatStore((store) => store.handleMessageSeen);
    const isInitialized = useChatStore((store) => store.isInitialized);

    // Reset unread count
    useEffect(() => {
        if (!socket) return;

        socket.on('marked_as_read', updateConversationSidebar);
        socket.on('new_message_notification', updateConversationSidebar);
        socket.on('message_seen', handleMessageSeen);

        return () => {
            socket.off('marked_as_read', updateConversationSidebar);
            socket.off('new_message_notification', updateConversationSidebar);
            socket.off('message_seen', handleMessageSeen);
        };
    }, [socket, updateConversationSidebar, handleMessageSeen]);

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
        getAllConversations();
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
    
    if (!isInitialized) {
        return (
            <div className="flex h-screen w-full items-center justify-center bg-white">
                <div className="flex flex-col items-center gap-4">
                    <Spin size="large" />
                    <span className="text-gray-500 animate-pulse">
                        Đang tải cuộc trò chuyện...
                    </span>
                </div>
            </div>
        );
    }

    return (
        <div className="flex w-full h-screen overflow-hidden">
            <Sidebar />
            <ChatContent />
        </div>
    );
};

export default Chat;
