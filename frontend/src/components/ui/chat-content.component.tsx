const { Content } = Layout;
import Avatar from 'react-avatar';
import TimeHelper from '@/helpers/time.helper';
import useChatStore from '@/stores/chat.store';
import { useEffect, useRef, memo, useState, useMemo, useCallback } from 'react';
import useAuthenticationStore from '@/stores/authentication.store';
import { FileVideoCamera, Image as LucideImage, Mic, SendHorizontal } from 'lucide-react'
import {
  ArrowLeftOutlined,
} from '@ant-design/icons';
import type { ParticipantInterface } from '@/interfaces/conversation.interface';
import { Layout, Input, Flex, Typography, Button, Modal, Image, Spin } from 'antd';
import MediaMessage from './media-message.component';

const UPLOAD_URL = import.meta.env.VITE_UPLOAD_URL ?? '/api/upload';
const ACCEPT_IMAGE = 'image/jpeg,image/png,image/gif,image/webp,image/bmp';
const ACCEPT_VIDEO = 'video/mp4,video/webm,video/ogg,video/quicktime';

const ChatContent = () => {
  const bottomRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const hasMore = useChatStore((store) => store.hasMore);
  const messages = useChatStore((store) => store.messages);
  const user = useAuthenticationStore((store) => store.user);
  const nextCursor = useChatStore((store) => store.nextCursor);
  const newMessage = useChatStore((store) => store.newMessage);
  const setNewMessage = useChatStore((store) => store.setNewMessage);
  const messagesLoading = useChatStore((store) => store.messagesLoading);
  const [viewMessageDetail, setViewMessageDetail] = useState<boolean>(false);
  const selectedConversation = useChatStore((store) => store.selectedConversation);
  const getConversationMessages = useChatStore((store) => store.getConversationMessages);
  const setSelectedConversation = useChatStore((store) => store.setSelectedConversation);
  const handleSendDirectMessage = useChatStore((store) => store.handleSendDirectMessage);
  const handleSendMedia = useChatStore((store) => store.handleSendMedia);
  const chatContainerRef = useRef<HTMLDivElement>(null);

  // Voice recording state
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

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

  const handleImageSelect = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      e.target.value = '';

      const recipientId = selectedConversation?.participants.find(
        (p: any) => p._id !== user?._id,
      )?._id;

      if (!recipientId) return;

      await handleSendMedia({
        file,
        type: 'image',
        uploadUrl: UPLOAD_URL,
        conversationId: selectedConversation._id,
        recipientId,
      });
      scrollToBottom();
    },
    [selectedConversation, user, handleSendMedia, scrollToBottom],
  );

  const handleVideoSelect = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      e.target.value = '';

      const recipientId = selectedConversation?.participants.find(
        (p: any) => p._id !== user?._id,
      )?._id;

      if (!recipientId) return;

      await handleSendMedia({
        file,
        type: 'video',
        uploadUrl: UPLOAD_URL,
        conversationId: selectedConversation._id,
        recipientId,
      });
      scrollToBottom();
    },
    [selectedConversation, user, handleSendMedia, scrollToBottom],
  );

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      audioChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const file = new File([blob], `voice_${Date.now()}.webm`, { type: 'audio/webm' });

        const recipientId = selectedConversation?.participants.find(
          (p: any) => p._id !== user?._id,
        )?._id;

        if (!recipientId) return;

        await handleSendMedia({
          file,
          type: 'voice',
          uploadUrl: UPLOAD_URL,
          conversationId: selectedConversation._id,
          recipientId,
        });
        scrollToBottom();
      };

      recorder.start(100);
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setRecordingSeconds(0);

      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      console.error('Không thể bật microphone:', err);
    }
  }, [selectedConversation, user, handleSendMedia, scrollToBottom]);

  const stopRecording = useCallback(() => {
    mediaRecorderRef.current?.stop();
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    setIsRecording(false);
    setRecordingSeconds(0);
  }, []);

  const formatRecordingTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, '0')}`;
  };

  return (
    <Content
      className={`h-svh! bg-white! flex-1! ${!selectedConversation ? 'hidden! md:block!' : 'block!'}`}
    >
      <input
        ref={imageInputRef}
        type="file"
        accept={ACCEPT_IMAGE}
        className="hidden"
        onChange={handleImageSelect}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept={ACCEPT_VIDEO}
        className="hidden"
        onChange={handleVideoSelect}
      />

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
        <Flex id="conversation-container" vertical className="h-svh relative!">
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
                  : `Truy cập ${TimeHelper.formatMongoDateToVNTime(friend?.lastOnlineAt)}`}
              </Typography.Text>
            </Flex>
          </Flex>
          <div
            key={selectedConversation._id}
            ref={chatContainerRef}
            id="conversation-body"
            className="flex-1 overflow-y-scroll custom-scrollbar mt-52 bg-gray-100 p-10 flex flex-col-reverse relative"
          >
            <div ref={bottomRef} className="w-full h-1 shrink-0"></div>
            {messages
              ?.slice()
              .reverse()
              .map((message, reversedIndex) => {
                const index = messages.length - 1 - reversedIndex;
                const sender = selectedConversation?.participants.find(
                  (participant: ParticipantInterface) => participant._id === message.senderId,
                );
                const isMe = message.senderId === user?._id;
                const previousMessage = messages?.[index - 1];
                const showAvatar =
                  !isMe && (!previousMessage || previousMessage.senderId !== message.senderId);
                const time = TimeHelper.formatMongoDateToTime(message.createdAt);

                const messageType = message.type || 'text';

                const isMedia = messageType === 'image' || messageType === 'video';
                const isMediaNoText = isMedia && !message.content;

                return (
                  <Flex
                    key={message._id}
                    className={`w-full! ${isMe ? 'justify-end' : 'justify-start'}`}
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
                      className={`my-6! max-w-[70%]! rounded-xl! ${isMe ? 'self-end!  text-white!' : 'self-start! bg-primary/12!'} `}
                    >
                      <Flex
                        vertical
                        className={`${!isMediaNoText ? 'border! border-gray-200!' : 'border! border-gray-300!'} relative! rounded-xl! overflow-hidden! ${isMe && !isMediaNoText ? 'bg-white!' : ''} ${isMedia ? 'p-0!' : 'p-10!'}`}
                      >
                        {messageType === 'text' ? (
                          <Typography.Text className={isMe ? 'text-white' : ''}>
                            {message.content}
                          </Typography.Text>
                        ) : (
                          <MediaMessage message={message} isMe={isMe} />
                        )}

                        {messageType !== 'text' && message.content && (
                          <Typography.Text className={`${isMe ? 'text-white' : ''} ${isMedia ? 'px-10! pt-2!' : 'mt-2!'}`}>
                            {message.content}
                          </Typography.Text>
                        )}

                        {!isMediaNoText && (
                          <Typography.Text className={`text-xs! text-gray-500! mr-auto! ${isMedia ? 'px-10! pb-2! pt-1!' : 'mt-2!'}`}>
                            {time}
                          </Typography.Text>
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
                          <Avatar
                            name={sender?.displayName}
                            size="20"
                            className="rounded-full! ml-auto! mr-2! mt-2!"
                            round={true}
                            maxInitials={2}
                            src={friend?.avatarUrl || friend?.avatar}
                          />
                        )}
                    </Flex>
                  </Flex>
                );
              })}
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
          {/* 2. Vùng nhập liệu (Cố định ở đáy) */}
          <Flex
            vertical
            id="conversation-footer"
            className="border-t! border-gray-200! bg-white!"
          >
            {/* Top Row: Media Buttons */}
            {!isRecording && (
              <Flex align="center" gap="medium" className="p-4! border-b! border-gray-200!">
                <Button
                  type="text"
                  onClick={() => imageInputRef.current?.click()}
                  className="border-none! shadow-none! px-2!"
                >
                  <LucideImage strokeWidth={1.75} className='text-gray-700!' />
                </Button>
                <Button
                  type="text"
                  onClick={() => videoInputRef.current?.click()}
                  className="border-none! shadow-none! px-2!"
                >
                  <FileVideoCamera strokeWidth={1.75} className='text-gray-700!' />
                </Button>
                <Button
                  type="text"
                  onClick={startRecording}
                  className="border-none! shadow-none! px-2!"
                >
                  <Mic strokeWidth={1.75} className='text-gray-700!' />
                </Button>
              </Flex>
            )}

            {/* Bottom Row: Text Input & Send Button */}
            <Flex align="end" className="w-full! border-t! border-gray-100!">
              {isRecording ? (
                <div className="flex-1 px-4 py-2 flex items-center justify-between bg-red-50 mx-2 my-2 rounded-lg">
                  <div className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 bg-red-500 rounded-full animate-pulse" />
                    <span className="text-red-600 font-medium">
                      {formatRecordingTime(recordingSeconds)}
                    </span>
                  </div>
                  <Button type="text" onClick={stopRecording} className="text-indigo-600! font-medium!">
                    Gửi
                  </Button>
                </div>
              ) : (
                <>
                  <Input
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    placeholder={`Nhập tin nhắn tới ${friend?.displayName || 'Người dùng'}`}
                    className="border-none! focus:ring-0! bg-transparent! text-[15px]! font-normal! flex-1! h-46! px-8! flex! items-center!"
                    onPressEnter={(e) => {
                      if (!e.shiftKey) {
                        e.preventDefault();
                        if (!newMessage.trim()) return;
                        const friendParticipant = selectedConversation.participants.find(
                          (participant: any) => participant._id !== user?._id,
                        );
                        handleSendDirectMessage(
                          friendParticipant?._id,
                          newMessage,
                          selectedConversation._id,
                        );
                        scrollToBottom();
                      }
                    }}
                  />

                  <Button
                    type="text"
                    disabled={newMessage.trim() === ''}
                    icon={<SendHorizontal strokeWidth={1.75} fill='var(--color-primary)' className='text-primary!' />}
                    className={`shrink-0 h-full! px-4! font-bold! text-[14px]!`}
                    onClick={() => {
                      if (!newMessage.trim()) return;
                      const friendParticipant = selectedConversation.participants.find(
                        (participant: any) => participant._id !== user?._id,
                      );
                      handleSendDirectMessage(
                        friendParticipant?._id,
                        newMessage,
                        selectedConversation._id,
                      );
                      scrollToBottom();
                    }}
                  >
                  </Button>
                </>
              )}
            </Flex>
          </Flex>
        </Flex>
      ) : null}
    </Content>
  );
};

export default memo(ChatContent);
