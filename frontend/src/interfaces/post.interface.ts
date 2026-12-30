export type PostPrivacy = 'public' | 'friends' | 'only_me';
export type PostFilter = 'all' | 'friends' | 'public' | 'mine';
export type PostMediaType = 'image' | 'video';

export const POST_REACTIONS = ['❤️', '😆', '😮', '😢', '😠', '👍'] as const;
export const MAX_POST_MEDIA = 10;

export const POST_PRIVACY_OPTIONS: Array<{
  value: PostPrivacy;
  label: string;
  description: string;
}> = [
  {
    value: 'friends',
    label: 'Bạn bè',
    description: 'Chỉ bạn bè trên Vietalk mới xem được',
  },
  {
    value: 'public',
    label: 'Công khai',
    description: 'Mọi người trên Vietalk đều có thể xem',
  },
  {
    value: 'only_me',
    label: 'Chỉ mình tôi',
    description: 'Chỉ riêng bạn nhìn thấy bài viết này',
  },
];

export interface PostAuthor {
  _id: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
}

export interface PostMediaItem {
  _id: string;
  type: PostMediaType;
  url: string;
  publicId?: string;
  order: number;
}

export interface PostMediaUploadPayload {
  type: PostMediaType;
  url: string;
  publicId?: string;
}

export interface PostReactionSummary {
  emoji: string;
  count: number;
}

export interface PostCommentItem {
  _id: string;
  postId: string;
  author: PostAuthor;
  content: string;
  createdAt: string;
}

export interface PostItem {
  _id: string;
  author: PostAuthor;
  content: string;
  privacy: PostPrivacy;
  media: PostMediaItem[];
  createdAt: string;
  updatedAt: string;
  myReaction: string | null;
  reactionCount: number;
  reactionSummary: PostReactionSummary[];
  commentCount: number;
}

export interface CreatePostPayload {
  content?: string;
  privacy: PostPrivacy;
  media?: PostMediaUploadPayload[];
}

export interface UpdatePostPayload {
  content?: string;
  privacy?: PostPrivacy;
  keepMediaIds?: string[];
  newMedia?: PostMediaUploadPayload[];
}
