import { create } from 'zustand';
import StoryService from '@/services/story.service';
import useMessageStore from '@/stores/message.store';
import type {
  CreateStoryPayload,
  StoryGroup,
  StoryItem,
  StoryPrivacy,
  StoryReactionSummary,
} from '@/interfaces/story.interface';

interface StoryStoreState {
  groups: StoryGroup[];
  loading: boolean;
  creating: boolean;
  initialized: boolean;
  fetchStories: (options?: { silent?: boolean }) => Promise<void>;
  createStory: (payload: CreateStoryPayload) => Promise<StoryItem | null>;
  markStoryViewed: (storyId: string) => Promise<void>;
  reactToStory: (storyId: string, emoji: string) => Promise<void>;
  updateStoryPrivacy: (storyId: string, privacy: StoryPrivacy) => Promise<boolean>;
  deleteStory: (storyId: string) => Promise<boolean>;
  handleSocketStoryViewed: (payload: { storyId: string; viewCount: number }) => void;
  handleSocketStoryReacted: (payload: {
    storyId: string;
    reactionCount: number;
    reactionSummary: StoryReactionSummary[];
  }) => void;
  handleSocketStoryDeleted: (payload: { storyId: string }) => void;
  clearState: () => void;
}

const useStoryStore = create<StoryStoreState>((set, get) => ({
  groups: [],
  loading: false,
  creating: false,
  initialized: false,

  fetchStories: async (options) => {
    const silent = options?.silent ?? false;
    if (!silent) set({ loading: true });
    try {
      const groups = await StoryService.getStoryFeed();
      set({ groups, initialized: true });
    } catch (error) {
      console.error('Lỗi tải tin nhanh:', error);
    } finally {
      if (!silent) set({ loading: false });
    }
  },

  createStory: async (payload) => {
    set({ creating: true });
    try {
      const { story, author } = await StoryService.createStory(payload);
      set((state) => {
        const existingIdx = state.groups.findIndex((g) => g.author._id === author._id);
        if (existingIdx >= 0) {
          const next = [...state.groups];
          const group = next[existingIdx];
          next[existingIdx] = {
            ...group,
            stories: [...group.stories, story],
            latestAt: story.createdAt,
          };
          return { groups: next };
        }
        return {
          groups: [
            {
              author,
              stories: [story],
              hasUnviewed: false,
              latestAt: story.createdAt,
            },
            ...state.groups,
          ],
        };
      });
      useMessageStore.getState().success('Đã đăng tin nhanh 24h');
      return story;
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } }; message?: string })?.response?.data
          ?.message ||
        (err as { message?: string })?.message ||
        'Không thể đăng tin nhanh.';
      useMessageStore.getState().error(msg);
      return null;
    } finally {
      set({ creating: false });
    }
  },

  markStoryViewed: async (storyId) => {
    const prevGroups = get().groups;
    let targetAlreadyViewed = false;
    for (const g of prevGroups) {
      const found = g.stories.find((s) => s._id === storyId);
      if (found) {
        targetAlreadyViewed = found.isViewedByMe;
        break;
      }
    }
    if (targetAlreadyViewed) return;

    set((state) => ({
      groups: state.groups.map((g) => {
        const hasTarget = g.stories.some((s) => s._id === storyId);
        if (!hasTarget) return g;
        const updatedStories = g.stories.map((s) =>
          s._id === storyId ? { ...s, isViewedByMe: true, viewCount: s.viewCount + 1 } : s,
        );
        return {
          ...g,
          stories: updatedStories,
          hasUnviewed: updatedStories.some((s) => !s.isViewedByMe),
        };
      }),
    }));

    try {
      const res = await StoryService.markViewed(storyId);
      set((state) => ({
        groups: state.groups.map((g) => ({
          ...g,
          stories: g.stories.map((s) =>
            s._id === storyId ? { ...s, isViewedByMe: true, viewCount: res.viewCount } : s,
          ),
        })),
      }));
    } catch {
      // Giữ trạng thái đã xem ở UI để tránh lặp lại API liên tục
    }
  },

  reactToStory: async (storyId, emoji) => {
    const prevGroups = get().groups;

    set((state) => ({
      groups: state.groups.map((g) => ({
        ...g,
        stories: g.stories.map((s) => {
          if (s._id !== storyId) return s;
          const nextEmoji = s.myReaction === emoji ? null : emoji;
          return { ...s, myReaction: nextEmoji };
        }),
      })),
    }));

    try {
      const res = await StoryService.reactStory(storyId, emoji);
      set((state) => ({
        groups: state.groups.map((g) => ({
          ...g,
          stories: g.stories.map((s) =>
            s._id === storyId
              ? {
                  ...s,
                  myReaction: res.myReaction,
                  reactionCount: res.reactionCount,
                  reactionSummary: res.reactionSummary,
                }
              : s,
          ),
        })),
      }));
    } catch (err: unknown) {
      set({ groups: prevGroups });
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Không thể thả cảm xúc.';
      useMessageStore.getState().error(msg);
    }
  },

  updateStoryPrivacy: async (storyId, privacy) => {
    try {
      await StoryService.updatePrivacy(storyId, privacy);
      set((state) => ({
        groups: state.groups.map((g) => ({
          ...g,
          stories: g.stories.map((s) => (s._id === storyId ? { ...s, privacy } : s)),
        })),
      }));
      useMessageStore.getState().success('Đã cập nhật quyền riêng tư');
      return true;
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Không thể cập nhật quyền riêng tư.';
      useMessageStore.getState().error(msg);
      return false;
    }
  },

  deleteStory: async (storyId) => {
    try {
      await StoryService.deleteStory(storyId);
      set((state) => ({
        groups: state.groups
          .map((g) => ({
            ...g,
            stories: g.stories.filter((s) => s._id !== storyId),
          }))
          .filter((g) => g.stories.length > 0),
      }));
      useMessageStore.getState().success('Đã xóa tin nhanh');
      return true;
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Không thể xóa tin nhanh.';
      useMessageStore.getState().error(msg);
      return false;
    }
  },

  handleSocketStoryViewed: ({ storyId, viewCount }) => {
    set((state) => ({
      groups: state.groups.map((g) => ({
        ...g,
        stories: g.stories.map((s) => (s._id === storyId ? { ...s, viewCount } : s)),
      })),
    }));
  },

  handleSocketStoryReacted: ({ storyId, reactionCount, reactionSummary }) => {
    set((state) => ({
      groups: state.groups.map((g) => ({
        ...g,
        stories: g.stories.map((s) =>
          s._id === storyId ? { ...s, reactionCount, reactionSummary } : s,
        ),
      })),
    }));
  },

  handleSocketStoryDeleted: ({ storyId }) => {
    set((state) => ({
      groups: state.groups
        .map((g) => ({
          ...g,
          stories: g.stories.filter((s) => s._id !== storyId),
        }))
        .filter((g) => g.stories.length > 0),
    }));
  },

  clearState: () => {
    set({ groups: [], loading: false, creating: false, initialized: false });
  },
}));

export default useStoryStore;
