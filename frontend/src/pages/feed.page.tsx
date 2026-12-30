import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import Avatar from 'react-avatar';
import { Image } from 'antd';
import {
  ArrowLeft,
  Globe,
  ImagePlus,
  Newspaper,
  Plus,
  Search,
  SquarePen,
  UserRound,
  Users,
} from 'lucide-react';
import useAuthenticationStore from '@/stores/authentication.store';
import useStoryStore from '@/stores/story.store';
import usePostStore from '@/stores/post.store';
import SidebarSearch from '@/components/ui/sidebar-search.component';
import StoryStrip from '@/components/ui/story-strip.component';
import CreateStoryModal from '@/components/ui/create-story-modal.component';
import StoryViewerModal from '@/components/ui/story-viewer-modal.component';
import CreatePostModal from '@/components/ui/create-post-modal.component';
import PostCard, { PostCardSkeleton } from '@/components/ui/post-card.component';
import PostDetailView from '@/components/ui/post-detail-view.component';
import type { PostFilter, PostItem } from '@/interfaces/post.interface';

const FEED_FILTERS: Array<{
  key: PostFilter;
  label: string;
  headerTitle: string;
  emptyTitle: string;
  emptyDesc: string;
}> = [
  {
    key: 'all',
    label: 'Tất cả',
    headerTitle: 'Bảng tin',
    emptyTitle: 'Bảng tin chưa có bài viết nào',
    emptyDesc:
      'Hãy chia sẻ khoảnh khắc, hình ảnh hoặc video đầu tiên tới bạn bè và cộng đồng Vietalk.',
  },
  {
    key: 'friends',
    label: 'Bạn bè',
    headerTitle: 'Tin từ bạn bè',
    emptyTitle: 'Chưa có bài viết nào từ bạn bè',
    emptyDesc: 'Khi bạn hoặc bạn bè đăng bài ở chế độ Bạn bè, bài viết sẽ xuất hiện tại đây.',
  },
  {
    key: 'public',
    label: 'Công khai',
    headerTitle: 'Khám phá công khai',
    emptyTitle: 'Chưa có bài viết công khai nào',
    emptyDesc: 'Các bài viết được chia sẻ ở chế độ Công khai sẽ hiển thị tại mục này.',
  },
  {
    key: 'mine',
    label: 'Của tôi',
    headerTitle: 'Bài viết của bạn',
    emptyTitle: 'Bạn chưa đăng bài viết nào',
    emptyDesc: 'Lưu lại kỷ niệm hoặc chia sẻ trạng thái mới với quyền riêng tư bạn mong muốn.',
  },
];

const renderFilterIcon = (key: PostFilter, className: string) => {
  if (key === 'friends') return <Users size={18} strokeWidth={1.65} className={className} />;
  if (key === 'public') return <Globe size={18} strokeWidth={1.65} className={className} />;
  if (key === 'mine') return <UserRound size={18} strokeWidth={1.65} className={className} />;
  return <Newspaper size={18} strokeWidth={1.65} className={className} />;
};

const FeedPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedPostId = searchParams.get('post');

  const user = useAuthenticationStore((s) => s.user);
  const groups = useStoryStore((s) => s.groups);
  const storiesLoading = useStoryStore((s) => s.loading);
  const fetchStories = useStoryStore((s) => s.fetchStories);

  const posts = usePostStore((s) => s.posts);
  const postsLoading = usePostStore((s) => s.loading);
  const loadingMore = usePostStore((s) => s.loadingMore);
  const hasMore = usePostStore((s) => s.hasMore);
  const fetchFeed = usePostStore((s) => s.fetchFeed);
  const loadMore = usePostStore((s) => s.loadMore);
  const clearDetailPost = usePostStore((s) => s.clearDetailPost);

  const [filter, setFilter] = useState<PostFilter>('all');
  const [createStoryOpen, setCreateStoryOpen] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [selectedGroupIdx, setSelectedGroupIdx] = useState(0);

  const [postModalOpen, setPostModalOpen] = useState(false);
  const [postModalPickMedia, setPostModalPickMedia] = useState(false);
  const [editingPost, setEditingPost] = useState<PostItem | null>(null);

  const feedScrollRef = useRef<HTMLDivElement | null>(null);
  const savedScrollTopRef = useRef<number>(0);

  useEffect(() => {
    void fetchStories({ silent: groups.length > 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchStories]);

  useEffect(() => {
    const storeState = usePostStore.getState();
    const hasCachedForFilter = storeState.posts.length > 0 && storeState.filter === filter;
    void fetchFeed(filter, { silent: hasCachedForFilter });
  }, [filter, fetchFeed]);

  // Khôi phục chính xác vị trí cuộn trước khi trình duyệt vẽ khung hình (không giật, không cuộn về đầu)
  useLayoutEffect(() => {
    if (!selectedPostId && feedScrollRef.current) {
      feedScrollRef.current.scrollTop = savedScrollTopRef.current;
    }
  }, [selectedPostId]);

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

  const activeFilterMeta = FEED_FILTERS.find((f) => f.key === filter) || FEED_FILTERS[0];
  const displayName = user?.displayName || user?.username || 'Bạn';

  const handleSelectFilter = (nextFilter: PostFilter) => {
    setFilter(nextFilter);
    savedScrollTopRef.current = 0;
    if (feedScrollRef.current) {
      feedScrollRef.current.scrollTop = 0;
    }
    if (selectedPostId) {
      clearDetailPost();
      setSearchParams({}, { replace: true });
    }
  };

  const handleOpenPostDetail = (post: PostItem) => {
    if (feedScrollRef.current) {
      savedScrollTopRef.current = feedScrollRef.current.scrollTop;
    }
    setSearchParams({ post: post._id });
  };

  const handleBackToFeed = () => {
    clearDetailPost();
    setSearchParams({});
  };

  const handleOpenGroup = (idx: number) => {
    setSelectedGroupIdx(idx);
    setViewerOpen(true);
  };

  const handleOpenCreatePost = (pickMediaImmediately = false) => {
    setEditingPost(null);
    setPostModalPickMedia(pickMediaImmediately);
    setPostModalOpen(true);
  };

  const handleEditPost = (post: PostItem) => {
    setEditingPost(post);
    setPostModalPickMedia(false);
    setPostModalOpen(true);
  };

  const handleClosePostModal = () => {
    setPostModalOpen(false);
    setPostModalPickMedia(false);
    setEditingPost(null);
  };

  return (
    <div className="w-full h-full flex flex-col md:flex-row bg-white overflow-hidden">
      {/* Cột trái 300px trên Desktop đồng bộ tuyệt đối với trang Đoạn chat & Bạn bè */}
      <div className="hidden md:flex flex-col w-300 shrink-0 h-full border-r border-[#E5E7EB] bg-white overflow-hidden">
        <SidebarSearch>
          <div className="flex flex-col gap-4 py-10 px-10 flex-1 overflow-y-auto custom-scrollbar">
            {FEED_FILTERS.map((item) => {
              const active = filter === item.key && !selectedPostId;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleSelectFilter(item.key)}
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

      {/* Cột nội dung chính bên phải */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-white overflow-hidden">
        {/* Header: Mobile nền primary; Desktop nền trắng 64px khớp cột trái */}
        <div className="h-56 md:h-64 px-14 md:px-24 bg-primary md:bg-white border-b border-primary md:border-[#E5E7EB] flex items-center justify-between shrink-0 select-none">
          {/* Mobile Header: khi xem chi tiết bài hiện nút Quay lại + Bài viết; ở danh sách hiện logo Vietalk */}
          {selectedPostId ? (
            <div className="flex md:hidden items-center gap-8 min-w-0">
              <button
                type="button"
                onClick={handleBackToFeed}
                aria-label="Quay lại Bảng tin"
                className="w-34 h-34 -ml-6 rounded-lg flex items-center justify-center text-white hover:bg-white/15 cursor-pointer transition-colors shrink-0"
              >
                <ArrowLeft size={20} strokeWidth={1.7} />
              </button>
              <span className="text-[16px] font-[520] text-white truncate">Bài viết</span>
            </div>
          ) : (
            <div className="flex md:hidden items-center min-w-0 overflow-hidden">
              <img
                src="/logo-text-white.svg"
                alt="Vietalk"
                draggable={false}
                className="h-54 w-auto -ml-10 object-contain select-none"
              />
            </div>
          )}

          {/* Desktop Header */}
          {selectedPostId ? (
            <div className="hidden md:flex items-center gap-10 min-w-0">
              <button
                type="button"
                onClick={handleBackToFeed}
                aria-label="Quay lại Bảng tin"
                className="w-34 h-34 -ml-6 rounded-lg flex items-center justify-center text-[#374151] hover:bg-[#F3F4F6] hover:text-[#18202A] cursor-pointer transition-colors shrink-0"
              >
                <ArrowLeft size={19} strokeWidth={1.75} />
              </button>
              <h1 className="text-[16px] font-[520] text-[#18202A] leading-snug m-0 truncate">
                Bài viết
              </h1>
            </div>
          ) : (
            <div className="hidden md:flex items-center gap-10 min-w-0">
              <span className="inline-flex">
                {renderFilterIcon(activeFilterMeta.key, 'text-[#374151] shrink-0')}
              </span>
              <h1 className="text-[16px] font-[520] text-[#18202A] leading-snug m-0 truncate">
                {activeFilterMeta.headerTitle}
              </h1>
            </div>
          )}

          {!selectedPostId && (
            <div className="flex items-center gap-6">
              {/* Nút hành động Mobile */}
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
                onClick={() => handleOpenCreatePost(false)}
                aria-label="Đăng bài viết"
                title="Đăng bài viết"
                className="flex md:hidden w-36 h-36 rounded-lg items-center justify-center text-white hover:bg-white/15 cursor-pointer transition-colors"
              >
                <SquarePen size={19} strokeWidth={1.65} />
              </button>

              {/* Nút hành động Desktop */}
              <button
                type="button"
                onClick={() => setCreateStoryOpen(true)}
                className="hidden md:inline-flex items-center gap-6 h-34 px-12 rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#18202A] text-[13px] font-medium cursor-pointer transition-colors"
              >
                <Plus size={15} strokeWidth={1.9} />
                <span>Tạo tin nhanh</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenCreatePost(false)}
                className="hidden md:inline-flex items-center gap-6 h-34 px-12 rounded-lg bg-primary hover:bg-primary/90 text-white text-[13px] font-medium cursor-pointer transition-colors"
              >
                <SquarePen size={14.5} strokeWidth={1.85} />
                <span>Đăng bài</span>
              </button>
            </div>
          )}
        </div>

        {/* Chế độ xem chi tiết 1 bài viết riêng biệt kèm bình luận trong cột tập trung có viền mảnh */}
        {selectedPostId && (
          <div className="flex-1 min-h-0 flex justify-center overflow-hidden">
            <div className="w-full max-w-680 h-full md:border-x md:border-[#E5E7EB] flex flex-col overflow-hidden">
              <PostDetailView
                postId={selectedPostId}
                onBack={handleBackToFeed}
                onEdit={handleEditPost}
              />
            </div>
          </div>
        )}

        {/* Giữ nguyên luồng Bảng tin trong DOM (chỉ ẩn khi xem chi tiết) để quay ra giữ nguyên vị trí & không tải lại */}
        <div
          ref={feedScrollRef}
          onScroll={(e) => {
            if (!selectedPostId) {
              savedScrollTopRef.current = e.currentTarget.scrollTop;
            }
          }}
          className={
            selectedPostId ? 'hidden' : 'flex-1 min-h-0 overflow-y-auto custom-scrollbar'
          }
        >
          <div className="w-full max-w-680 mx-auto min-h-full md:border-x md:border-[#E5E7EB] flex flex-col">
              {/* Tiêu đề Bảng tin + Bộ lọc gọn trên Mobile */}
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
                        onClick={() => handleSelectFilter(item.key)}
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

              {/* Dải Tin nhanh 24h phía trên cùng */}
              <section className="border-b border-[#E5E7EB] shrink-0">
                <div className="px-16 md:px-20 pt-14 flex items-baseline justify-between gap-8">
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
                  loading={storiesLoading}
                  onCreateClick={() => setCreateStoryOpen(true)}
                  onSelectGroup={handleOpenGroup}
                />
              </section>

              {/* Thanh đăng bài nhanh nằm gọn trong cột */}
              <div className="px-16 md:px-20 py-12 border-b border-[#E5E7EB] flex items-center gap-10 shrink-0">
                <Avatar
                  name={displayName}
                  src={user?.avatarUrl}
                  size="38"
                  round={true}
                  maxInitials={2}
                  color="var(--color-primary)"
                  className="shrink-0"
                />
                <button
                  type="button"
                  onClick={() => handleOpenCreatePost(false)}
                  className="flex-1 min-w-0 h-38 px-14 rounded-full bg-[#F3F5F8] hover:bg-[#E9EDF3] text-[#5C6672] text-[13.5px] font-[450] text-left truncate cursor-pointer transition-colors"
                >
                  Bạn đang nghĩ gì, {displayName}?
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenCreatePost(true)}
                  className="h-36 px-12 rounded-lg border border-[#E5E7EB] hover:bg-[#F3F4F6] text-[#374151] text-[13px] font-medium inline-flex items-center gap-6 cursor-pointer transition-colors shrink-0"
                  title="Đăng ảnh hoặc video"
                >
                  <ImagePlus size={17} strokeWidth={1.65} className="text-primary" />
                  <span className="hidden sm:inline">Ảnh/Video</span>
                </button>
              </div>

              {/* Danh sách bài viết ngăn cách bằng viền ngang mảnh */}
              <section className="flex-1 flex flex-col">
                {postsLoading && posts.length === 0 ? (
                  <div className="divide-y divide-[#E5E7EB]">
                    <PostCardSkeleton />
                    <PostCardSkeleton />
                  </div>
                ) : posts.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center px-20 py-28 md:py-44 select-none">
                    <div className="w-130 sm:w-164 mb-12">
                      <Image
                        src="/chat.svg"
                        preview={false}
                        alt="Bảng tin"
                        style={{ width: '100%', height: 'auto' }}
                        wrapperStyle={{ width: '100%' }}
                      />
                    </div>
                    <div className="text-[15.5px] font-medium text-[#18202A] leading-snug">
                      {activeFilterMeta.emptyTitle}
                    </div>
                    <p className="text-[13.5px] font-[450] text-[#4B5563] mt-6 mb-16 max-w-380 leading-relaxed">
                      {activeFilterMeta.emptyDesc}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleOpenCreatePost(false)}
                      className="h-36 px-16 rounded-lg bg-primary hover:bg-primary/90 text-white text-[13.5px] font-medium inline-flex items-center gap-7 cursor-pointer transition-colors"
                    >
                      <SquarePen size={15} strokeWidth={1.85} />
                      <span>Đăng bài viết đầu tiên</span>
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="divide-y divide-[#E5E7EB]">
                      {posts.map((post) => (
                        <PostCard
                          key={post._id}
                          post={post}
                          mode="feed"
                          onEdit={handleEditPost}
                          onOpenDetail={handleOpenPostDetail}
                        />
                      ))}
                    </div>

                    {hasMore ? (
                      <div className="px-16 md:px-20 py-14 border-t border-[#E5E7EB] flex justify-center">
                        <button
                          type="button"
                          disabled={loadingMore}
                          onClick={() => void loadMore()}
                          className="h-36 px-20 rounded-lg border border-[#D8DEE6] bg-white hover:bg-[#F3F4F6] text-[13.5px] font-medium text-[#18202A] inline-flex items-center justify-center gap-7 cursor-pointer transition-colors disabled:opacity-60"
                        >
                          {loadingMore && (
                            <span className="w-13 h-13 rounded-full border-[1.5px] border-primary border-t-transparent animate-spin shrink-0" />
                          )}
                          <span>{loadingMore ? 'Đang tải thêm...' : 'Xem thêm bài viết'}</span>
                        </button>
                      </div>
                    ) : (
                      <div className="py-16 border-t border-[#E5E7EB] text-center text-[12.5px] font-[450] text-[#5C6672] select-none">
                        Bạn đã xem hết bài viết
                      </div>
                    )}
                  </>
                )}
              </section>
            </div>
          </div>
      </div>

      <CreateStoryModal open={createStoryOpen} onClose={() => setCreateStoryOpen(false)} />

      <StoryViewerModal
        open={viewerOpen}
        groups={filteredGroups}
        initialGroupIndex={selectedGroupIdx}
        onClose={() => setViewerOpen(false)}
        onOpenCreate={() => setCreateStoryOpen(true)}
      />

      <CreatePostModal
        open={postModalOpen}
        editingPost={editingPost}
        initialOpenMediaPicker={postModalPickMedia}
        onClose={handleClosePostModal}
      />
    </div>
  );
};

export default FeedPage;
