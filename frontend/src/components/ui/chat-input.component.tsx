import React, { useRef, useState, useCallback, memo } from 'react';
import { Flex, Input, Button } from 'antd';
import { FileVideoCamera, Image as LucideImage, Mic, SendHorizontal } from 'lucide-react';
import useChatStore from '@/stores/chat.store';
import useAuthenticationStore from '@/stores/authentication.store';

interface ChatInputProps {
  selectedConversation: any;
  scrollToBottom: () => void;
}

const UPLOAD_URL = import.meta.env.VITE_UPLOAD_URL ?? '/api/upload';
const ACCEPT_IMAGE = 'image/jpeg,image/png,image/gif,image/webp,image/bmp';
const ACCEPT_VIDEO = 'video/mp4,video/webm,video/ogg,video/quicktime';

const ChatInput: React.FC<ChatInputProps> = ({ selectedConversation, scrollToBottom }) => {
  const [newMessage, setNewMessage] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  const user = useAuthenticationStore((store) => store.user);
  const handleSendDirectMessage = useChatStore((store) => store.handleSendDirectMessage);
  const handleSendMedia = useChatStore((store) => store.handleSendMedia);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const friend = selectedConversation?.participants.find((p: any) => p._id !== user?._id);

  const formatRecordingTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, '0')}`;
  };

  const handleImageSelect = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file || !selectedConversation || !user) return;
      e.target.value = '';
      const recipientId = friend?._id;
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
    [selectedConversation, user, friend, handleSendMedia, scrollToBottom],
  );

  const handleVideoSelect = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file || !selectedConversation || !user) return;
      e.target.value = '';
      const recipientId = friend?._id;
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
    [selectedConversation, user, friend, handleSendMedia, scrollToBottom],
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

        const recipientId = friend?._id;
        if (!recipientId || !selectedConversation) return;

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
  }, [selectedConversation, friend, handleSendMedia, scrollToBottom]);

  const stopRecording = useCallback(() => {
    mediaRecorderRef.current?.stop();
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    setIsRecording(false);
    setRecordingSeconds(0);
  }, []);

  const onSend = useCallback(() => {
    if (!newMessage.trim() || !selectedConversation) return;
    
    // For group chats, we don't need a specific friend as recipientId
    // The backend uses conversationId to broadcast.
    // For direct chats, we still pass the friend's ID for compatibility.
    const recipientId = selectedConversation.type === 'direct' ? friend?._id : '';
    
    handleSendDirectMessage(recipientId || '', newMessage, selectedConversation._id);
    setNewMessage('');
    scrollToBottom();
  }, [newMessage, selectedConversation, friend, handleSendDirectMessage, scrollToBottom]);

  return (
    <Flex vertical id="conversation-footer" className="border-t! border-gray-200! bg-white!">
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

      {!isRecording && (
        <Flex align="center" gap="medium" className="py-4! px-10! border-b! border-gray-200!">
          <Button
            type="text"
            onClick={() => imageInputRef.current?.click()}
            className="border-none! hover:bg-gray-200! shadow-none! px-4!"
          >
            <LucideImage strokeWidth={1.75} className="text-gray-700!" />
          </Button>
          <Button
            type="text"
            onClick={() => videoInputRef.current?.click()}
            className="border-none! hover:bg-gray-200! shadow-none! px-4!"
          >
            <FileVideoCamera strokeWidth={1.75} className="text-gray-700!" />
          </Button>
          <Button
            type="text"
            onClick={startRecording}
            className="border-none! hover:bg-gray-200! shadow-none! px-4!"
          >
            <Mic strokeWidth={1.75} className="text-gray-700!" />
          </Button>
        </Flex>
      )}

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
              className="border-none! focus:ring-0! placeholder:text-gray-500! px-10! bg-transparent! text-[15px]! font-normal! flex-1! h-46! flex! items-center!"
              onPressEnter={(e) => {
                if (!e.shiftKey) {
                  e.preventDefault();
                  onSend();
                }
              }}
            />
            <Button
              type="text"
              disabled={!newMessage.trim()}
              icon={
                <SendHorizontal
                  strokeWidth={1.75}
                  fill="var(--color-primary)"
                  className="text-primary!"
                />
              }
              className="shrink-0 h-full! px-4! font-bold! text-[14px]!"
              onClick={onSend}
            />
          </>
        )}
      </Flex>
    </Flex>
  );
};

export default memo(ChatInput);
