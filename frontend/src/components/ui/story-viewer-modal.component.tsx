import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Avatar from 'react-avatar';
import { Dropdown } from 'antd';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Globe,
  Lock,
  Pause,
  Play,
  Plus,
  SendHorizontal,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import TimeHelper from '@/helpers/time.helper';
import StoryService from '@/services/story.service';
import useAuthenticationStore from '@/stores/authentication.store';
import useChatStore from '@/stores/chat.store';
import useMessageStore from '@/stores/message.store';
import useStoryStore from '@/stores/story.store';
import ConfirmModal from './confirm-modal.component';
import {
  STORY_PRIVACY_OPTIONS,
  STORY_REACTIONS,
  getStoryBackgroundColor,
  type StoryGroup,
  type StoryPrivacy,
  type StoryViewerItem,
} from '@/interfaces/story.interface';

interface StoryViewerModalProps {
  open: boolean;
  groups: StoryGroup[];
  initialGroupIndex: number;
  onClose: () => void;
  onOpenCreate: () => void;
}

const DEFAULT_STORY_DURATION_MS = 6000;

const renderPrivacyBadge = (privacy: StoryPrivacy) => {
  if (privacy === 'public') {
    return (
      <>
        <Globe size={12.5} strokeWidth={1.7} />
        <span>Công khai</span>
      </>
    );
  }
  if (privacy === 'only_me') {
    return (
      <>
        <Lock size={12.5} strokeWidth={1.7} />
        <span>Chỉ mình tôi</span>
      </>
    );
  }
  return (
    <>
      <Users size={12.5} strokeWidth={1.7} />
      <span>Bạn bè</span>
    </>
  );
};

interface FloatingEmojiParticle {
  id: number;
  emoji: string;
  leftPx: number;
  sizePx: number;
  driftX: number;
  rotDeg: number;
  durationMs: number;
  delayMs: number;
}

const VIEWER_SKELETON_ROWS = [
  { nameW: 'w-124', timeW: 'w-68', hasEmoji: true },
  { nameW: 'w-96', timeW: 'w-56', hasEmoji: false },
  { nameW: 'w-138', timeW: 'w-72', hasEmoji: true },
  { nameW: 'w-110', timeW: 'w-60', hasEmoji: false },
  { nameW: 'w-88', timeW: 'w-52', hasEmoji: false },
];

const StoryViewerModal: React.FC<StoryViewerModalProps> = ({
  open,
  groups,
  initialGroupIndex,
  onClose,
  onOpenCreate,
}) => {
  const user = useAuthenticationStore((s) => s.user);
  const markStoryViewed = useStoryStore((s) => s.markStoryViewed);
  const reactToStory = useStoryStore((s) => s.reactToStory);
  const updateStoryPrivacy = useStoryStore((s) => s.updateStoryPrivacy);
  const deleteStory = useStoryStore((s) => s.deleteStory);

  const [groupIndex, setGroupIndex] = useState(initialGroupIndex);
  const [storyIndex, setStoryIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [isReplyFocused, setIsReplyFocused] = useState(false);
  const [viewersOpen, setViewersOpen] = useState(false);
  const [viewersLoading, setViewersLoading] = useState(false);
  const [viewers, setViewers] = useState<StoryViewerItem[]>([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [floatingParticles, setFloatingParticles] = useState<FloatingEmojiParticle[]>([]);
  const [poppingEmoji, setPoppingEmoji] = useState<{ emoji: string; tick: number } | null>(null);

  const storyCardRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const heldLongRef = useRef(false);
  const progressRef = useRef(0);
  const particleIdRef = useRef(0);

  // Khởi tạo vị trí khi mở modal (bắt đầu từ tin chưa xem đầu tiên của tác giả đó)
  useEffect(() => {
    if (!open) return;
    const safeGroupIdx = Math.max(0, Math.min(initialGroupIndex, groups.length - 1));
    const targetGroup = groups[safeGroupIdx];
    const firstUnviewedIdx = targetGroup
      ? targetGroup.stories.findIndex((s) => !s.isViewedByMe)
      : 0;
    setGroupIndex(safeGroupIdx);
    setStoryIndex(firstUnviewedIdx >= 0 ? firstUnviewedIdx : 0);
    setProgress(0);
    progressRef.current = 0;
    setIsPaused(false);
    setViewersOpen(false);
    setReplyText('');
    setFloatingParticles([]);
    setPoppingEmoji(null);
  }, [open, initialGroupIndex]); // eslint-disable-line react-hooks/exhaustive-deps

  // Đóng nếu danh sách nhóm rỗng sau khi xóa tin cuối cùng
  useEffect(() => {
    if (open && groups.length === 0) {
      onClose();
    }
  }, [open, groups.length, onClose]);

  const safeGroupIndex = Math.min(groupIndex, Math.max(0, groups.length - 1));
  const currentGroup = groups[safeGroupIndex];
  const safeStoryIndex = currentGroup
    ? Math.min(storyIndex, Math.max(0, currentGroup.stories.length - 1))
    : 0;
  const activeStoryId = currentGroup?.stories[safeStoryIndex]?._id;

  // Dọn hiệu ứng cảm xúc đang bay khi chuyển sang tin khác
  useEffect(() => {
    setFloatingParticles([]);
    setPoppingEmoji(null);
  }, [activeStoryId]);
  const currentStory = currentGroup?.stories[safeStoryIndex];
  const isMine = Boolean(currentGroup && String(currentGroup.author._id) === String(user?._id));

  const effectivePaused = isPaused || isReplyFocused || viewersOpen || confirmOpen;

  const goNext = useCallback(() => {
    if (!currentGroup) {
      onClose();
      return;
    }
    if (safeStoryIndex < currentGroup.stories.length - 1) {
      setStoryIndex(safeStoryIndex + 1);
      setProgress(0);
      progressRef.current = 0;
      setViewersOpen(false);
    } else if (safeGroupIndex < groups.length - 1) {
      const nextGroup = groups[safeGroupIndex + 1];
      const nextFirstUnviewed = nextGroup.stories.findIndex((s) => !s.isViewedByMe);
      setGroupIndex(safeGroupIndex + 1);
      setStoryIndex(nextFirstUnviewed >= 0 ? nextFirstUnviewed : 0);
      setProgress(0);
      progressRef.current = 0;
      setViewersOpen(false);
    } else {
      onClose();
    }
  }, [currentGroup, safeStoryIndex, safeGroupIndex, groups, onClose]);

  const goPrev = useCallback(() => {
    if (safeStoryIndex > 0) {
      setStoryIndex(safeStoryIndex - 1);
      setProgress(0);
      progressRef.current = 0;
      setViewersOpen(false);
    } else if (safeGroupIndex > 0) {
      const prevGroup = groups[safeGroupIndex - 1];
      setGroupIndex(safeGroupIndex - 1);
      setStoryIndex(Math.max(0, prevGroup.stories.length - 1));
      setProgress(0);
      progressRef.current = 0;
      setViewersOpen(false);
    } else {
      setProgress(0);
      progressRef.current = 0;
      if (videoRef.current) videoRef.current.currentTime = 0;
    }
  }, [safeStoryIndex, safeGroupIndex, groups]);

  // Ghi nhận lượt xem khi chuyển sang tin của người khác
  useEffect(() => {
    if (!open || !currentStory || isMine) return;
    void markStoryViewed(currentStory._id);
  }, [open, currentStory?._id, isMine, markStoryViewed]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reset thanh tiến trình khi đổi tin
  useEffect(() => {
    setProgress(0);
    progressRef.current = 0;
  }, [currentStory?._id]);

  // Chạy thanh tiến trình tự động cho tin Ảnh & Chữ nền màu
  useEffect(() => {
    if (!open || !currentStory || currentStory.type === 'video' || effectivePaused) return;

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = now - lastTs;
      lastTs = now;
      const next = progressRef.current + (dt / DEFAULT_STORY_DURATION_MS) * 100;
      if (next >= 100) {
        progressRef.current = 100;
        setProgress(100);
        goNext();
        return;
      }
      progressRef.current = next;
      setProgress(next);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [open, currentStory, effectivePaused, goNext]);

  // Đồng bộ play / pause cho video
  useEffect(() => {
    const video = videoRef.current;
    if (!open || !video || currentStory?.type !== 'video') return;
    if (effectivePaused) {
      video.pause();
    } else {
      video.play().catch(() => {});
    }
  }, [open, effectivePaused, currentStory?._id, currentStory?.type]);

  // Phím tắt trên PC
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isReplyFocused || confirmOpen) return;
      if (e.key === 'Escape') {
        if (viewersOpen) setViewersOpen(false);
        else onClose();
      } else if (e.key === 'ArrowRight') {
        goNext();
      } else if (e.key === 'ArrowLeft') {
        goPrev();
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPaused((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isReplyFocused, confirmOpen, viewersOpen, goNext, goPrev, onClose]);

  const handleOpenViewers = async () => {
    if (!currentStory) return;
    setViewersOpen(true);
    setViewersLoading(true);
    try {
      const list = await StoryService.getViewers(currentStory._id);
      setViewers(list);
    } catch {
      setViewers([]);
    } finally {
      setViewersLoading(false);
    }
  };

  const spawnReactionBurst = useCallback((emoji: string, triggerEl?: HTMLElement | null) => {
    const cardRect = storyCardRef.current?.getBoundingClientRect();
    let originX = cardRect ? cardRect.width / 2 : 195;

    if (cardRect && triggerEl) {
      const btnRect = triggerEl.getBoundingClientRect();
      originX = btnRect.left - cardRect.left + btnRect.width / 2;
    }

    const burstCount = 7;
    const nextParticles: FloatingEmojiParticle[] = Array.from({ length: burstCount }, (_, i) => {
      const id = ++particleIdRef.current;
      const spread = (i - (burstCount - 1) / 2) * 14 + (Math.random() - 0.5) * 16;
      return {
        id,
        emoji,
        leftPx: Math.max(24, Math.min((cardRect?.width || 390) - 24, originX + (Math.random() - 0.5) * 18)),
        sizePx: 22 + Math.round(Math.random() * 12),
        driftX: Math.round(spread),
        rotDeg: Math.round((Math.random() - 0.5) * 34),
        durationMs: 920 + Math.round(Math.random() * 320),
        delayMs: i * 55,
      };
    });

    setFloatingParticles((prev) => [...prev.slice(-24), ...nextParticles]);
  }, []);

  const handleReactClick = (
    emoji: string,
    event: React.MouseEvent<HTMLButtonElement>,
  ) => {
    if (!currentStory) return;
    const isUnreacting = currentStory.myReaction === emoji;
    setPoppingEmoji({ emoji, tick: Date.now() });
    if (!isUnreacting) {
      spawnReactionBurst(emoji, event.currentTarget);
    }
    void reactToStory(currentStory._id, emoji);
  };

  const handleConfirmDelete = () => {
    if (!currentStory) return;
    setConfirmOpen(true);
  };

  const handleSendReply = async () => {
    if (!currentGroup || !currentStory || !replyText.trim() || sendingReply) return;
    const text = replyText.trim();
    const authorId = currentGroup.author._id;
    setSendingReply(true);

    try {
      const prevSelected = useChatStore.getState().selectedConversation;
      await useChatStore.getState().openOrCreateDirectConversation(authorId);
      const targetConv = useChatStore.getState().selectedConversation;
      if (targetConv?._id) {
        const snippet =
          currentStory.type === 'text' && currentStory.caption
            ? ` "${currentStory.caption.slice(0, 40)}${currentStory.caption.length > 40 ? '…' : ''}"`
            : '';
        await useChatStore
          .getState()
          .handleSendDirectMessage(authorId, `Phản hồi tin nhanh${snippet}: ${text}`, targetConv._id);
        useMessageStore.getState().success('Đã gửi phản hồi tới cuộc trò chuyện');
        setReplyText('');
      }
      // Giữ nguyên trạng thái hội thoại trước đó nếu đang xem từ Bảng tin
      if (!prevSelected) {
        await useChatStore.getState().setSelectedConversation(null);
      }
    } catch {
      useMessageStore.getState().error('Không thể gửi phản hồi lúc này.');
    } finally {
      setSendingReply(false);
    }
  };

  const privacyMenuItems = useMemo(
    () =>
      STORY_PRIVACY_OPTIONS.map((opt) => ({
        key: opt.value,
        label: (
          <div className="flex items-center gap-8 py-2">
            {opt.value === 'public' ? (
              <Globe
                size={16}
                strokeWidth={1.9}
                className={currentStory?.privacy === opt.value ? 'text-primary' : 'text-[#374151]'}
              />
            ) : opt.value === 'only_me' ? (
              <Lock
                size={16}
                strokeWidth={1.9}
                className={currentStory?.privacy === opt.value ? 'text-primary' : 'text-[#374151]'}
              />
            ) : (
              <Users
                size={16}
                strokeWidth={1.9}
                className={currentStory?.privacy === opt.value ? 'text-primary' : 'text-[#374151]'}
              />
            )}
            <span className={currentStory?.privacy === opt.value ? 'font-medium text-primary' : ''}>
              {opt.label}
            </span>
          </div>
        ),
        onClick: () => {
          if (currentStory && currentStory.privacy !== opt.value) {
            void updateStoryPrivacy(currentStory._id, opt.value);
          }
        },
      })),
    [currentStory, updateStoryPrivacy],
  );

  if (!open || !currentGroup || !currentStory) return null;

  const canGoPrev = safeStoryIndex > 0 || safeGroupIndex > 0;
  const canGoNext =
    safeStoryIndex < currentGroup.stories.length - 1 || safeGroupIndex < groups.length - 1;

  const startHoldPause = () => {
    heldLongRef.current = false;
    holdTimerRef.current = window.setTimeout(() => {
      heldLongRef.current = true;
      setIsPaused(true);
    }, 200);
  };

  const endHoldPause = (side: 'left' | 'right') => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (heldLongRef.current) {
      heldLongRef.current = false;
      setIsPaused(false);
      return;
    }
    if (side === 'left') goPrev();
    else goNext();
  };

  return (
    <div
      className="fixed inset-0 z-9998 bg-[#0C1016]/96 flex items-center justify-center select-none animate-in fade-in duration-150"
      onClick={onClose}
    >
      {/* Nút đóng góc phải trên trên PC */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Đóng"
        className="hidden md:flex fixed top-18 right-20 z-30 w-38 h-38 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center cursor-pointer transition-colors"
      >
        <X size={20} strokeWidth={1.7} />
      </button>

      {/* Nút chuyển tin trước trên PC */}
      {canGoPrev && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            goPrev();
          }}
          aria-label="Tin trước"
          className="hidden md:flex mr-18 w-42 h-42 rounded-full bg-white/12 hover:bg-white/22 text-white items-center justify-center cursor-pointer transition-colors shrink-0"
        >
          <ChevronLeft size={22} strokeWidth={1.7} />
        </button>
      )}

      {/* Khung xem Story 9:16 */}
      <div
        ref={storyCardRef}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full h-svh md:w-390 md:h-[min(88svh,700px)] md:rounded-2xl overflow-hidden bg-[#12171F] md:border md:border-white/12 flex flex-col"
      >
        {/* Lớp hiệu ứng cảm xúc bay lên */}
        {floatingParticles.length > 0 && (
          <div className="pointer-events-none absolute inset-0 z-25 overflow-hidden">
            {floatingParticles.map((p) => (
              <span
                key={p.id}
                onAnimationEnd={() =>
                  setFloatingParticles((prev) => prev.filter((item) => item.id !== p.id))
                }
                className="story-emoji-float absolute bottom-84 leading-none select-none"
                style={
                  {
                    left: `${p.leftPx}px`,
                    fontSize: `${p.sizePx}px`,
                    animationDuration: `${p.durationMs}ms`,
                    animationDelay: `${p.delayMs}ms`,
                    '--drift-x': `${p.driftX}px`,
                    '--rot': `${p.rotDeg}deg`,
                  } as React.CSSProperties
                }
              >
                {p.emoji}
              </span>
            ))}
          </div>
        )}
        {/* Thanh tiến trình & Header nổi trên cùng */}
        <div className="absolute inset-x-0 top-0 z-20 px-12 pt-10 pb-18 bg-linear-to-b from-black/65 via-black/25 to-transparent">
          {/* Các đoạn tiến trình */}
          <div className="flex items-center gap-4 mb-10">
            {currentGroup.stories.map((s, idx) => {
              const widthPct =
                idx < safeStoryIndex ? 100 : idx === safeStoryIndex ? progress : 0;
              return (
                <div
                  key={s._id}
                  className="flex-1 h-2.5 rounded-full bg-white/30 overflow-hidden"
                >
                  <div
                    className="h-full bg-white rounded-full"
                    style={{ width: `${Math.min(100, Math.max(0, widthPct))}%` }}
                  />
                </div>
              );
            })}
          </div>

          {/* Thông tin người đăng & nút điều khiển */}
          <div className="flex items-center justify-between gap-8">
            <div className="flex items-center gap-9 min-w-0 flex-1">
              <div className="shrink-0 rounded-full overflow-hidden border border-white/40 w-34 h-34">
                <Avatar
                  name={currentGroup.author.displayName}
                  src={currentGroup.author.avatarUrl}
                  size="34"
                  round={true}
                  maxInitials={2}
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-6">
                  <span className="text-[14px] font-[520] text-white truncate leading-snug">
                    {isMine ? 'Tin của bạn' : currentGroup.author.displayName}
                  </span>
                  <span className="text-[12px] font-normal text-white/80 shrink-0 leading-snug">
                    {TimeHelper.timeAgo(currentStory.createdAt)}
                  </span>
                </div>

                {isMine ? (
                  <Dropdown
                    menu={{ items: privacyMenuItems }}
                    trigger={['click']}
                    placement="bottomLeft"
                  >
                    <button
                      type="button"
                      className="inline-flex items-center gap-4 text-[11.5px] text-white/85 hover:text-white cursor-pointer mt-1"
                      title="Đổi quyền riêng tư"
                    >
                      {renderPrivacyBadge(currentStory.privacy)}
                    </button>
                  </Dropdown>
                ) : (
                  <div className="inline-flex items-center gap-4 text-[11.5px] text-white/80 mt-1">
                    {renderPrivacyBadge(currentStory.privacy)}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsPaused((prev) => !prev)}
                className="w-32 h-32 rounded-full hover:bg-white/15 text-white flex items-center justify-center cursor-pointer transition-colors"
                title={isPaused ? 'Tiếp tục' : 'Tạm dừng'}
              >
                {isPaused ? (
                  <Play size={16} strokeWidth={1.8} />
                ) : (
                  <Pause size={16} strokeWidth={1.8} />
                )}
              </button>

              {currentStory.type === 'video' && (
                <button
                  type="button"
                  onClick={() => setIsMuted((prev) => !prev)}
                  className="w-32 h-32 rounded-full hover:bg-white/15 text-white flex items-center justify-center cursor-pointer transition-colors"
                  title={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
                >
                  {isMuted ? (
                    <VolumeX size={16.5} strokeWidth={1.8} />
                  ) : (
                    <Volume2 size={16.5} strokeWidth={1.8} />
                  )}
                </button>
              )}

              {isMine && (
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="w-32 h-32 rounded-full hover:bg-white/15 text-white/90 hover:text-red-300 flex items-center justify-center cursor-pointer transition-colors"
                  title="Xóa tin"
                >
                  <Trash2 size={16} strokeWidth={1.7} />
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="flex md:hidden w-32 h-32 rounded-full hover:bg-white/15 text-white items-center justify-center cursor-pointer transition-colors"
                aria-label="Đóng"
              >
                <X size={19} strokeWidth={1.8} />
              </button>
            </div>
          </div>
        </div>

        {/* Nội dung chính của Tin nhanh */}
        <div className="relative flex-1 w-full flex items-center justify-center overflow-hidden">
          {currentStory.type === 'image' && currentStory.mediaUrl ? (
            <img
              src={currentStory.mediaUrl}
              alt={currentStory.caption || 'Tin nhanh'}
              className="w-full h-full object-contain"
            />
          ) : currentStory.type === 'video' && currentStory.mediaUrl ? (
            <video
              key={currentStory._id}
              ref={videoRef}
              src={currentStory.mediaUrl}
              autoPlay
              playsInline
              muted={isMuted}
              onTimeUpdate={(e) => {
                const v = e.currentTarget;
                if (v.duration && isFinite(v.duration)) {
                  const pct = (v.currentTime / v.duration) * 100;
                  progressRef.current = pct;
                  setProgress(pct);
                }
              }}
              onEnded={goNext}
              className="w-full h-full object-contain"
            />
          ) : (
            <div
              className="w-full h-full flex items-center justify-center px-28 py-80 text-center"
              style={{ backgroundColor: getStoryBackgroundColor(currentStory.backgroundStyle) }}
            >
              <p className="text-white text-[22px] font-medium leading-relaxed whitespace-pre-wrap wrap-break-words m-0">
                {currentStory.caption}
              </p>
            </div>
          )}

          {/* Hai vùng chạm trái / phải để chuyển tin và giữ để tạm dừng */}
          <div
            className="absolute inset-y-64 left-0 w-[34%] z-10 cursor-pointer"
            onPointerDown={startHoldPause}
            onPointerUp={() => endHoldPause('left')}
            onPointerCancel={() => {
              if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
              if (heldLongRef.current) {
                heldLongRef.current = false;
                setIsPaused(false);
              }
            }}
          />
          <div
            className="absolute inset-y-64 right-0 w-[66%] z-10 cursor-pointer"
            onPointerDown={startHoldPause}
            onPointerUp={() => endHoldPause('right')}
            onPointerCancel={() => {
              if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
              if (heldLongRef.current) {
                heldLongRef.current = false;
                setIsPaused(false);
              }
            }}
          />
        </div>

        {/* Chú thích (nếu là Ảnh/Video có caption) + Thanh tương tác dưới cùng */}
        <div className="relative z-20 px-12 pb-14 pt-16 bg-linear-to-t from-black/80 via-black/45 to-transparent">
          {currentStory.type !== 'text' && currentStory.caption && (
            <div className="mb-12 px-4 text-center">
              <p className="m-0 text-white text-[13.5px] font-normal leading-relaxed whitespace-pre-wrap wrap-break-words">
                {currentStory.caption}
              </p>
            </div>
          )}

          {isMine ? (
            <div className="flex items-center justify-between gap-10">
              <button
                type="button"
                onClick={() => void handleOpenViewers()}
                className="flex items-center gap-7 px-12 py-8 rounded-full bg-white/14 hover:bg-white/22 text-white text-[13px] font-medium cursor-pointer transition-colors"
              >
                <Eye size={15.5} strokeWidth={1.7} />
                <span>{currentStory.viewCount} người đã xem</span>
                {currentStory.reactionSummary.length > 0 && (
                  <span className="flex items-center gap-2 ml-4 pl-6 border-l border-white/25 text-[13px]">
                    {currentStory.reactionSummary.slice(0, 3).map((r) => (
                      <span key={r.emoji}>{r.emoji}</span>
                    ))}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCreate();
                }}
                className="flex items-center gap-5 px-12 py-8 rounded-full bg-primary hover:bg-primary/90 text-white text-[13px] font-medium cursor-pointer transition-colors"
              >
                <Plus size={15} strokeWidth={2} />
                <span>Thêm tin</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-10">
              {/* Hàng cảm xúc nhanh */}
              <div className="flex items-center justify-center gap-8">
                {STORY_REACTIONS.map((emoji) => {
                  const selected = currentStory.myReaction === emoji;
                  const isPopping = poppingEmoji?.emoji === emoji;
                  return (
                    <button
                      key={isPopping ? `${emoji}-${poppingEmoji.tick}` : emoji}
                      type="button"
                      onClick={(e) => handleReactClick(emoji, e)}
                      className={`w-36 h-36 rounded-full flex items-center justify-center text-[20px] leading-none cursor-pointer transition-all active:scale-95 ${
                        isPopping ? 'story-emoji-pop' : ''
                      } ${
                        selected
                          ? 'bg-white/28 ring-1 ring-white/75 scale-110'
                          : 'bg-white/12 hover:bg-white/22 hover:scale-115'
                      }`}
                      title="Thả cảm xúc"
                    >
                      {emoji}
                    </button>
                  );
                })}
              </div>

              {/* Ô trả lời tin nhanh gửi thẳng vào chat 1-1 */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendReply();
                }}
                className="flex items-center gap-8"
              >
                <input
                  type="text"
                  value={replyText}
                  disabled={sendingReply}
                  onFocus={() => setIsReplyFocused(true)}
                  onBlur={() => setIsReplyFocused(false)}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`Trả lời ${currentGroup.author.displayName}...`}
                  className="flex-1 min-w-0 h-38 px-14 rounded-full bg-white/14 border border-white/25 focus:border-white/60 text-white placeholder:text-white/75 text-[13.5px] font-normal outline-none transition-colors"
                />
                <button
                  type="submit"
                  disabled={!replyText.trim() || sendingReply}
                  className="w-38 h-38 rounded-full bg-primary hover:bg-primary/90 disabled:bg-white/15 disabled:text-white/45 text-white flex items-center justify-center cursor-pointer disabled:cursor-not-allowed transition-colors shrink-0"
                  title="Gửi phản hồi"
                >
                  <SendHorizontal size={16.5} strokeWidth={1.75} />
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Ngăn kéo danh sách người đã xem (cho tác giả) */}
        {isMine && viewersOpen && (
          <div className="absolute inset-x-0 bottom-0 top-[36%] z-30 bg-white rounded-t-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom duration-200">
            <div className="h-48 px-16 border-b border-[#E5E7EB] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-7 text-[14.5px] font-[520] text-[#18202A]">
                <Eye size={16} strokeWidth={1.65} className="text-[#4B5563]" />
                <span>Người đã xem ({currentStory.viewCount})</span>
              </div>
              <button
                type="button"
                onClick={() => setViewersOpen(false)}
                className="w-28 h-28 rounded-full flex items-center justify-center text-[#4B5563] hover:bg-gray-100 hover:text-[#18202A] cursor-pointer"
              >
                <X size={17} strokeWidth={1.65} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar px-16 py-6">
              {viewersLoading ? (
                <div className="flex flex-col divide-y divide-[#F1F5F9]">
                  {VIEWER_SKELETON_ROWS.slice(
                    0,
                    Math.min(Math.max(currentStory.viewCount || 4, 3), VIEWER_SKELETON_ROWS.length),
                  ).map((row, idx) => (
                    <div
                      key={idx}
                      className="py-9 flex items-center justify-between gap-10 animate-pulse"
                    >
                      <div className="flex items-center gap-10 min-w-0 flex-1">
                        <div className="w-36 h-36 rounded-full bg-[#E5E7EB] shrink-0" />
                        <div className="flex flex-col gap-6 min-w-0 flex-1">
                          <div className={`${row.nameW} h-12 rounded-full bg-[#E5E7EB]`} />
                          <div className={`${row.timeW} h-10 rounded-full bg-[#EEF2F6]`} />
                        </div>
                      </div>
                      {row.hasEmoji && (
                        <div className="w-20 h-20 rounded-full bg-[#EEF2F6] shrink-0" />
                      )}
                    </div>
                  ))}
                </div>
              ) : viewers.length === 0 ? (
                <div className="h-full flex items-center justify-center text-[13.5px] font-[450] text-[#4B5563] text-center">
                  Chưa có ai xem tin nhanh này
                </div>
              ) : (
                <div className="flex flex-col divide-y divide-[#F1F5F9]">
                  {viewers.map((v) => (
                    <div key={v._id} className="py-9 flex items-center justify-between gap-10">
                      <div className="flex items-center gap-10 min-w-0 flex-1">
                        <Avatar
                          name={v.displayName}
                          src={v.avatarUrl}
                          size="36"
                          round={true}
                          maxInitials={2}
                          className="shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-[13.5px] font-medium text-[#18202A] truncate">
                            {v.displayName}
                          </div>
                          <div className="text-[12px] font-[450] text-[#4B5563]">
                            {TimeHelper.timeAgo(v.viewedAt)}
                          </div>
                        </div>
                      </div>
                      {v.emoji && <span className="text-[18px] leading-none shrink-0">{v.emoji}</span>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Nút chuyển tin tiếp theo trên PC */}
      {canGoNext && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            goNext();
          }}
          aria-label="Tin tiếp theo"
          className="hidden md:flex ml-18 w-42 h-42 rounded-full bg-white/12 hover:bg-white/22 text-white items-center justify-center cursor-pointer transition-colors shrink-0"
        >
          <ChevronRight size={22} strokeWidth={1.7} />
        </button>
      )}

      <ConfirmModal
        open={confirmOpen}
        title="Xóa tin nhanh"
        description="Tin nhanh này sẽ bị xóa vĩnh viễn và không ai có thể xem lại nữa."
        confirmText="Xóa tin"
        danger
        zIndex={10050}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={async () => {
          if (currentStory) {
            await deleteStory(currentStory._id);
          }
        }}
      />
    </div>
  );
};

export default StoryViewerModal;
