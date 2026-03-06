import { Layout, Input, Flex, Image, Typography, Button, Badge } from 'antd';
import {
    SearchOutlined,
    SendOutlined,
    UserAddOutlined,
    UsergroupAddOutlined,
} from '@ant-design/icons';
import { getSocket } from '@/socket';
import { useEffect, useState, useRef } from 'react';
import ConversationService from '@/services/conversation.service';
import useAuthenticationStore from '@/stores/authentication.store';
import timeAgo from '@/helpers/time.helper';

const Chat = () => {
    const socket = getSocket();
    const { Content, Sider } = Layout;
    const [hasMore, setHasMore] = useState(true);
    const [loading, setLoading] = useState(false);
    const cursorRef = useRef<HTMLDivElement>(null);
    const [newMessage, setNewMessage] = useState('');
    const { user } = useAuthenticationStore.getState();
    const [messages, setMessages] = useState<any[]>([]);
    const chatContainerRef = useRef<HTMLDivElement>(null);
    const [conversations, setConversations] = useState<any[]>([]);
    const [nextCursor, setNextCursor] = useState<string | null>(null);
    const [selectedConversation, setSelectedConversation] = useState<any>(null);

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

    const handleSendDirectMessage = async (
        recipientId: string,
        content: string,
        conversationId: string
    ) => {
        if (!newMessage.trim() || !selectedConversation?._id) return;

        setNewMessage('');

        try {
            socket?.emit('send_message', {
                recipientId,
                content,
                conversationId,
            });
            handleMarkAsRead(conversationId);
        } catch (error) {
            console.error('Không thể gửi tin nhắn:', error);
        }
    };

    const handleReceiveMessage = (message: any) => {
        if (message.conversationId === selectedConversation._id) {
            setMessages((prev) => [...prev, message]);
            setConversations((conversations: any) => {
                return conversations
                    .map((conversation: any) => {
                        if (conversation._id === message.conversationId) {
                            return {
                                ...conversation,
                                lastMessage: message,
                                lastMessageAt: message.createdAt,
                            };
                        }
                        return conversation;
                    })
                    .sort(
                        (a: any, b: any) =>
                            new Date(b.lastMessageAt).getTime() -
                            new Date(a.lastMessageAt).getTime()
                    );
            });
        }
    };

    // const handleNotification = (message: any) => {
    //     setConversations((prev: any) => {
    //         const updated = prev.map((conversation: any) => {
    //             if (message.conversationId === selectedConversation?._id) {
    //                 return conversation;
    //             }

    //             if (conversation._id === message.conversationId) {
    //                 return {
    //                     ...conversation,
    //                     lastMessage: message,
    //                     lastMessageAt: message.createdAt,
    //                     unreadCount: {
    //                         ...conversation.unreadCount,
    //                         [`${user?._id}`]: (conversation.unreadCounts?.[`${user?._id}`] || 0) + 1
    //                     }
    //                 };
    //             }
    //             return conversation;
    //         });

    //         return updated.sort(
    //             (a: any, b: any) =>
    //                 new Date(b.lastMessageAt).getTime() -
    //                 new Date(a.lastMessageAt).getTime()
    //         );
    //     });
    // };

    const handleMarkAsRead = async (conversationId: string) => {
        if (!conversationId) return;
        if (!socket) return;

        socket.emit('mark_as_read', conversationId);
    };

    // Reset unread count
    useEffect(() => {
        if (!socket) return;
        if (conversations.length === 0) return;
        socket.on('marked_as_read', (conversationNeedToUpdate: any) => {
            setConversations((prev: any[]) => {
                return prev.map((conversation: any) => {
                    return conversation._id === conversationNeedToUpdate._id
                        ? conversationNeedToUpdate
                        : conversation;
                });
            });
        });

        return () => {
            socket.off('marked_as_read');
        };
    }, [socket]);

    // scroll to bottom when new message comes in
    useEffect(() => {
        if (!chatContainerRef.current) return;
        chatContainerRef.current.scrollTo({
            top: chatContainerRef.current.scrollHeight,
            behavior: 'smooth',
        });
    }, [messages]);

    useEffect(() => {
        if (!socket) return;
        socket?.on('receive_message', handleReceiveMessage);

        return () => {
            socket.off('receive_message');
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

    // useEffect(() => {
    //     if (!socket) return;

    //     socket.on('new_message_notification', handleNotification);

    //     return () => {
    //         socket.off('new_message_notification', handleNotification);
    //     };
    // }, [socket]);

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
                <Flex className="p-6!">
                    {/* Chat conversation */}
                    {conversations.map((conversation: any) => {
                        const friend = conversation.participants.find(
                            (participant: any) => participant._id !== user?._id
                        );
                        const unread = conversation.unreadCount?.[`${user?._id}`] ?? 0;
                        return (
                            <Flex
                                className={`w-full! p-10! rounded-lg! cursor-pointer ${selectedConversation?._id ===
                                    conversation._id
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
                                        <Typography.Text className="text-gray-500!">
                                            {conversation.lastMessage.content}
                                        </Typography.Text>
                                        {user && conversation?._id !== selectedConversation?._id && conversation.unreadCount[user?._id] >
                                            0 && (
                                                <Flex
                                                    align="center"
                                                    justify="center"
                                                    className="bg-primary! text-white! rounded-full! w-20! h-20! ml-10!"
                                                >
                                                    {unread > 0 && (
                                                        <Badge>{unread}</Badge>
                                                    )}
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

            <Content className="h-screen lg:w-full bg-white!">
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
                        <div
                            ref={chatContainerRef}
                            id="conversation-body"
                            className="flex-1 overflow-y-scroll mt-60 bg-gray-100 p-10"
                        >
                            <div
                                ref={cursorRef}
                                className="w-full h-100 border-gray-100"
                            ></div>
                            {messages?.map((msg, idx) => {
                                const sender =
                                    selectedConversation?.participants.find(
                                        (p: any) => p._id === msg.senderId
                                    );
                                const isMe = msg.senderId === user?._id;
                                const prev = messages?.[idx - 1];
                                const showAvatar =
                                    !isMe &&
                                    (!prev || prev.senderId !== msg.senderId);

                                return (
                                    <Flex
                                        key={msg._id}
                                        className={`w-full! ${isMe ? 'justify-end' : 'justify-start'}`}
                                        align="flex-start"
                                    >
                                        {!isMe && showAvatar ? (
                                            <Image
                                                src={sender?.avatarUrl}
                                                preview={false}
                                                alt={sender?.displayName}
                                                className="w-40! h-40! rounded-full! mr-6!"
                                                fallback="/default-avatar.svg"
                                            />
                                        ) : !isMe ? (
                                            <div className="w-40! h-40! mr-6!" />
                                        ) : null}

                                        <div
                                            className={`p-10! border! border-gray-200! my-6! rounded-md! max-w-[70%]! ${isMe ? 'self-end! bg-white! text-white!' : 'self-start! bg-primary/15!'} `}
                                        >
                                            <Typography.Text
                                                className={
                                                    isMe ? 'text-white' : ''
                                                }
                                            >
                                                {msg.content}
                                            </Typography.Text>
                                        </div>
                                    </Flex>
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
                                placeholder={`Nhập tin nhắn tới ${selectedConversation.participants.find(
                                    (participant: any) =>
                                        participant._id !== user?._id
                                )?.displayName || 'Người dùng'
                                    }`}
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
