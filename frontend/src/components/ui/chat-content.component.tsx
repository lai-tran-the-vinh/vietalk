import useAuthenticationStore from '@/stores/authentication.store';
import useChatStore from '@/stores/chat.store';
import { SendOutlined } from '@ant-design/icons';
import { Layout, Input, Flex, Image, Typography, Button } from 'antd';
import { useEffect, useRef } from 'react';
const { Content } = Layout;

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

    // scroll to bottom when new message comes in
    useEffect(() => {
        if (!chatContainerRef.current) return;
        chatContainerRef.current.scrollTo({
            top: chatContainerRef.current.scrollHeight,
        });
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
                                            className={isMe ? 'text-white' : ''}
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
                            placeholder={`Nhập tin nhắn tới ${
                                selectedConversation.participants.find(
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
