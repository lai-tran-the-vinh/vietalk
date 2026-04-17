import { Avatar, Layout } from 'antd';
import { getSocket } from '@/socket';
import { useEffect } from 'react';
import Sidebar from '@/components/ui/chat-sidebar.component';
import useChatStore from '@/stores/chat.store';
import ChatContent from '@/components/ui/chat-content.component';
import UserOutlined from '@ant-design/icons/lib/icons/UserOutlined';
import useAuthenticationStore from '@/stores/authentication.store';

const Chat = () => {
    const socket = getSocket();
    const user = useAuthenticationStore((store) => store.user);
    const selectedConversation = useChatStore(
        (store) => store.selectedConversation
    );
    const getAllConversations = useChatStore(
        (store) => store.getAllConversations
    );
    const updateConversationSidebar = useChatStore(
        (store) => store.updateConversationSidebar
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
        <Layout>
            <div className='h-screen w-60'>
                <div className='flex justify-center mt-10 cursor-pointer'>
                    <Avatar
                        size={40}
                        src={user?.avatar}
                        icon={<UserOutlined />}
                        alt="Anh dai dien"
                    />
                    <div></div>
                </div>

                <div>

                </div>

            </div>
            <Sidebar />
            <ChatContent />
        </Layout>
    );
};

export default Chat;
