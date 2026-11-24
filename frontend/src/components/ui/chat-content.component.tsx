import Avatar from 'react-avatar';
import TimeHelper from '@/helpers/time.helper';
import useChatStore from '@/stores/chat.store';
import { useEffect, useRef, memo, useState, useMemo, useCallback } from 'react';
import useAuthenticationStore from '@/stores/authentication.store';
import {
  ArrowLeftOutlined,
  ArrowDownOutlined,
  PhoneOutlined,
  VideoCameraOutlined,
  SearchOutlined,
  EllipsisOutlined,
  SendOutlined,
  EyeOutlined,
} from '@ant-design/icons';
import type { ParticipantInterface } from '@/interfaces/conversation.interface';
import { Layout, Flex, Typography, Button, Image, Spin, Tooltip } from 'antd';
import MediaMessage from './media-message.component';
import ChatInput from './chat-input.component';
import {
  classifyUploadFile,
  MAX_ATTACHMENTS,
  MAX_FILE_SIZE,
  UPLOAD_URL,
  type PendingAttachment,
} from '@/helpers/media.utils';
import useMessageStore from '@/stores/message.store';
import { PhoneIncoming, PhoneOutgoing, Video as VideoIcon } from 'lucide-react';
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
  const lastMessageCountRef = useRef<number>(0);
  const searchOpen = useChatStore((store) => store.searchOpen);
  const setSearchOpen = useChatStore((store) => store.setSearchOpen);
  const infoOpen = useChatStore((store) => store.infoOpen);
  const setInfoOpen = useChatStore((store) => store.setInfoOpen);
  const handleSendMedia = useChatStore((store) => store.handleSendMedia);

  // Kéo thả 2 vùng kiểu Zalo + Khay xem trước đính kèm
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachment[]>([]);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [activeDropZone, setActiveDropZone] = useState<'quick-send' | 'preview' | null>(null);
  const dragCounterRef = useRef(0);
  const pendingAttachmentsRef = useRef<PendingAttachment[]>([]);
  pendingAttachmentsRef.current = pendingAttachments;

  const revokeAttachmentUrls = useCallback((items: PendingAttachment[]) => {
    items.forEach((item) => {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    });
  }, []);

  const handleClearPendingFiles = useCallback(() => {
    setPendingAttachments((prev) => {
      revokeAttachmentUrls(prev);
      return [];
    });
  }, [revokeAttachmentUrls]);

  // Dọn khay đính kèm khi đổi đoạn chat hoặc unmount
  useEffect(() => {
    handleClearPendingFiles();
  }, [selectedConversation?._id, handleClearPendingFiles]);

  useEffect(() => {
    return () => {
      revokeAttachmentUrls(pendingAttachmentsRef.current);
    };
  }, [revokeAttachmentUrls]);

  const validateFiles = useCallback((files: File[]) => {
    const valid: File[] = [];
    const oversizedNames: string[] = [];
    for (const file of files) {
      if (file.size > MAX_FILE_SIZE) {
        oversizedNames.push(file.name);
      } else {
        valid.push(file);
      }
    }
    if (oversizedNames.length > 0) {
      useMessageStore
        .getState()
        .error(`Tập tin vượt quá giới hạn 50MB: ${oversizedNames.slice(0, 2).join(', ')}`);
    }
    return valid;
  }, []);

  const handleAddPendingFiles = useCallback(
    (files: File[], forcedType?: 'image' | 'video' | 'file') => {
      const valid = validateFiles(files);
      if (valid.length === 0) return;

      setPendingAttachments((prev) => {
        const remaining = MAX_ATTACHMENTS - prev.length;
        if (remaining <= 0) {
          useMessageStore
            .getState()
            .warning(`Tối đa ${MAX_ATTACHMENTS} tập tin trong một lần gửi.`);
          return prev;
        }
        const accepted = valid.slice(0, remaining);
        if (valid.length > remaining) {
          useMessageStore
            .getState()
            .warning(`Chỉ thêm được tối đa ${MAX_ATTACHMENTS} tập tin mỗi lần gửi.`);
        }
        const nextItems: PendingAttachment[] = accepted.map((file) => {
          const type = forcedType || classifyUploadFile(file);
          return {
            id: crypto.randomUUID(),
            file,
            type,
            previewUrl:
              type === 'image' || type === 'video' ? URL.createObjectURL(file) : undefined,
          };
        });
        return [...prev, ...nextItems];
      });
    },
    [validateFiles],
  );

  const handleRemovePendingFile = useCallback((id: string) => {
    setPendingAttachments((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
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

  // Config IntersectionObserver for lazy loading
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        // If cursor appear and still have message
        if (entry.isIntersecting && hasMore && !messagesLoading && selectedConversation?._id) {
          getConversationMessages(selectedConversation._id, nextCursor);
        }
      },
      { threshold: 0.1 },
    );

    if (cursorRef.current) {
      observer.observe(cursorRef.current);
    }

    return () => observer.disconnect();
  }, [nextCursor, hasMore, messagesLoading, selectedConversation?._id]);

  const friend = useMemo(() => {
    return selectedConversation?.participants.find(
      (participant: ParticipantInterface) => participant._id !== user?._id,
    );
  }, [selectedConversation, user]);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      bottomRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
    }, 10);
  }, []);

  const handleQuickSendDroppedFiles = useCallback(
    (files: File[]) => {
      if (!selectedConversation) return;
      const valid = validateFiles(files);
      if (valid.length === 0) return;

      const toSend = valid.slice(0, MAX_ATTACHMENTS);
      if (valid.length > MAX_ATTACHMENTS) {
        useMessageStore
          .getState()
          .warning(`Chỉ gửi nhanh tối đa ${MAX_ATTACHMENTS} tập tin cùng lúc.`);
      }

      const recipientId = selectedConversation.type === 'direct' ? friend?._id || '' : '';
      for (const file of toSend) {
        handleSendMedia({
          file,
          type: classifyUploadFile(file),
          uploadUrl: UPLOAD_URL,
          conversationId: selectedConversation._id,
          recipientId,
        });
      }
      scrollToBottom();
    },
    [selectedConversation, friend, validateFiles, handleSendMedia, scrollToBottom],
  );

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
          <Typography.Text className="text-lg! text-primary!">
            Trao kết nối, tỏa yêu thương
          </Typography.Text>
          <Typography.Text className="text-gray-700! text-[16px]!">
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
            className="absolute px-16! top-0 left-0 right-0 border-b bg-white border-b-gray-200 h-64 z-10!"
          >
            <Button
              type="text"
              icon={<ArrowLeftOutlined />}
              className="md:hidden! mr-8!"
              onClick={() => setSelectedConversation(null)}
            />
            <Flex align="center" className="flex-1! min-w-0 mr-8">
              <div className="hidden md:block relative mr-12 shrink-0">
                <Avatar
                  name={
                    selectedConversation.type === 'group'
                      ? selectedConversation.group?.name
                      : friend?.displayName || friend?.username
                  }
                  size="44"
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
                  <Typography.Text className="font-medium! text-[18px]! text-gray-900! truncate block! leading-snug!">
                    {selectedConversation.type === 'group'
                      ? selectedConversation.group?.name
                      : friend?.displayName}
                  </Typography.Text>
                </Flex>
                <Typography.Text className="text-gray-500! text-[13px]! truncate block! leading-snug! mt-2!">
                  {selectedConversation.type === 'group'
                    ? `${selectedConversation.participants?.length || 0} thành viên`
                    : friend?.isOnline
                      ? 'Đang hoạt động'
                      : `Truy cập ${TimeHelper.formatMongoDateToVNTime(friend?.lastOnlineAt)}`}
                </Typography.Text>
              </Flex>
            </Flex>

            <Flex gap={4} align="center">
              {selectedConversation.type === 'direct' && (
                <>
                  <Tooltip title="Cuộc gọi thoại">
                    <div
                      onClick={handleVoiceCall}
                      className="w-34 h-34 flex items-center justify-center text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-md cursor-pointer transition-colors"
                    >
                      <PhoneOutlined style={{ fontSize: 18 }} />
                    </div>
                  </Tooltip>

                  <Tooltip title="Cuộc gọi video">
                    <div
                      onClick={handleVideoCall}
                      className="w-34 h-34 flex items-center justify-center text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-md cursor-pointer transition-colors"
                    >
                      <VideoCameraOutlined style={{ fontSize: 18 }} />
                    </div>
                  </Tooltip>
                </>
              )}
              <Tooltip title="Tìm kiếm tin nhắn">
                <div
                  onClick={() => setSearchOpen(!searchOpen)}
                  className={`w-34 h-34 flex items-center justify-center rounded-md cursor-pointer transition-colors ${
                    searchOpen
                      ? 'text-primary bg-primary/10'
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                  }`}
                >
                  <SearchOutlined style={{ fontSize: 18 }} />
                </div>
              </Tooltip>

              <Tooltip title="Thông tin hội thoại">
                <div
                  onClick={() => setInfoOpen(!infoOpen)}
                  className={`w-34 h-34 flex items-center justify-center rounded-md cursor-pointer transition-colors ${
                    infoOpen
                      ? 'text-primary bg-primary/10'
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                  }`}
                >
                  <EllipsisOutlined style={{ fontSize: 19 }} />
                </div>
              </Tooltip>
            </Flex>
          </Flex>
          <div
            key={selectedConversation._id}
            ref={chatContainerRef}
            id="conversation-body"
            className="flex-1 overflow-y-scroll custom-scrollbar mt-64 bg-gray-100 p-10 flex flex-col-reverse relative"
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
                const showAvatar =
                  !isMe && (!previousMessage || previousMessage.senderId !== message.senderId);
                const time = TimeHelper.formatMongoDateToTime(message.createdAt);

                const messageType = message.type || 'text';

                const isMedia = messageType === 'image' || messageType === 'video';
                const isMediaNoText = isMedia && !message.content;
                const isFileBubble = messageType === 'file';
                const isSticker = messageType === 'sticker';
                const isBigEmoji = messageType === 'text' && isEmojiOnlyMessage(message.content);
                const isFrameless = isSticker || isBigEmoji;
                const useSoftPrimaryBubble = isMe && !isMediaNoText && !isFrameless;

                return (
                  <Flex
                    key={message._id}
                    id={`message-${message._id}`}
                    className={`w-full! ${isMe ? 'justify-end' : 'justify-start'} transition-colors duration-500`}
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

                    <Flex
                      vertical
                      className={`my-6! max-w-[78%]! sm:max-w-[70%]! rounded-lg! ${isMe ? 'self-end!' : 'self-start!'} `}
                    >
                      <Flex
                        vertical
                        className={`${
                          isFrameless
                            ? 'bg-transparent! border-none! shadow-none!'
                            : useSoftPrimaryBubble
                              ? 'bg-[#CBECE5]! border! border-[#B2DFD5]! shadow-[0_1px_2px_rgba(0,0,0,0.08)]!'
                              : `bg-white! ${
                                  !isMediaNoText
                                    ? 'border! border-gray-200! shadow-[0_1px_2px_rgba(0,0,0,0.05)]!'
                                    : 'border! border-gray-300!'
                                }`
                        } relative! rounded-lg! overflow-hidden! ${isFrameless ? 'p-2!' : isMedia ? 'p-0!' : isFileBubble ? 'px-14! py-12!' : 'p-10!'}`}
                      >
                        {selectedConversation.type === 'group' && !isMe && showAvatar && (
                          <Typography.Text
                            className="text-[13px]! mb-2!"
                            style={{ color: getColorFromId(message.senderId) }}
                          >
                            {sender?.displayName}
                          </Typography.Text>
                        )}
                        {messageType === 'text' ? (
                          <Typography.Text
                            className={
                              isBigEmoji
                                ? 'text-[38px]! leading-tight! select-text!'
                                : 'text-[#1F2E35]! text-[15px]! font-normal! leading-relaxed!'
                            }
                          >
                            {message.content}
                          </Typography.Text>
                        ) : messageType === 'call' ? (
                          <Flex align="center" gap={8} className="py-2!">
                            <div
                              className={`p-8! rounded-full! ${isMe ? 'bg-white/80!' : 'bg-gray-100!'}`}
                            >
                              {message.content?.includes('video') ? (
                                <VideoIcon size={18} className="text-primary!" />
                              ) : isMe ? (
                                <PhoneOutgoing size={18} className="text-primary!" />
                              ) : (
                                <PhoneIncoming size={18} className="text-primary!" />
                              )}
                            </div>
                            <Flex vertical>
                              <Typography.Text className="font-medium! text-[#1F2E35]!">
                                {message.content}
                              </Typography.Text>
                              <Typography.Text
                                className={`text-[11px]! ${isMe ? 'text-[#526B67]!' : 'text-gray-500!'}`}
                              >
                                {isMe ? 'Cuộc gọi đi' : 'Cuộc gọi đến'}
                              </Typography.Text>
                            </Flex>
                          </Flex>
                        ) : (
                          <MediaMessage message={message} isMe={isMe} />
                        )}

                        {messageType !== 'text' && messageType !== 'call' && message.content && (
                          <Typography.Text
                            className={`text-[#1F2E35]! text-[15px]! font-normal! ${isMedia ? 'px-10! pt-6!' : 'mt-6!'}`}
                          >
                            {message.content}
                          </Typography.Text>
                        )}

                        {!isMediaNoText && !isFrameless && (
                          <Typography.Text
                            className={`text-[11.5px]! ${useSoftPrimaryBubble ? 'text-[#526B67]!' : 'text-gray-500!'} mr-auto! ${isMedia ? 'px-10! pb-6! pt-2!' : 'mt-6!'}`}
                          >
                            {time}
                          </Typography.Text>
                        )}

                        {isFrameless && (
                          <span
                            className={`mt-4 px-7 py-2 rounded-full bg-black/25 text-white text-[11px] leading-none tabular-nums w-fit ${
                              isMe ? 'ml-auto' : 'mr-auto'
                            }`}
                          >
                            {time}
                          </span>
                        )}

                        {isMediaNoText && (
                          <>
                            <div className="absolute top-4 left-4 px-6 py-2 border-black/10! border! bg-black/40 text-white text-[11px] rounded-lg z-20 pointer-events-none backdrop-blur-sm">
                              {messageType === 'image' ? 'Hình ảnh' : 'Video'}
                            </div>
                            <div className="absolute bottom-4 right-4 px-6 py-2 border-black/10! border! bg-black/40 text-white text-[10px] rounded-md z-20 pointer-events-none backdrop-blur-sm">
                              {time}
                            </div>
                          </>
                        )}
                      </Flex>
                      {isMe &&
                        message == messages[messages.length - 1] &&
                        message.status !== 'seen' && (
                          <Typography.Text className="text-xs! mt-6! bg-gray-200! rounded-full! px-8! py-2! ml-auto!">
                            {message.status === 'compressing' && 'Đang tối ưu'}
                            {message.status === 'uploading' &&
                              `Đang tải lên ${message.uploadProgress ?? 0}%`}
                            {message.status === 'sending' && 'Đang gửi'}
                            {message.status === 'sent' && 'Đã gửi'}
                            {message.status === 'failed' && 'Gửi thất bại'}
                          </Typography.Text>
                        )}
                      {isMe &&
                        message == messages[messages.length - 1] &&
                        message.status === 'seen' && (
                          <Flex gap={4} className="ml-auto! mt-2!">
                            {(selectedConversation.seenBy?.length > 0
                              ? selectedConversation.seenBy
                              : friend
                                ? [friend]
                                : []
                            )
                              .filter((u: any) => u?._id !== user?._id)
                              .map((seenUser: any) => (
                                <Avatar
                                  key={seenUser._id}
                                  name={seenUser.displayName}
                                  size="16"
                                  className="rounded-full!"
                                  round={true}
                                  maxInitials={2}
                                  src={seenUser.avatarUrl || seenUser.avatar}
                                />
                              ))}
                          </Flex>
                        )}
                    </Flex>
                  </Flex>
                );
              })}
            {messagesLoading && messages.length > 0 && (
              <Flex align="center" justify="center" gap={8} className="py-10! w-full!">
                <Spin size="small" />
                <Typography.Text className="text-gray-500! text-xs!">
                  Đang tải tin nhắn cũ...
                </Typography.Text>
              </Flex>
            )}
            <div ref={cursorRef} className="w-full h-10 border-transparent shrink-0"></div>
            {messagesLoading && messages.length === 0 && (
              <div className="absolute inset-0 flex flex-col w-full h-full justify-center items-center bg-gray-100 z-10">
                <Spin size="large" />
                <Typography.Text className="text-gray-500! mt-2!">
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
                icon={<ArrowDownOutlined />}
                size="large"
                className="shadow-lg! flex! items-center! justify-center! bg-white! text-primary! border-gray-200! hover:bg-gray-50!"
                onClick={scrollToBottom}
              />
              {unreadCount > 0 && (
                <div className="absolute -top-2 -right-2 bg-red-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full pointer-events-none">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </div>
              )}
            </div>
          )}

          <ChatInput
            selectedConversation={selectedConversation}
            scrollToBottom={scrollToBottom}
            pendingAttachments={pendingAttachments}
            onAddPendingFiles={handleAddPendingFiles}
            onRemovePendingFile={handleRemovePendingFile}
            onClearPendingFiles={handleClearPendingFiles}
          />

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
                  if (files.length > 0) handleQuickSendDroppedFiles(files);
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
                  <SendOutlined style={{ fontSize: 20 }} />
                </div>
                <div className="text-[15px] sm:text-[16px] font-semibold text-gray-800">
                  Thả vào đây để gửi ngay
                </div>
                <div className="text-[12px] sm:text-[13px] text-gray-500 mt-4">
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
                  if (files.length > 0) handleAddPendingFiles(files);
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
                  <EyeOutlined style={{ fontSize: 16 }} />
                </div>
                <div className="text-left min-w-0">
                  <div className="text-[14px] font-semibold text-gray-800 leading-snug">
                    Thả vào đây để xem trước
                  </div>
                  <div className="text-[12px] text-gray-500 truncate">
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
