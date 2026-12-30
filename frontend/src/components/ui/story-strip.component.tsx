import React, { useRef } from 'react';
import Avatar from 'react-avatar';
import { ChevronLeft, ChevronRight, Play, Plus } from 'lucide-react';
import useAuthenticationStore from '@/stores/authentication.store';
import {
  getStoryBackgroundColor,
  type StoryGroup,
} from '@/interfaces/story.interface';
import { getVideoPosterUrl, getVideoPreviewSrc } from '@/helpers/media.utils';

interface StoryStripProps {
  groups: StoryGroup[];
  loading: boolean;
  onCreateClick: () => void;
  onSelectGroup: (groupIndex: number) => void;
}

const StoryStrip: React.FC<StoryStripProps> = ({
  groups,
  loading,
  onCreateClick,
  onSelectGroup,
}) => {
  const user = useAuthenticationStore((s) => s.user);
  const scrollRef = useRef<HTMLDivElement>(null);

  const scrollByAmount = (delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const displayName = user?.displayName || user?.username || 'Bạn';

  return (
    <div className="relative group/strip">
      {/* Nút cuộn trái/phải gọn trên PC */}
      <button
        type="button"
        onClick={() => scrollByAmount(-260)}
        aria-label="Cuộn trái"
        className="hidden md:flex absolute left-6 top-1/2 -translate-y-1/2 z-10 w-32 h-32 rounded-full bg-white/95 border border-[#D5DDE6] text-[#374151] hover:text-[#18202A] hover:border-[#94A3B8] items-center justify-center cursor-pointer opacity-0 group-hover/strip:opacity-100 transition-opacity"
      >
        <ChevronLeft size={18} strokeWidth={1.65} />
      </button>

      <button
        type="button"
        onClick={() => scrollByAmount(260)}
        aria-label="Cuộn phải"
        className="hidden md:flex absolute right-6 top-1/2 -translate-y-1/2 z-10 w-32 h-32 rounded-full bg-white/95 border border-[#D5DDE6] text-[#374151] hover:text-[#18202A] hover:border-[#94A3B8] items-center justify-center cursor-pointer opacity-0 group-hover/strip:opacity-100 transition-opacity"
      >
        <ChevronRight size={18} strokeWidth={1.65} />
      </button>

      <div
        ref={scrollRef}
        className="flex items-stretch gap-10 md:gap-12 overflow-x-auto scrollbar-hide px-14 md:px-24 py-14 md:py-16 select-none"
      >
        {/* Thẻ Tạo tin nhanh */}
        <button
          type="button"
          onClick={onCreateClick}
          className="relative w-104 h-172 md:w-124 md:h-200 rounded-xl border border-[#E2E8F0] hover:border-primary/50 bg-white overflow-hidden shrink-0 flex flex-col cursor-pointer group transition-colors text-left"
        >
          <div className="relative flex-1 w-full bg-[#E2E8F0] overflow-hidden flex items-center justify-center">
            {user?.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={displayName}
                className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-200"
              />
            ) : (
              <div className="w-full h-full bg-[#E8EEF4] text-[#5C6672] flex items-center justify-center">
                <svg
                  width="42"
                  height="42"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M12 12a4.25 4.25 0 1 0 0-8.5 4.25 4.25 0 0 0 0 8.5Zm0 2c-3.17 0-7.5 1.59-7.5 4.75 0 .69.56 1.25 1.25 1.25h12.5c.69 0 1.25-.56 1.25-1.25C19.5 15.59 15.17 14 12 14Z" />
                </svg>
              </div>
            )}
          </div>

          <div className="relative h-52 bg-white flex flex-col items-center justify-end pb-10 px-6">
            <div className="absolute -top-15 left-1/2 -translate-x-1/2 w-30 h-30 rounded-full bg-primary text-white border-[2.5px] border-white flex items-center justify-center">
              <Plus size={16} strokeWidth={2.2} />
            </div>
            <span className="text-[12.5px] font-medium text-[#18202A] leading-tight">
              Tạo tin
            </span>
          </div>
        </button>

        {/* Skeleton khi đang tải */}
        {loading && groups.length === 0
          ? [1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="w-104 h-172 md:w-124 md:h-200 rounded-xl bg-[#EEF2F6] animate-pulse shrink-0"
              />
            ))
          : groups.map((group, idx) => {
              const latest = group.stories[group.stories.length - 1];
              const isSelf = String(group.author._id) === String(user?._id);
              const label = isSelf ? 'Tin của bạn' : group.author.displayName;
              const videoPoster =
                latest.type === 'video' ? getVideoPosterUrl(latest.mediaUrl) : undefined;

              return (
                <button
                  key={group.author._id}
                  type="button"
                  onClick={() => onSelectGroup(idx)}
                  className="relative w-104 h-172 md:w-124 md:h-200 rounded-xl overflow-hidden shrink-0 border border-[#E2E8F0] bg-[#141A21] cursor-pointer group text-left"
                >
                  {/* Ảnh / Video / Chữ nền màu xem trước */}
                  {latest.type === 'image' && latest.mediaUrl ? (
                    <img
                      src={latest.mediaUrl}
                      alt={label}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-200"
                    />
                  ) : latest.type === 'video' && latest.mediaUrl ? (
                    <>
                      <video
                        src={getVideoPreviewSrc(latest.mediaUrl)}
                        poster={videoPoster}
                        preload="metadata"
                        muted
                        playsInline
                        className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-200"
                      />
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <div className="w-28 h-28 rounded-full bg-black/45 text-white flex items-center justify-center backdrop-blur-xs">
                          <Play size={13} fill="currentColor" className="ml-1" />
                        </div>
                      </div>
                    </>
                  ) : (
                    <div
                      className="w-full h-full flex items-center justify-center px-10 py-36 text-center"
                      style={{ backgroundColor: getStoryBackgroundColor(latest.backgroundStyle) }}
                    >
                      <span className="text-white text-[12px] font-medium leading-snug line-clamp-5 wrap-break-words">
                        {latest.caption}
                      </span>
                    </div>
                  )}

                  {/* Lớp phủ chân thẻ giúp chữ trắng đọc rõ */}
                  <div className="absolute inset-x-0 bottom-0 h-68 bg-linear-to-t from-black/70 via-black/25 to-transparent pointer-events-none" />

                  {/* Avatar tác giả + vòng viền trạng thái đã xem / chưa xem */}
                  <div
                    className={`absolute top-8 left-8 rounded-full p-2 ${
                      group.hasUnviewed
                        ? 'bg-primary'
                        : isSelf
                          ? 'bg-primary/85'
                          : 'bg-white/75'
                    }`}
                  >
                    <div className="rounded-full overflow-hidden border-[1.5px] border-white w-30 h-30 bg-white">
                      <Avatar
                        name={group.author.displayName}
                        src={group.author.avatarUrl}
                        size="30"
                        round={true}
                        maxInitials={2}
                      />
                    </div>
                  </div>

                  {/* Số lượng tin nếu tác giả đăng nhiều tin trong 24h */}
                  {group.stories.length > 1 && (
                    <span className="absolute top-8 right-8 px-6 py-2 rounded-full bg-black/50 text-white text-[10.5px] font-medium leading-none backdrop-blur-xs">
                      {group.stories.length}
                    </span>
                  )}

                  {/* Tên người đăng */}
                  <div className="absolute inset-x-8 bottom-8">
                    <span className="block text-[12px] font-medium text-white leading-snug truncate">
                      {label}
                    </span>
                  </div>
                </button>
              );
            })}
      </div>
    </div>
  );
};

export default StoryStrip;
