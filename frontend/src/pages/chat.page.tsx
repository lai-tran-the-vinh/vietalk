import { Layout, Input, Flex, Image, Typography, Button } from 'antd';
import {
    SearchOutlined,
    SendOutlined,
    UserAddOutlined,
    UsergroupAddOutlined,
} from '@ant-design/icons';
import { useEffect, useState, useRef } from 'react';
import ConversationService from '@/services/conversation.service';
import useAuthenticationStore from '@/stores/authentication.store';
import timeAgo from '@/helpers/time.helper';
import MessageService from '@/services/message.service';

const Chat = () => {
    const { Content, Sider } = Layout;
    const { user } = useAuthenticationStore.getState();
    const [conversations, setConversations] = useState([]);
    const [selectedConversation, setSelectedConversation] = useState<any>(null);
    const [messages, setMessages] = useState<any[]>([]);
    const [nextCursor, setNextCursor] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [hasMore, setHasMore] = useState(true);
    const chatContainerRef = useRef<HTMLDivElement>(null);
    const cursorRef = useRef<HTMLDivElement>(null);

    const getAllConversations = async () => {
        try {
            const conversations =
                await ConversationService.getAllConversations();
            setConversations(conversations);
        } catch (error) {
            console.error('Có lỗi xảy ra khi lấy các đoạn hội thoại:', error);
        }
    };

    const getConversationMessages = async (
        conversationId: string,
        cursor: string | null = null
    ) => {
        if (!conversationId || loading) return;
        setLoading(true);
        try {
            const data = await ConversationService.getConversationMessages(
                conversationId,
                cursor
            );
            setMessages((prev) =>
                cursor ? [...data.messages, ...prev] : data.messages
            );

            setNextCursor(data.nextCursor);
            setHasMore(!!data.nextCursor);
        } catch (error) {
            console.error('Có lỗi xảy ra khi lấy tin nhắn:', error);
        } finally {
            setLoading(false);
        }
    };

    const [newMessage, setNewMessage] = useState('');

    const handleSendDirectMessage = async (
        recipientId: string,
        content: string,
        conversationId: string
    ) => {
        if (!newMessage.trim() || !selectedConversation?._id) return;

        const messageContent = newMessage;
        setNewMessage(''); // Xóa ô input ngay lập tức để tạo cảm giác mượt mà

        try {
            // Gọi API gửi tin nhắn (Bạn cần định nghĩa hàm này trong ConversationService)
            const sentMessage = await MessageService.sendDirectMessage(
                recipientId,
                content,
                conversationId
            );

            // Cập nhật tin nhắn mới vào danh sách hiện tại
            setMessages((prev) => [...prev, sentMessage]);

            // Tự động cuộn xuống cuối sau khi gửi
            setTimeout(() => {
                if (chatContainerRef.current) {
                    chatContainerRef.current.scrollTo({
                        top: chatContainerRef.current.scrollHeight,
                        behavior: 'smooth',
                    });
                }
            }, 100);
        } catch (error) {
            console.error('Không thể gửi tin nhắn:', error);
        }
    };

    useEffect(() => {
        getAllConversations();
    }, []);

    // Khi đổi cuộc hội thoại: Đặt lại tất cả về ban đầu
    useEffect(() => {
        if (selectedConversation?._id) {
            setMessages([]);
            setNextCursor(null);
            setHasMore(true);
            getConversationMessages(selectedConversation._id, null);
        }
    }, [selectedConversation?._id]);

    // Thiết lập IntersectionObserver cho "tải lười"
    useEffect(() => {
        const observer = new IntersectionObserver(
            ([entry]) => {
                // Nếu cursor xuất hiện trong tầm mắt và còn dữ liệu để tải
                if (
                    entry.isIntersecting &&
                    hasMore &&
                    !loading &&
                    selectedConversation?._id
                ) {
                    getConversationMessages(
                        selectedConversation._id,
                        nextCursor
                    );
                }
            },
            { threshold: 0.1 }
        );

        if (cursorRef.current) {
            observer.observe(cursorRef.current);
        }

        return () => observer.disconnect();
    }, [nextCursor, hasMore, loading, selectedConversation?._id]);

    // if (messages.length > 0) {
    //     console.log('Messages:', messages);
    // }

    return (
        <Layout>
            <Sider
                width={300}
                className="h-screen border border-gray-300 bg-white!"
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
                <Flex className='p-6!'>
                    {/* Chat conversation */}
                    {conversations.map((conversation: any) => {
                        const friend = conversation.participants.find(
                            (participant: any) => participant._id !== user?._id
                        );
                        return (
                            <Flex
                                className={`w-full! p-10! rounded-lg! cursor-pointer ${
                                    selectedConversation?._id ===
                                    conversation._id
                                        ? 'bg-gray-100!'
                                        : 'hover:bg-gray-50!'
                                }`}
                                align="center"
                                onClick={() => {
                                    setSelectedConversation(conversation);
                                }}
                                key={conversation?._id}
                            >
                                <Flex
                                    className="border border-gray-300 rounded-full w-50! h-50! p-6! box-border!"
                                    justify="center"
                                >
                                    <Image
                                        src={friend?.avatarUrl}
                                        preview={false}
                                        alt="Anh dai dien"
                                        className="rounded-full!"
                                        fallback="/default-avatar.svg"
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
                                            {timeAgo(
                                                conversation.lastMessageAt
                                            )}
                                        </Typography.Text>
                                    </Flex>
                                    <Flex justify="space-between">
                                        <Typography.Text className='text-gray-500!'>
                                            {conversation.lastMessage.content}
                                        </Typography.Text>
                                        {/* <div>
                                            {
                                                conversation.unreadCount[
                                                friend?._id
                                                ]
                                            }
                                        </div> */}
                                    </Flex>
                                </Flex>
                            </Flex>
                        );
                    })}
                </Flex>

                {/* Sidebar footer */}
                <Flex></Flex>
            </Sider>

            <Content
                ref={chatContainerRef}
                className="h-screen lg:w-full bg-white!"
            >
                {selectedConversation ? (
                    <Flex
                        id="conversation-container"
                        vertical
                        className="h-screen relative!"
                    >
                        <div
                            id="conversation-header"
                            className="absolute p-12 top-0 left-0 right-0 border-b bg-white border-b-gray-200 h-60"
                        >
                            <Typography.Title className="font-normal! text-xl!">
                                {
                                    selectedConversation.participants.find(
                                        (participant: any) =>
                                            participant._id !== user?._id
                                    ).displayName
                                }
                            </Typography.Title>
                        </div>
                        <div id="conversation-body" className="flex-1 bg-gray-100">
                            <div
                                ref={cursorRef}
                                className="w-full h-100 border-gray-100"
                            ></div>
                            {messages?.map((msg) => {
                                return (
                                    <div
                                        key={msg._id}
                                        className={`p-2 my-1 rounded-lg max-w-[70%] ${
                                            msg.senderId === user?._id
                                                ? 'self-end bg-blue-500 text-white'
                                                : 'self-start bg-gray-200'
                                        }`}
                                    >
                                        <Typography.Text
                                            className={
                                                msg.senderId === user?._id
                                                    ? 'text-white'
                                                    : ''
                                            }
                                        >
                                            {msg.content}
                                        </Typography.Text>
                                        <div className="text-[10px] opacity-70">
                                            {timeAgo(msg.createdAt)}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {/* 2. Vùng nhập liệu (Cố định ở đáy) */}
                        <Flex
                            align="center"
                            justify="center"
                            gap="small"
                            id="conversation-footer"
                            className="border-t! h-50! border-gray-200!"
                        >
                            <Input.TextArea
                                value={newMessage}
                                onChange={(e) => setNewMessage(e.target.value)}
                                placeholder="Nhập tin nhắn..."
                                className="border-none! focus:ring-0! placeholder:text-[16px]! text-[16px]! font-normal!"
                                autoSize={{ minRows: 1, maxRows: 4 }}
                                onPressEnter={(e) => {
                                    if (!e.shiftKey) {
                                        e.preventDefault();
                                        const friend =
                                            selectedConversation.participants.find(
                                                (participant: any) =>
                                                    participant._id !==
                                                    user?._id
                                            );

                                        handleSendDirectMessage(
                                            friend?._id,
                                            newMessage,
                                            selectedConversation._id
                                        );
                                    }
                                }}
                            />
                            <Button className="border-none! shadow-none!">
                                <SendOutlined size={20} />
                            </Button>
                        </Flex>
                    </Flex>
                ) : null}
            </Content>
        </Layout>
    );
};

export default Chat;
