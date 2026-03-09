import { Layout } from 'antd';
import { getSocket } from '@/socket';
import { useEffect } from 'react';
import Sidebar from '@/components/ui/chat-sidebar.component';
import useChatStore from '@/stores/chat.store';
import ChatContent from '@/components/ui/chat-content.component';

const Chat = () => {
    const socket = getSocket();
    const setMessages = useChatStore((store) => store.setMessages);
    const setHasMore = useChatStore((store) => store.setHasMore);
    const setNextCursor = useChatStore((store) => store.setNextCursor);
    const selectedConversation = useChatStore(
        (store) => store.selectedConversation
    );
    const getAllConversations = useChatStore(
        (store) => store.getAllConversations
    );
    const updateConversationSidebar = useChatStore(
        (store) => store.updateConversationSidebar
    );
    const getConversationMessages = useChatStore(
        (store) => store.getConversationMessages
    );
    const handleReceiveMessage = useChatStore(
        (store) => store.handleReceiveMessage
    );

    // Reset unread count
    useEffect(() => {
        if (!socket) return;

        socket.on('marked_as_read', updateConversationSidebar);
        socket.on('new_message_notification', updateConversationSidebar);

        return () => {
            socket.off('marked_as_read', updateConversationSidebar);
            socket.off('new_message_notification', updateConversationSidebar);
        };
    }, [socket, updateConversationSidebar]);

    useEffect(() => {
        if (!socket) return;
        socket?.on('receive_message', (message: any) => {
            handleReceiveMessage(message);
        });

        return () => {
            socket.off('receive_message', handleReceiveMessage);
        };
    }, [socket, selectedConversation?._id]);

    useEffect(() => {
        getAllConversations();
    }, []);

    // Reset when user chanage conversation
    useEffect(() => {
        if (!selectedConversation?._id) return;

        const conversationId = selectedConversation._id;
        setMessages([]);
        setNextCursor(null);
        setHasMore(true);

        getConversationMessages(conversationId, null);

        socket?.emit('join_room', conversationId);

        return () => {
            socket?.emit('leave_room', conversationId);
        };
    }, [selectedConversation?._id]);

    return (
        <Layout>
            <Sidebar className="" />

            <ChatContent />
        </Layout>
    );
};

export default Chat;
