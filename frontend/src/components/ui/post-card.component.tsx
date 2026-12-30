import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import Avatar from 'react-avatar';
import { Dropdown, Image, Tooltip } from 'antd';
import {
  Globe,
  Heart,
  Lock,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Play,
  Trash2,
  Users,
} from 'lucide-react';
import TimeHelper from '@/helpers/time.helper';
import { getVideoPosterUrl, getVideoPreviewSrc } from '@/helpers/media.utils';
import useAuthenticationStore from '@/stores/authentication.store';
import usePostStore from '@/stores/post.store';
import ConfirmModal from './confirm-modal.component';
import { CustomVideoPlayer } from './media-message.component';
import {
  POST_PRIVACY_OPTIONS,
  POST_REACTIONS,
  type PostItem,
  type PostMediaItem,
  type PostPrivacy,
} from '@/interfaces/post.interface';

interface PostCardProps {
  post: PostItem;
  mode?: 'feed' | 'detail';
  onEdit: (post: PostItem) => void;
  onOpenDetail?: (post: PostItem) => void;
  onCommentClick?: () => void;
  onDeleted?: () => void;
}

const REACTION_LABEL: Record<string, string> = {
  '❤️': 'Yêu thích',
  '😆': 'Haha',
  '😮': 'Wow',
  '😢': 'Buồn',
  '😠': 'Phẫn nộ',
  '👍': 'Thích',
};

const renderPrivacyIcon = (privacy: PostPrivacy, size = 13, strokeWidth = 1.85) => {
  if (privacy === 'public') return <Globe size={size} strokeWidth={strokeWidth} />;
  if (privacy === 'only_me') return <Lock size={size} strokeWidth={strokeWidth} />;
  return <Users size={size} strokeWidth={strokeWidth} />;
};

const renderPrivacyMeta = (privacy: PostPrivacy) => {
  if (privacy === 'public') {
    return { icon: renderPrivacyIcon('public', 13, 1.85), label: 'Công khai' };
  }
  if (privacy === 'only_me') {
    return { icon: renderPrivacyIcon('only_me', 13, 1.85), label: 'Chỉ mình tôi' };
  }
  return { icon: renderPrivacyIcon('friends', 13, 1.85), label: 'Bạn bè' };
};

export const PostCardSkeleton: React.FC = () => (
  <div className="px-16 md:px-20 py-16 animate-pulse">
    <div className="flex items-center gap-10 mb-12">
      <div className="w-40 h-40 rounded-full bg-[#E5E7EB] shrink-0" />
      <div className="flex flex-col gap-6 flex-1 min-w-0">
        <div className="w-132 h-13 rounded-full bg-[#E5E7EB]" />
        <div className="w-84 h-10 rounded-full bg-[#EEF2F6]" />
      </div>
    </div>
    <div className="flex flex-col gap-8 mb-12">
      <div className="w-full h-12 rounded-full bg-[#EEF2F6]" />
      <div className="w-[74%] h-12 rounded-full bg-[#EEF2F6]" />
    </div>
    <div className="w-full h-220 rounded-lg bg-[#EEF2F6] mb-12" />
    <div className="flex items-center gap-10">
      <div className="w-82 h-28 rounded-lg bg-[#F1F5F9]" />
      <div className="w-96 h-28 rounded-lg bg-[#F1F5F9]" />
    </div>
  </div>
);

const PostCard: React.FC<PostCardProps> = ({
  post,
  mode = 'feed',
  onEdit,
  onOpenDetail,
  onCommentClick,
  onDeleted,
}) => {
  const navigate = useNavigate();
  const user = useAuthenticationStore((s) => s.user);
  const updatePost = usePostStore((s) => s.updatePost);
  const deletePost = usePostStore((s) => s.deletePost);
  const reactToPost = usePostStore((s) => s.reactToPost);

  const [reactionPickerOpen, setReactionPickerOpen] = useState(false);
  const [deletePostOpen, setDeletePostOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [activeVideo, setActiveVideo] = useState<string | null>(null);

  const pickerCloseTimerRef = useRef<number | null>(null);

  const isDetail = mode === 'detail';
  const isMine = String(post.author._id) === String(user?._id);
  const privacyMeta = renderPrivacyMeta(post.privacy);
  const isEdited =
    new Date(post.updatedAt).getTime() - new Date(post.createdAt).getTime() > 5000;

  const isLongContent =
    !isDetail && (post.content.length > 340 || post.content.split('\n').length > 6);

  const imageMedia = useMemo(
    () => post.media.filter((m) => m.type === 'image'),
    [post.media],
  );

  const openImagePreview = (e: React.MouseEvent, mediaUrl: string) => {
    e.stopPropagation();
    const idx = imageMedia.findIndex((m) => m.url === mediaUrl);
    setPreviewIndex(idx >= 0 ? idx : 0);
    setPreviewOpen(true);
  };

  const handleOpenPost = () => {
    if (isDetail || !onOpenDetail) return;
    if (window.getSelection()?.toString()) return;
    onOpenDetail(post);
  };

  const openReactionPicker = () => {
    if (pickerCloseTimerRef.current) {
      window.clearTimeout(pickerCloseTimerRef.current);
      pickerCloseTimerRef.current = null;
    }
    setReactionPickerOpen(true);
  };

  const scheduleCloseReactionPicker = () => {
    pickerCloseTimerRef.current = window.setTimeout(() => {
      setReactionPickerOpen(false);
    }, 160);
  };

  const handleSelectReaction = (e: React.MouseEvent, emoji: string) => {
    e.stopPropagation();
    setReactionPickerOpen(false);
    void reactToPost(post._id, emoji);
  };

  const renderMediaTile = (
    item: PostMediaItem,
    extraOverlayCount = 0,
    aspectClass = 'aspect-[4/3]',
  ) => {
    if (item.type === 'video') {
      const poster = getVideoPosterUrl(item.url);
      return (
        <div
          key={item._id}
          onClick={(e) => {
            e.stopPropagation();
            setActiveVideo(item.url);
          }}
          className={`relative ${aspectClass} overflow-hidden bg-[#141A21] cursor-pointer group`}
        >
          <video
            src={getVideoPreviewSrc(item.url)}
            poster={poster}
            preload="metadata"
            muted
            playsInline
            className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-200"
          />
          <div className="absolute inset-0 bg-black/20 group-hover:bg-black/30 flex items-center justify-center transition-colors">
            <div className="w-42 h-42 rounded-full bg-black/55 text-white flex items-center justify-center">
              <Play size={18} fill="currentColor" className="ml-2" />
            </div>
          </div>
          {extraOverlayCount > 0 && (
            <div className="absolute inset-0 bg-black/55 text-white text-[22px] font-[520] flex items-center justify-center">
              +{extraOverlayCount}
            </div>
          )}
        </div>
      );
    }

    return (
      <div
        key={item._id}
        onClick={(e) => openImagePreview(e, item.url)}
        className={`relative ${aspectClass} overflow-hidden bg-[#F1F5F9] cursor-pointer group`}
      >
        <img
          src={item.url}
          alt=""
          loading="lazy"
          className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-200"
        />
        {extraOverlayCount > 0 && (
          <div className="absolute inset-0 bg-black/55 text-white text-[22px] font-[520] flex items-center justify-center">
            +{extraOverlayCount}
          </div>
        )}
      </div>
    );
  };

  const renderMediaSection = () => {
    const count = post.media.length;
    if (count === 0) return null;

    if (count === 1) {
      const single = post.media[0];
      if (single.type === 'video') {
        return (
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-lg border border-[#E5E7EB] bg-[#141A21] overflow-hidden"
          >
            <video
              src={getVideoPreviewSrc(single.url)}
              poster={getVideoPosterUrl(single.url)}
              controls
              preload="metadata"
              playsInline
              className="w-full max-h-520 object-contain mx-auto block bg-black"
            />
          </div>
        );
      }
      return (
        <div
          onClick={(e) => openImagePreview(e, single.url)}
          className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] overflow-hidden cursor-pointer w-fit max-w-full"
        >
          <img
            src={single.url}
            alt=""
            loading="lazy"
            className="max-w-full max-h-520 object-contain block"
          />
        </div>
      );
    }

    if (count === 2) {
      return (
        <div className="grid grid-cols-2 gap-2 rounded-lg border border-[#E5E7EB] bg-[#E5E7EB] overflow-hidden">
          {post.media.map((item) => renderMediaTile(item, 0, 'aspect-[4/3]'))}
        </div>
      );
    }

    if (count === 3) {
      return (
        <div className="grid grid-cols-2 gap-2 rounded-lg border border-[#E5E7EB] bg-[#E5E7EB] overflow-hidden">
          <div className="col-span-2">{renderMediaTile(post.media[0], 0, 'aspect-[16/9]')}</div>
          {renderMediaTile(post.media[1], 0, 'aspect-[4/3]')}
          {renderMediaTile(post.media[2], 0, 'aspect-[4/3]')}
        </div>
      );
    }

    const visible = post.media.slice(0, 4);
    const remaining = count - 4;
    return (
      <div className="grid grid-cols-2 gap-2 rounded-lg border border-[#E5E7EB] bg-[#E5E7EB] overflow-hidden">
        {visible.map((item, idx) =>
          renderMediaTile(item, idx === 3 ? remaining : 0, 'aspect-[4/3]'),
        )}
      </div>
    );
  };

  const authorMenuItems = useMemo(() => {
    const privacyChildren = POST_PRIVACY_OPTIONS.map((opt) => {
      const isActive = post.privacy === opt.value;
      return {
        key: `privacy-${opt.value}`,
        icon: (
          <span className={isActive ? 'text-primary inline-flex' : 'text-[#374151] inline-flex'}>
            {renderPrivacyIcon(opt.value, 16, 1.9)}
          </span>
        ),
        label: (
          <span className={isActive ? 'text-primary font-medium' : 'text-[#18202A]'}>
            {opt.label}
          </span>
        ),
        onClick: () => {
          if (post.privacy !== opt.value) {
            void updatePost(post._id, { privacy: opt.value });
          }
        },
      };
    });

    return [
      {
        key: 'edit',
        icon: <Pencil size={16} strokeWidth={1.9} className="text-[#374151]" />,
        label: 'Chỉnh sửa bài viết',
        onClick: () => onEdit(post),
      },
      {
        key: 'privacy',
        icon: (
          <span className="text-[#374151] inline-flex">
            {renderPrivacyIcon(post.privacy, 16, 1.9)}
          </span>
        ),
        label: 'Quyền riêng tư',
        children: privacyChildren,
      },
      { type: 'divider' as const },
      {
        key: 'delete',
        icon: <Trash2 size={16} strokeWidth={1.9} />,
        label: 'Xóa bài viết',
        danger: true,
        onClick: () => setDeletePostOpen(true),
      },
    ];
  }, [onEdit, post, updatePost]);

  const handleGoToAuthorProfile = (e: React.MouseEvent) => {
    e.stopPropagation();
    const targetPath = isMine ? '/profile' : `/profile/${post.author._id}`;
    navigate(targetPath);
  };

  return (
    <article
      onClick={handleOpenPost}
      className={`px-16 md:px-20 py-16 bg-white ${
        !isDetail ? 'hover:bg-[#FAFBFD] cursor-pointer transition-colors' : ''
      }`}
    >
      {/* Header tác giả */}
      <div className="flex items-start justify-between gap-10">
        <div className="flex items-center gap-10 min-w-0 flex-1">
          <button
            type="button"
            onClick={handleGoToAuthorProfile}
            className="shrink-0 rounded-full cursor-pointer"
            title={`Xem trang cá nhân ${post.author.displayName}`}
          >
            <Avatar
              name={post.author.displayName}
              src={post.author.avatarUrl}
              size="40"
              round={true}
              maxInitials={2}
              color="var(--color-primary)"
            />
          </button>
          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={handleGoToAuthorProfile}
              className="block max-w-full text-left text-[14.5px] font-medium text-[#18202A] hover:underline truncate leading-snug cursor-pointer"
            >
              {post.author.displayName}
            </button>
            <div className="flex items-center gap-5 text-[12px] font-[450] text-[#5C6672] mt-1">
              <span>{TimeHelper.timeAgo(post.createdAt)}</span>
              <span>·</span>
              <Tooltip title={privacyMeta.label}>
                <span className="inline-flex items-center gap-3">
                  {privacyMeta.icon}
                  {isDetail && <span>{privacyMeta.label}</span>}
                </span>
              </Tooltip>
              {isEdited && (
                <>
                  <span>·</span>
                  <span>Đã chỉnh sửa</span>
                </>
              )}
            </div>
          </div>
        </div>

        {isMine && (
          <div onClick={(e) => e.stopPropagation()}>
            <Dropdown trigger={['click']} placement="bottomRight" menu={{ items: authorMenuItems }}>
              <button
                type="button"
                aria-label="Tùy chọn bài viết"
                className="w-32 h-32 -mr-6 rounded-lg flex items-center justify-center text-[#4B5563] hover:bg-[#EEF2F6] hover:text-[#18202A] cursor-pointer transition-colors shrink-0"
              >
                <MoreHorizontal size={18} strokeWidth={1.7} />
              </button>
            </Dropdown>
          </div>
        )}
      </div>

      {/* Nội dung chữ bài viết */}
      {post.content && (
        <div className="mt-10">
          <p
            className={`m-0 font-normal text-[#18202A] leading-[1.58] whitespace-pre-wrap wrap-break-words ${
              isDetail ? 'text-[15px]' : 'text-[14.5px]'
            } ${isLongContent ? 'line-clamp-6' : ''}`}
          >
            {post.content}
          </p>
          {isLongContent && (
            <span className="inline-block mt-4 text-[13px] font-medium text-primary">
              Xem thêm
            </span>
          )}
        </div>
      )}

      {/* Lưới ảnh/video */}
      {post.media.length > 0 && <div className="mt-12">{renderMediaSection()}</div>}

      {/* Hàng nút tương tác + tóm tắt cảm xúc phẳng */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="mt-12 flex items-center justify-between gap-12 flex-wrap"
      >
        <div className="flex items-center gap-6">
          <div
            className="relative"
            onMouseEnter={openReactionPicker}
            onMouseLeave={scheduleCloseReactionPicker}
          >
            {reactionPickerOpen && (
              <div
                onMouseEnter={openReactionPicker}
                onMouseLeave={scheduleCloseReactionPicker}
                className="absolute bottom-full left-0 pb-6 z-30"
              >
                <div className="bg-white border border-[#D8DEE6] rounded-full px-8 py-5 flex items-center gap-6 animate-in fade-in zoom-in-95 duration-120">
                  {POST_REACTIONS.map((emoji) => {
                    const active = post.myReaction === emoji;
                    return (
                      <button
                        key={emoji}
                        type="button"
                        onClick={(e) => handleSelectReaction(e, emoji)}
                        title={REACTION_LABEL[emoji]}
                        className={`w-30 h-30 rounded-full flex items-center justify-center text-[19px] leading-none cursor-pointer transition-transform hover:scale-125 active:scale-95 ${
                          active ? 'bg-primary/12 scale-110' : ''
                        }`}
                      >
                        {emoji}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() =>
                void reactToPost(post._id, post.myReaction ? post.myReaction : '❤️')
              }
              className={`h-32 px-11 rounded-lg flex items-center justify-center gap-6 text-[13px] font-medium cursor-pointer transition-colors ${
                post.myReaction
                  ? 'bg-primary/10 text-primary hover:bg-primary/15'
                  : 'bg-[#F4F6F9] text-[#374151] hover:bg-[#E9EDF3] hover:text-[#18202A]'
              }`}
            >
              {post.myReaction ? (
                <span className="text-[15px] leading-none">{post.myReaction}</span>
              ) : (
                <Heart size={15.5} strokeWidth={1.65} />
              )}
              <span>
                {post.myReaction ? REACTION_LABEL[post.myReaction] || 'Đã thích' : 'Thích'}
              </span>
              {post.reactionCount > 0 && (
                <span className="tabular-nums opacity-85">· {post.reactionCount}</span>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              if (isDetail) {
                onCommentClick?.();
              } else {
                onOpenDetail?.(post);
              }
            }}
            className="h-32 px-11 rounded-lg bg-[#F4F6F9] text-[#374151] hover:bg-[#E9EDF3] hover:text-[#18202A] flex items-center justify-center gap-6 text-[13px] font-medium cursor-pointer transition-colors"
          >
            <MessageCircle size={15.5} strokeWidth={1.65} />
            <span>Bình luận</span>
            {post.commentCount > 0 && (
              <span className="tabular-nums opacity-85">· {post.commentCount}</span>
            )}
          </button>
        </div>

        {/* Tóm tắt các biểu cảm đã thả */}
        {post.reactionSummary.length > 0 && (
          <div className="flex items-center gap-5 text-[12.5px] font-[450] text-[#5C6672] select-none">
            <span className="inline-flex items-center gap-2">
              {post.reactionSummary.slice(0, 3).map((r) => (
                <span key={r.emoji} className="text-[14px] leading-none">
                  {r.emoji}
                </span>
              ))}
            </span>
            <span className="tabular-nums">{post.reactionCount} cảm xúc</span>
          </div>
        )}
      </div>

      {/* Trình xem ảnh toàn màn hình AntD cho tất cả ảnh trong bài */}
      {imageMedia.length > 0 && (
        <div className="hidden" onClick={(e) => e.stopPropagation()}>
          <Image.PreviewGroup
            preview={{
              open: previewOpen,
              current: previewIndex,
              onOpenChange: (vis) => setPreviewOpen(vis),
              onChange: (curr) => setPreviewIndex(curr),
            }}
          >
            {imageMedia.map((img) => (
              <Image key={img._id} src={img.url} alt="" />
            ))}
          </Image.PreviewGroup>
        </div>
      )}

      {/* Trình phát video toàn màn hình khi bấm video trong lưới nhiều media */}
      {activeVideo && (
        <CustomVideoPlayer src={activeVideo} onClose={() => setActiveVideo(null)} />
      )}

      {/* Hộp thoại xác nhận xóa bài viết phẳng */}
      <ConfirmModal
        open={deletePostOpen}
        title="Xóa bài viết"
        description="Bài viết cùng toàn bộ ảnh, video và bình luận kèm theo sẽ bị xóa vĩnh viễn."
        confirmText="Xóa bài viết"
        danger
        onCancel={() => setDeletePostOpen(false)}
        onConfirm={async () => {
          const ok = await deletePost(post._id);
          if (ok) {
            onDeleted?.();
          }
        }}
      />
    </article>
  );
};

export default PostCard;
