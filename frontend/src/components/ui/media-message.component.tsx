import { memo, useEffect, useRef, useState, useCallback, useMemo } from 'react';
import type { IMessage } from '@/database/index.database';
import { formatDuration, formatFileSize } from '@/helpers/media.utils';
import { Modal } from 'antd';
import { FullscreenOutlined } from '@ant-design/icons';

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
  const [isLoaded, setIsLoaded] = useState(false);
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
        className={`relative rounded-xl overflow-hidden cursor-pointer group max-w-280 min-w-150 min-h-150 bg-gray-100 ${isMe ? 'ml-auto' : 'mr-auto'}`}
        onClick={() => !isCompressing && !isUploading && setLightboxOpen(true)}
      >
        {src ? (
          <>
            {!isLoaded && (
              <div className="absolute inset-0 bg-gray-200 animate-pulse z-0" />
            )}
            <img
              src={src || undefined}
              alt={message.fileName ?? 'Ảnh'}
              onLoad={() => setIsLoaded(true)}
              className={`w-full h-auto object-cover max-h-300 rounded-xl transition-all duration-200 group-hover:scale-[1.02] relative z-10 ${isLoaded ? 'opacity-100' : 'opacity-0'}`}
            />
          </>
        ) : (
          <div className="w-200 h-150 bg-gray-200 rounded-xl animate-pulse" />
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

      <Modal
        open={lightboxOpen}
        onCancel={() => setLightboxOpen(false)}
        footer={null}
        centered
        width="auto"
        destroyOnClose
        className="media-lightbox-modal"
        styles={{ 
          body: { padding: 0 },
          mask: { backgroundColor: 'rgba(0, 0, 0, 0.9)' }
        }}
        closeIcon={<div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center text-white hover:bg-white/30 text-xl transition-colors">✕</div>}
      >
        <div id={`img-wrapper-${message._id}`} className="relative group bg-transparent flex items-center justify-center max-w-[95vw]">
          <img
            src={src || undefined}
            alt={message.fileName ?? 'Ảnh'}
            className="max-w-full max-h-[85vh] object-contain rounded-xl shadow-2xl"
          />
          <button 
            onClick={() => {
              const el = document.getElementById(`img-wrapper-${message._id}`);
              if (!el) return;
              if (!document.fullscreenElement) {
                el.requestFullscreen().catch(() => {});
              } else {
                document.exitFullscreen().catch(() => {});
              }
            }}
            className="absolute top-4 left-4 w-10 h-10 rounded-full bg-black/50 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-black/70"
            title="Toàn màn hình"
          >
            <FullscreenOutlined className="text-xl" />
          </button>
          {message.fileName && (
            <div className="absolute bottom-0 left-0 right-0 text-center text-white/90 text-sm bg-linear-to-t from-black/80 to-transparent pt-6 pb-4 rounded-b-xl">
              {message.fileName} {message.fileSize ? `· ${formatFileSize(message.fileSize)}` : ''}
            </div>
          )}
        </div>
      </Modal>
    </>
  );
};

const CustomVideoPlayer = ({ src, onClose, fileName }: { src: string, onClose: () => void, fileName?: string }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const togglePlay = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
      } else {
        videoRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const handleTimeUpdate = () => {
    if (videoRef.current) {
      setCurrentTime(videoRef.current.currentTime);
    }
  };

  const handleLoadedMetadata = () => {
    if (videoRef.current) {
      setDuration(videoRef.current.duration);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = Number(e.target.value);
    if (videoRef.current) {
      videoRef.current.currentTime = time;
      setCurrentTime(time);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <Modal
      open={true}
      onCancel={onClose}
      footer={null}
      centered
      width="auto"
      destroyOnClose
      className="media-lightbox-modal"
      styles={{ 
        body: { padding: 0 },
        mask: { backgroundColor: 'rgba(0, 0, 0, 0.95)', backdropFilter: 'blur(4px)' }
      }}
      closeIcon={<div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center text-white hover:bg-white/30 text-xl transition-colors">✕</div>}
    >
      <div 
        className="relative w-full max-w-5xl max-h-[85vh] flex items-center justify-center group bg-black rounded-xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <video
          ref={videoRef}
          src={src || undefined}
          autoPlay
          preload="metadata"
          playsInline
          className="w-full max-h-[85vh] outline-none cursor-pointer"
          onClick={togglePlay}
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={handleLoadedMetadata}
          onEnded={() => setIsPlaying(false)}
        />

        {/* Custom Controls Overlay */}
        <div className="absolute bottom-0 left-0 right-0 pt-16 pb-4 px-6 bg-linear-to-t from-black/90 via-black/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col gap-3">
          
          {/* Progress Bar */}
          <div className="relative w-full h-1.5 bg-white/30 rounded-full cursor-pointer group/progress">
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={0.1}
              value={currentTime}
              onChange={handleSeek}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
            />
            <div 
              className="absolute top-0 left-0 h-full bg-indigo-500 rounded-full pointer-events-none group-hover/progress:bg-indigo-400 transition-colors"
              style={{ width: `${duration ? (currentTime / duration) * 100 : 0}%` }}
            >
              <div className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-3.5 h-3.5 bg-white rounded-full shadow scale-0 group-hover/progress:scale-100 transition-transform" />
            </div>
          </div>

          {/* Controls row */}
          <div className="flex items-center justify-between mt-1">
            <div className="flex items-center gap-4">
              {/* Play/Pause Button */}
              <button 
                onClick={togglePlay}
                className="text-white hover:text-indigo-400 transition-colors flex items-center justify-center w-8 h-8"
              >
                {isPlaying ? (
                  <svg className="w-8 h-8" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                  </svg>
                ) : (
                  <svg className="w-8 h-8 ml-1" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                )}
              </button>

              {/* Time display */}
              <div className="text-white/90 text-sm font-medium tabular-nums tracking-wide">
                {formatDuration(Math.floor(currentTime))} <span className="text-white/50 mx-1">/</span> {formatDuration(Math.floor(duration))}
              </div>
            </div>
            
            <div className="flex items-center gap-4">
              {fileName && (
                <div className="text-white/70 text-sm truncate max-w-200 hidden sm:block">
                  {fileName}
                </div>
              )}
              {/* Fullscreen button */}
              <button 
                onClick={() => {
                  const el = videoRef.current;
                  if (!el) return;
                  if (!document.fullscreenElement) {
                    el.requestFullscreen().catch(() => {});
                  } else {
                    document.exitFullscreen().catch(() => {});
                  }
                }}
                className="text-white/80 hover:text-white transition-colors"
                title="Toàn màn hình"
              >
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
};

const VideoMessage = ({ message, isMe }: MediaMessageProps) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const blobUrlRef = useRef<string | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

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

  const isCompressing = message.status === 'compressing';
  const isUploading = message.status === 'uploading';

  const posterUrl = useMemo(() => {
    if (message.fileBlob) return undefined;
    return message.fileUrl ? message.fileUrl.replace(/\.[^/.]+$/, ".jpg") : undefined;
  }, [message.fileBlob, message.fileUrl]);

  return (
    <>
      <div
        className={`relative rounded-xl overflow-hidden max-w-320 min-w-150 min-h-150 bg-black/5 cursor-pointer group ${isMe ? 'ml-auto' : 'mr-auto'}`}
        onClick={() => !isCompressing && !isUploading && setLightboxOpen(true)}
      >
        {src ? (
          <>
            {!isLoaded && (
              <div className="absolute inset-0 bg-gray-200 animate-pulse z-0" />
            )}
            
            {posterUrl && (
              <img src={posterUrl} className="hidden" onLoad={() => setIsLoaded(true)} alt="poster-preload" />
            )}

            <video
              ref={videoRef}
              src={src || undefined}
              poster={posterUrl}
              onLoadedData={() => !posterUrl && setIsLoaded(true)}
              preload="metadata"
              className={`w-full h-auto max-h-300 rounded-xl outline-none relative z-10 transition-opacity duration-200 ${isLoaded ? 'opacity-100' : 'opacity-0'}`}
              playsInline
            />
            {/* Play button overlay */}
            <div className={`absolute inset-0 flex items-center justify-center bg-black/20 group-hover:bg-black/30 transition-all z-20 ${isLoaded ? 'opacity-100' : 'opacity-0'}`}>
              <div className="w-12 h-12 bg-white/90 rounded-full flex items-center justify-center shadow-lg transition-transform group-hover:scale-110">
                <svg className="w-6 h-6 text-gray-800 ml-0.5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M8 5v14l11-7z" />
                </svg>
              </div>
            </div>
            {/* Duration badge */}
            {message.duration && isLoaded && (
              <div className="absolute bottom-2 right-2 bg-black/60 text-white text-xs px-2 py-0.5 rounded-full z-20">
                {formatDuration(message.duration)}
              </div>
            )}
          </>
        ) : (
          <div className="w-200 h-150 bg-gray-200 rounded-xl animate-pulse" />
        )}

        {/* Compressing overlay */}
        {isCompressing && (
          <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center rounded-xl z-10 pointer-events-none">
            <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin mb-2" />
            <span className="text-white text-xs">Đang tối ưu...</span>
          </div>
        )}

        {/* Upload progress */}
        {isUploading && (
          <div className="absolute bottom-0 left-0 right-0 bg-black/60 px-3 py-2 rounded-b-xl z-10 pointer-events-none">
            <UploadProgressBar progress={message.uploadProgress ?? 0} />
          </div>
        )}
      </div>

      {lightboxOpen && src && (
        <CustomVideoPlayer 
          src={src} 
          onClose={() => setLightboxOpen(false)} 
          fileName={message.fileName} 
        />
      )}
    </>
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
