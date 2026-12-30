import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Image } from 'antd';
import { Globe, Newspaper, Plus, Search, UserRound, Users } from 'lucide-react';
import useAuthenticationStore from '@/stores/authentication.store';
import useStoryStore from '@/stores/story.store';
import SidebarSearch from '@/components/ui/sidebar-search.component';
import StoryStrip from '@/components/ui/story-strip.component';
import CreateStoryModal from '@/components/ui/create-story-modal.component';
import StoryViewerModal from '@/components/ui/story-viewer-modal.component';

type FeedFilter = 'all' | 'friends' | 'public' | 'mine';

const FEED_FILTERS: Array<{
  key: FeedFilter;
  label: string;
  headerTitle: string;
}> = [
  { key: 'all', label: 'Tất cả', headerTitle: 'Bảng tin' },
  { key: 'friends', label: 'Bạn bè', headerTitle: 'Tin từ bạn bè' },
  { key: 'public', label: 'Công khai', headerTitle: 'Khám phá công khai' },
  { key: 'mine', label: 'Của tôi', headerTitle: 'Tin của bạn' },
];

const renderFilterIcon = (key: FeedFilter, className: string) => {
  if (key === 'friends') return <Users size={18} strokeWidth={1.65} className={className} />;
  if (key === 'public') return <Globe size={18} strokeWidth={1.65} className={className} />;
  if (key === 'mine') return <UserRound size={18} strokeWidth={1.65} className={className} />;
  return <Newspaper size={18} strokeWidth={1.65} className={className} />;
};

const FeedPage: React.FC = () => {
  const navigate = useNavigate();
  const user = useAuthenticationStore((s) => s.user);
  const groups = useStoryStore((s) => s.groups);
  const loading = useStoryStore((s) => s.loading);
  const fetchStories = useStoryStore((s) => s.fetchStories);

  const [filter, setFilter] = useState<FeedFilter>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [selectedGroupIdx, setSelectedGroupIdx] = useState(0);

  useEffect(() => {
    void fetchStories();
  }, [fetchStories]);

  const filteredGroups = useMemo(() => {
    if (filter === 'all') return groups;
    if (filter === 'mine') {
      return groups.filter((g) => String(g.author._id) === String(user?._id));
    }
    return groups
      .map((g) => ({
        ...g,
        stories: g.stories.filter((s) => s.privacy === filter),
      }))
      .filter((g) => g.stories.length > 0)
      .map((g) => ({
        ...g,
        hasUnviewed:
          String(g.author._id) !== String(user?._id) &&
          g.stories.some((s) => !s.isViewedByMe),
      }));
  }, [groups, filter, user?._id]);

  const hasOwnStory = groups.some((g) => String(g.author._id) === String(user?._id));
  const activeFilterMeta = FEED_FILTERS.find((f) => f.key === filter) || FEED_FILTERS[0];

  const handleOpenGroup = (idx: number) => {
    setSelectedGroupIdx(idx);
    setViewerOpen(true);
  };

  return (
    <div className="w-full h-full flex flex-col md:flex-row bg-white overflow-hidden">
      {/* Cột trái 300px trên Desktop đồng bộ tuyệt đối với trang Đoạn chat & Bạn bè */}
      <div className="hidden md:flex flex-col w-300 shrink-0 h-full border-r border-[#E5E7EB] bg-white overflow-hidden">
        <SidebarSearch>
          <div className="flex flex-col gap-4 py-10 px-10 flex-1 overflow-y-auto custom-scrollbar">
            {FEED_FILTERS.map((item) => {
              const active = filter === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setFilter(item.key)}
                  className={`cursor-pointer py-10 px-12 rounded-lg whitespace-nowrap text-[14px] text-left shrink-0 flex items-center gap-10 transition-colors ${
                    active
                      ? 'bg-primary/12 text-primary font-medium'
                      : 'text-[#18202A] font-[450] hover:bg-gray-100/75'
                  }`}
                >
                  {renderFilterIcon(
                    item.key,
                    active ? 'text-primary shrink-0' : 'text-[#4B5563] shrink-0',
                  )}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </SidebarSearch>
      </div>

      {/* Cột nội dung chính tràn rộng sạch sẽ (full-width) */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-white overflow-hidden">
        {/* Header: Mobile nền primary hiện logo Vietalk trắng; Desktop nền trắng 64px khớp cột trái */}
        <div className="h-56 md:h-64 px-14 md:px-24 bg-primary md:bg-white border-b border-primary md:border-[#E5E7EB] flex items-center justify-between shrink-0 select-none">
          {/* Logo thương hiệu trên Mobile đồng bộ với Đoạn chat & Bạn bè */}
          <div className="flex md:hidden items-center min-w-0 overflow-hidden">
            <img
              src="/logo-text-white.svg"
              alt="Vietalk"
              draggable={false}
              className="h-54 w-auto -ml-10 object-contain select-none"
            />
          </div>

          {/* Tiêu đề trang trên Desktop */}
          <div className="hidden md:flex items-center gap-10 min-w-0">
            <span className="inline-flex">
              {renderFilterIcon(activeFilterMeta.key, 'text-[#374151] shrink-0')}
            </span>
            <h1 className="text-[16px] font-[520] text-[#18202A] leading-snug m-0 truncate">
              {activeFilterMeta.headerTitle}
            </h1>
          </div>

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => navigate('/search')}
              aria-label="Tìm kiếm"
              title="Tìm kiếm"
              className="flex md:hidden w-36 h-36 rounded-lg items-center justify-center text-white hover:bg-white/15 cursor-pointer transition-colors"
            >
              <Search size={19.5} strokeWidth={1.65} />
            </button>

            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              aria-label="Tạo tin nhanh"
              title="Tạo tin nhanh"
              className="flex md:hidden w-36 h-36 rounded-lg items-center justify-center text-white hover:bg-white/15 cursor-pointer transition-colors"
            >
              <Plus size={21} strokeWidth={1.75} />
            </button>

            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="hidden md:inline-flex items-center gap-6 h-34 px-12 rounded-lg bg-primary/10 hover:bg-primary/16 text-primary text-[13px] font-medium cursor-pointer transition-colors"
            >
              <Plus size={15.5} strokeWidth={1.9} />
              <span>Tạo tin nhanh</span>
            </button>
          </div>
        </div>

        {/* Thân trang tràn rộng toàn bộ cột phải */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar flex flex-col">
          {/* Tiêu đề Bảng tin + Bộ lọc gọn trên Mobile nằm liền mạch trong luồng cuộn */}
          <div className="flex md:hidden flex-col border-b border-[#E5E7EB] shrink-0">
            <div className="px-14 py-12 border-b border-[#E5E7EB] flex items-center gap-8">
              {renderFilterIcon(activeFilterMeta.key, 'text-[#374151] shrink-0')}
              <h1 className="text-[16px] font-[520] text-[#18202A] leading-snug m-0 truncate">
                {activeFilterMeta.headerTitle}
              </h1>
            </div>
            <div className="flex items-center gap-6 px-14 py-10 overflow-x-auto scrollbar-hide">
              {FEED_FILTERS.map((item) => {
                const active = filter === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setFilter(item.key)}
                    className={`px-12 py-5 rounded-full text-[13px] whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'bg-primary/12 text-primary font-medium'
                        : 'bg-[#F4F6F9] text-[#4B5563] font-[450]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dải Tin nhanh 24h tràn ngang toàn khung */}
          <section className="border-b border-[#E5E7EB] shrink-0">
            <div className="px-14 md:px-24 pt-14 flex items-baseline justify-between gap-8">
              <h2 className="text-[14.5px] font-medium text-[#18202A] m-0 leading-snug">
                Tin nhanh 24h
              </h2>
              <span className="text-[12.5px] font-[450] text-[#4B5563]">
                {filteredGroups.length > 0
                  ? `${filteredGroups.length} người đang chia sẻ`
                  : 'Tự động ẩn sau 24 giờ'}
              </span>
            </div>

            <StoryStrip
              groups={filteredGroups}
              loading={loading}
              onCreateClick={() => setCreateOpen(true)}
              onSelectGroup={handleOpenGroup}
            />
          </section>

          {/* Khu vực Bảng tin bài viết (chuẩn bị cho Giai đoạn 2) */}
          <section className="flex-1 flex flex-col items-center justify-center text-center px-20 py-24 md:py-48 select-none">
            <div className="w-130 sm:w-180 md:w-200 mb-12">
              <Image
                src="/chat.svg"
                preview={false}
                alt="Bảng tin"
                style={{ width: '100%', height: 'auto' }}
                wrapperStyle={{ width: '100%' }}
              />
            </div>
            <div className="text-[16px] font-medium text-[#18202A] leading-snug">
              Chia sẻ khoảnh khắc trong 24 giờ
            </div>
            <p className="text-[13.5px] font-[450] text-[#4B5563] mt-6 mb-18 max-w-400 leading-relaxed">
              Đăng ảnh, video ngắn hoặc trạng thái chữ nền màu với chế độ Công khai, Bạn bè hoặc Chỉ
              mình tôi. Phần bài viết Bảng tin sẽ được bổ sung tiếp ngay bên dưới.
            </p>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="h-38 px-18 rounded-lg bg-primary hover:bg-primary/92 text-white text-[13.5px] font-medium inline-flex items-center gap-7 cursor-pointer transition-colors"
            >
              <Plus size={16} strokeWidth={1.9} />
              <span>{hasOwnStory ? 'Đăng thêm tin nhanh' : 'Tạo tin nhanh đầu tiên'}</span>
            </button>
          </section>
        </div>
      </div>

      <CreateStoryModal open={createOpen} onClose={() => setCreateOpen(false)} />

      <StoryViewerModal
        open={viewerOpen}
        groups={filteredGroups}
        initialGroupIndex={selectedGroupIdx}
        onClose={() => setViewerOpen(false)}
        onOpenCreate={() => setCreateOpen(true)}
      />
    </div>
  );
};

export default FeedPage;
