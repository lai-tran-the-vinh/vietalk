import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import Avatar from 'react-avatar';
import { MessageCircle, SendHorizontal } from 'lucide-react';
import TimeHelper from '@/helpers/time.helper';
import useAuthenticationStore from '@/stores/authentication.store';
import usePostStore from '@/stores/post.store';
import PostCard, { PostCardSkeleton } from './post-card.component';
import ConfirmModal from './confirm-modal.component';
import type { PostItem } from '@/interfaces/post.interface';

interface PostDetailViewProps {
  postId: string;
  onBack: () => void;
  onEdit: (post: PostItem) => void;
}

const COMMENT_SKELETONS = ['w-[74%]', 'w-[56%]', 'w-[68%]', 'w-[48%]'];

const PostDetailView: React.FC<PostDetailViewProps> = ({ postId, onBack, onEdit }) => {
  const navigate = useNavigate();
  const user = useAuthenticationStore((s) => s.user);
  const posts = usePostStore((s) => s.posts);
  const profilePosts = usePostStore((s) => s.profilePosts);
  const detailPost = usePostStore((s) => s.detailPost);
  const detailLoading = usePostStore((s) => s.detailLoading);
  const fetchPostById = usePostStore((s) => s.fetchPostById);
  const fetchComments = usePostStore((s) => s.fetchComments);
  const addComment = usePostStore((s) => s.addComment);
  const deleteComment = usePostStore((s) => s.deleteComment);

  const comments = usePostStore((s) => s.commentsByPost[postId]);
  const commentsLoading = usePostStore((s) => Boolean(s.commentsLoadingByPost[postId]));

  const [commentInput, setCommentInput] = useState('');
  const [sendingComment, setSendingComment] = useState(false);
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const post =
    posts.find((p) => p._id === postId) ||
    profilePosts.find((p) => p._id === postId) ||
    (detailPost?._id === postId ? detailPost : null);

  useEffect(() => {
    void fetchPostById(postId);
    void fetchComments(postId);
  }, [postId, fetchPostById, fetchComments]);

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentInput.trim() || sendingComment) return;
    setSendingComment(true);
    const ok = await addComment(postId, commentInput);
    if (ok) {
      setCommentInput('');
    }
    setSendingComment(false);
  };

  const currentUserDisplayName = user?.displayName || user?.username || 'Bạn';

  if (detailLoading && !post) {
    return (
      <div className="flex-1 flex flex-col">
        <PostCardSkeleton />
        <div className="border-t border-[#E5E7EB] px-16 md:px-20 py-14 flex flex-col gap-12">
          {COMMENT_SKELETONS.slice(0, 3).map((w, idx) => (
            <div key={idx} className="flex items-start gap-10 animate-pulse">
              <div className="w-34 h-34 rounded-full bg-[#E5E7EB] shrink-0" />
              <div className="flex-1 flex flex-col gap-6 pt-2">
                <div className="w-116 h-12 rounded-full bg-[#E5E7EB]" />
                <div className={`${w} h-12 rounded-full bg-[#EEF2F6]`} />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!post) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center px-20 py-48 select-none">
        <div className="text-[15.5px] font-medium text-[#18202A]">
          Bài viết không tồn tại hoặc đã bị xóa
        </div>
        <p className="text-[13.5px] font-[450] text-[#4B5563] mt-6 mb-16 max-w-340 leading-relaxed">
          Nội dung này có thể đã bị tác giả gỡ bỏ hoặc thay đổi quyền riêng tư.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="h-36 px-16 rounded-lg border border-[#D8DEE6] bg-white hover:bg-[#F3F4F6] text-[13.5px] font-medium text-[#18202A] cursor-pointer transition-colors"
        >
          Quay lại Bảng tin
        </button>
      </div>
    );
  }

  const isPostAuthor = String(post.author._id) === String(user?._id);

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Vùng cuộn: Chi tiết bài viết + Danh sách bình luận */}
      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
        <PostCard
          post={post}
          mode="detail"
          onEdit={onEdit}
          onCommentClick={() => inputRef.current?.focus()}
          onDeleted={onBack}
        />

        {/* Đường kẻ ngăn cách sang phần Bình luận */}
        <div className="border-t border-[#E5E7EB]">
          <div className="px-16 md:px-20 py-11 border-b border-[#F1F5F9] flex items-center gap-7 text-[13.5px] font-medium text-[#18202A] select-none">
            <MessageCircle size={15.5} strokeWidth={1.65} className="text-[#4B5563]" />
            <span>Bình luận ({post.commentCount})</span>
          </div>

          {commentsLoading ? (
            <div className="px-16 md:px-20 py-12 flex flex-col divide-y divide-[#F1F5F9]">
              {COMMENT_SKELETONS.map((widthClass, idx) => (
                <div key={idx} className="py-12 first:pt-2 flex items-start gap-10 animate-pulse">
                  <div className="w-34 h-34 rounded-full bg-[#E5E7EB] shrink-0" />
                  <div className="flex-1 flex flex-col gap-6 pt-2">
                    <div className="w-116 h-12 rounded-full bg-[#E5E7EB]" />
                    <div className={`${widthClass} h-12 rounded-full bg-[#EEF2F6]`} />
                  </div>
                </div>
              ))}
            </div>
          ) : !comments || comments.length === 0 ? (
            <div className="px-20 py-36 text-center text-[13.5px] font-[450] text-[#5C6672] select-none">
              Chưa có bình luận nào. Hãy viết bình luận đầu tiên bên dưới!
            </div>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {comments.map((comment) => {
                const canDeleteComment =
                  String(comment.author._id) === String(user?._id) || isPostAuthor;
                return (
                  <div
                    key={comment._id}
                    className="px-16 md:px-20 py-12 flex items-start gap-10"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          String(comment.author._id) === String(user?._id)
                            ? '/profile'
                            : `/profile/${comment.author._id}`,
                        )
                      }
                      className="shrink-0 mt-1 rounded-full cursor-pointer"
                    >
                      <Avatar
                        name={comment.author.displayName}
                        src={comment.author.avatarUrl}
                        size="34"
                        round={true}
                        maxInitials={2}
                        color="var(--color-primary)"
                      />
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-8">
                        <div className="flex items-center gap-6 min-w-0">
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                String(comment.author._id) === String(user?._id)
                                  ? '/profile'
                                  : `/profile/${comment.author._id}`,
                              )
                            }
                            className="text-[13.5px] font-medium text-[#18202A] hover:underline truncate leading-snug cursor-pointer"
                          >
                            {comment.author.displayName}
                          </button>
                          <span className="text-[12px] font-[450] text-[#5C6672] shrink-0">
                            · {TimeHelper.timeAgo(comment.createdAt)}
                          </span>
                        </div>
                        {canDeleteComment && (
                          <button
                            type="button"
                            onClick={() => setDeletingCommentId(comment._id)}
                            className="text-[12px] font-[450] text-[#5C6672] hover:text-[#C83232] cursor-pointer transition-colors shrink-0"
                          >
                            Xóa
                          </button>
                        )}
                      </div>
                      <p className="m-0 mt-4 text-[14px] font-normal text-[#18202A] leading-normal whitespace-pre-wrap wrap-break-words">
                        {comment.content}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Thanh nhập bình luận ghim gọn ở đáy cột */}
      <form
        onSubmit={(e) => void handleSubmitComment(e)}
        className="px-14 md:px-20 py-10 border-t border-[#E5E7EB] bg-white flex items-center gap-10 shrink-0"
      >
        <Avatar
          name={currentUserDisplayName}
          src={user?.avatarUrl}
          size="34"
          round={true}
          maxInitials={2}
          color="var(--color-primary)"
          className="shrink-0"
        />
        <div className="flex-1 min-w-0 flex items-center gap-6 bg-[#F3F5F8] border border-transparent focus-within:bg-white focus-within:border-primary/65 rounded-full pl-14 pr-4 h-38 transition-colors">
          <input
            ref={inputRef}
            type="text"
            value={commentInput}
            disabled={sendingComment}
            maxLength={1000}
            spellCheck={false}
            onChange={(e) => setCommentInput(e.target.value)}
            placeholder="Viết bình luận..."
            className="flex-1 min-w-0 bg-transparent border-0 outline-none text-[13.5px] font-normal text-[#18202A] placeholder:text-[#5C6672]"
          />
          <button
            type="submit"
            disabled={!commentInput.trim() || sendingComment}
            aria-label="Gửi bình luận"
            className="w-30 h-30 rounded-full flex items-center justify-center text-primary hover:bg-primary/10 disabled:text-[#94A3B8] disabled:hover:bg-transparent cursor-pointer disabled:cursor-not-allowed transition-colors shrink-0"
          >
            <SendHorizontal size={16} strokeWidth={1.75} />
          </button>
        </div>
      </form>

      <ConfirmModal
        open={deletingCommentId !== null}
        title="Xóa bình luận"
        description="Bạn có chắc muốn xóa bình luận này không?"
        confirmText="Xóa"
        danger
        onCancel={() => setDeletingCommentId(null)}
        onConfirm={async () => {
          if (deletingCommentId) {
            await deleteComment(postId, deletingCommentId);
          }
        }}
      />
    </div>
  );
};

export default PostDetailView;
