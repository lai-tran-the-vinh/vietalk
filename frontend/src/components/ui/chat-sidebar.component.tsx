import { Badge, Input, Layout, Typography, Flex, Skeleton } from 'antd';
import {
    SearchOutlined,
    UserAddOutlined,
    UsergroupAddOutlined,
} from '@ant-design/icons';
import Avatar from 'react-avatar';
import TimeHelper from '@/helpers/time.helper';
import useChatStore, { type ChatStoreInterface } from '@/stores/chat.store';
import useAuthenticationStore from '@/stores/authentication.store';
import type {
    ConversationInterface,
    ParticipantInterface,
} from '@/interfaces/conversation.interface';
import { useEffect, useState } from 'react';
import { getSocket } from '@/socket';
import FriendRequestModal from './friend-request-modal.component';
const { Sider } = Layout;

interface SidebarProps {
    className?: string;
}

const Sidebar = ({ className }: SidebarProps) => {
    const [open, setOpen] = useState(false);
    const socket = getSocket();
    const conversations = useChatStore(
        (store: ChatStoreInterface) => store.conversations
    );
    const setMessages = useChatStore((store) => store.setMessages);
    const setHasMore = useChatStore((store) => store.setHasMore);
    const setNextCursor = useChatStore((store) => store.setNextCursor);
    const getConversationMessages = useChatStore(
        (store) => store.getConversationMessages
    );
    const selectedConversation = useChatStore(
        (store: ChatStoreInterface) => store.selectedConversation
    );
    const setSelectedConversation = useChatStore(
        (store: ChatStoreInterface) => store.setSelectedConversation
    );
    const handleMarkAsRead = useChatStore(
        (store: ChatStoreInterface) => store.handleMarkAsRead
    );
    const isInitialized = useChatStore(
        (store: ChatStoreInterface) => store.isInitialized
    );
    const loading = useChatStore((store: ChatStoreInterface) => store.loading);
    const user = useAuthenticationStore((store: any) => store.user);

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
        <Sider
            width={300}
            className={`${className} ${selectedConversation ? 'hidden! md:block!' : 'block!'} h-svh border-r! border-gray-300! bg-white! w-full! md:w-300! min-w-full! md:min-w-300! max-w-full! md:max-w-300!`}
        >
            <FriendRequestModal open={open} onClose={() => setOpen(false)} />

            {/* Sidebar header */}
            <Flex
                align="center"
                className="border-b border-gray-300 px-10! py-8!"
            >
                <Input
                    placeholder="Tìm kiếm"
                    prefix={<SearchOutlined />}
                    variant="filled"
                    className="mr-4! h-32!"
                />
                <UserAddOutlined
                    className="hover:bg-gray-100 cursor-pointer p-10 rounded-xl! text-gray-500!"
                    onClick={() => setOpen(true)}
                />
                <UsergroupAddOutlined className="hover:bg-gray-100 cursor-pointer p-10 rounded-xl! text-gray-500!" />
            </Flex>

            {/* Sidebar body */}
            <Flex vertical className="p-6! overflow-y-auto! flex-1!">
                {loading && conversations.length === 0 ? (
                    <div className="flex flex-col gap-20 p-10">
                        {[1, 2, 3, 4, 5, 6].map((i) => (
                            <Flex
                                key={i}
                                gap={12}
                                align="center"
                                className="py-8"
                            >
                                <Skeleton.Avatar
                                    active
                                    size={50}
                                    shape="circle"
                                />
                                <div className="flex flex-col gap-2 flex-1">
                                    <Skeleton.Input
                                        active
                                        style={{ width: '60%', height: 16 }}
                                        size="small"
                                    />
                                    <Skeleton.Input
                                        active
                                        style={{ width: '90%', height: 14 }}
                                        size="small"
                                    />
                                </div>
                            </Flex>
                        ))}
                    </div>
                ) : (
                    <>
                        {conversations.length === 0 && (
                            <Typography.Text className="text-gray-500! mx-auto! mt-20!">
                                Chưa có cuộc trò chuyện nào
                            </Typography.Text>
                        )}
                        {/* Chat conversation */}
                        {conversations.map(
                            (conversation: ConversationInterface) => {
                                const friend = conversation.participants.find(
                                    (participant: ParticipantInterface) =>
                                        participant._id !== user?._id
                                );
                                const unread =
                                    conversation.unreadCount?.[user?._id] ?? 0;
                                return (
                                    <Flex
                                        className={`w-full! p-10! rounded-lg! cursor-pointer ${selectedConversation?._id ===
                                            conversation._id
                                            ? 'bg-gray-100!'
                                            : 'hover:bg-gray-50!'
                                            }`}
                                        align="center"
                                        onClick={() => {
                                            setSelectedConversation(
                                                conversation
                                            );
                                            handleMarkAsRead(conversation._id);
                                        }}
                                        key={conversation?._id}
                                    >
                                        <Avatar
                                            name={friend?.displayName}
                                            size="50"
                                            round={true}
                                            maxInitials={2}
                                            src={friend?.avatarUrl}
                                        />

                                        <Flex
                                            vertical
                                            className="ml-10! flex-1!"
                                        >
                                            <Flex
                                                justify="space-between"
                                                className="w-full!"
                                            >
                                                <Typography.Text className="block! text-[16px]!">
                                                    {friend?.displayName}
                                                </Typography.Text>
                                                <Typography.Text className="block! text-[12px]!">
                                                    {TimeHelper.timeAgo(
                                                        conversation.lastMessageAt
                                                    )}
                                                </Typography.Text>
                                            </Flex>
                                            <Flex justify="space-between">
                                                <Typography.Text className="text-gray-500!">
                                                    {conversation.lastMessage
                                                        ?.content ||
                                                        'Chưa có tin nhắn'}
                                                </Typography.Text>
                                                {user &&
                                                    conversation?._id !==
                                                    selectedConversation?._id &&
                                                    unread > 0 && (
                                                        <Flex
                                                            align="center"
                                                            justify="center"
                                                            className="bg-primary! text-white! rounded-full! w-20! h-20! ml-10!"
                                                        >
                                                            <Badge
                                                                count={unread}
                                                            />
                                                        </Flex>
                                                    )}
                                            </Flex>
                                        </Flex>
                                    </Flex>
                                );
                            }
                        )}
                    </>
                )}
            </Flex>

            {/* Sidebar footer */}
            <Flex></Flex>
        </Sider>
    );
};

export default Sidebar;
