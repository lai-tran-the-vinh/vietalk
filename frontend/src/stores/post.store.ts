import { create } from 'zustand';
import PostService from '@/services/post.service';
import useMessageStore from './message.store';
import type {
  CreatePostPayload,
  PostCommentItem,
  PostFilter,
  PostItem,
  PostReactionSummary,
  UpdatePostPayload,
} from '@/interfaces/post.interface';

interface PostStoreState {
  posts: PostItem[];
  detailPost: PostItem | null;
  detailLoading: boolean;
  filter: PostFilter;
  nextCursor: string | null;
  hasMore: boolean;
  loading: boolean;
  loadingMore: boolean;
  creating: boolean;

  profileAuthorId: string | null;
  profilePosts: PostItem[];
  profileNextCursor: string | null;
  profileHasMore: boolean;
  profileLoading: boolean;
  profileLoadingMore: boolean;

  commentsByPost: Record<string, PostCommentItem[]>;
  commentsLoadingByPost: Record<string, boolean>;
  commentsLoadedByPost: Record<string, boolean>;

  fetchFeed: (filter?: PostFilter, options?: { silent?: boolean }) => Promise<void>;
  fetchPostById: (postId: string) => Promise<PostItem | null>;
  clearDetailPost: () => void;
  loadMore: () => Promise<void>;

  fetchProfilePosts: (authorId: string, options?: { silent?: boolean }) => Promise<void>;
  loadMoreProfilePosts: () => Promise<void>;

  createPost: (payload: CreatePostPayload) => Promise<boolean>;
  updatePost: (postId: string, payload: UpdatePostPayload) => Promise<boolean>;
  deletePost: (postId: string) => Promise<boolean>;
  reactToPost: (postId: string, emoji: string) => Promise<void>;
  fetchComments: (postId: string, options?: { force?: boolean }) => Promise<void>;
  addComment: (postId: string, content: string) => Promise<boolean>;
  deleteComment: (postId: string, commentId: string) => Promise<boolean>;

  handleSocketPostChanged: () => void;
  handleSocketPostDeleted: (payload: { postId: string }) => void;
  handleSocketPostReacted: (payload: {
    postId: string;
    reactionCount: number;
    reactionSummary: PostReactionSummary[];
  }) => void;
  handleSocketPostCommented: (payload: {
    postId: string;
    comment: PostCommentItem;
    commentCount: number;
  }) => void;
  handleSocketPostCommentDeleted: (payload: {
    postId: string;
    commentId: string;
    commentCount: number;
  }) => void;
  clearState: () => void;
}

const matchesFilter = (post: PostItem, filter: PostFilter): boolean => {
  if (filter === 'all' || filter === 'mine') return true;
  return post.privacy === filter;
};

const computeOptimisticReactions = (
  currentSummary: PostReactionSummary[],
  currentCount: number,
  prevEmoji: string | null,
  clickedEmoji: string,
): {
  myReaction: string | null;
  reactionCount: number;
  reactionSummary: PostReactionSummary[];
} => {
  const map = new Map<string, number>();
  for (const item of currentSummary) {
    map.set(item.emoji, item.count);
  }

  let nextCount = currentCount;
  let nextMyReaction: string | null = clickedEmoji;

  if (prevEmoji === clickedEmoji) {
    nextMyReaction = null;
    nextCount = Math.max(0, currentCount - 1);
    const prevVal = (map.get(clickedEmoji) || 1) - 1;
    if (prevVal <= 0) map.delete(clickedEmoji);
    else map.set(clickedEmoji, prevVal);
  } else {
    if (prevEmoji) {
      const prevVal = (map.get(prevEmoji) || 1) - 1;
      if (prevVal <= 0) map.delete(prevEmoji);
      else map.set(prevEmoji, prevVal);
    } else {
      nextCount = currentCount + 1;
    }
    map.set(clickedEmoji, (map.get(clickedEmoji) || 0) + 1);
  }

  const nextSummary = Array.from(map.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([emoji, count]) => ({ emoji, count }));

  return {
    myReaction: nextMyReaction,
    reactionCount: nextCount,
    reactionSummary: nextSummary,
  };
};

let activeFeedRequestId = 0;
let activeProfileRequestId = 0;

const usePostStore = create<PostStoreState>((set, get) => ({
  posts: [],
  detailPost: null,
  detailLoading: false,
  filter: 'all',
  nextCursor: null,
  hasMore: false,
  loading: false,
  loadingMore: false,
  creating: false,

  profileAuthorId: null,
  profilePosts: [],
  profileNextCursor: null,
  profileHasMore: false,
  profileLoading: false,
  profileLoadingMore: false,

  commentsByPost: {},
  commentsLoadingByPost: {},
  commentsLoadedByPost: {},

  fetchFeed: async (nextFilter, options) => {
    const targetFilter = nextFilter ?? get().filter;
    const silent = Boolean(options?.silent);
    const requestId = ++activeFeedRequestId;

    if (!silent) {
      const filterChanged = targetFilter !== get().filter;
      set({
        filter: targetFilter,
        loading: true,
        ...(filterChanged ? { posts: [], nextCursor: null, hasMore: false } : {}),
      });
    }

    try {
      const { posts, nextCursor } = await PostService.getFeed({
        filter: targetFilter,
        limit: 10,
      });

      if (requestId !== activeFeedRequestId) return;

      set({
        posts,
        filter: targetFilter,
        nextCursor,
        hasMore: Boolean(nextCursor),
        loading: false,
      });
    } catch (err) {
      if (requestId !== activeFeedRequestId) return;
      console.error('Lỗi tải bảng tin bài viết:', err);
      if (!silent) {
        set({ loading: false });
      }
    }
  },

  fetchProfilePosts: async (authorId, options) => {
    const silent = Boolean(options?.silent);
    const requestId = ++activeProfileRequestId;
    const authorChanged = authorId !== get().profileAuthorId;

    if (!silent || authorChanged) {
      set({
        profileAuthorId: authorId,
        profileLoading: !silent || authorChanged,
        ...(authorChanged
          ? { profilePosts: [], profileNextCursor: null, profileHasMore: false }
          : {}),
      });
    }

    try {
      const { posts, nextCursor } = await PostService.getFeed({
        authorId,
        limit: 10,
      });

      if (requestId !== activeProfileRequestId) return;

      set({
        profileAuthorId: authorId,
        profilePosts: posts,
        profileNextCursor: nextCursor,
        profileHasMore: Boolean(nextCursor),
        profileLoading: false,
      });
    } catch (err) {
      if (requestId !== activeProfileRequestId) return;
      console.error('Lỗi tải bài viết trang cá nhân:', err);
      set({ profileLoading: false });
    }
  },

  loadMoreProfilePosts: async () => {
    const { profileLoadingMore, profileHasMore, profileNextCursor, profileAuthorId } = get();
    if (profileLoadingMore || !profileHasMore || !profileNextCursor || !profileAuthorId) return;

    set({ profileLoadingMore: true });
    try {
      const { posts: morePosts, nextCursor: updatedCursor } = await PostService.getFeed({
        authorId: profileAuthorId,
        cursor: profileNextCursor,
        limit: 10,
      });

      set((state) => {
        const existingIds = new Set(state.profilePosts.map((p) => p._id));
        const unique = morePosts.filter((p) => !existingIds.has(p._id));
        return {
          profilePosts: [...state.profilePosts, ...unique],
          profileNextCursor: updatedCursor,
          profileHasMore: Boolean(updatedCursor),
          profileLoadingMore: false,
        };
      });
    } catch (err) {
      console.error('Lỗi tải thêm bài viết trang cá nhân:', err);
      set({ profileLoadingMore: false });
    }
  },

  fetchPostById: async (postId) => {
    const existing =
      get().posts.find((p) => p._id === postId) ||
      get().profilePosts.find((p) => p._id === postId) ||
      null;
    if (existing) {
      set({ detailPost: existing, detailLoading: false });
      return existing;
    }

    set({ detailLoading: true, detailPost: null });
    try {
      const post = await PostService.getPostById(postId);
      set({ detailPost: post, detailLoading: false });
      return post;
    } catch {
      set({ detailPost: null, detailLoading: false });
      return null;
    }
  },

  clearDetailPost: () => {
    set({ detailPost: null, detailLoading: false });
  },

  loadMore: async () => {
    const { loadingMore, hasMore, nextCursor, filter } = get();
    if (loadingMore || !hasMore || !nextCursor) return;

    set({ loadingMore: true });
    try {
      const { posts: morePosts, nextCursor: updatedCursor } = await PostService.getFeed({
        filter,
        cursor: nextCursor,
        limit: 10,
      });

      set((state) => {
        const existingIds = new Set(state.posts.map((p) => p._id));
        const unique = morePosts.filter((p) => !existingIds.has(p._id));
        return {
          posts: [...state.posts, ...unique],
          nextCursor: updatedCursor,
          hasMore: Boolean(updatedCursor),
          loadingMore: false,
        };
      });
    } catch (err) {
      console.error('Lỗi tải thêm bài viết:', err);
      set({ loadingMore: false });
    }
  },

  createPost: async (payload) => {
    const toast = useMessageStore.getState();
    set({ creating: true });
    try {
      const { post } = await PostService.createPost(payload);
      set((state) => {
        const nextPosts = matchesFilter(post, state.filter)
          ? [post, ...state.posts.filter((p) => p._id !== post._id)]
          : state.posts;
        const nextProfilePosts =
          state.profileAuthorId && String(state.profileAuthorId) === String(post.author._id)
            ? [post, ...state.profilePosts.filter((p) => p._id !== post._id)]
            : state.profilePosts;
        return { posts: nextPosts, profilePosts: nextProfilePosts };
      });
      toast.success('Đã đăng bài viết.');
      return true;
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        (err instanceof Error ? err.message : 'Không thể đăng bài viết.');
      toast.error(msg);
      return false;
    } finally {
      set({ creating: false });
    }
  },

  updatePost: async (postId, payload) => {
    const toast = useMessageStore.getState();
    try {
      const { post } = await PostService.updatePost(postId, payload);
      set((state) => {
        const nextDetail = state.detailPost?._id === postId ? post : state.detailPost;
        const nextProfilePosts = state.profilePosts.map((p) => (p._id === postId ? post : p));
        if (!matchesFilter(post, state.filter)) {
          return {
            posts: state.posts.filter((p) => p._id !== postId),
            profilePosts: nextProfilePosts,
            detailPost: nextDetail,
          };
        }
        return {
          posts: state.posts.map((p) => (p._id === postId ? post : p)),
          profilePosts: nextProfilePosts,
          detailPost: nextDetail,
        };
      });
      toast.success('Đã cập nhật bài viết.');
      return true;
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Không thể cập nhật bài viết.';
      toast.error(msg);
      return false;
    }
  },

  deletePost: async (postId) => {
    const toast = useMessageStore.getState();
    try {
      await PostService.deletePost(postId);
      set((state) => {
        const nextComments = { ...state.commentsByPost };
        const nextLoaded = { ...state.commentsLoadedByPost };
        delete nextComments[postId];
        delete nextLoaded[postId];
        return {
          posts: state.posts.filter((p) => p._id !== postId),
          profilePosts: state.profilePosts.filter((p) => p._id !== postId),
          detailPost: state.detailPost?._id === postId ? null : state.detailPost,
          commentsByPost: nextComments,
          commentsLoadedByPost: nextLoaded,
        };
      });
      toast.success('Đã xóa bài viết.');
      return true;
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Không thể xóa bài viết.';
      toast.error(msg);
      return false;
    }
  },

  reactToPost: async (postId, emoji) => {
    const target =
      get().posts.find((p) => p._id === postId) ||
      get().profilePosts.find((p) => p._id === postId) ||
      (get().detailPost?._id === postId ? get().detailPost : null);
    if (!target) return;

    const prevSnapshot = {
      myReaction: target.myReaction,
      reactionCount: target.reactionCount,
      reactionSummary: target.reactionSummary,
    };

    const optimistic = computeOptimisticReactions(
      target.reactionSummary,
      target.reactionCount,
      target.myReaction,
      emoji,
    );

    set((state) => ({
      posts: state.posts.map((p) => (p._id === postId ? { ...p, ...optimistic } : p)),
      profilePosts: state.profilePosts.map((p) => (p._id === postId ? { ...p, ...optimistic } : p)),
      detailPost:
        state.detailPost?._id === postId
          ? { ...state.detailPost, ...optimistic }
          : state.detailPost,
    }));

    try {
      const res = await PostService.reactPost(postId, emoji);
      const synced = {
        myReaction: res.myReaction,
        reactionCount: res.reactionCount,
        reactionSummary: res.reactionSummary,
      };
      set((state) => ({
        posts: state.posts.map((p) => (p._id === postId ? { ...p, ...synced } : p)),
        profilePosts: state.profilePosts.map((p) => (p._id === postId ? { ...p, ...synced } : p)),
        detailPost:
          state.detailPost?._id === postId
            ? { ...state.detailPost, ...synced }
            : state.detailPost,
      }));
    } catch {
      set((state) => ({
        posts: state.posts.map((p) => (p._id === postId ? { ...p, ...prevSnapshot } : p)),
        profilePosts: state.profilePosts.map((p) =>
          p._id === postId ? { ...p, ...prevSnapshot } : p,
        ),
        detailPost:
          state.detailPost?._id === postId
            ? { ...state.detailPost, ...prevSnapshot }
            : state.detailPost,
      }));
    }
  },

  fetchComments: async (postId, options) => {
    if (!options?.force && get().commentsLoadedByPost[postId]) return;
    if (get().commentsLoadingByPost[postId]) return;

    set((state) => ({
      commentsLoadingByPost: { ...state.commentsLoadingByPost, [postId]: true },
    }));

    try {
      const list = await PostService.getComments(postId);
      set((state) => ({
        commentsByPost: { ...state.commentsByPost, [postId]: list },
        commentsLoadedByPost: { ...state.commentsLoadedByPost, [postId]: true },
        commentsLoadingByPost: { ...state.commentsLoadingByPost, [postId]: false },
      }));
    } catch (err) {
      console.error('Lỗi tải bình luận:', err);
      set((state) => ({
        commentsLoadingByPost: { ...state.commentsLoadingByPost, [postId]: false },
      }));
    }
  },

  addComment: async (postId, content) => {
    const trimmed = content.trim();
    if (!trimmed) return false;

    const toast = useMessageStore.getState();
    try {
      const { comment, commentCount } = await PostService.createComment(postId, trimmed);
      set((state) => {
        const existing = state.commentsByPost[postId] || [];
        const hasAlready = existing.some((c) => c._id === comment._id);
        return {
          posts: state.posts.map((p) => (p._id === postId ? { ...p, commentCount } : p)),
          profilePosts: state.profilePosts.map((p) =>
            p._id === postId ? { ...p, commentCount } : p,
          ),
          detailPost:
            state.detailPost?._id === postId
              ? { ...state.detailPost, commentCount }
              : state.detailPost,
          commentsByPost: {
            ...state.commentsByPost,
            [postId]: hasAlready ? existing : [...existing, comment],
          },
          commentsLoadedByPost: { ...state.commentsLoadedByPost, [postId]: true },
        };
      });
      return true;
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Không thể gửi bình luận.';
      toast.error(msg);
      return false;
    }
  },

  deleteComment: async (postId, commentId) => {
    const toast = useMessageStore.getState();
    try {
      const { commentCount } = await PostService.deleteComment(postId, commentId);
      set((state) => ({
        posts: state.posts.map((p) => (p._id === postId ? { ...p, commentCount } : p)),
        profilePosts: state.profilePosts.map((p) =>
          p._id === postId ? { ...p, commentCount } : p,
        ),
        detailPost:
          state.detailPost?._id === postId
            ? { ...state.detailPost, commentCount }
            : state.detailPost,
        commentsByPost: {
          ...state.commentsByPost,
          [postId]: (state.commentsByPost[postId] || []).filter((c) => c._id !== commentId),
        },
      }));
      return true;
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Không thể xóa bình luận.';
      toast.error(msg);
      return false;
    }
  },

  handleSocketPostChanged: () => {
    void get().fetchFeed(get().filter, { silent: true });
    const profileAuthorId = get().profileAuthorId;
    if (profileAuthorId) {
      void get().fetchProfilePosts(profileAuthorId, { silent: true });
    }
  },

  handleSocketPostDeleted: ({ postId }) => {
    set((state) => {
      const nextComments = { ...state.commentsByPost };
      delete nextComments[postId];
      return {
        posts: state.posts.filter((p) => p._id !== postId),
        profilePosts: state.profilePosts.filter((p) => p._id !== postId),
        detailPost: state.detailPost?._id === postId ? null : state.detailPost,
        commentsByPost: nextComments,
      };
    });
  },

  handleSocketPostReacted: ({ postId, reactionCount, reactionSummary }) => {
    set((state) => ({
      posts: state.posts.map((p) =>
        p._id === postId ? { ...p, reactionCount, reactionSummary } : p,
      ),
      profilePosts: state.profilePosts.map((p) =>
        p._id === postId ? { ...p, reactionCount, reactionSummary } : p,
      ),
      detailPost:
        state.detailPost?._id === postId
          ? { ...state.detailPost, reactionCount, reactionSummary }
          : state.detailPost,
    }));
  },

  handleSocketPostCommented: ({ postId, comment, commentCount }) => {
    set((state) => {
      const loaded = state.commentsLoadedByPost[postId];
      const existing = state.commentsByPost[postId] || [];
      const hasAlready = existing.some((c) => c._id === comment._id);

      return {
        posts: state.posts.map((p) => (p._id === postId ? { ...p, commentCount } : p)),
        profilePosts: state.profilePosts.map((p) =>
          p._id === postId ? { ...p, commentCount } : p,
        ),
        detailPost:
          state.detailPost?._id === postId
            ? { ...state.detailPost, commentCount }
            : state.detailPost,
        ...(loaded
          ? {
              commentsByPost: {
                ...state.commentsByPost,
                [postId]: hasAlready ? existing : [...existing, comment],
              },
            }
          : {}),
      };
    });
  },

  handleSocketPostCommentDeleted: ({ postId, commentId, commentCount }) => {
    set((state) => ({
      posts: state.posts.map((p) => (p._id === postId ? { ...p, commentCount } : p)),
      profilePosts: state.profilePosts.map((p) =>
        p._id === postId ? { ...p, commentCount } : p,
      ),
      detailPost:
        state.detailPost?._id === postId
          ? { ...state.detailPost, commentCount }
          : state.detailPost,
      ...(state.commentsByPost[postId]
        ? {
            commentsByPost: {
              ...state.commentsByPost,
              [postId]: state.commentsByPost[postId].filter((c) => c._id !== commentId),
            },
          }
        : {}),
    }));
  },

  clearState: () => {
    activeFeedRequestId++;
    activeProfileRequestId++;
    set({
      posts: [],
      detailPost: null,
      detailLoading: false,
      filter: 'all',
      nextCursor: null,
      hasMore: false,
      loading: false,
      loadingMore: false,
      creating: false,
      profileAuthorId: null,
      profilePosts: [],
      profileNextCursor: null,
      profileHasMore: false,
      profileLoading: false,
      profileLoadingMore: false,
      commentsByPost: {},
      commentsLoadingByPost: {},
      commentsLoadedByPost: {},
    });
  },
}));

export default usePostStore;
