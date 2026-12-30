import { Image, Tooltip } from 'antd';
import { createPortal } from 'react-dom';
import {
  formatDuration,
  formatFileSize,
  getVideoPosterUrl,
  getVideoPreviewSrc,
} from '@/helpers/media.utils';
import type { MessageInterface } from '@/interfaces/message.interface';
import { memo, useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Download,
  X,
  PictureInPicture2,
  Film,
} from 'lucide-react';
import FileTypeIcon from './file-type-icon.component';

interface MediaMessageProps {
  message: MessageInterface;
  isMe?: boolean;
}

const UploadProgressBar = ({ progress }: { progress: number }) => (
  <div className="w-full mt-4">
    <div className="flex justify-between mb-4">
      <span className="text-[11px] text-white/85">
        {progress < 100 ? 'Đang tải lên...' : 'Hoàn tất'}
      </span>
      <span className="text-[11px] text-white/85 tabular-nums">{progress}%</span>
    </div>
    <div className="h-4 bg-white/25 rounded-full overflow-hidden">
      <div
        className="h-full bg-white rounded-full transition-all duration-300"
        style={{ width: `${progress}%` }}
      />
    </div>
  </div>
);

const ImageMessage = ({ message, isMe }: MediaMessageProps) => {
  const [src, setSrc] = useState<string | null>(null);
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
    <div
      className={`relative max-w-xs ${isMe ? 'ml-auto' : 'mr-auto'} ${!isLoaded ? 'min-w-150 min-h-150' : ''}`}
    >
      {src ? (
        <>
          {!isLoaded && <div className="absolute inset-0 bg-gray-200 animate-pulse z-0" />}
          <Image
            src={src || undefined}
            alt={message.fileName ?? 'Ảnh'}
            onLoad={() => setIsLoaded(true)}
            rootClassName="!block w-full h-full"
            className={`block! w-full! h-full! cursor-pointer! object-cover! max-h-300! transition-opacity! duration-200! relative! z-10! ${isLoaded ? 'opacity-100!' : 'opacity-0!'}`}
            loading="lazy"
            decoding="async"
            fetchPriority="high"
          />
        </>
      ) : (
        <div className="absolute inset-0 bg-gray-200 animate-pulse" />
      )}

      {/* Overlay khi compressing */}
      {isCompressing && (
        <div className="absolute inset-0 bg-black/50 flex flex-col items-center justify-center z-20">
          <div className="w-26 h-26 border-2 border-white border-t-transparent rounded-full animate-spin mb-8" />
          <span className="text-white text-xs">Đang tối ưu...</span>
        </div>
      )}

      {/* Progress overlay khi uploading */}
      {isUploading && src && (
        <div className="absolute bottom-0 left-0 right-0 bg-black/65 px-12 py-8 z-20">
          <UploadProgressBar progress={message.uploadProgress ?? 0} />
        </div>
      )}
    </div>
  );
};

const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 2];

export const CustomVideoPlayer = ({
  src,
  onClose,
  fileName,
}: {
  src: string;
  onClose: () => void;
  fileName?: string;
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);

  const resetHideTimer = useCallback(() => {
    setShowControls(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused) {
        setShowControls(false);
      }
    }, 2600);
  }, []);

  const togglePlay = useCallback(
    (e?: React.MouseEvent) => {
      e?.stopPropagation();
      const video = videoRef.current;
      if (!video) return;
      if (video.paused) {
        video.play().catch(() => {});
        setIsPlaying(true);
      } else {
        video.pause();
        setIsPlaying(false);
      }
      resetHideTimer();
    },
    [resetHideTimer],
  );

  const toggleMute = useCallback(
    (e?: React.MouseEvent) => {
      e?.stopPropagation();
      const video = videoRef.current;
      if (!video) return;
      const nextMuted = !isMuted;
      video.muted = nextMuted;
      setIsMuted(nextMuted);
      if (!nextMuted && volume === 0) {
        video.volume = 0.7;
        setVolume(0.7);
      }
      resetHideTimer();
    },
    [isMuted, volume, resetHideTimer],
  );

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    const val = Number(e.target.value);
    if (videoRef.current) {
      videoRef.current.volume = val;
      videoRef.current.muted = val === 0;
    }
    setVolume(val);
    setIsMuted(val === 0);
    resetHideTimer();
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    const time = Number(e.target.value);
    if (videoRef.current) {
      videoRef.current.currentTime = time;
      setCurrentTime(time);
    }
    resetHideTimer();
  };

  const cyclePlaybackRate = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextIdx = (PLAYBACK_RATES.indexOf(playbackRate) + 1) % PLAYBACK_RATES.length;
    const nextRate = PLAYBACK_RATES[nextIdx];
    if (videoRef.current) {
      videoRef.current.playbackRate = nextRate;
    }
    setPlaybackRate(nextRate);
    resetHideTimer();
  };

  const toggleFullscreen = useCallback(
    (e?: React.MouseEvent) => {
      e?.stopPropagation();
      const target = containerRef.current || videoRef.current;
      if (!target) return;
      if (!document.fullscreenElement) {
        target.requestFullscreen().catch(() => {
          videoRef.current?.requestFullscreen().catch(() => {});
        });
      } else {
        document.exitFullscreen().catch(() => {});
      }
      resetHideTimer();
    },
    [resetHideTimer],
  );

  const togglePiP = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const video = videoRef.current;
    if (!video || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch {
      // Bỏ qua nếu trình duyệt chặn PiP
    }
  };

  const handleDownload = (e: React.MouseEvent) => {
    e.stopPropagation();
    const a = document.createElement('a');
    a.href = src;
    a.download = fileName || `vietalk-video-${Date.now()}.mp4`;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (!document.fullscreenElement) onClose();
      } else if (e.key === ' ' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowRight' && videoRef.current) {
        videoRef.current.currentTime = Math.min(duration, videoRef.current.currentTime + 5);
        resetHideTimer();
      } else if (e.key === 'ArrowLeft' && videoRef.current) {
        videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 5);
        resetHideTimer();
      } else if (e.key.toLowerCase() === 'm') {
        toggleMute();
      } else if (e.key.toLowerCase() === 'f') {
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, togglePlay, toggleMute, toggleFullscreen, duration, resetHideTimer]);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, []);

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferedPct = duration > 0 ? Math.min(100, (buffered / duration) * 100) : 0;
  const controlsVisible = showControls || !isPlaying;

  return createPortal(
    <div
      ref={containerRef}
      className="fixed! inset-0! z-9999! bg-black/92! backdrop-blur-md! flex! flex-col! justify-between! select-none! animate-in! fade-in! duration-200!"
      onClick={onClose}
      onMouseMove={resetHideTimer}
    >
      {/* Thanh Header trên cùng */}
      <div
        className={`relative! z-20! flex! items-center! justify-between! px-16! md:px-24! py-14! bg-linear-to-b! from-black/75! to-transparent! transition-opacity! duration-300! ${
          controlsVisible ? 'opacity-100!' : 'opacity-0! pointer-events-none!'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex! items-center! gap-10! min-w-0! mr-16!">
          <div className="w-34! h-34! rounded-lg! bg-white/10! flex! items-center! justify-center! text-white/90! shrink-0!">
            <Film size={18} />
          </div>
          <span className="text-white/90! text-sm! md:text-base! font-medium! truncate!">
            {fileName || 'Video'}
          </span>
        </div>

        <div className="flex! items-center! gap-8! shrink-0!">
          <button
            type="button"
            onClick={handleDownload}
            className="w-38! h-38! rounded-full! bg-white/10! hover:bg-white/20! text-white! flex! items-center! justify-center! transition-colors! cursor-pointer! outline-none!"
            title="Tải xuống"
          >
            <Download size={18} />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-38! h-38! rounded-full! bg-white/10! hover:bg-white/20! text-white! flex! items-center! justify-center! transition-colors! cursor-pointer! outline-none!"
            title="Đóng (Esc)"
          >
            <X size={20} />
          </button>
        </div>
      </div>

      {/* Khu vực Video trung tâm */}
      <div className="relative! flex-1! min-h-0! flex! items-center! justify-center! px-12! md:px-32!">
        <div
          className="relative! flex! items-center! justify-center! max-w-full! max-h-full!"
          onClick={(e) => e.stopPropagation()}
        >
          <video
            ref={videoRef}
            src={src || undefined}
            autoPlay
            preload="metadata"
            playsInline
            className="max-w-[96vw]! sm:max-w-[94vw]! max-h-[calc(100dvh-160px)]! w-auto! h-auto! rounded-lg! object-contain! outline-none! cursor-pointer! bg-black!"
            onClick={togglePlay}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onTimeUpdate={() => {
              const v = videoRef.current;
              if (!v) return;
              setCurrentTime(v.currentTime);
              if (v.buffered.length > 0) {
                setBuffered(v.buffered.end(v.buffered.length - 1));
              }
            }}
            onLoadedMetadata={() => {
              if (videoRef.current) setDuration(videoRef.current.duration);
            }}
            onEnded={() => {
              setIsPlaying(false);
              setShowControls(true);
            }}
          />

          {/* Nút Play tinh tế chính giữa khi tạm dừng */}
          {!isPlaying && (
            <button
              type="button"
              onClick={togglePlay}
              className="absolute! w-58! h-58! rounded-full! bg-black/45! hover:bg-black/65! backdrop-blur-md! text-white! flex! items-center! justify-center! transition-all! hover:scale-105! active:scale-95! cursor-pointer! outline-none!"
              title="Phát"
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" className="ml-3!">
                <path d="M6.5 4.98c0-1.18 1.3-1.9 2.3-1.27l11.22 7.02c.94.59.94 1.95 0 2.54L8.8 20.29c-1 .63-2.3-.09-2.3-1.27V4.98z" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* Thanh điều khiển Cinema ở đáy */}
      <div
        className={`relative! z-20! w-full! max-w-4xl! mx-auto! px-10! sm:px-16! md:px-24! pb-16! sm:pb-20! pt-12! sm:pt-16! transition-opacity! duration-300! ${
          controlsVisible ? 'opacity-100!' : 'opacity-0! pointer-events-none!'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-black/65! backdrop-blur-md! border! border-white/12! rounded-2xl! px-12! sm:px-16! py-10! sm:py-12! flex! flex-col! gap-8! sm:gap-10!">
          {/* Thanh tiến trình Seek bar */}
          <div className="relative! w-full! h-16! flex! items-center! cursor-pointer! group/seek!">
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={0.05}
              value={currentTime}
              onChange={handleSeek}
              className="absolute! inset-0! w-full! h-full! opacity-0! cursor-pointer! z-20!"
              aria-label="Tua video"
            />
            {/* Nền track */}
            <div className="relative! w-full! h-4! group-hover/seek:h-6! bg-white/25! rounded-full! transition-all! overflow-visible!">
              {/* Phần đã tải (buffered) */}
              <div
                className="absolute! top-0! left-0! h-full! bg-white/35! rounded-full! pointer-events-none!"
                style={{ width: `${bufferedPct}%` }}
              />
              {/* Phần đã phát (màu primary Vietalk) */}
              <div
                className="absolute! top-0! left-0! h-full! bg-primary! rounded-full! pointer-events-none!"
                style={{ width: `${progressPct}%` }}
              >
                <div className="absolute! right-0! top-1/2! -translate-y-1/2! translate-x-1/2! w-14! h-14! bg-white! rounded-full! scale-75! group-hover/seek:scale-100! transition-transform!" />
              </div>
            </div>
          </div>

          {/* Hàng nút điều khiển */}
          <div className="flex! items-center! justify-between! gap-8! sm:gap-12!">
            {/* Cụm bên trái: Play/Pause, Âm lượng, Thời lượng */}
            <div className="flex! items-center! gap-6! sm:gap-10! md:gap-14! min-w-0!">
              <button
                type="button"
                onClick={togglePlay}
                className="w-36! h-36! rounded-full! hover:bg-white/15! text-white! flex! items-center! justify-center! transition-colors! cursor-pointer! outline-none!"
                title={isPlaying ? 'Tạm dừng (Space)' : 'Phát (Space)'}
              >
                {isPlaying ? (
                  <Pause size={20} fill="currentColor" />
                ) : (
                  <Play size={20} fill="currentColor" className="ml-2!" />
                )}
              </button>

              {/* Âm lượng + thanh trượt trên desktop */}
              <div className="flex! items-center! gap-8!">
                <button
                  type="button"
                  onClick={toggleMute}
                  className="w-36! h-36! rounded-full! hover:bg-white/15! text-white! flex! items-center! justify-center! transition-colors! cursor-pointer! outline-none!"
                  title={isMuted ? 'Bật tiếng (M)' : 'Tắt tiếng (M)'}
                >
                  {isMuted || volume === 0 ? <VolumeX size={19} /> : <Volume2 size={19} />}
                </button>
                <div className="hidden! sm:flex! items-center! relative! w-72! h-16! cursor-pointer!">
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={isMuted ? 0 : volume}
                    onChange={handleVolumeChange}
                    className="absolute! inset-0! w-full! h-full! opacity-0! cursor-pointer! z-10!"
                    aria-label="Âm lượng"
                  />
                  <div className="w-full! h-4! bg-white/25! rounded-full! overflow-hidden!">
                    <div
                      className="h-full! bg-white! rounded-full!"
                      style={{ width: `${(isMuted ? 0 : volume) * 100}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Thời gian phát */}
              <div className="text-white/90! text-xs! sm:text-sm! font-medium! tabular-nums! whitespace-nowrap!">
                {formatDuration(Math.floor(currentTime))}
                <span className="text-white/45! mx-6!">/</span>
                <span className="text-white/65!">{formatDuration(Math.floor(duration))}</span>
              </div>
            </div>

            {/* Cụm bên phải: Tốc độ phát, PiP, Toàn màn hình */}
            <div className="flex! items-center! gap-6! md:gap-8!">
              <button
                type="button"
                onClick={cyclePlaybackRate}
                className="h-32! px-10! rounded-lg! hover:bg-white/15! text-white/90! text-xs! font-medium! tabular-nums! transition-colors! cursor-pointer! outline-none!"
                title="Tốc độ phát"
              >
                {playbackRate}x
              </button>

              {typeof document !== 'undefined' && document.pictureInPictureEnabled && (
                <button
                  type="button"
                  onClick={togglePiP}
                  className="hidden! sm:flex! w-36! h-36! rounded-full! hover:bg-white/15! text-white/90! hover:text-white! items-center! justify-center! transition-colors! cursor-pointer! outline-none!"
                  title="Hình trong hình"
                >
                  <PictureInPicture2 size={18} />
                </button>
              )}

              <button
                type="button"
                onClick={toggleFullscreen}
                className="w-36! h-36! rounded-full! hover:bg-white/15! text-white/90! hover:text-white! flex! items-center! justify-center! transition-colors! cursor-pointer! outline-none!"
                title={isFullscreen ? 'Thoát toàn màn hình (F)' : 'Toàn màn hình (F)'}
              >
                {isFullscreen ? <Minimize size={18} /> : <Maximize size={18} />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};

const VideoMessage = ({ message, isMe }: MediaMessageProps) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const blobUrlRef = useRef<string | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [metaDuration, setMetaDuration] = useState<number>(0);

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
  const displayDuration = message.duration || metaDuration;

  const posterUrl = useMemo(() => {
    if (message.fileBlob) return undefined;
    return getVideoPosterUrl(message.fileUrl);
  }, [message.fileBlob, message.fileUrl]);

  const previewSrc = useMemo(() => getVideoPreviewSrc(src), [src]);

  return (
    <>
      <div
        className={`relative overflow-hidden max-w-full sm:max-w-280 min-w-150 min-h-150 bg-black cursor-pointer group ${isMe ? 'ml-auto' : 'mr-auto'}`}
        onClick={() => !isCompressing && !isUploading && setLightboxOpen(true)}
      >
        {src ? (
          <>
            {!isLoaded && <div className="absolute inset-0 bg-gray-200 animate-pulse z-0" />}

            {posterUrl && (
              <img
                src={posterUrl}
                className="hidden"
                onLoad={() => setIsLoaded(true)}
                onError={() => setIsLoaded(true)}
                alt="poster-preload"
              />
            )}

            <video
              ref={videoRef}
              src={previewSrc}
              poster={posterUrl}
              onLoadedData={() => setIsLoaded(true)}
              onLoadedMetadata={() => {
                if (videoRef.current?.duration && isFinite(videoRef.current.duration)) {
                  setMetaDuration(Math.round(videoRef.current.duration));
                }
                if (!posterUrl) {
                  setIsLoaded(true);
                }
              }}
              onError={() => setIsLoaded(true)}
              preload="metadata"
              muted
              className={`block w-full h-auto max-h-320 object-cover outline-none relative z-10 transition-all duration-300 group-hover:scale-[1.02] ${isLoaded ? 'opacity-100' : 'opacity-0'}`}
              playsInline
            />

            {/* Gradient nhẹ giữ thumbnail sắc nét + Nút Play gọn tinh tế kiểu iOS/Zalo */}
            <div
              className={`absolute inset-0 flex items-center justify-center bg-linear-to-t from-black/40 via-transparent to-black/15 group-hover:bg-black/20 transition-all duration-200 z-20 ${isLoaded ? 'opacity-100' : 'opacity-0'}`}
            >
              <div className="w-44 h-44 rounded-full bg-black/45 group-hover:bg-black/60 backdrop-blur-md text-white/95 flex items-center justify-center transition-all duration-200 group-hover:scale-105">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" className="ml-2">
                  <path d="M6.5 4.98c0-1.18 1.3-1.9 2.3-1.27l11.22 7.02c.94.59.94 1.95 0 2.54L8.8 20.29c-1 .63-2.3-.09-2.3-1.27V4.98z" />
                </svg>
              </div>
            </div>

            {/* Badge thời lượng video (góc dưới trái để không đè timestamp ở góc dưới phải) */}
            {displayDuration > 0 && isLoaded && (
              <div className="absolute bottom-4 left-4 px-6 py-2 bg-black/45 border border-black/10 text-white text-[11px] font-medium tabular-nums rounded-md z-20 pointer-events-none backdrop-blur-sm">
                {formatDuration(displayDuration)}
              </div>
            )}
          </>
        ) : (
          <div className="w-220 h-160 bg-gray-200 rounded-xl animate-pulse" />
        )}

        {/* Compressing overlay */}
        {isCompressing && (
          <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center z-30 pointer-events-none">
            <div className="w-26 h-26 border-2 border-white border-t-transparent rounded-full animate-spin mb-8" />
            <span className="text-white text-xs">Đang tối ưu...</span>
          </div>
        )}

        {/* Upload progress */}
        {isUploading && (
          <div className="absolute bottom-0 left-0 right-0 bg-black/65 px-12 py-8 z-30 pointer-events-none">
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

const VOICE_SPEEDS = [1, 1.5, 2];

const VoiceMessage = ({ message, isMe }: MediaMessageProps) => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const blobUrlRef = useRef<string | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [detectedDuration, setDetectedDuration] = useState(0);
  const [speed, setSpeed] = useState(1);

  const totalDuration = message.duration && message.duration > 0 ? message.duration : detectedDuration;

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

  // Tự động tạm dừng nếu người dùng mở một tin nhắn thoại khác
  useEffect(() => {
    const handleOtherPlay = (e: Event) => {
      const customEvent = e as CustomEvent<string>;
      if (customEvent.detail !== message._id && audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
        setPlaying(false);
      }
    };
    window.addEventListener('vietalk:voice-play', handleOtherPlay);
    return () => window.removeEventListener('vietalk:voice-play', handleOtherPlay);
  }, [message._id]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      window.dispatchEvent(new CustomEvent('vietalk:voice-play', { detail: message._id }));
      audio.playbackRate = speed;
      audio.play().catch(() => {});
      setPlaying(true);
    }
  }, [playing, message._id, speed]);

  const cycleSpeed = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      const next = VOICE_SPEEDS[(VOICE_SPEEDS.indexOf(speed) + 1) % VOICE_SPEEDS.length];
      setSpeed(next);
      if (audioRef.current) {
        audioRef.current.playbackRate = next;
      }
    },
    [speed],
  );

  // Tua trực tiếp bằng cách nhấn lên thanh sóng âm
  const handleWaveSeek = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const audio = audioRef.current;
      if (!audio || !totalDuration) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const nextTime = ratio * totalDuration;
      audio.currentTime = nextTime;
      setCurrentTime(nextTime);
    },
    [totalDuration],
  );

  const progress = totalDuration > 0 ? Math.min(100, (currentTime / totalDuration) * 100) : 0;
  const isCompressing = message.status === 'compressing';
  const isUploading = message.status === 'uploading';

  // Tạo pattern sóng âm tự nhiên ổn định theo từng tin nhắn (_id)
  const BARS = 24;
  const waveHeights = useMemo(() => {
    let seed = 0;
    const idStr = message._id || 'voice';
    for (let i = 0; i < idStr.length; i++) {
      seed = (seed * 31 + idStr.charCodeAt(i)) % 997;
    }
    return Array.from({ length: BARS }, (_, i) => {
      const wave =
        Math.sin((i + seed * 0.1) * 0.55) * 0.3 +
        Math.sin((i * 1.7 + seed) * 0.85) * 0.25 +
        0.52;
      // Bo nhẹ 2 đầu sóng cho tự nhiên giống Zalo/Telegram
      const edgeFade = Math.sin((i / (BARS - 1)) * Math.PI);
      const val = wave * (0.45 + 0.55 * edgeFade);
      return Math.max(0.22, Math.min(1, val));
    });
  }, [message._id]);

  return (
    <div
      className={`flex items-center gap-10 sm:gap-12 w-full min-w-170 sm:min-w-230 max-w-260 py-2 px-2 select-none ${isMe ? 'ml-auto' : 'mr-auto'}`}
    >
      {src && (
        <audio
          ref={audioRef}
          src={src}
          preload="metadata"
          onLoadedMetadata={() => {
            const d = audioRef.current?.duration;
            if (d && isFinite(d) && d > 0) setDetectedDuration(Math.round(d));
          }}
          onDurationChange={() => {
            const d = audioRef.current?.duration;
            if (d && isFinite(d) && d > 0) setDetectedDuration(Math.round(d));
          }}
          onTimeUpdate={() => {
            const t = audioRef.current?.currentTime ?? 0;
            setCurrentTime(t);
            if (!totalDuration && t > detectedDuration) {
              setDetectedDuration(Math.ceil(t));
            }
          }}
          onEnded={() => {
            setPlaying(false);
            setCurrentTime(0);
          }}
        />
      )}

      {/* Nút Play / Pause tương phản rõ trên cả nền primary đặc lẫn nền trắng */}
      <button
        type="button"
        onClick={togglePlay}
        disabled={!src || isCompressing || isUploading}
        className={`shrink-0 w-34 h-34 sm:w-38 sm:h-38 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
          isMe
            ? 'bg-white text-primary hover:bg-white/90'
            : 'bg-primary text-white hover:bg-primary/90'
        }`}
        title={playing ? 'Tạm dừng' : 'Phát tin nhắn thoại'}
      >
        {isCompressing || isUploading ? (
          <div className="w-16 h-16 border-2 border-current border-t-transparent rounded-full animate-spin" />
        ) : playing ? (
          <Pause size={15} fill="currentColor" />
        ) : (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" className="ml-2">
            <path d="M6.5 4.98c0-1.18 1.3-1.9 2.3-1.27l11.22 7.02c.94.59.94 1.95 0 2.54L8.8 20.29c-1 .63-2.3-.09-2.3-1.27V4.98z" />
          </svg>
        )}
      </button>

      {/* Cột sóng âm tương tác + Thời lượng & Tốc độ */}
      <div className="flex-1 min-w-0 flex flex-col gap-6">
        {/* Dải sóng âm bấm để tua */}
        <div
          onClick={handleWaveSeek}
          className="flex items-center gap-2 sm:gap-3 h-24 sm:h-26 cursor-pointer"
          title="Nhấn để tua"
        >
          {waveHeights.map((h, i) => {
            const isActive = (i / BARS) * 100 <= progress && (playing || currentTime > 0);
            return (
              <div
                key={i}
                className={`flex-1 rounded-full transition-colors duration-100 ${
                  isActive
                    ? isMe
                      ? 'bg-white'
                      : 'bg-primary'
                    : isMe
                      ? 'bg-white/35'
                      : 'bg-gray-300'
                }`}
                style={{ height: `${Math.max(4, Math.round(h * 24))}px` }}
              />
            );
          })}
        </div>

        {/* Tiến trình upload */}
        {isUploading && (
          <div
            className={`w-full h-4 rounded-full overflow-hidden ${
              isMe ? 'bg-white/25' : 'bg-primary/15'
            }`}
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isMe ? 'bg-white' : 'bg-primary'
              }`}
              style={{ width: `${message.uploadProgress ?? 0}%` }}
            />
          </div>
        )}

        {/* Thời lượng & nút tốc độ phát */}
        <div className="flex items-center justify-between gap-8">
          <span
            className={`text-[11px] font-normal tabular-nums leading-none ${
              isMe ? 'text-white/90' : 'text-[#4B5563]'
            }`}
          >
            {isCompressing
              ? 'Đang xử lý...'
              : isUploading
                ? 'Đang gửi...'
                : playing || currentTime > 0
                  ? `${formatDuration(Math.floor(currentTime))} / ${formatDuration(totalDuration)}`
                  : formatDuration(totalDuration)}
          </span>

          {!isCompressing && !isUploading && (
            <button
              type="button"
              onClick={cycleSpeed}
              className={`px-7 py-2 rounded-full text-[10px] font-medium tabular-nums leading-none transition-colors cursor-pointer ${
                isMe
                  ? 'bg-white/18 hover:bg-white/28 text-white border border-white/25'
                  : 'bg-gray-100 hover:bg-gray-200 text-[#374151]'
              }`}
              title="Đổi tốc độ phát"
            >
              {speed}x
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

const FileMessage = ({ message, isMe }: MediaMessageProps) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!message.fileUrl && message.fileBlob) {
      const url = URL.createObjectURL(message.fileBlob);
      setBlobUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    setBlobUrl(null);
  }, [message.fileUrl, message.fileBlob]);

  const downloadUrl = message.fileUrl || blobUrl || undefined;
  const isUploading = message.status === 'uploading' || message.status === 'compressing';
  const sizeText = formatFileSize(message.fileSize);

  return (
    <div
      className={`flex flex-col gap-6 w-full min-w-220 sm:w-290 max-w-full select-none ${isMe ? 'ml-auto' : 'mr-auto'}`}
    >
      <div className="flex items-center gap-12">
        {/* Icon tài liệu góc gập đậm màu chuẩn Zalo */}
        <FileTypeIcon fileName={message.fileName} size={44} />

        {/* Tên file phía trên, dung lượng + nút tải nhỏ gọn căn đáy bên dưới kiểu Zalo */}
        <div className="flex-1 min-w-0 flex flex-col justify-between self-stretch py-1">
          <div
            className={`text-[13.5px] sm:text-[14px] font-[470] truncate leading-snug ${
              isMe ? 'text-white' : 'text-[#18202A]'
            }`}
            title={message.fileName}
          >
            {message.fileName || 'Tập tin đính kèm'}
          </div>

          <div className="flex items-end justify-between gap-12 mt-4">
            <span
              className={`text-[12px] font-normal tabular-nums leading-none pb-2 ${
                isMe ? 'text-white/90' : 'text-[#4B5563]'
              }`}
            >
              {isUploading
                ? `Đang tải lên ${message.uploadProgress ?? 0}%`
                : sizeText || 'Tập tin'}
            </span>

            {downloadUrl && !isUploading && (
              <Tooltip title="Tải về máy" mouseEnterDelay={0.35}>
                <a
                  href={downloadUrl}
                  download={message.fileName || true}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className={`w-26 h-26 sm:w-24 sm:h-24 rounded-sm flex items-center justify-center shrink-0 transition-colors border! ${
                    isMe
                      ? 'bg-white/15! hover:bg-white/25! text-white! border-white/25!'
                      : 'bg-white! hover:bg-[#F3F4F6]! text-[#4B5563]! hover:text-[#18202A]! border-[#D1D5DB]!'
                  }`}
                >
                  <Download size={14} strokeWidth={1.65} />
                </a>
              </Tooltip>
            )}
          </div>
        </div>
      </div>

      {isUploading && (
        <div
          className={`w-full h-4 rounded-full overflow-hidden ${
            isMe ? 'bg-white/25' : 'bg-gray-200'
          }`}
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              isMe ? 'bg-white' : 'bg-primary'
            }`}
            style={{ width: `${message.uploadProgress ?? 0}%` }}
          />
        </div>
      )}
    </div>
  );
};

const StickerMessage = ({ message, isMe }: MediaMessageProps) => {
  const [loaded, setLoaded] = useState(false);
  const src = message.fileUrl || message.imageUrl || '';

  return (
    <div
      className={`relative w-124 h-124 sm:w-144 sm:h-144 flex items-center justify-center select-none ${isMe ? 'ml-auto' : 'mr-auto'}`}
    >
      {!loaded && (
        <div className="w-100 h-100 rounded-2xl bg-gray-200/70 animate-pulse" />
      )}
      {src && (
        <img
          src={src}
          alt="Sticker"
          loading="lazy"
          onLoad={() => setLoaded(true)}
          className={`w-full h-full object-contain transition-opacity duration-200 ${loaded ? 'opacity-100' : 'opacity-0 absolute'}`}
        />
      )}
    </div>
  );
};

/**
 * MediaMessage – tự phân loại và render đúng UI theo message.type
 * Fallback an toàn: nếu type rỗng/undefined → text
 */
const MediaMessage = ({ message, isMe }: MediaMessageProps) => {
  const type = message.type || 'text';

  if (type === 'image') return <ImageMessage message={message} isMe={isMe} />;
  if (type === 'video') return <VideoMessage message={message} isMe={isMe} />;
  if (type === 'voice') return <VoiceMessage message={message} isMe={isMe} />;
  if (type === 'file') return <FileMessage message={message} isMe={isMe} />;
  if (type === 'sticker') return <StickerMessage message={message} isMe={isMe} />;

  // text (default)
  return null;
};

export default memo(MediaMessage);
