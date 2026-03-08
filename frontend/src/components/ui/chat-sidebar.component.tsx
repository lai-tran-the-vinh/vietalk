import { Badge, Input, Layout, Typography, Flex, Avatar } from 'antd';
import {
    SearchOutlined,
    UserAddOutlined,
    UsergroupAddOutlined,
} from '@ant-design/icons';
import timeAgo from '@/helpers/time.helper';
import useChatStore, { type ChatStoreInterface } from '@/stores/chat.store';
import useAuthenticationStore, {
    type AuthenticationStoreInterface,
} from '@/stores/authentication.store';
import type {
    ConversationInterface,
    ParticipantInterface,
} from '@/interfaces/conversation.interface';
const { Sider } = Layout;

interface SidebarProps {
    className?: string;
}

const Sidebar = ({ className }: SidebarProps) => {
    const conversations = useChatStore(
        (store: ChatStoreInterface) => store.conversations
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
    const user = useAuthenticationStore((store: any) => store.user);
    return (
        <Sider
            width={300}
            className={`${className} h-screen border border-gray-300 bg-white!`}
        >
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
                <UserAddOutlined className="hover:bg-gray-100 cursor-pointer p-10 rounded-xl! text-gray-500!" />
                <UsergroupAddOutlined className="hover:bg-gray-100 cursor-pointer p-10 rounded-xl! text-gray-500!" />
            </Flex>

            {/* Sidebar body */}
            <Flex className="p-6! overflow-y-auto!">
                {/* Chat conversation */}
                {conversations.map((conversation: ConversationInterface) => {
                    const friend = conversation.participants.find(
                        (participant: ParticipantInterface) =>
                            participant.userId !== user?._id
                    );
                    const unread = conversation.unreadCount?.[user?._id] ?? 0;
                    return (
                        <Flex
                            className={`w-full! p-10! rounded-lg! cursor-pointer ${
                                selectedConversation?._id === conversation._id
                                    ? 'bg-gray-100!'
                                    : 'hover:bg-gray-50!'
                            }`}
                            align="center"
                            onClick={() => {
                                setSelectedConversation(conversation);
                                handleMarkAsRead(conversation._id);
                            }}
                            key={conversation?._id}
                        >
                            <Flex
                                className="border border-gray-300 rounded-full w-50! h-50! p-6! box-border!"
                                justify="center"
                            >
                                <Avatar
                                    src={friend?.avatarUrl}
                                    alt="Anh dai dien"
                                    className="rounded-full!"
                                />
                            </Flex>
                            <Flex vertical className="ml-10! flex-1!">
                                <Flex
                                    justify="space-between"
                                    className="w-full!"
                                >
                                    <Typography.Text className="block! text-[16px]!">
                                        {friend?.displayName}
                                    </Typography.Text>
                                    <Typography.Text className="block! text-[12px]!">
                                        {timeAgo(conversation.lastMessageAt)}
                                    </Typography.Text>
                                </Flex>
                                <Flex justify="space-between">
                                    <Typography.Text className="text-gray-500!">
                                        {conversation.lastMessage?.content ||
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
                                                <Badge count={unread} />
                                            </Flex>
                                        )}
                                </Flex>
                            </Flex>
                        </Flex>
                    );
                })}
            </Flex>

            {/* Sidebar footer */}
            <Flex></Flex>
        </Sider>
    );
};

export default Sidebar;
