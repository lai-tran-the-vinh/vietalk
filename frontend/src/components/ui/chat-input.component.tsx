import React, { useRef, useState, useCallback, memo } from 'react';
import { Flex, Input, Button, Tooltip } from 'antd';
import {
  PictureOutlined,
  PlaySquareOutlined,
  AudioOutlined,
  SendOutlined,
} from '@ant-design/icons';
import useChatStore from '@/stores/chat.store';
import useAuthenticationStore from '@/stores/authentication.store';
import type { ConversationInterface, ParticipantInterface } from '@/interfaces/conversation.interface';

interface ChatInputProps {
  selectedConversation: ConversationInterface | null;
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

  const friend = selectedConversation?.participants.find(
    (p: ParticipantInterface) => p._id !== user?._id,
  );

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
        <Flex align="center" gap={6} className="py-6! px-10! border-b! border-gray-200!">
          <Tooltip title="Gửi hình ảnh">
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="w-36 h-36 flex items-center justify-center text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-md cursor-pointer transition-colors"
            >
              <PictureOutlined style={{ fontSize: 18 }} />
            </button>
          </Tooltip>
          <Tooltip title="Gửi video">
            <button
              type="button"
              onClick={() => videoInputRef.current?.click()}
              className="w-36 h-36 flex items-center justify-center text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-md cursor-pointer transition-colors"
            >
              <PlaySquareOutlined style={{ fontSize: 18 }} />
            </button>
          </Tooltip>
          <Tooltip title="Tin nhắn thoại">
            <button
              type="button"
              onClick={startRecording}
              className="w-36 h-36 flex items-center justify-center text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-md cursor-pointer transition-colors"
            >
              <AudioOutlined style={{ fontSize: 18 }} />
            </button>
          </Tooltip>
        </Flex>
      )}

      <Flex align="center" className="w-full! pr-8!">
        {isRecording ? (
          <div className="flex-1 px-12 py-8 flex items-center justify-between bg-red-50 mx-8 my-6 rounded-lg">
            <div className="flex items-center gap-8">
              <div className="w-10 h-10 bg-red-500 rounded-full animate-pulse" />
              <span className="text-red-600 font-medium">
                {formatRecordingTime(recordingSeconds)}
              </span>
            </div>
            <Button type="text" onClick={stopRecording} className="text-primary! font-medium!">
              Gửi
            </Button>
          </div>
        ) : (
          <>
            <Input
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder={`Nhập tin nhắn tới ${friend?.displayName || 'Người dùng'}`}
              className="border-none! focus:ring-0! placeholder:text-gray-500! px-12! bg-transparent! text-[15px]! font-normal! flex-1! h-46! flex! items-center!"
              onPressEnter={(e) => {
                if (!e.shiftKey) {
                  e.preventDefault();
                  onSend();
                }
              }}
            />
            <Tooltip title="Gửi tin nhắn">
              <button
                type="button"
                disabled={!newMessage.trim()}
                onClick={onSend}
                className={`w-36 h-36 shrink-0 flex items-center justify-center rounded-md transition-colors ${
                  newMessage.trim()
                    ? 'text-primary hover:bg-primary/10 cursor-pointer'
                    : 'text-gray-300 cursor-not-allowed'
                }`}
              >
                <SendOutlined style={{ fontSize: 18 }} />
              </button>
            </Tooltip>
          </>
        )}
      </Flex>
    </Flex>
  );
};

export default memo(ChatInput);
