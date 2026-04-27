const { Content } = Layout;
import { useEffect, useRef, memo, useState, useMemo } from 'react';
import TimeHelper from '@/helpers/time.helper';
import useChatStore from '@/stores/chat.store';
import {
    SendOutlined,
    UserOutlined,
    ArrowLeftOutlined,
} from '@ant-design/icons';
import useAuthenticationStore from '@/stores/authentication.store';
import {
    Layout,
    Input,
    Flex,
    Typography,
    Button,
    Avatar,
    Modal,
    Image,
    Skeleton,
} from 'antd';
import type { ParticipantInterface } from '@/interfaces/conversation.interface';

const ChatContent = () => {
    const [viewMessageDetail, setViewMessageDetail] = useState<boolean>(false);
    const selectedConversation = useChatStore(
        (store) => store.selectedConversation
    );
    const setSelectedConversation = useChatStore(
        (store) => store.setSelectedConversation
    );
    const user = useAuthenticationStore((store) => store.user);
    const hasMore = useChatStore((store) => store.hasMore);
    const messagesLoading = useChatStore((store) => store.messagesLoading);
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

    // Chiều cao đoạn tin nhắn trước khi tải thêm tin nhắn cũ
    const prevScrollHeightRef = useRef<number>(0);

    useEffect(() => {
        /**
         * prevScrollHeight: Chiều cao của toàn bộ danh sách trước khi nạp tin nhắn cũ.
         * container.scrollHeight: Chiều cao của danh sách sau khi nạp thêm tin nhắn cũ.
         * scrollDiff (1500 - 1000 = 500px): Đây chính là chiều cao của đoạn tin nhắn cũ vừa được chèn vào phía trên.
            ┌───────────────────────────┐ <── Đỉnh của tất cả tin nhắn
            │                           │
            │      Phần đã bị cuộn      │  ▒▒  <── Khoảng cách này chính là 
            │      khuất lên trên       │  ▒▒      scrollTop
            │                           │
            ├─┬───────────────────────┬─┤ <── Mép trên khung chat (bắt đầu thấy được)
            │ │                       │ │  ▲
            │ │   PHẦN TIN NHẮN       │ │  │
            │ │   ĐANG HIỂN THỊ       │ │  │  Đây là clientHeight
            │ │   (Mắt nhìn thấy)     │ │  │  (Phần "cửa sổ")
            │ │                       │ │  ▼
            ├─┴───────────────────────┴─┤ <── Mép dưới khung chat
            │                           │
            │      Phần tin nhắn        │
            │      đang nằm chờ         │  Toàn bộ chiều dài từ Đỉnh đến Đáy 
            │      ở phía dưới          │  chính là scrollHeight
            │                           │
            └───────────────────────────┘ <── Đáy của tất cả tin nhắn
         */
        const container = chatContainerRef.current;
        if (!container || messages.length === 0) return;
        const scrollDiff = container.scrollHeight - prevScrollHeightRef.current;
        const isAtBottom =
            container.scrollHeight - container.scrollTop <=
            container.clientHeight + 200;
        if (scrollDiff > 0 && !isAtBottom) {
            container.scrollTop += scrollDiff;
        } else if (isAtBottom || prevScrollHeightRef.current === 0) {
            container.scrollTo({ top: 1000000 });
        }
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
                    !messagesLoading &&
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
    }, [nextCursor, hasMore, messagesLoading, selectedConversation?._id]);

    const friend = useMemo(() => {
        return selectedConversation?.participants.find(
            (participant: ParticipantInterface) => participant._id !== user?._id
        );
    }, [selectedConversation, user]);

    return (
        <Content
            className={`h-svh! bg-white! flex-1! ${!selectedConversation ? 'hidden! md:block!' : 'block!'}`}
        >
            {!selectedConversation && (
                <div className="flex flex-col w-full h-full justify-center items-center">
                    <Image
                        src="/chat.svg"
                        preview={false}
                        alt="No conversation"
                        width={200}
                        height={200}
                    />
                    <Typography.Text className="text-lg! text-primary!">
                        Trao kết nối, tỏa yêu thương
                    </Typography.Text>
                    <Typography.Text className="text-gray-700! text-[16px]!">
                        Hãy cùng trò chuyện và lan tỏa những điều tốt đẹp đến
                        bạn bè
                    </Typography.Text>
                </div>
            )}
            {selectedConversation ? (
                <Flex
                    id="conversation-container"
                    vertical
                    className="h-svh relative!"
                >
                    <Flex
                        align="center"
                        id="conversation-header"
                        className="absolute px-10! top-0 left-0 right-0 border-b bg-white border-b-gray-200 h-52 z-10!"
                    >
                        <Button
                            type="text"
                            icon={<ArrowLeftOutlined />}
                            className="md:hidden! mr-4!"
                            onClick={() => setSelectedConversation(null)}
                        />
                        <Flex vertical justify="center">
                            <Typography.Title className="font-normal! text-base! md:text-lg! mb-0!">
                                {friend?.displayName}
                            </Typography.Title>
                            <Typography.Text className="text-gray-500! text-xs! md:text-sm!">
                                {friend?.isOnline
                                    ? 'Đang hoạt động'
                                    : `Truy cập ${TimeHelper.formatMongoDateToVNTime(
                                        friend?.lastOnlineAt
                                    )}`}
                            </Typography.Text>
                        </Flex>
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
                        {messagesLoading && messages.length === 0 && (
                            <div className="flex flex-col p-10">
                                {[
                                    { isMe: false, width: '60%' },
                                    { isMe: true, width: '40%' },
                                    { isMe: false, width: '70%' },
                                    { isMe: true, width: '30%' },
                                ].map((item, i) => (
                                    <Flex
                                        key={i}
                                        className={`w-full! mb-16! ${item.isMe ? 'justify-end' : 'justify-start'}`}
                                        align="flex-start"
                                    >
                                        {!item.isMe && (
                                            <Skeleton.Avatar
                                                active
                                                size={40}
                                                className="mr-6!"
                                            />
                                        )}
                                        <div
                                            style={{ width: item.width }}
                                            className="max-w-[70%]!"
                                        >
                                            <Skeleton.Button
                                                active
                                                block
                                                style={{
                                                    height: 45,
                                                    borderRadius: 12,
                                                }}
                                            />
                                        </div>
                                    </Flex>
                                ))}
                            </div>
                        )}
                        {messages?.map((message, index) => {
                            const sender =
                                selectedConversation?.participants.find(
                                    (participant: ParticipantInterface) =>
                                        participant._id === message.senderId
                                );
                            const isMe = message.senderId === user?._id;
                            const previousMessage = messages?.[index - 1];
                            const showAvatar =
                                !isMe &&
                                (!previousMessage ||
                                    previousMessage.senderId !==
                                    message.senderId);
                            const time = TimeHelper.formatMongoDateToTime(
                                message.createdAt
                            );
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

                                    <Flex
                                        vertical
                                        className={`my-6! max-w-[70%]! rounded-md! ${isMe ? 'self-end!  text-white!' : 'self-start! bg-primary/12!'} `}
                                    >
                                        <Flex
                                            vertical
                                            className={`p-10! border! border-gray-200! rounded-md! ${isMe ? 'bg-white!' : ''}`}
                                        >
                                            <Typography.Text
                                                className={
                                                    isMe ? 'text-white' : ''
                                                }
                                            >
                                                {message.content}
                                            </Typography.Text>
                                            <Typography.Text className="text-xs! text-gray-500! mt-2! mr-auto!">
                                                {time}
                                            </Typography.Text>
                                        </Flex>
                                        {isMe &&
                                            message ==
                                            messages[messages.length - 1] &&
                                            message.status !== 'seen' && (
                                                <Typography.Text className="text-xs! mt-6! bg-gray-200! rounded-full! px-8! py-2! ml-auto!">
                                                    {message.status ===
                                                        'sending' && 'Đang gửi'}
                                                    {message.status ===
                                                        'sent' && 'Đã gửi'}
                                                    {message.status ===
                                                        'failed' &&
                                                        'Gửi thất bại'}
                                                </Typography.Text>
                                            )}
                                        {isMe &&
                                            message ==
                                            messages[messages.length - 1] &&
                                            message.status === 'seen' && (
                                                <Avatar
                                                    src={friend?.avatar}
                                                    icon={<UserOutlined />}
                                                    className="ml-auto! border! bg-gray-400! rounded-full! mt-4!"
                                                    size={16}
                                                />
                                            )}
                                    </Flex>
                                </Flex>
                            );
                        })}
                    </div>

                    <Modal
                        centered
                        title="Chi tiết tin nhắn"
                        open={viewMessageDetail}
                        keyboard
                        onCancel={() => {
                            setViewMessageDetail(false);
                        }}
                    >
                        Alo
                    </Modal>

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
                            placeholder={`Nhập tin nhắn tới ${friend?.displayName || 'Người dùng'}`}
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

                                    chatContainerRef.current?.scrollTo({
                                        top: 100000,
                                    });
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

export default memo(ChatContent);
