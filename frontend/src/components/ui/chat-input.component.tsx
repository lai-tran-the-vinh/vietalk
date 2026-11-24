import React, { useRef, useState, useCallback, useEffect, memo } from 'react';
import { Flex, Input, Tooltip } from 'antd';
import {
  PictureOutlined,
  PlaySquareOutlined,
  AudioOutlined,
  SendOutlined,
  DeleteOutlined,
  PauseOutlined,
} from '@ant-design/icons';
import useChatStore from '@/stores/chat.store';
import useAuthenticationStore from '@/stores/authentication.store';
import useMessageStore from '@/stores/message.store';
import type { ConversationInterface, ParticipantInterface } from '@/interfaces/conversation.interface';

interface ChatInputProps {
  selectedConversation: ConversationInterface | null;
  scrollToBottom: () => void;
}

const UPLOAD_URL = import.meta.env.VITE_UPLOAD_URL ?? '/api/upload';
const ACCEPT_IMAGE = 'image/jpeg,image/png,image/gif,image/webp,image/bmp';
const ACCEPT_VIDEO = 'video/mp4,video/webm,video/ogg,video/quicktime';
const WAVE_BARS = 28;

const ChatInput: React.FC<ChatInputProps> = ({ selectedConversation, scrollToBottom }) => {
  const [newMessage, setNewMessage] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [waveLevels, setWaveLevels] = useState<number[]>(() => Array(WAVE_BARS).fill(0.18));

  const user = useAuthenticationStore((store) => store.user);
  const handleSendDirectMessage = useChatStore((store) => store.handleSendDirectMessage);
  const handleSendMedia = useChatStore((store) => store.handleSendMedia);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordingSecondsRef = useRef<number>(0);
  const isCancelledRef = useRef<boolean>(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const isPausedRef = useRef<boolean>(false);

  const friend = selectedConversation?.participants.find(
    (p: ParticipantInterface) => p._id !== user?._id,
  );

  const formatRecordingTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, '0')}`;
  };

  const cleanupRecordingResources = useCallback(() => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
      analyserRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      isCancelledRef.current = true;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      cleanupRecordingResources();
    };
  }, [cleanupRecordingResources]);

  const handleImageSelect = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file || !selectedConversation || !user) return;
      e.target.value = '';
      const recipientId = selectedConversation.type === 'direct' ? friend?._id || '' : '';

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
      const recipientId = selectedConversation.type === 'direct' ? friend?._id || '' : '';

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
    if (!selectedConversation) return;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        useMessageStore.getState().error('Trình duyệt không hỗ trợ hoặc đang chặn Micro.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      isCancelledRef.current = false;
      isPausedRef.current = false;
      recordingSecondsRef.current = 0;

      // Chọn mimeType tương thích (Chrome/Android: webm, Safari/iOS: mp4)
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      const ext = mimeType.includes('mp4') ? 'm4a' : 'webm';
      audioChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        cleanupRecordingResources();
        if (isCancelledRef.current || audioChunksRef.current.length === 0) {
          audioChunksRef.current = [];
          return;
        }
        const finalType = mimeType || recorder.mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: finalType });
        const file = new File([blob], `voice_${Date.now()}.${ext}`, { type: finalType });
        const finalDuration = Math.max(1, recordingSecondsRef.current);

        const recipientId = selectedConversation.type === 'direct' ? friend?._id || '' : '';
        await handleSendMedia({
          file,
          type: 'voice',
          uploadUrl: UPLOAD_URL,
          conversationId: selectedConversation._id,
          recipientId,
          duration: finalDuration,
        });
        scrollToBottom();
      };

      // Web Audio AnalyserNode để vẽ sóng âm thật theo giọng nói
      try {
        const AudioContextClass =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioContextClass) {
          const ctx = new AudioContextClass();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          analyser.smoothingTimeConstant = 0.75;
          source.connect(analyser);
          audioCtxRef.current = ctx;
          analyserRef.current = analyser;

          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          let lastUpdate = 0;
          const tick = (now: number) => {
            rafRef.current = requestAnimationFrame(tick);
            if (now - lastUpdate < 65) return;
            lastUpdate = now;
            if (isPausedRef.current) return;

            analyser.getByteFrequencyData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
            const avg = sum / dataArray.length / 255;
            const normalized = Math.max(0.14, Math.min(1, avg * 2.4 + 0.1));

            setWaveLevels((prev) => [...prev.slice(1), normalized]);
          };
          rafRef.current = requestAnimationFrame(tick);
        }
      } catch {
        // Fallback nếu không khởi tạo được AnalyserNode
      }

      recorder.start(100);
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setIsPaused(false);
      setRecordingSeconds(0);
      setWaveLevels(Array(WAVE_BARS).fill(0.16));

      recordingTimerRef.current = setInterval(() => {
        if (!isPausedRef.current) {
          recordingSecondsRef.current += 1;
          setRecordingSeconds(recordingSecondsRef.current);
        }
      }, 1000);
    } catch (err) {
      console.error('Không thể bật microphone:', err);
      useMessageStore.getState().error('Không thể truy cập Micro. Hãy cấp quyền trong trình duyệt.');
    }
  }, [selectedConversation, friend, handleSendMedia, scrollToBottom, cleanupRecordingResources]);

  const togglePauseRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;
    if (recorder.state === 'recording') {
      recorder.pause();
      isPausedRef.current = true;
      setIsPaused(true);
    } else if (recorder.state === 'paused') {
      recorder.resume();
      isPausedRef.current = false;
      setIsPaused(false);
    }
  }, []);

  const cancelRecording = useCallback(() => {
    isCancelledRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      cleanupRecordingResources();
    }
    setIsRecording(false);
    setIsPaused(false);
    setRecordingSeconds(0);
  }, [cleanupRecordingResources]);

  const stopAndSendRecording = useCallback(() => {
    isCancelledRef.current = false;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
    setIsPaused(false);
    setRecordingSeconds(0);
  }, []);

  const onSend = useCallback(() => {
    if (!newMessage.trim() || !selectedConversation) return;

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

      {isRecording ? (
        /* Giao diện ghi âm hiện đại: Hủy + Capsule sóng âm thời gian thực + Tạm dừng + Gửi */
        <div className="w-full px-8 sm:px-12 py-8 sm:py-10 flex items-center gap-8 sm:gap-10 bg-white animate-in fade-in duration-150">
          {/* Nút Hủy ghi âm */}
          <Tooltip title="Hủy bản ghi">
            <button
              type="button"
              onClick={cancelRecording}
              className="w-36 h-36 sm:w-38 sm:h-38 shrink-0 rounded-full flex items-center justify-center text-gray-500 hover:text-red-500 hover:bg-red-50 transition-colors cursor-pointer"
            >
              <DeleteOutlined style={{ fontSize: 18 }} />
            </button>
          </Tooltip>

          {/* Capsule trạng thái + sóng âm trực tiếp */}
          <div className="flex-1 min-w-0 h-40 sm:h-42 px-10 sm:px-14 rounded-full bg-gray-100/90 border border-gray-200/80 flex items-center gap-8 sm:gap-12">
            {/* Chấm báo ghi âm + Thời gian */}
            <div className="flex items-center gap-6 sm:gap-8 shrink-0">
              <span
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full ${
                  isPaused ? 'bg-gray-400' : 'bg-red-500 animate-pulse'
                }`}
              />
              <span className="text-[12px] sm:text-[13px] font-semibold text-gray-800 tabular-nums min-w-30 sm:min-w-34">
                {formatRecordingTime(recordingSeconds)}
              </span>
            </div>

            {/* Sóng âm trực tiếp theo giọng nói */}
            <div className="flex-1 min-w-0 h-24 flex items-center justify-center gap-2 sm:gap-3 overflow-hidden">
              {waveLevels.map((lvl, idx) => (
                <div
                  key={idx}
                  className={`w-2 sm:w-3 shrink-0 rounded-full transition-all duration-75 ${
                    isPaused ? 'bg-gray-400/70' : 'bg-primary/80'
                  }`}
                  style={{ height: `${Math.max(4, Math.round(lvl * 22))}px` }}
                />
              ))}
            </div>

            {/* Nút Tạm dừng / Tiếp tục ghi */}
            <Tooltip title={isPaused ? 'Tiếp tục ghi' : 'Tạm dừng'}>
              <button
                type="button"
                onClick={togglePauseRecording}
                className="w-28 h-28 sm:w-30 sm:h-30 shrink-0 rounded-full flex items-center justify-center text-gray-600 hover:text-gray-900 hover:bg-gray-200/80 transition-colors cursor-pointer"
              >
                {isPaused ? (
                  <AudioOutlined style={{ fontSize: 15 }} />
                ) : (
                  <PauseOutlined style={{ fontSize: 14 }} />
                )}
              </button>
            </Tooltip>
          </div>

          {/* Nút Gửi tin nhắn thoại */}
          <Tooltip title="Gửi tin nhắn thoại">
            <button
              type="button"
              onClick={stopAndSendRecording}
              className="w-36 h-36 sm:w-38 sm:h-38 shrink-0 rounded-full bg-primary hover:bg-primary/90 active:scale-95 text-white flex items-center justify-center transition-all cursor-pointer"
            >
              <SendOutlined style={{ fontSize: 16 }} />
            </button>
          </Tooltip>
        </div>
      ) : (
        <Flex align="center" className="w-full! pr-8!">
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
        </Flex>
      )}
    </Flex>
  );
};

export default memo(ChatInput);
