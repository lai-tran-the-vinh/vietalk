export type StoryPrivacy = 'public' | 'friends' | 'only_me';

export type StoryMediaType = 'image' | 'video' | 'text';

export type StoryBackgroundKey =
  | 'ocean'
  | 'emerald'
  | 'slate'
  | 'indigo'
  | 'amber'
  | 'rose';

export interface StoryBackgroundPreset {
  key: StoryBackgroundKey;
  label: string;
  bg: string;
}

export const STORY_BACKGROUNDS: StoryBackgroundPreset[] = [
  { key: 'ocean', label: 'Xanh biển', bg: '#006994' },
  { key: 'emerald', label: 'Ngọc bích', bg: '#0F766E' },
  { key: 'slate', label: 'Xám than', bg: '#1E293B' },
  { key: 'indigo', label: 'Chàm', bg: '#3730A3' },
  { key: 'amber', label: 'Hổ phách', bg: '#B45309' },
  { key: 'rose', label: 'Hồng mận', bg: '#BE185D' },
];

export const getStoryBackgroundColor = (key?: string): string => {
  return STORY_BACKGROUNDS.find((item) => item.key === key)?.bg || '#006994';
};

export const STORY_REACTIONS = ['❤️', '😆', '😮', '😢', '😠', '👍'] as const;

export const STORY_PRIVACY_OPTIONS: Array<{
  value: StoryPrivacy;
  label: string;
  description: string;
}> = [
  {
    value: 'friends',
    label: 'Bạn bè',
    description: 'Chỉ bạn bè trên Vietalk có thể xem',
  },
  {
    value: 'public',
    label: 'Công khai',
    description: 'Bất kỳ ai trên Vietalk đều có thể xem',
  },
  {
    value: 'only_me',
    label: 'Chỉ mình tôi',
    description: 'Chỉ riêng bạn mới nhìn thấy tin này',
  },
];

export interface StoryAuthor {
  _id: string;
  username?: string;
  displayName: string;
  avatarUrl?: string;
  lastOnlineAt?: string;
}

export interface StoryReactionSummary {
  emoji: string;
  count: number;
}

export interface StoryItem {
  _id: string;
  authorId: string;
  type: StoryMediaType;
  privacy: StoryPrivacy;
  mediaUrl?: string;
  caption: string;
  backgroundStyle?: StoryBackgroundKey | string;
  duration?: number;
  expiresAt: string;
  createdAt: string;
  isViewedByMe: boolean;
  viewCount: number;
  myReaction: string | null;
  reactionCount: number;
  reactionSummary: StoryReactionSummary[];
}

export interface StoryGroup {
  author: StoryAuthor;
  stories: StoryItem[];
  hasUnviewed: boolean;
  latestAt: string;
}

export interface StoryViewerItem {
  _id: string;
  username?: string;
  displayName: string;
  avatarUrl?: string;
  viewedAt: string;
  emoji: string | null;
}

export interface CreateStoryPayload {
  type: StoryMediaType;
  privacy: StoryPrivacy;
  mediaUrl?: string;
  mediaPublicId?: string;
  caption?: string;
  backgroundStyle?: StoryBackgroundKey;
  duration?: number;
}
