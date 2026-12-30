import Avatar from 'react-avatar';
import TimeHelper from '@/helpers/time.helper';
import useChatStore from '@/stores/chat.store';
import { useEffect, useRef, memo, useState, useMemo, useCallback } from 'react';
import useAuthenticationStore from '@/stores/authentication.store';
import type { ParticipantInterface } from '@/interfaces/conversation.interface';
import { Layout, Flex, Typography, Button, Image, Spin, Tooltip } from 'antd';
import MediaMessage from './media-message.component';
import ChatInput from './chat-input.component';
import {
  MessageActionBar,
  MessageReactionPills,
  MessageReactionTrigger,
  QuotedReplyBlock,
} from './message-actions.component';
import {
  ArrowDown,
  ArrowLeft,
  Check,
  Clock,
  Ellipsis,
  Eye,
  Phone,
  PhoneIncoming,
  PhoneOutgoing,
  RotateCw,
  Search,
  SendHorizontal,
  Video as VideoIcon,
} from 'lucide-react';
import { useCallStore } from '@/stores/call.store';

const COLORS = [
  '#e91e63',
  '#9c27b0',
  '#673ab7',
  '#3f51b5',
  '#2196f3',
  '#03a9f4',
  '#00bcd4',
  '#009688',
  '#4caf50',
  '#8bc34a',
  '#cddc39',
  '#ffc107',
  '#ff9800',
  '#ff5722',
  '#795548',
];

const getColorFromId = (id: string) => {
  if (!id) return COLORS[0];
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = id.charCodeAt(i) + ((hash << 5) - hash);
  }
  return COLORS[Math.abs(hash) % COLORS.length];
};

const isEmojiOnlyMessage = (text?: string): boolean => {
  if (!text) return false;
  const trimmed = text.trim();
  if (!trimmed) return false;
  const withoutSpaces = trimmed.replace(/\s+/g, '');
  const emojiRegex = /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|\u200d|\ufe0f)+$/u;
  if (!emojiRegex.test(withoutSpaces)) return false;
  const segments =
    typeof Intl !== 'undefined' && 'Segmenter' in Intl
      ? Array.from(new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(withoutSpaces))
      : Array.from(withoutSpaces);
  return segments.length >= 1 && segments.length <= 3;
};

const ChatContent = () => {
  const bottomRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const hasMore = useChatStore((store) => store.hasMore);
  const messages = useChatStore((store) => store.messages);
  const user = useAuthenticationStore((store) => store.user);
  const nextCursor = useChatStore((store) => store.nextCursor);
  const messagesLoading = useChatStore((store) => store.messagesLoading);
  const selectedConversation = useChatStore((store) => store.selectedConversation);
  const getConversationMessages = useChatStore((store) => store.getConversationMessages);
  const setSelectedConversation = useChatStore((store) => store.setSelectedConversation);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const startCall = useCallStore((state) => state.startCall);
  const targetMessageId = useChatStore((store) => store.targetMessageId);
  const setTargetMessageId = useChatStore((store) => store.setTargetMessageId);

  const currentUser = useAuthenticationStore((state) => state.user);

  const [isAtBottom, setIsAtBottom] = useState<boolean>(true);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [activeActionMsgId, setActiveActionMsgId] = useState<string | null>(null);
  const lastMessageCountRef = useRef<number>(0);
  const searchOpen = useChatStore((store) => store.searchOpen);
  const setSearchOpen = useChatStore((store) => store.setSearchOpen);
  const infoOpen = useChatStore((store) => store.infoOpen);
  const setInfoOpen = useChatStore((store) => store.setInfoOpen);
  const addPendingFiles = useChatStore((store) => store.addPendingFiles);
  const quickSendDroppedFiles = useChatStore((store) => store.quickSendDroppedFiles);
  const typingUsers = useChatStore((store) => store.typingUsers);
  const setReplyingMessage = useChatStore((store) => store.setReplyingMessage);
  const toggleReaction = useChatStore((store) => store.toggleReaction);
  const recallMessage = useChatStore((store) => store.recallMessage);
  const deleteMessageForMe = useChatStore((store) => store.deleteMessageForMe);
  const retryMessage = useChatStore((store) => store.retryMessage);

  // Trạng thái UI kéo thả 2 vùng kiểu Zalo
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [activeDropZone, setActiveDropZone] = useState<'quick-send' | 'preview' | null>(null);
  const dragCounterRef = useRef(0);

  // Dọn khay đính kèm khi unmount khỏi màn chat
  useEffect(() => {
    return () => {
      useChatStore.getState().clearPendingFiles();
    };
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsAtBottom(entry.isIntersecting);
        if (entry.isIntersecting) {
          setUnreadCount(0);
        }
      },
      { threshold: 0.1 },
    );
    if (bottomRef.current) {
      observer.observe(bottomRef.current);
    }
    return () => observer.disconnect();
  }, [selectedConversation?._id]);

  useEffect(() => {
    const currentLen = messages?.length || 0;
    if (currentLen > lastMessageCountRef.current) {
      if (!isAtBottom) {
        setUnreadCount((prev) => prev + (currentLen - lastMessageCountRef.current));
      }
    }
    lastMessageCountRef.current = currentLen;
  }, [messages?.length, isAtBottom]);

  const handleVoiceCall = () => {
    if (selectedConversation && friend && currentUser) {
      startCall(friend._id, 'voice', selectedConversation._id, friend, currentUser);
    }
  };

  const handleVideoCall = () => {
    if (selectedConversation && friend && currentUser) {
      startCall(friend._id, 'video', selectedConversation._id, friend, currentUser);
    }
  };

  // Config IntersectionObserver for lazy loading (prefetch trước 400px trước khi chạm đỉnh)
  useEffect(() => {
    const rootEl = chatContainerRef.current;
    const targetEl = cursorRef.current;
    if (!rootEl || !targetEl || !selectedConversation?._id) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && hasMore && !!nextCursor && !messagesLoading) {
          getConversationMessages(selectedConversation._id, nextCursor);
        }
      },
      {
        root: rootEl,
        rootMargin: '400px 0px 0px 0px',
        threshold: 0,
      },
    );

    observer.observe(targetEl);

    return () => observer.disconnect();
  }, [nextCursor, hasMore, messagesLoading, selectedConversation?._id, getConversationMessages]);

  const friend = useMemo(() => {
    return selectedConversation?.participants.find(
      (participant: ParticipantInterface) => participant._id !== user?._id,
    );
  }, [selectedConversation, user]);

  const activeTypingText = useMemo(() => {
    if (!selectedConversation?._id) return '';
    const typingIds = (typingUsers[selectedConversation._id] || []).filter(
      (id) => String(id) !== String(user?._id),
    );
    if (typingIds.length === 0) return '';

    const names = typingIds.map((id) => {
      const participant = selectedConversation.participants?.find(
        (p: ParticipantInterface) => String(p._id) === String(id),
      );
      return participant?.displayName || 'Người dùng';
    });

    if (names.length === 1) return `${names[0]} đang soạn tin`;
    if (names.length === 2) return `${names[0]} và ${names[1]} đang soạn tin`;
    return `${names[0]} và ${names.length - 1} người khác đang soạn tin`;
  }, [typingUsers, selectedConversation, user?._id]);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      bottomRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
    }, 10);
  }, []);

  const resetDragState = useCallback(() => {
    dragCounterRef.current = 0;
    setIsDraggingFile(false);
    setActiveDropZone(null);
  }, []);

  const handleContainerDragEnter = useCallback((e: React.DragEvent) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    dragCounterRef.current += 1;
    setIsDraggingFile(true);
  }, []);

  const handleContainerDragOver = useCallback((e: React.DragEvent) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  }, []);

  const handleContainerDragLeave = useCallback((e: React.DragEvent) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    dragCounterRef.current -= 1;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setIsDraggingFile(false);
      setActiveDropZone(null);
    }
  }, []);

  const handleContainerDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      resetDragState();
    },
    [resetDragState],
  );

  // Jump to message logic
  useEffect(() => {
    const handleJump = async () => {
      if (targetMessageId && selectedConversation?._id) {
        const element = document.getElementById(`message-${targetMessageId}`);
        if (element) {
          element.scrollIntoView({ block: 'center' });
          element.classList.add('highlight-message');
          setTimeout(() => {
            element.classList.remove('highlight-message');
            setTargetMessageId(null);
          }, 2000);
        } else {
          // Nếu không thấy tin nhắn trong DOM, yêu cầu store load thêm
          await useChatStore.getState().loadToMessage(selectedConversation._id, targetMessageId);
        }
      }
    };
    handleJump();
  }, [targetMessageId, messages, selectedConversation?._id]);

  return (
    <Layout.Content
      className={`h-svh! bg-white! flex-1! ${!selectedConversation ? 'hidden! md:block!' : 'block!'}`}
    >
      {!selectedConversation && (
        <div className="flex flex-col w-full h-full justify-center items-center">
          <Image src="/chat.svg" preview={false} alt="No conversation" width={200} height={200} />
          <Typography.Text className="text-[18px]! font-medium! text-primary! mt-8!">
            Trao kết nối, tỏa yêu thương
          </Typography.Text>
          <Typography.Text className="text-[#4B5563]! text-[14.5px]! font-[450]! mt-4!">
            Hãy cùng trò chuyện và lan tỏa những điều tốt đẹp đến bạn bè
          </Typography.Text>
        </div>
      )}
      {selectedConversation ? (
        <Flex
          id="conversation-container"
          vertical
          className="h-svh relative!"
          onDragEnter={handleContainerDragEnter}
          onDragOver={handleContainerDragOver}
          onDragLeave={handleContainerDragLeave}
          onDrop={handleContainerDrop}
        >
          <Flex
            align="center"
            justify="space-between"
            id="conversation-header"
            className="absolute px-12! md:px-16! top-0 left-0 right-0 border-b bg-primary border-primary md:bg-white md:border-[#E5E7EB] h-56 md:h-64 z-10!"
          >
            <button
              type="button"
              onClick={() => setSelectedConversation(null)}
              className="md:hidden w-34 h-34 mr-6 rounded-lg flex items-center justify-center text-white hover:bg-white/15 cursor-pointer transition-colors shrink-0"
              aria-label="Quay lại"
            >
              <ArrowLeft size={20} strokeWidth={1.65} />
            </button>
            <Flex align="center" className="flex-1! min-w-0 mr-8">
              <div className="hidden md:block relative mr-12 shrink-0">
                <Avatar
                  name={
                    selectedConversation.type === 'group'
                      ? selectedConversation.group?.name
                      : friend?.displayName || friend?.username
                  }
                  size="42"
                  round={true}
                  maxInitials={2}
                  src={selectedConversation.type === 'group' ? undefined : friend?.avatarUrl}
                  color={selectedConversation.type === 'group' ? 'var(--color-primary)' : undefined}
                />
                {selectedConversation.type === 'direct' && friend?.isOnline && (
                  <span className="w-12 h-12 bg-green-500 border-2 border-white rounded-full absolute bottom-0 right-0" />
                )}
              </div>

              <Flex vertical justify="center" className="min-w-0 flex-1">
                <Flex align="center" gap={8}>
                  <Typography.Text className="font-[520]! text-[15.5px]! text-white! md:text-[#18202A]! truncate block! leading-snug!">
                    {selectedConversation.type === 'group'
                      ? selectedConversation.group?.name
                      : friend?.displayName}
                  </Typography.Text>
                </Flex>
                <Typography.Text className="text-white/90! md:text-[#4B5563]! text-[12px]! font-[450]! truncate block! leading-snug! mt-1!">
                  {selectedConversation.type === 'group'
                    ? `${selectedConversation.participants?.length || 0} thành viên`
                    : friend?.isOnline
                      ? 'Đang hoạt động'
                      : `Truy cập ${TimeHelper.formatMongoDateToVNTime(friend?.lastOnlineAt)}`}
                </Typography.Text>
              </Flex>
            </Flex>

            <Flex gap={2} align="center" className="md:gap-4!">
              {selectedConversation.type === 'direct' && (
                <>
                  <Tooltip title="Cuộc gọi thoại">
                    <div
                      onClick={handleVoiceCall}
                      className="w-34 h-34 md:w-36 md:h-36 flex items-center justify-center text-white hover:bg-white/15 md:text-[#374151] md:hover:text-[#18202A] md:hover:bg-[#F1F5F9] rounded-lg cursor-pointer transition-colors"
                    >
                      <Phone size={19.5} strokeWidth={1.65} />
                    </div>
                  </Tooltip>

                  <Tooltip title="Cuộc gọi video">
                    <div
                      onClick={handleVideoCall}
                      className="w-34 h-34 md:w-36 md:h-36 flex items-center justify-center text-white hover:bg-white/15 md:text-[#374151] md:hover:text-[#18202A] md:hover:bg-[#F1F5F9] rounded-lg cursor-pointer transition-colors"
                    >
                      <VideoIcon size={20.5} strokeWidth={1.65} />
                    </div>
                  </Tooltip>
                </>
              )}
              <Tooltip title="Tìm kiếm tin nhắn">
                <div
                  onClick={() => setSearchOpen(!searchOpen)}
                  className={`w-34 h-34 md:w-36 md:h-36 flex items-center justify-center rounded-lg cursor-pointer transition-colors ${
                    searchOpen
                      ? 'text-white bg-white/20 md:text-primary md:bg-primary/10'
                      : 'text-white hover:bg-white/15 md:text-[#374151] md:hover:text-[#18202A] md:hover:bg-[#F1F5F9]'
                  }`}
                >
                  <Search size={19.5} strokeWidth={1.65} />
                </div>
              </Tooltip>

              <Tooltip title="Thông tin hội thoại">
                <div
                  onClick={() => setInfoOpen(!infoOpen)}
                  className={`w-34 h-34 md:w-36 md:h-36 flex items-center justify-center rounded-lg cursor-pointer transition-colors ${
                    infoOpen
                      ? 'text-white bg-white/20 md:text-primary md:bg-primary/10'
                      : 'text-white hover:bg-white/15 md:text-[#374151] md:hover:text-[#18202A] md:hover:bg-[#F1F5F9]'
                  }`}
                >
                  <Ellipsis size={20.5} strokeWidth={1.65} />
                </div>
              </Tooltip>
            </Flex>
          </Flex>
          <div
            key={selectedConversation._id}
            ref={chatContainerRef}
            id="conversation-body"
            onClick={() => activeActionMsgId && setActiveActionMsgId(null)}
            className="flex-1 overflow-y-scroll custom-scrollbar mt-56 md:mt-64 bg-[#EBEDF0] p-10 flex flex-col-reverse relative"
          >
            <div ref={bottomRef} className="w-full h-1 shrink-0"></div>

            {messages
              ?.slice()
              .reverse()
              .map((message, reversedIndex) => {
                const index = messages.length - 1 - reversedIndex;
                const sender = selectedConversation?.participants.find(
                  (participant: ParticipantInterface) =>
                    String(participant._id) === String(message.senderId),
                );
                const isMe = String(message.senderId) === String(user?._id);
                const previousMessage = messages?.[index - 1];
                const showDivider = TimeHelper.shouldShowTimeDivider(
                  previousMessage?.createdAt,
                  message.createdAt,
                );
                const showAvatar =
                  !isMe &&
                  (showDivider || !previousMessage || previousMessage.senderId !== message.senderId);
                const time = TimeHelper.formatMongoDateToTime(message.createdAt);

                const isRecalled = Boolean(message.isRecalled);
                const messageType = message.type || 'text';
                const hasReply = Boolean(message.replyTo && !isRecalled);

                const isMedia = !isRecalled && (messageType === 'image' || messageType === 'video');
                const isMediaNoText = isMedia && !message.content && !hasReply;
                const isFileBubble = !isRecalled && messageType === 'file';
                const isSticker = !isRecalled && messageType === 'sticker';
                const isBigEmoji =
                  !isRecalled && !hasReply && messageType === 'text' && isEmojiOnlyMessage(message.content);
                const isFrameless = (isSticker && !hasReply) || isBigEmoji;
                const usePrimaryBubble = isMe && !isRecalled && !isMediaNoText && !isFrameless;
                const hasReactions = !isRecalled && (message.reactions?.length || 0) > 0;
                const hasCornerHeart =
                  !hasReactions &&
                  !isRecalled &&
                  messageType !== 'call' &&
                  message.status !== 'sending' &&
                  message.status !== 'uploading' &&
                  message.status !== 'compressing';
                const statusSpacingClass = hasCornerHeart ? 'mt-8' : 'mt-5';

                return (
                  <div key={message._id} className="w-full flex flex-col">
                    {/* Mốc phân cách ngày / giờ giữa các cụm tin nhắn */}
                    {showDivider && (
                      <div className="my-14 self-center px-11 py-4 rounded-full bg-white/92 border border-[#D5DDE6] text-[#374151] text-[11px] font-medium leading-none select-none">
                        {TimeHelper.formatMessageDivider(message.createdAt)}
                      </div>
                    )}

                    <Flex
                      id={`message-${message._id}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveActionMsgId((prev) => (prev === message._id ? null : message._id));
                      }}
                      className={`group/msg w-full! ${isMe ? 'justify-end' : 'justify-start'} transition-colors duration-500 ${
                        hasReactions ? 'mb-6!' : ''
                      }`}
                      align="flex-start"
                    >
                      {!isMe && showAvatar ? (
                        <Avatar
                          name={sender?.displayName}
                          size="50"
                          className="w-40! h-40! rounded-full! mr-6!"
                          round={true}
                          maxInitials={2}
                          src={sender?.avatarUrl}
                        />
                      ) : !isMe ? (
                        <div className="w-40! h-40! mr-6!" />
                      ) : null}

                      {/* Thanh hành động nổi bên trái bong bóng của mình */}
                      {isMe && (
                        <div className="self-start mt-16">
                          <MessageActionBar
                            message={message}
                            isMe={true}
                            isActive={activeActionMsgId === message._id}
                            onReply={setReplyingMessage}
                            onRecall={recallMessage}
                            onDeleteForMe={deleteMessageForMe}
                          />
                        </div>
                      )}

                      <Flex
                        vertical
                        className={`my-5! max-w-[78%]! sm:max-w-[70%]! rounded-lg! ${isMe ? 'self-end!' : 'self-start!'}`}
                      >
                        <div className="relative">
                          <Flex
                            vertical
                            className={`${
                              isFrameless
                                ? 'bg-transparent! border-none!'
                                : isRecalled
                                  ? 'bg-white/90! border! border-[#D8DEE6]!'
                                  : usePrimaryBubble
                                    ? 'bg-primary! border! border-primary!'
                                    : `bg-white! ${
                                        !isMediaNoText
                                          ? 'border! border-[#D8DEE6]!'
                                          : 'border! border-[#CBD5E1]!'
                                      }`
                            } relative! rounded-lg! overflow-hidden! ${isFrameless ? 'p-2!' : isMedia && !hasReply ? 'p-0!' : isFileBubble ? 'px-12! pt-10! pb-8!' : 'px-12! py-9!'}`}
                          >
                          {selectedConversation.type === 'group' && !isMe && showAvatar && (
                            <Typography.Text
                              className="text-[12px]! font-medium! mb-2!"
                              style={{ color: getColorFromId(message.senderId) }}
                            >
                              {sender?.displayName}
                            </Typography.Text>
                          )}

                          {/* Khối trích dẫn tin nhắn gốc khi trả lời (bấm vào nhảy tới tin gốc) */}
                          {hasReply && message.replyTo && (
                            <QuotedReplyBlock
                              replyTo={message.replyTo}
                              isMeBubble={usePrimaryBubble}
                              currentUserId={user?._id}
                              participants={selectedConversation.participants}
                              onJumpToMessage={setTargetMessageId}
                            />
                          )}

                          {isRecalled ? (
                            <Typography.Text className="text-[#4B5563]! italic! font-normal! text-[13.5px]! select-none!">
                              Tin nhắn đã được thu hồi
                            </Typography.Text>
                          ) : messageType === 'text' ? (
                            <Typography.Text
                              className={
                                isBigEmoji
                                  ? 'text-[38px]! leading-tight! select-text!'
                                  : `${usePrimaryBubble ? 'text-white!' : 'text-[#18202A]!'} text-[14px]! font-normal! leading-[1.45]!`
                              }
                            >
                              {message.content}
                            </Typography.Text>
                          ) : messageType === 'call' ? (
                            <Flex align="center" gap={10} className="py-2!">
                              <div
                                className={`w-36! h-36! shrink-0! flex! items-center! justify-center! rounded-full! ${usePrimaryBubble ? 'bg-white/16!' : 'bg-[#F1F5F9]!'}`}
                              >
                                {message.content?.includes('video') ? (
                                  <VideoIcon
                                    size={17}
                                    strokeWidth={1.65}
                                    className={usePrimaryBubble ? 'text-white!' : 'text-primary!'}
                                  />
                                ) : isMe ? (
                                  <PhoneOutgoing
                                    size={17}
                                    strokeWidth={1.65}
                                    className={usePrimaryBubble ? 'text-white!' : 'text-primary!'}
                                  />
                                ) : (
                                  <PhoneIncoming
                                    size={17}
                                    strokeWidth={1.65}
                                    className={usePrimaryBubble ? 'text-white!' : 'text-primary!'}
                                  />
                                )}
                              </div>
                              <Flex vertical>
                                <Typography.Text
                                  className={`text-[13.5px]! font-[470]! leading-snug! ${usePrimaryBubble ? 'text-white!' : 'text-[#18202A]!'}`}
                                >
                                  {message.content}
                                </Typography.Text>
                                <Typography.Text
                                  className={`text-[11.5px]! font-normal! leading-snug! mt-1! ${usePrimaryBubble ? 'text-white/90!' : 'text-[#4B5563]!'}`}
                                >
                                  {isMe ? 'Cuộc gọi đi' : 'Cuộc gọi đến'}
                                </Typography.Text>
                              </Flex>
                            </Flex>
                          ) : (
                            <MediaMessage message={message} isMe={isMe} />
                          )}

                          {!isRecalled && isMedia && !isMediaNoText ? (
                            <div
                              className={`flex flex-col ${
                                isMedia && !hasReply
                                  ? `px-10 py-7 ${!usePrimaryBubble ? 'border-t border-[#E5E7EB]' : ''}`
                                  : `mt-6 ${!usePrimaryBubble ? 'pt-6 border-t border-[#E5E7EB]' : ''}`
                              }`}
                            >
                              {message.content && (
                                <Typography.Text
                                  className={`${usePrimaryBubble ? 'text-white!' : 'text-[#18202A]!'} text-[14px]! font-normal! leading-[1.45]!`}
                                >
                                  {message.content}
                                </Typography.Text>
                              )}
                              <Typography.Text
                                className={`text-[10.5px]! font-normal! leading-none! ${usePrimaryBubble ? 'text-white/90!' : 'text-[#4B5563]!'} mr-auto! ${message.content ? 'mt-4!' : ''}`}
                              >
                                {time}
                              </Typography.Text>
                            </div>
                          ) : (
                            <>
                              {!isRecalled &&
                                messageType !== 'text' &&
                                messageType !== 'call' &&
                                message.content && (
                                  <Typography.Text
                                    className={`${usePrimaryBubble ? 'text-white!' : 'text-[#18202A]!'} text-[14px]! font-normal! leading-[1.45]! mt-6!`}
                                  >
                                    {message.content}
                                  </Typography.Text>
                                )}

                              {!isMediaNoText && !isFrameless && (
                                <Typography.Text
                                  className={`text-[10.5px]! font-normal! leading-none! ${usePrimaryBubble ? 'text-white/90!' : 'text-[#4B5563]!'} mr-auto! mt-5!`}
                                >
                                  {time}
                                </Typography.Text>
                              )}
                            </>
                          )}

                          {isFrameless && (
                            <span
                              className={`mt-4 px-8 py-3 rounded-full bg-white/92 border border-[#D5DDE6] text-[#374151] text-[10.5px] font-medium leading-none w-fit select-none ${
                                isMe ? 'ml-auto' : 'mr-auto'
                              }`}
                            >
                              {time}
                            </span>
                          )}

                            {isMediaNoText && (
                              <>
                                <div className="absolute top-5 left-5 px-7 py-3 bg-black/45 text-white/95 text-[10.5px] font-medium leading-none rounded-full z-20 pointer-events-none backdrop-blur-xs">
                                  {messageType === 'image' ? 'Hình ảnh' : 'Video'}
                                </div>
                                <div className="absolute bottom-5 right-5 px-7 py-3 bg-black/45 text-white/95 text-[10.5px] font-medium leading-none rounded-full z-20 pointer-events-none backdrop-blur-xs">
                                  {time}
                                </div>
                              </>
                            )}
                          </Flex>

                          {/* Nút thả tym ở góc dưới phải bong bóng giống nút like của Zalo (khi chưa có reaction) */}
                          {!hasReactions && (
                            <div className="absolute -bottom-8 right-6 z-20">
                              <MessageReactionTrigger
                                message={message}
                                isMe={isMe}
                                currentUserId={user?._id}
                                isActive={activeActionMsgId === message._id}
                                onReact={toggleReaction}
                              />
                            </div>
                          )}
                        </div>

                        {/* Viên thuốc hiển thị cảm xúc + nút thả tym góc dưới bong bóng */}
                        {hasReactions && (
                          <div
                            className={`relative z-20 -mt-9 flex items-center gap-4 ${
                              isMe ? 'self-end mr-6' : 'self-start ml-6'
                            }`}
                          >
                            <MessageReactionPills
                              messageId={message._id}
                              reactions={message.reactions}
                              currentUserId={user?._id}
                              participants={selectedConversation.participants}
                              onReact={toggleReaction}
                            />
                            <MessageReactionTrigger
                              message={message}
                              isMe={isMe}
                              currentUserId={user?._id}
                              isActive={activeActionMsgId === message._id}
                              onReact={toggleReaction}
                            />
                          </div>
                        )}

                        {isMe && message.status === 'failed' && (
                          <div className={`flex items-center gap-6 ${statusSpacingClass} ml-auto`}>
                            <span className="inline-flex items-center px-8 py-3 rounded-full bg-[#FEF2F2] border border-[#FECACA] text-[10.5px] font-medium text-[#DC2626] leading-none">
                              Gửi thất bại
                            </span>
                            {message.retryable !== false && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  retryMessage(message._id);
                                }}
                                className="inline-flex items-center gap-4 text-[10.5px] font-medium text-primary hover:bg-[#F8FAFC] bg-white border border-[#D5DDE6] hover:border-primary/50 rounded-full px-8 py-3 leading-none cursor-pointer transition-colors"
                              >
                                <RotateCw size={10.5} />
                                <span>Thử lại</span>
                              </button>
                            )}
                          </div>
                        )}
                        {isMe &&
                          message == messages[messages.length - 1] &&
                          message.status !== 'seen' &&
                          message.status !== 'failed' && (
                            <span
                              className={`inline-flex items-center gap-4 px-8 py-3 ${statusSpacingClass} ml-auto rounded-full bg-white/92 border border-[#D5DDE6] text-[#374151] text-[10.5px] font-medium leading-none select-none`}
                            >
                              {message.status === 'sent' && (
                                <Check size={11} strokeWidth={2.5} className="text-primary shrink-0" />
                              )}
                              {message.status === 'sending' && (
                                <Clock size={10.5} strokeWidth={2.1} className="text-[#4B5563] shrink-0" />
                              )}
                              {(message.status === 'uploading' ||
                                message.status === 'compressing') && (
                                <span className="w-8 h-8 rounded-full border-[1.5px] border-primary border-t-transparent animate-spin shrink-0" />
                              )}
                              <span>
                                {message.status === 'compressing' && 'Đang tối ưu'}
                                {message.status === 'uploading' &&
                                  `Đang tải lên ${message.uploadProgress ?? 0}%`}
                                {message.status === 'sending' && 'Đang gửi'}
                                {message.status === 'sent' && 'Đã gửi'}
                              </span>
                            </span>
                          )}
                        {isMe &&
                          message == messages[messages.length - 1] &&
                          message.status === 'seen' && (
                            <Tooltip title="Đã xem" placement="left" mouseEnterDelay={0.35}>
                              <div
                                className={`inline-flex items-center -space-x-3 ${statusSpacingClass} ml-auto select-none`}
                              >
                                {((selectedConversation.seenBy?.length
                                  ? selectedConversation.seenBy
                                  : friend
                                    ? [friend]
                                    : []) as Array<
                                  string | (ParticipantInterface & { avatar?: string })
                                >)
                                  .map((entry) =>
                                    typeof entry === 'string'
                                      ? selectedConversation.participants.find(
                                          (p: ParticipantInterface) =>
                                            String(p._id) === String(entry),
                                        )
                                      : entry,
                                  )
                                  .filter(
                                    (u): u is ParticipantInterface & { avatar?: string } =>
                                      Boolean(u && String(u._id) !== String(user?._id)),
                                  )
                                  .map((seenUser) => (
                                    <Avatar
                                      key={seenUser._id}
                                      name={seenUser.displayName}
                                      size="16"
                                      className="rounded-full! ring-1 ring-[#EBEDF0]"
                                      round={true}
                                      maxInitials={2}
                                      src={seenUser.avatarUrl || seenUser.avatar}
                                    />
                                  ))}
                              </div>
                            </Tooltip>
                          )}
                      </Flex>

                      {/* Thanh hành động nổi bên phải bong bóng người nhận */}
                      {!isMe && (
                        <div className="self-start mt-16">
                          <MessageActionBar
                            message={message}
                            isMe={false}
                            isActive={activeActionMsgId === message._id}
                            onReply={setReplyingMessage}
                            onRecall={recallMessage}
                            onDeleteForMe={deleteMessageForMe}
                          />
                        </div>
                      )}
                    </Flex>
                  </div>
                );
              })}
            {messagesLoading && messages.length > 0 && (
              <Flex align="center" justify="center" gap={8} className="py-10! w-full!">
                <Spin size="small" />
                <Typography.Text className="text-[#4B5563]! text-[12px]! font-[450]!">
                  Đang tải tin nhắn cũ...
                </Typography.Text>
              </Flex>
            )}
            <div ref={cursorRef} className="w-full h-10 border-transparent shrink-0"></div>
            {messagesLoading && messages.length === 0 && (
              <div className="absolute inset-0 flex flex-col w-full h-full justify-center items-center bg-[#EBEDF0] z-10">
                <Spin size="large" />
                <Typography.Text className="text-[#4B5563]! text-[13.5px]! font-[450]! mt-6!">
                  Đang tải tin nhắn
                </Typography.Text>
              </div>
            )}
          </div>

          {!isAtBottom && (
            <div className="absolute right-8 bottom-100 z-50">
              <Button
                type="default"
                shape="circle"
                icon={<ArrowDown size={18} strokeWidth={2} />}
                size="large"
                className="shadow-lg! flex! items-center! justify-center! bg-white! text-primary! border-gray-200! hover:bg-gray-50!"
                onClick={scrollToBottom}
              />
              {unreadCount > 0 && (
                <div className="absolute -top-4 -right-4 min-w-18 h-18 px-4 bg-[#D43838] text-white text-[10px] font-medium tabular-nums rounded-full flex items-center justify-center leading-none pointer-events-none">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </div>
              )}
            </div>
          )}

          {/* Thanh trạng thái đang soạn tin */}
          {activeTypingText && (
            <div className="px-14 py-5 bg-[#EBEDF0] flex items-center gap-6 text-[12px] font-[450] text-[#4B5563] select-none shrink-0">
              <span>{activeTypingText}</span>
              <span className="inline-flex items-center gap-2 pt-2">
                <span className="w-4 h-4 rounded-full bg-gray-500 animate-bounce [animation-delay:0ms]" />
                <span className="w-4 h-4 rounded-full bg-gray-500 animate-bounce [animation-delay:150ms]" />
                <span className="w-4 h-4 rounded-full bg-gray-500 animate-bounce [animation-delay:300ms]" />
              </span>
            </div>
          )}

          <ChatInput selectedConversation={selectedConversation} scrollToBottom={scrollToBottom} />

          {/* Lớp phủ Kéo thả 2 vùng gọn gàng kiểu Zalo: Gửi nhanh (trên) & Xem trước thấp gọn (dưới) */}
          {isDraggingFile && (
            <div className="absolute inset-x-0 top-64 bottom-0 z-40 bg-white p-12 sm:p-16 flex flex-col gap-10">
              {/* Vùng 1: Thả để gửi ngay */}
              <div
                onDragEnter={(e) => {
                  e.preventDefault();
                  setActiveDropZone('quick-send');
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'copy';
                  setActiveDropZone('quick-send');
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const files = Array.from(e.dataTransfer.files || []);
                  resetDragState();
                  if (files.length > 0 && selectedConversation) {
                    const recipientId =
                      selectedConversation.type === 'direct' ? friend?._id || '' : '';
                    quickSendDroppedFiles(files, selectedConversation._id, recipientId);
                    scrollToBottom();
                  }
                }}
                className={`flex-1 rounded-xl border-2 border-dashed flex flex-col items-center justify-center text-center px-20 py-16 transition-colors ${
                  activeDropZone === 'quick-send'
                    ? 'border-primary bg-primary/10'
                    : 'border-primary/40 bg-primary/4'
                }`}
              >
                <div
                  className={`w-48 h-48 rounded-full flex items-center justify-center mb-10 transition-colors ${
                    activeDropZone === 'quick-send'
                      ? 'bg-primary text-white'
                      : 'bg-primary/15 text-primary'
                  }`}
                >
                  <SendHorizontal size={20} strokeWidth={1.9} />
                </div>
                <div className="text-[15px] sm:text-[16px] font-medium text-[#18202A]">
                  Thả vào đây để gửi ngay
                </div>
                <div className="text-[12.5px] sm:text-[13px] font-[450] text-[#4B5563] mt-4">
                  Gửi trực tiếp tới{' '}
                  <span className="font-medium text-primary">
                    {selectedConversation.type === 'group'
                      ? selectedConversation.group?.name || 'nhóm'
                      : friend?.displayName || 'người nhận'}
                  </span>
                </div>
              </div>

              {/* Vùng 2: Thả để xem trước (thấp gọn nằm ngay khu vực khung nhập giống Zalo) */}
              <div
                onDragEnter={(e) => {
                  e.preventDefault();
                  setActiveDropZone('preview');
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'copy';
                  setActiveDropZone('preview');
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const files = Array.from(e.dataTransfer.files || []);
                  resetDragState();
                  if (files.length > 0) addPendingFiles(files);
                }}
                className={`h-76 sm:h-84 shrink-0 rounded-xl border-2 border-dashed flex items-center justify-center gap-10 px-16 transition-colors ${
                  activeDropZone === 'preview'
                    ? 'border-primary bg-primary/10'
                    : 'border-gray-300 bg-gray-50'
                }`}
              >
                <div
                  className={`w-34 h-34 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                    activeDropZone === 'preview'
                      ? 'bg-primary text-white'
                      : 'bg-gray-200 text-gray-700'
                  }`}
                >
                  <Eye size={16} strokeWidth={1.9} />
                </div>
                <div className="text-left min-w-0">
                  <div className="text-[14px] font-medium text-[#18202A] leading-snug">
                    Thả vào đây để xem trước
                  </div>
                  <div className="text-[12.5px] font-[450] text-[#4B5563] truncate">
                    Xem lại, xóa bớt hoặc viết thêm lời nhắn trước khi gửi
                  </div>
                </div>
              </div>
            </div>
          )}
        </Flex>
      ) : null}
    </Layout.Content>
  );
};

export default memo(ChatContent);
