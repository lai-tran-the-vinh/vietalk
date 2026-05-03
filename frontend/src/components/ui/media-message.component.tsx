import { memo, useEffect, useRef, useState, useCallback } from 'react';
import type { IMessage } from '@/database/index.database';
import { formatDuration, formatFileSize } from '@/helpers/media.utils';

// ─── Types ────────────────────────────────────────────────────────────────────

interface MediaMessageProps {
  message: IMessage;
  isMe: boolean;
}

// ─── Upload Progress Bar ──────────────────────────────────────────────────────

const UploadProgressBar = ({ progress }: { progress: number }) => (
  <div className="w-full mt-2">
    <div className="flex justify-between mb-1">
      <span className="text-[10px] text-white/70">
        {progress < 100 ? 'Đang tải lên...' : 'Hoàn tất'}
      </span>
      <span className="text-[10px] text-white/70">{progress}%</span>
    </div>
    <div className="h-1 bg-white/20 rounded-full overflow-hidden">
      <div
        className="h-full bg-white rounded-full transition-all duration-300"
        style={{ width: `${progress}%` }}
      />
    </div>
  </div>
);

const ImageMessage = ({ message, isMe }: MediaMessageProps) => {
  const [src, setSrc] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const blobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    let url: string | null = null;

    if (message.fileBlob) {
      url = URL.createObjectURL(message.fileBlob);
      blobUrlRef.current = url;
      setSrc(url);
    } else if (message.fileUrl) {
      setSrc(message.fileUrl);
    } else if (message.imageUrl) {
      // Legacy imageUrl fallback
      setSrc(message.imageUrl);
    }

    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, [message.fileBlob, message.fileUrl, message.imageUrl]);

  const isCompressing = message.status === 'compressing';
  const isUploading = message.status === 'uploading';

  return (
    <>
      <div
        className={`relative rounded-xl overflow-hidden cursor-pointer group max-w-280 ${isMe ? 'ml-auto' : 'mr-auto'}`}
        onClick={() => !isCompressing && !isUploading && setLightboxOpen(true)}
      >
        {src ? (
          <img
            src={src}
            alt={message.fileName ?? 'Ảnh'}
            className="w-full h-auto object-cover max-h-300 rounded-xl transition-transform duration-200 group-hover:scale-[1.02]"
            loading="lazy"
          />
        ) : (
          <div className="w-200 h-150 bg-gray-200 rounded-xl flex items-center justify-center animate-pulse">
            <svg
              className="w-8 h-8 text-gray-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
              />
            </svg>
          </div>
        )}

        {/* Overlay khi compressing */}
        {isCompressing && (
          <div className="absolute inset-0 bg-black/50 flex flex-col items-center justify-center rounded-xl">
            <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin mb-2" />
            <span className="text-white text-xs">Đang tối ưu...</span>
          </div>
        )}

        {/* Progress overlay khi uploading */}
        {isUploading && src && (
          <div className="absolute bottom-0 left-0 right-0 bg-black/60 px-3 py-2 rounded-b-xl">
            <UploadProgressBar progress={message.uploadProgress ?? 0} />
          </div>
        )}
      </div>

      {lightboxOpen && src && (
        <div
          className="fixed inset-0 z-9999 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            className="absolute top-4 right-4 text-white text-2xl w-10 h-10 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
            onClick={() => setLightboxOpen(false)}
          >
            ✕
          </button>
          <img
            src={src}
            alt={message.fileName ?? 'Ảnh'}
            className="max-w-full max-h-full rounded-xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
          {message.fileName && (
            <div className="absolute bottom-4 left-0 right-0 text-center text-white/70 text-sm">
              {message.fileName} {message.fileSize ? `· ${formatFileSize(message.fileSize)}` : ''}
            </div>
          )}
        </div>
      )}
    </>
  );
};

const VideoMessage = ({ message, isMe }: MediaMessageProps) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const blobUrlRef = useRef<string | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    let url: string | null = null;

    if (message.fileBlob) {
      url = URL.createObjectURL(message.fileBlob);
      blobUrlRef.current = url;
      setSrc(url);
    } else if (message.fileUrl) {
      setSrc(message.fileUrl);
    }

    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, [message.fileBlob, message.fileUrl]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (playing) {
      video.pause();
      setPlaying(false);
    } else {
      video.play();
      setPlaying(true);
    }
  }, [playing]);

  const isCompressing = message.status === 'compressing';
  const isUploading = message.status === 'uploading';

  return (
    <div
      className={`relative rounded-xl overflow-hidden max-w-280 ${isMe ? 'ml-auto' : 'mr-auto'}`}
    >
      {src ? (
        <video
          ref={videoRef}
          src={src}
          className="w-full h-auto max-h-300 rounded-xl"
          onEnded={() => setPlaying(false)}
          playsInline
        />
      ) : (
        <div className="w-200 h-150 bg-gray-800 rounded-xl flex items-center justify-center animate-pulse">
          <svg
            className="w-8 h-8 text-gray-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M15 10l4.553-2.069A1 1 0 0121 8.87v6.26a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
            />
          </svg>
        </div>
      )}

      {/* Play button overlay */}
      {src && !playing && !isCompressing && !isUploading && (
        <button
          className="absolute inset-0 flex items-center justify-center bg-black/30 hover:bg-black/40 transition-colors"
          onClick={togglePlay}
        >
          <div className="w-12 h-12 bg-white/90 rounded-full flex items-center justify-center shadow-lg">
            <svg className="w-6 h-6 text-gray-800 ml-0.5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M8 5v14l11-7z" />
            </svg>
          </div>
        </button>
      )}

      {/* Pause button */}
      {src && playing && (
        <button
          className="absolute bottom-2 left-2 w-8 h-8 bg-black/50 rounded-full flex items-center justify-center"
          onClick={togglePlay}
        >
          <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 24 24">
            <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
          </svg>
        </button>
      )}

      {/* Duration badge */}
      {message.duration && !playing && (
        <div className="absolute bottom-2 right-2 bg-black/60 text-white text-xs px-2 py-0.5 rounded-full">
          {formatDuration(message.duration)}
        </div>
      )}

      {/* Compressing overlay */}
      {isCompressing && (
        <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center rounded-xl">
          <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin mb-2" />
          <span className="text-white text-xs">Đang tối ưu...</span>
        </div>
      )}

      {/* Upload progress */}
      {isUploading && (
        <div className="absolute bottom-0 left-0 right-0 bg-black/60 px-3 py-2 rounded-b-xl">
          <UploadProgressBar progress={message.uploadProgress ?? 0} />
        </div>
      )}
    </div>
  );
};

const VoiceMessage = ({ message, isMe }: MediaMessageProps) => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const blobUrlRef = useRef<string | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const totalDuration = message.duration ?? 0;

  useEffect(() => {
    let url: string | null = null;

    if (message.fileBlob) {
      url = URL.createObjectURL(message.fileBlob);
      blobUrlRef.current = url;
      setSrc(url);
    } else if (message.fileUrl) {
      setSrc(message.fileUrl);
    }

    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, [message.fileBlob, message.fileUrl]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      audio.play();
      setPlaying(true);
    }
  }, [playing]);

  const progress = totalDuration > 0 ? (currentTime / totalDuration) * 100 : 0;
  const isCompressing = message.status === 'compressing';
  const isUploading = message.status === 'uploading';

  // Tạo waveform giả (30 bars) – trực quan hơn flat bar
  const BARS = 30;
  const waveHeights = Array.from({ length: BARS }, (_, i) => {
    // Tạo pattern sóng âm sinh động
    const base = Math.sin(i * 0.4) * 0.3 + 0.5;
    const noise = Math.sin(i * 2.1 + 1.5) * 0.2 + Math.sin(i * 0.9) * 0.15;
    return Math.max(0.15, Math.min(1, base + noise));
  });

  return (
    <div
      className={`flex items-center gap-3 min-w-200 max-w-280 w-full ${isMe ? 'ml-auto' : 'mr-auto'}`}
    >
      {src && (
        <audio
          ref={audioRef}
          src={src}
          onTimeUpdate={() => setCurrentTime(audioRef.current?.currentTime ?? 0)}
          onEnded={() => {
            setPlaying(false);
            setCurrentTime(0);
          }}
        />
      )}

      {/* Play/Pause button */}
      <button
        onClick={togglePlay}
        disabled={!src || isCompressing || isUploading}
        className={`shrink-0 w-9 h-9 rounded-full flex items-center justify-center transition-all ${
          isMe
            ? 'bg-indigo-100 hover:bg-indigo-200 text-indigo-600'
            : 'bg-black/10 hover:bg-black/20 text-gray-800'
        } disabled:opacity-50`}
      >
        {isCompressing || isUploading ? (
          <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
        ) : playing ? (
          <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
            <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
          </svg>
        ) : (
          <svg className="w-4 h-4 ml-0.5" fill="currentColor" viewBox="0 0 24 24">
            <path d="M8 5v14l11-7z" />
          </svg>
        )}
      </button>

      {/* Waveform + Progress */}
      <div className="flex-1 flex flex-col gap-1">
        {/* Waveform bars */}
        <div className="flex items-center gap-2 h-8">
          {waveHeights.map((h, i) => {
            const isActive = (i / BARS) * 100 <= progress;
            return (
              <div
                key={i}
                className={`flex-1 rounded-full transition-all duration-100 ${
                  isActive
                    ? isMe
                      ? 'bg-indigo-500'
                      : 'bg-gray-800'
                    : isMe
                      ? 'bg-indigo-100'
                      : 'bg-black/20'
                }`}
                style={{ height: `${Math.round(h * 100)}%` }}
              />
            );
          })}
        </div>

        {/* Upload progress */}
        {isUploading && <UploadProgressBar progress={message.uploadProgress ?? 0} />}

        {/* Duration */}
        <div className={`text-[10px] ${isMe ? 'text-indigo-600' : 'text-gray-500'}`}>
          {isCompressing
            ? 'Đang tối ưu...'
            : isUploading
              ? 'Đang gửi...'
              : playing
                ? `${formatDuration(Math.round(currentTime))} / ${formatDuration(totalDuration)}`
                : formatDuration(totalDuration)}
        </div>
      </div>
    </div>
  );
};

// ─── Main Component ────────────────────────────────────────────────────────────

/**
 * MediaMessage – tự phân loại và render đúng UI theo message.type
 * Fallback an toàn: nếu type rỗng/undefined → text
 */
const MediaMessage = ({ message, isMe }: MediaMessageProps) => {
  const type = message.type || 'text';

  if (type === 'image') return <ImageMessage message={message} isMe={isMe} />;
  if (type === 'video') return <VideoMessage message={message} isMe={isMe} />;
  if (type === 'voice') return <VoiceMessage message={message} isMe={isMe} />;

  // text (default)
  return null;
};

export default memo(MediaMessage);
