const { Content } = Layout;
import { useEffect, useRef } from 'react';
import TimeHelper from '@/helpers/time.helper';
import useChatStore from '@/stores/chat.store';
import { SendOutlined, UserOutlined } from '@ant-design/icons';
import useAuthenticationStore from '@/stores/authentication.store';
import { Layout, Input, Flex, Typography, Button, Avatar } from 'antd';
import type { ParticipantInterface } from '@/interfaces/conversation.interface';

const ChatContent = () => {
    const selectedConversation = useChatStore(
        (store) => store.selectedConversation
    );
    const user = useAuthenticationStore((store) => store.user);
    const hasMore = useChatStore((store) => store.hasMore);
    const loading = useChatStore((store) => store.loading);
    const nextCursor = useChatStore((store) => store.nextCursor);
    const getConversationMessages = useChatStore(
        (store) => store.getConversationMessages
    );
    const messages = useChatStore((store) => store.messages);
    const newMessage = useChatStore((store) => store.newMessage);
    const setNewMessage = useChatStore((store) => store.setNewMessage);
    const handleSendDirectMessage = useChatStore(
        (store) => store.handleSendDirectMessage
    );
    const cursorRef = useRef<HTMLDivElement>(null);
    const chatContainerRef = useRef<HTMLDivElement>(null);
    // const lastMessageRef = useChatStore((store) => store.lastMessageRef)

    // useEffect(() => {
    //     if (!selectedConversation) return;
    //     if (messages.length > 0) {
    //         if (lastMessageRef._id !== messages[messages.length - 1]._id) return;
    //         chatContainerRef.current?.scrollTo({ top: chatContainerRef.current.scrollHeight })
    //     }
    // }, [selectedConversation, messages])





    const prevScrollHeightRef = useRef<number>(0);

    useEffect(() => {
        const container = chatContainerRef.current;
        if (!container || messages.length === 0) return;

        // 1. Tính độ chênh lệch chiều cao sau khi tin nhắn mới hiện ra
        const scrollDiff = container.scrollHeight - prevScrollHeightRef.current;

        // 2. Kiểm tra xem là Tin nhắn mới hay Load More
        // Nếu là tin nhắn mới (hoặc mới vào chat), chiều cao chênh lệch sẽ cực lớn
        // Nếu là load more 20 tin, chiều cao chênh lệch sẽ nhỏ (bằng đúng đoạn tin nhắn vừa thêm)

        const isAtBottom = container.scrollHeight - container.scrollTop <= container.clientHeight + 200;

        if (scrollDiff > 0 && !isAtBottom) {
            // Đây là Load More: Bù đắp lại khoảng cách bị nhảy
            container.scrollTop += scrollDiff;
        } else if (isAtBottom || prevScrollHeightRef.current === 0) {
            // Đây là Tin nhắn mới hoặc Vừa vào chat: Cuộn hẳn xuống đáy
            container.scrollTo({ top: 1000000 });
        }

        // 3. Cập nhật lại chiều cao để so sánh lần sau
        prevScrollHeightRef.current = container.scrollHeight;
    }, [messages]);


    // Config IntersectionObserver for lazy loading
    useEffect(() => {
        const observer = new IntersectionObserver(
            ([entry]) => {
                // If cursor appear and still have message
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
        <Content className="h-screen lg:w-full bg-white!">
            {selectedConversation ? (
                <Flex
                    id="conversation-container"
                    vertical
                    className="h-screen relative!"
                >
                    <Flex vertical justify='center'
                        id="conversation-header"
                        className="absolute p-10! top-0 left-0 right-0 border-b bg-white border-b-gray-200 h-52"
                    >
                        <Typography.Title className="font-normal! text-lg! mb-0!">
                            {
                                selectedConversation.participants.find(
                                    (participant: ParticipantInterface) =>
                                        participant._id !== user?._id
                                ).displayName
                            }
                        </Typography.Title>
                        <Typography.Text className="text-gray-500! text-sm!">
                            {selectedConversation.participants.find(
                                (participant: ParticipantInterface) =>
                                    participant._id !== user?._id
                            )?.isOnline
                                ? 'Đang hoạt động'
                                : `Hoạt động lần cuối ${TimeHelper.formatMongoDateToVNTime(
                                    selectedConversation.participants.find(
                                        (participant: ParticipantInterface) =>
                                            participant._id !== user?._id
                                    )?.lastOnlineAt
                                )}`}
                        </Typography.Text>
                    </Flex>
                    <div
                        ref={chatContainerRef}
                        id="conversation-body"
                        style={{
                            overflowAnchor: 'none',
                        }}
                        className="flex-1 overflow-y-scroll mt-52 bg-gray-100 p-10"
                    >
                        <div
                            ref={cursorRef}
                            className="w-full h-100 border-gray-100"
                        ></div>
                        {messages?.map((message, index) => {
                            const sender =
                                selectedConversation?.participants.find(
                                    (participant: ParticipantInterface) => participant._id === message.senderId
                                );
                            const isMe = message.senderId === user?._id;
                            const previousMessage = messages?.[index - 1];
                            const showAvatar =
                                !isMe &&
                                (!previousMessage || previousMessage.senderId !== message.senderId);
                            const time = TimeHelper.formatMongoDateToVNTime(message.createdAt);
                            return (
                                <Flex
                                    key={message._id}
                                    className={`w-full! ${isMe ? 'justify-end' : 'justify-start'}`}
                                    align="flex-start"
                                >
                                    {!isMe && showAvatar ? (
                                        <Avatar
                                            src={sender?.avatarUrl}
                                            icon={<UserOutlined />}
                                            alt={sender?.displayName}
                                            className="w-40! h-40! rounded-full! mr-6!"
                                        />
                                    ) : !isMe ? (
                                        <div className="w-40! h-40! mr-6!" />
                                    ) : null}

                                    <Flex vertical
                                        className={`my-6! max-w-[70%]! ${isMe ? 'self-end!  text-white!' : 'self-start! bg-primary/15!'} `}
                                    >
                                        <Flex vertical className={`p-10! border! border-gray-200! rounded-md! bg-white!`}>

                                            <Typography.Text
                                                className={isMe ? 'text-white' : ''}
                                            >
                                                {message.content}
                                            </Typography.Text>
                                            <Typography.Text className="text-xs! text-gray-500! mt-2! mr-auto!">
                                                {time}
                                            </Typography.Text>
                                        </Flex>
                                        {isMe && (
                                            <Typography.Text className="text-xs! mt-6! bg-gray-200! rounded-full! px-8! py-2! ml-auto!">
                                                {message.status === "sending" ? "Đang gửi" : "Đã gửi"}
                                            </Typography.Text>
                                        )}
                                    </Flex>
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
                                                participant._id !== user?._id
                                        );

                                    handleSendDirectMessage(
                                        friend?._id,
                                        newMessage,
                                        selectedConversation._id
                                    );

                                    chatContainerRef.current?.scrollTo({ top: 100000 })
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
    );
};

export default ChatContent;
