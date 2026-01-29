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
                <Flex>
                    {/* Chat conversation */}
                    {conversations.map((conversation: any) => {
                        const friend = conversation.participants.find(
                            (participant: any) => participant._id !== user?._id
                        );
                        return (
                            <Flex
                                className="w-full! px-16! cursor-pointer"
                                align="center"
                                onClick={() => {
                                    setSelectedConversation(conversation);
                                }}
                                key={conversation?._id}
                            >
                                <Flex className="" justify="center">
                                    <Image
                                        src={friend?.avatarUrl}
                                        preview={false}
                                        alt="Anh dai dien"
                                        className="w-60! h-60! rounded-full!"
                                        fallback="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMIAAADDCAYAAADQvc6UAAABRWlDQ1BJQ0MgUHJvZmlsZQAAKJFjYGASSSwoyGFhYGDIzSspCnJ3UoiIjFJgf8LAwSDCIMogwMCcmFxc4BgQ4ANUwgCjUcG3awyMIPqyLsis7PPOq3QdDFcvjV3jOD1boQVTPQrgSkktTgbSf4A4LbmgqISBgTEFyFYuLykAsTuAbJEioKOA7DkgdjqEvQHEToKwj4DVhAQ5A9k3gGyB5IxEoBmML4BsnSQk8XQkNtReEOBxcfXxUQg1Mjc0dyHgXNJBSWpFCYh2zi+oLMpMzyhRcASGUqqCZ16yno6CkYGRAQMDKMwhqj/fAIcloxgHQqxAjIHBEugw5sUIsSQpBobtQPdLciLEVJYzMPBHMDBsayhILEqEO4DxG0txmrERhM29nYGBddr//5/DGRjYNRkY/l7////39v///y4Dmn+LgeHANwDrkl1AuO+pmgAAADhlWElmTU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAAqACAAQAAAABAAAAwqADAAQAAAABAAAAwwAAAAD9b/HnAAAHlklEQVR4Ae3dP3PTWBSGcbGzM6GCKqlIBRV0dHRJFarQ0eUT8LH4BnRU0NHR0UEFVdIlFRV7TzRksomPY8uykTk/zewQfKw/9znv4yvJynLv4uLiV2dBoDiBf4qP3/ARuCRABEFAoBEgghggQAQZQKAnYEaQBAQaASKIAQJEkAEEegJmBElAoBEgghggQAQZQKAnYEaQBAQaASKIAQJEkAEEegJmBElAoBEgghggQAQZQKAnYEaQBAQaASKIAQJEkAEEegJmBElAoBEgghggQAQZQKAnYEaQBAQaASKIAQJEkAEEegJmBElAoBEgghggQAQZQKAnYEaQBAQaASKIAQJEkAEEegJmBElAoBEgghggQAQZQKAnYEaQBAQaASKIAQJEkAEEegJmBElAoBEgghggQAQZQKAnYEaQBAQaASKIAQJEkAEEegJmBElAoBEgghggQAQZQKAnYEaQBAQaASKIAQJEkAEEegJmBElAoBEgghggQAQZQKAnYEaQBAQaASKIAQJEkAEEegJmBElAoBEgghggQAQZQKAnYEaQBAQaASKIAQJEkAEEegJmBElAoBEgghggQAQZQKAnYEaQBAQaASKIAQJEkAEEegJmBElAoBEgghggQAQZQKAnYEaQBAQaASKIAQJEkAEEegJmBElAoBEgghgg0Aj8i0JO4OzsrPv69Wv+hi2qPHr0qNvf39+iI97soRIh4f3z58/u7du3SXX7Xt7Z2enevHmzfQe+oSN2apSAPj09TSrb+XKI/f379+08+A0cNRE2ANkupk+ACNPvkSPcAAEibACyXUyfABGm3yNHuAECRNgAZLuYPgEirKlHu7u7XdyytGwHAd8jjNyng4OD7vnz51dbPT8/7z58+NB9+/bt6jU/TI+AGWHEnrx48eJ/EsSmHzx40L18+fLyzxF3ZVMjEyDCiEDjMYZZS5wiPXnyZFbJaxMhQIQRGzHvWR7XCyOCXsOmiDAi1HmPMMQjDpbpEiDCiL358eNHurW/5SnWdIBbXiDCiA38/Pnzrce2YyZ4//59F3ePLNMl4PbpiL2J0L979+7yDtHDhw8vtzzvdGnEXdvUigSIsCLAWavHp/+qM0BcXMd/q25n1vF57TYBp0a3mUzilePj4+7k5KSLb6gt6ydAhPUzXnoPR0dHl79WGTNCfBnn1uvSCJdegQhLI1vvCk+fPu2ePXt2tZOYEV6/fn31dz+shwAR1sP1cqvLntbEN9MxA9xcYjsxS1jWR4AIa2Ibzx0tc44fYX/16lV6NDFLXH+YL32jwiACRBiEbf5KcXoTIsQSpzXx4N28Ja4BQoK7rgXiydbHjx/P25TaQAJEGAguWy0+2Q8PD6/Ki4R8EVl+bzBOnZY95fq9rj9zAkTI2SxdidBHqG9+skdw43borCXO/ZcJdraPWdv22uIEiLA4q7nvvCug8WTqzQveOH26fodo7g6uFe/a17W3+nFBAkRYENRdb1vkkz1CH9cPsVy/jrhr27PqMYvENYNlHAIesRiBYwRy0V+8iXP8+/fvX11Mr7L7ECueb/r48eMqm7FuI2BGWDEG8cm+7G3NEOfmdcTQw4h9/55lhm7DekRYKQPZF2ArbXTAyu4kDYB2YxUzwg0gi/41ztHnfQG26HbGel/crVrm7tNY+/1btkOEAZ2M05r4FB7r9GbAIdxaZYrHdOsgJ/wCEQY0J74TmOKnbxxT9n3FgGGWWsVdowHtjt9Nnvf7yQM2aZU/TIAIAxrw6dOnAWtZZcoEnBpNuTuObWMEiLAx1HY0ZQJEmHJ3HNvGCBBhY6jtaMoEiJB0Z29vL6ls58vxPcO8/zfrdo5qvKO+d3Fx8Wu8zf1dW4p/cPzLly/dtv9Ts/EbcvGAHhHyfBIhZ6NSiIBTo0LNNtScABFyNiqFCBChULMNNSdAhJyNSiECRCjUbEPNCRAhZ6NSiAARCjXbUHMCRMjZqBQiQIRCzTbUnAARcjYqhQgQoVCzDTUnQIScjUohAkQo1GxDzQkQIWejUogAEQo121BzAkTI2agUIkCEQs021JwAEXI2KoUIEKFQsw01J0CEnI1KIQJEKNRsQ80JECFno1KIABEKNdtQcwJEyNmoFCJAhELNNtScABFyNiqFCBChULMNNSdAhJyNSiECRCjUbEPNCRAhZ6NSiAARCjXbUHMCRMjZqBQiQIRCzTbUnAARcjYqhQgQoVCzDTUnQIScjUohAkQo1GxDzQkQIWejUogAEQo121BzAkTI2agUIkCEQs021JwAEXI2KoUIEKFQsw01J0CEnI1KIQJEKNRsQ80JECFno1KIABEKNdtQcwJEyNmoFCJAhELNNtScABFyNiqFCBChULMNNSdAhJyNSiECRCjUbEPNCRAhZ6NSiAARCjXbUHMCRMjZqBQiQIRCzTbUnAARcjYqhQgQoVCzDTUnQIScjUohAkQo1GxDzQkQIWejUogAEQo121BzAkTI2agUIkCEQs021JwAEXI2KoUIEKFQsw01J0CEnI1KIQJEKNRsQ80JECFno1KIABEKNdtQcwJEyNmoFCJAhELNNtScABFyNiqFCBChULMNNSdAhJyNSiEC/wGgKKC4YMA4TAAAAABJRU5ErkJggg=="
                                    />
                                </Flex>
                                <Flex vertical className="ml-20!">
                                    <Flex justify="space-between">
                                        <Typography.Text className="">
                                            {friend?.displayName}
                                        </Typography.Text>
                                        <Typography.Text className="">
                                            {timeAgo(
                                                conversation.lastMessageAt
                                            )}
                                        </Typography.Text>
                                    </Flex>
                                    <Flex justify="space-between">
                                        <Typography.Text>
                                            {conversation.lastMessage.content}
                                        </Typography.Text>
                                        <div>
                                            {
                                                conversation.unreadCount[
                                                friend?._id
                                                ]
                                            }
                                        </div>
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
                            className="absolute p-12 top-0 left-0 right-0 border-b border-b-gray-200 h-60"
                        >
                            <Typography.Title level={4} className=''>{
                                selectedConversation.participants.find(
                                    (participant: any) =>
                                        participant._id !== user?._id
                                ).displayName
                            }</Typography.Title>
                        </div>
                        <div id="conversation-body" className="flex-1">
                            <div
                                ref={cursorRef}
                                className="w-full h-100 border-gray-100"
                            ></div>
                            {messages?.map((msg) => {
                                return (
                                    <div
                                        key={msg._id}
                                        className={`p-2 my-1 rounded-lg max-w-[70%] ${msg.senderId === user?._id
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
                            className="px-6! border-t! h-50! border-gray-200!"
                        >
                            <Input.TextArea
                                value={newMessage}
                                onChange={(e) => setNewMessage(e.target.value)}
                                placeholder="Nhập tin nhắn..."
                                className="border-none! focus:ring-0!"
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
