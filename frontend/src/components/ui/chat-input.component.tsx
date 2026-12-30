import React, { useRef, useState, useCallback, useEffect, memo } from 'react';
import { Flex, Input, Tooltip, type InputRef } from 'antd';
import {
  Check,
  Image as ImageIcon,
  Mic,
  Paperclip,
  Pause,
  Plus,
  SendHorizontal,
  Smile,
  Sticker,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import useChatStore from '@/stores/chat.store';
import useAuthenticationStore from '@/stores/authentication.store';
import useMessageStore from '@/stores/message.store';
import useStickerStore from '@/stores/sticker.store';
import type { ConversationInterface, ParticipantInterface } from '@/interfaces/conversation.interface';
import type { PendingAttachment } from '@/interfaces/chat.interface';
import type { StickerItem } from '@/interfaces/sticker.interface';
import { formatDuration, MAX_ATTACHMENTS, UPLOAD_URL } from '@/helpers/media.utils';
import FileTypeIcon from './file-type-icon.component';
import EmojiStickerPicker from './emoji-sticker-picker.component';

const formatAttachmentSummary = (items: PendingAttachment[]): string => {
  const images = items.filter((i) => i.type === 'image').length;
  const videos = items.filter((i) => i.type === 'video').length;
  const files = items.filter((i) => i.type === 'file').length;
  const parts: string[] = [];
  if (images > 0) parts.push(`${images} ảnh`);
  if (videos > 0) parts.push(`${videos} video`);
  if (files > 0) parts.push(`${files} file`);
  return parts.join(', ');
};

interface ChatInputProps {
  selectedConversation: ConversationInterface | null;
  scrollToBottom: () => void;
}

const ACCEPT_IMAGE = 'image/jpeg,image/png,image/gif,image/webp,image/bmp,image/avif';
const ACCEPT_VIDEO = 'video/mp4,video/webm,video/ogg,video/quicktime';
const WAVE_BARS = 28;

const ChatInput: React.FC<ChatInputProps> = ({ selectedConversation, scrollToBottom }) => {
  const [newMessage, setNewMessage] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [waveLevels, setWaveLevels] = useState<number[]>(() => Array(WAVE_BARS).fill(0.18));

  const user = useAuthenticationStore((store) => store.user);
  const pendingAttachments = useChatStore((store) => store.pendingAttachments);
  const sendImageHD = useChatStore((store) => store.sendImageHD);
  const setSendImageHD = useChatStore((store) => store.setSendImageHD);
  const addPendingFiles = useChatStore((store) => store.addPendingFiles);
  const removePendingFile = useChatStore((store) => store.removePendingFile);
  const clearPendingFiles = useChatStore((store) => store.clearPendingFiles);
  const sendPendingAttachments = useChatStore((store) => store.sendPendingAttachments);
  const handleSendMedia = useChatStore((store) => store.handleSendMedia);
  const handleSendSticker = useChatStore((store) => store.handleSendSticker);
  const replyingMessage = useChatStore((store) => store.replyingMessage);
  const setReplyingMessage = useChatStore((store) => store.setReplyingMessage);
  const emitTyping = useChatStore((store) => store.emitTyping);
  const emitStopTyping = useChatStore((store) => store.emitStopTyping);

  const pickerOpen = useStickerStore((store) => store.pickerOpen);
  const pickerTab = useStickerStore((store) => store.pickerTab);
  const togglePicker = useStickerStore((store) => store.togglePicker);
  const closePicker = useStickerStore((store) => store.closePicker);

  const footerRef = useRef<HTMLDivElement>(null);
  const textInputRef = useRef<InputRef>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingEmitRef = useRef<number>(0);
  const isTypingActiveRef = useRef<boolean>(false);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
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
  const prevAttachmentCountRef = useRef<number>(0);

  const friend = selectedConversation?.participants.find(
    (p: ParticipantInterface) => p._id !== user?._id,
  );

  // Tự động đóng bảng Emoji/Sticker và tắt typing khi đổi cuộc trò chuyện
  useEffect(() => {
    closePicker();
    const convId = selectedConversation?._id;
    return () => {
      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
        typingTimerRef.current = null;
      }
      if (isTypingActiveRef.current && convId) {
        isTypingActiveRef.current = false;
        emitStopTyping(convId);
      }
    };
  }, [selectedConversation?._id, closePicker, emitStopTyping]);

  // Tự động focus vào ô nhập khi chọn trả lời một tin nhắn
  useEffect(() => {
    if (replyingMessage) {
      textInputRef.current?.focus();
    }
  }, [replyingMessage]);

  const stopTypingNow = useCallback(() => {
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    if (isTypingActiveRef.current && selectedConversation?._id) {
      isTypingActiveRef.current = false;
      emitStopTyping(selectedConversation._id);
    }
  }, [selectedConversation?._id, emitStopTyping]);

  const handleMessageInputChange = useCallback(
    (value: string) => {
      setNewMessage(value);
      const convId = selectedConversation?._id;
      if (!convId) return;

      if (!value.trim()) {
        stopTypingNow();
        return;
      }

      const now = Date.now();
      if (!isTypingActiveRef.current || now - lastTypingEmitRef.current >= 2000) {
        isTypingActiveRef.current = true;
        lastTypingEmitRef.current = now;
        emitTyping(convId);
      }

      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      typingTimerRef.current = setTimeout(() => {
        stopTypingNow();
      }, 2500);
    },
    [selectedConversation?._id, emitTyping, stopTypingNow],
  );

  useEffect(() => {
    if (!pickerOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (footerRef.current && !footerRef.current.contains(e.target as Node)) {
        closePicker();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [pickerOpen, closePicker]);

  // Chèn emoji đúng tại vị trí con trỏ trong ô Input
  const handleSelectEmoji = useCallback((emoji: string) => {
    const inputEl = textInputRef.current?.input;
    if (inputEl) {
      const start = inputEl.selectionStart ?? inputEl.value.length;
      const end = inputEl.selectionEnd ?? inputEl.value.length;
      setNewMessage((prev) => prev.slice(0, start) + emoji + prev.slice(end));
      requestAnimationFrame(() => {
        const nextPos = start + emoji.length;
        inputEl.focus();
        inputEl.setSelectionRange(nextPos, nextPos);
      });
    } else {
      setNewMessage((prev) => prev + emoji);
    }
  }, []);

  const handleSelectSticker = useCallback(
    async (sticker: StickerItem) => {
      if (!selectedConversation) return;
      const recipientId = selectedConversation.type === 'direct' ? friend?._id || '' : '';
      await handleSendSticker(recipientId, sticker.url, selectedConversation._id);
      scrollToBottom();
      // Trên PC đóng popover ngay sau khi bấm gửi giống Zalo
      if (window.innerWidth >= 768) {
        closePicker();
      }
    },
    [selectedConversation, friend, handleSendSticker, scrollToBottom, closePicker],
  );

  // Tự động focus vào ô nhập khi có file mới vào khay xem trước (để bấm Enter gửi ngay hoặc viết caption)
  useEffect(() => {
    if (pendingAttachments.length > prevAttachmentCountRef.current) {
      textInputRef.current?.focus();
    }
    prevAttachmentCountRef.current = pendingAttachments.length;
  }, [pendingAttachments.length]);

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
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (files.length === 0) return;
      addPendingFiles(files, 'image');
    },
    [addPendingFiles],
  );

  const handleVideoSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (files.length === 0) return;
      addPendingFiles(files, 'video');
    },
    [addPendingFiles],
  );

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (files.length === 0) return;
      addPendingFiles(files);
    },
    [addPendingFiles],
  );

  // Hỗ trợ dán ảnh chụp màn hình / file bằng Ctrl+V trực tiếp vào khay xem trước
  const handlePaste = useCallback(
    (e: React.ClipboardEvent<HTMLInputElement>) => {
      const clipboardFiles = Array.from(e.clipboardData?.files || []);
      if (clipboardFiles.length > 0) {
        e.preventDefault();
        addPendingFiles(clipboardFiles);
      }
    },
    [addPendingFiles],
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

  const canSend = newMessage.trim().length > 0 || pendingAttachments.length > 0;

  const onSend = useCallback(async () => {
    if (!selectedConversation || !canSend) return;
    const text = newMessage;
    const recipientId = selectedConversation.type === 'direct' ? friend?._id || '' : '';

    stopTypingNow();
    setNewMessage('');
    await sendPendingAttachments(selectedConversation._id, recipientId, text);
    scrollToBottom();
  }, [
    newMessage,
    canSend,
    selectedConversation,
    friend,
    stopTypingNow,
    sendPendingAttachments,
    scrollToBottom,
  ]);

  const activeReply =
    replyingMessage && replyingMessage.conversationId === selectedConversation?._id
      ? replyingMessage
      : null;

  const replySenderName = activeReply
    ? String(activeReply.senderId) === String(user?._id)
      ? 'Bạn'
      : selectedConversation?.participants.find(
          (p: ParticipantInterface) => String(p._id) === String(activeReply.senderId),
        )?.displayName || 'Người dùng'
    : '';

  const replyPreviewText = activeReply
    ? activeReply.content?.trim() ||
      (activeReply.type === 'image'
        ? '[Hình ảnh]'
        : activeReply.type === 'video'
          ? '[Video]'
          : activeReply.type === 'voice'
            ? '[Tin nhắn thoại]'
            : activeReply.type === 'sticker'
              ? '[Sticker]'
              : activeReply.type === 'file'
                ? `[Tập tin] ${activeReply.fileName || ''}`.trim()
                : 'Tin nhắn')
    : '';

  return (
    <div ref={footerRef} id="conversation-footer" className="relative flex flex-col border-t border-[#E5E7EB] bg-white">
      <input
        ref={imageInputRef}
        type="file"
        accept={ACCEPT_IMAGE}
        multiple
        className="hidden"
        onChange={handleImageSelect}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept={ACCEPT_VIDEO}
        multiple
        className="hidden"
        onChange={handleVideoSelect}
      />
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleFileSelect}
      />

      {/* Thanh xem trước tin nhắn đang trả lời */}
      {activeReply && !isRecording && (
        <div className="px-12 py-8 bg-gray-50/90 border-b border-gray-200 flex items-center gap-10 animate-in fade-in duration-150">
          <div className="w-3 self-stretch bg-primary rounded-full shrink-0" />
          {(activeReply.type === 'image' || activeReply.type === 'sticker') &&
            (activeReply.fileUrl || activeReply.imageUrl) && (
              <img
                src={activeReply.fileUrl || activeReply.imageUrl}
                alt="Trả lời"
                className="w-34 h-34 rounded-md object-cover shrink-0 bg-white border border-gray-200"
              />
            )}
          <div className="min-w-0 flex-1">
            <div className="text-[12.5px] font-medium text-[#18202A] truncate">
              Trả lời <span className="text-primary">{replySenderName}</span>
            </div>
            <div className="text-[12.5px] font-[450] text-[#4B5563] truncate mt-1">{replyPreviewText}</div>
          </div>
          <button
            type="button"
            onClick={() => setReplyingMessage(null)}
            className="w-26 h-26 rounded-full flex items-center justify-center text-[#5C6672] hover:text-[#18202A] hover:bg-gray-200/70 shrink-0 cursor-pointer transition-colors"
            title="Hủy trả lời (Esc)"
          >
            <X size={14} strokeWidth={1.65} />
          </button>
        </div>
      )}

      {!isRecording && (
        <Flex align="center" gap={4} className="py-5! px-10! border-b! border-[#E5E7EB]!">
          <Tooltip title={pickerOpen && pickerTab === 'sticker' ? '' : 'Gửi Sticker'}>
            <button
              type="button"
              onClick={() => togglePicker('sticker', 'left')}
              className={`w-36 h-36 flex items-center justify-center rounded-lg cursor-pointer transition-colors ${
                pickerOpen && pickerTab === 'sticker'
                  ? 'text-primary bg-primary/10'
                  : 'text-[#374151] hover:text-[#18202A] hover:bg-[#F1F5F9]'
              }`}
            >
              <Sticker size={19.5} strokeWidth={1.65} />
            </button>
          </Tooltip>
          <Tooltip title="Gửi hình ảnh">
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="w-36 h-36 flex items-center justify-center text-[#374151] hover:text-[#18202A] hover:bg-[#F1F5F9] rounded-lg cursor-pointer transition-colors"
            >
              <ImageIcon size={19.5} strokeWidth={1.65} />
            </button>
          </Tooltip>
          <Tooltip title="Gửi video">
            <button
              type="button"
              onClick={() => videoInputRef.current?.click()}
              className="w-36 h-36 flex items-center justify-center text-[#374151] hover:text-[#18202A] hover:bg-[#F1F5F9] rounded-lg cursor-pointer transition-colors"
            >
              <Video size={19.5} strokeWidth={1.65} />
            </button>
          </Tooltip>
          <Tooltip title="Đính kèm tập tin">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-36 h-36 flex items-center justify-center text-[#374151] hover:text-[#18202A] hover:bg-[#F1F5F9] rounded-lg cursor-pointer transition-colors"
            >
              <Paperclip size={19.5} strokeWidth={1.65} />
            </button>
          </Tooltip>
          <Tooltip title="Tin nhắn thoại">
            <button
              type="button"
              onClick={() => {
                closePicker();
                startRecording();
              }}
              className="w-36 h-36 flex items-center justify-center text-[#374151] hover:text-[#18202A] hover:bg-[#F1F5F9] rounded-lg cursor-pointer transition-colors"
            >
              <Mic size={19.5} strokeWidth={1.65} />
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
              className="w-36 h-36 sm:w-38 sm:h-38 shrink-0 rounded-full flex items-center justify-center text-[#4B5563] hover:text-error hover:bg-error/8 transition-colors cursor-pointer"
            >
              <Trash2 size={18} strokeWidth={1.65} />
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
              <span className="text-[12px] sm:text-[13px] font-medium text-[#18202A] tabular-nums min-w-30 sm:min-w-34">
                {formatDuration(recordingSeconds)}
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
                  <Mic size={16} strokeWidth={1.8} />
                ) : (
                  <Pause size={15} strokeWidth={2} />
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
              <SendHorizontal size={16} strokeWidth={2} />
            </button>
          </Tooltip>
        </div>
      ) : (
        <>
          {/* Hàng nhập tin nhắn nằm ngay dưới thanh công cụ (đúng bố cục Zalo) */}
          <Flex align="center" className="w-full! pr-8!">
            <Input
              ref={textInputRef}
              value={newMessage}
              onChange={(e) => handleMessageInputChange(e.target.value)}
              onPaste={handlePaste}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && activeReply && !pickerOpen) {
                  setReplyingMessage(null);
                }
              }}
              placeholder={`Nhập tin nhắn tới ${
                selectedConversation?.type === 'group'
                  ? selectedConversation.group?.name || 'nhóm'
                  : friend?.displayName || 'Người dùng'
              }`}
              className="border-none! focus:ring-0! placeholder:text-[#5C6672]! px-12! bg-transparent! text-[14px]! font-[450]! text-[#18202A]! flex-1! h-46! flex! items-center!"
              onPressEnter={(e) => {
                if (!e.shiftKey) {
                  e.preventDefault();
                  onSend();
                }
              }}
            />
            <Tooltip title={pickerOpen && pickerTab === 'emoji' ? '' : 'Biểu cảm Emoji'}>
              <button
                type="button"
                onClick={() => togglePicker('emoji', 'right')}
                className={`w-36 h-36 shrink-0 flex items-center justify-center rounded-lg cursor-pointer transition-colors mr-2 ${
                  pickerOpen && pickerTab === 'emoji'
                    ? 'text-primary bg-primary/10'
                    : 'text-[#374151] hover:text-[#18202A] hover:bg-[#F1F5F9]'
                }`}
              >
                <Smile size={20} strokeWidth={1.65} />
              </button>
            </Tooltip>
            <Tooltip title="Gửi tin nhắn">
              <button
                type="button"
                disabled={!canSend}
                onClick={onSend}
                className={`w-36 h-36 shrink-0 flex items-center justify-center rounded-lg transition-colors ${
                  canSend
                    ? 'text-primary hover:bg-primary/10 cursor-pointer'
                    : 'text-[#94A3B8] cursor-not-allowed'
                }`}
              >
                <SendHorizontal size={19.5} strokeWidth={1.65} />
              </button>
            </Tooltip>
          </Flex>

          {/* Bảng chọn Emoji & Sticker (Popover nổi trên PC, khay dưới gọn trên Mobile) */}
          <EmojiStickerPicker
            onSelectEmoji={handleSelectEmoji}
            onSelectSticker={handleSelectSticker}
          />

          {/* Khay xem trước nằm DƯỚI ô nhập tin nhắn — đường nét đậm rõ kiểu Zalo */}
          {pendingAttachments.length > 0 && (() => {
            const hasPendingImages = pendingAttachments.some((i) => i.type === 'image');
            return (
              <div className="w-full px-12 pb-12 pt-10 border-t border-gray-300 bg-white animate-in fade-in duration-150">
                <div className="flex items-center justify-between gap-8 mb-10">
                  <span className="text-[12.5px] font-medium text-[#18202A]">
                    {formatAttachmentSummary(pendingAttachments)}
                  </span>

                  <div className="flex items-center gap-10">
                    {hasPendingImages && (
                      <Tooltip
                        title={
                          sendImageHD
                            ? 'Đang bật HD: giữ nguyên ảnh gốc (kể cả 4K), không nén'
                            : 'Đang nén nhẹ (tối đa 1920px). Bấm để gửi ảnh HD gốc không nén'
                        }
                      >
                        <button
                          type="button"
                          onClick={() => setSendImageHD(!sendImageHD)}
                          aria-pressed={sendImageHD}
                          className={`h-24 px-8 rounded-md text-[11px] font-medium inline-flex items-center gap-4 border transition-colors cursor-pointer ${
                            sendImageHD
                              ? 'bg-primary border-primary text-white'
                              : 'bg-white border-[#CBD5E1] text-[#4B5563] hover:border-[#94A3B8] hover:text-[#18202A]'
                          }`}
                        >
                          {sendImageHD && <Check size={11} strokeWidth={2.4} />}
                          <span>HD</span>
                        </button>
                      </Tooltip>
                    )}

                    <button
                      type="button"
                      onClick={clearPendingFiles}
                      className="text-[12px] font-medium text-[#4B5563] hover:text-[#18202A] transition-colors cursor-pointer"
                    >
                      Xoá tất cả
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-10 overflow-x-auto custom-scrollbar pb-2">
                  {pendingAttachments.map((item) => (
                    <div
                      key={item.id}
                      className="relative w-68 h-68 sm:w-76 sm:h-76 rounded-lg overflow-hidden border border-gray-300 bg-gray-200/60 shrink-0 group"
                      title={item.file.name}
                    >
                      {item.type === 'image' && item.previewUrl ? (
                        <>
                          <img
                            src={item.previewUrl}
                            alt={item.file.name}
                            className="w-full h-full object-cover"
                          />
                          {sendImageHD && (
                            <span className="absolute bottom-4 left-4 px-4 py-1 rounded-xs bg-primary text-white text-[9.5px] font-medium leading-none pointer-events-none">
                              HD
                            </span>
                          )}
                        </>
                      ) : item.type === 'video' && item.previewUrl ? (
                        <>
                          <video
                            src={item.previewUrl}
                            muted
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-cover bg-black"
                          />
                          <div className="absolute inset-0 bg-black/20 flex items-center justify-center pointer-events-none">
                            <div className="w-26 h-26 rounded-full bg-black/55 backdrop-blur-xs text-white flex items-center justify-center">
                              <svg
                                width="11"
                                height="11"
                                viewBox="0 0 24 24"
                                fill="currentColor"
                                className="ml-1"
                              >
                                <path d="M6.5 4.98c0-1.18 1.3-1.9 2.3-1.27l11.22 7.02c.94.59.94 1.95 0 2.54L8.8 20.29c-1 .63-2.3-.09-2.3-1.27V4.98z" />
                              </svg>
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-between pt-12 pb-6 px-6 bg-gray-200/60">
                          <FileTypeIcon fileName={item.file.name} size={34} />
                          <span className="w-full text-[11px] font-[450] text-[#18202A] text-center truncate leading-tight">
                            {item.file.name}
                          </span>
                        </div>
                      )}

                      {/* Nút thùng rác: trên PC chỉ hiện khi hover vào ô (trên mobile luôn hiện để chạm được) */}
                      <button
                        type="button"
                        onClick={() => removePendingFile(item.id)}
                        className="absolute top-4 right-4 w-26 h-26 rounded-md bg-white hover:bg-gray-100 text-gray-700 hover:text-gray-900 border border-gray-300 flex items-center justify-center cursor-pointer transition-all opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                        title="Xóa"
                      >
                        <Trash2 size={14} strokeWidth={1.8} />
                      </button>
                    </div>
                  ))}

                  {/* Ô vuông dấu + viền nét đứt đậm đà kiểu Zalo */}
                  {pendingAttachments.length < MAX_ATTACHMENTS && (
                    <Tooltip title="Thêm ảnh, video hoặc tập tin">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="w-68 h-68 sm:w-76 sm:h-76 rounded-lg border-[1.5px] border-dashed border-gray-400 bg-gray-200/55 hover:bg-gray-200/85 hover:border-gray-500 text-gray-600 hover:text-gray-800 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                      >
                        <Plus size={22} strokeWidth={1.8} />
                      </button>
                    </Tooltip>
                  )}
                </div>
              </div>
            );
          })()}
        </>
      )}
    </div>
  );
};

export default memo(ChatInput);
