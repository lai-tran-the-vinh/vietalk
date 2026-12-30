import api from '@/helpers/axios.helper';
import { compressImage, MAX_FILE_SIZE } from '@/helpers/media.utils';
import type {
  CreatePostPayload,
  PostCommentItem,
  PostFilter,
  PostItem,
  PostMediaUploadPayload,
  PostReactionSummary,
  UpdatePostPayload,
} from '@/interfaces/post.interface';

class PostService {
  static async uploadPostMedia(
    file: File,
    onProgress?: (percent: number) => void,
  ): Promise<PostMediaUploadPayload> {
    if (file.size > MAX_FILE_SIZE) {
      throw new Error('Dung lượng tệp vượt quá giới hạn 50MB.');
    }

    const isVideo = file.type.startsWith('video/');
    let uploadBlob: Blob = file;
    let uploadName = file.name;

    if (!isVideo) {
      try {
        const compressed = await compressImage(file, 1920, 0.86);
        uploadBlob = compressed.blob;
        uploadName = compressed.fileName;
      } catch {
        uploadBlob = file;
      }
    }

    const formData = new FormData();
    formData.append('file', uploadBlob, uploadName);
    formData.append('type', isVideo ? 'post_video' : 'post_image');

    const res = await api.post<{ url: string; publicId?: string }>('/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (evt) => {
        if (evt.total && onProgress) {
          onProgress(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
        }
      },
    });

    onProgress?.(100);
    return {
      type: isVideo ? 'video' : 'image',
      url: res.data.url,
      publicId: res.data.publicId,
    };
  }

  static async getFeed(params: {
    filter?: PostFilter;
    authorId?: string;
    mediaOnly?: boolean;
    cursor?: string | null;
    limit?: number;
  }): Promise<{ posts: PostItem[]; nextCursor: string | null }> {
    const res = await api.get<{ posts: PostItem[]; nextCursor: string | null }>('/post', {
      params: {
        ...(params.authorId ? { authorId: params.authorId } : { filter: params.filter || 'all' }),
        ...(params.mediaOnly ? { mediaOnly: 'true' } : {}),
        ...(params.cursor ? { cursor: params.cursor } : {}),
        ...(params.limit ? { limit: params.limit } : {}),
      },
    });
    return {
      posts: res.data.posts || [],
      nextCursor: res.data.nextCursor ?? null,
    };
  }

  static async getPostById(postId: string): Promise<PostItem> {
    const res = await api.get<{ post: PostItem }>(`/post/${postId}`);
    return res.data.post;
  }

  static async createPost(payload: CreatePostPayload): Promise<{ post: PostItem }> {
    const res = await api.post<{ post: PostItem }>('/post', payload);
    return res.data;
  }

  static async updatePost(
    postId: string,
    payload: UpdatePostPayload,
  ): Promise<{ post: PostItem }> {
    const res = await api.patch<{ post: PostItem }>(`/post/${postId}`, payload);
    return res.data;
  }

  static async deletePost(postId: string): Promise<void> {
    await api.delete(`/post/${postId}`);
  }

  static async reactPost(
    postId: string,
    emoji: string,
  ): Promise<{
    postId: string;
    myReaction: string | null;
    reactionCount: number;
    reactionSummary: PostReactionSummary[];
  }> {
    const res = await api.post<{
      postId: string;
      myReaction: string | null;
      reactionCount: number;
      reactionSummary: PostReactionSummary[];
    }>(`/post/${postId}/react`, { emoji });
    return res.data;
  }

  static async getComments(postId: string): Promise<PostCommentItem[]> {
    const res = await api.get<{ comments: PostCommentItem[] }>(`/post/${postId}/comments`);
    return res.data.comments || [];
  }

  static async createComment(
    postId: string,
    content: string,
  ): Promise<{ comment: PostCommentItem; commentCount: number }> {
    const res = await api.post<{ comment: PostCommentItem; commentCount: number }>(
      `/post/${postId}/comments`,
      { content },
    );
    return res.data;
  }

  static async deleteComment(
    postId: string,
    commentId: string,
  ): Promise<{ postId: string; commentId: string; commentCount: number }> {
    const res = await api.delete<{
      postId: string;
      commentId: string;
      commentCount: number;
    }>(`/post/${postId}/comments/${commentId}`);
    return res.data;
  }
}

export default PostService;
