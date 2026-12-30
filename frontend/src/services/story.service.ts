import api from '@/helpers/axios.helper';
import { compressImage, getVideoDuration, MAX_FILE_SIZE } from '@/helpers/media.utils';
import type {
  CreateStoryPayload,
  StoryAuthor,
  StoryGroup,
  StoryItem,
  StoryPrivacy,
  StoryReactionSummary,
  StoryViewerItem,
} from '@/interfaces/story.interface';

export const MAX_STORY_VIDEO_SECONDS = 60;

class StoryService {
  static async getStoryFeed(): Promise<StoryGroup[]> {
    const res = await api.get<{ groups: StoryGroup[] }>('/story');
    return res.data.groups || [];
  }

  static async uploadStoryMedia(
    file: File,
    kind: 'image' | 'video',
    onProgress?: (percent: number) => void,
  ): Promise<{ url: string; publicId: string; duration?: number }> {
    if (file.size > MAX_FILE_SIZE) {
      throw new Error('Dung lượng tệp vượt quá giới hạn 50MB.');
    }

    let uploadBlob: Blob = file;
    let uploadName = file.name;
    let duration: number | undefined;

    if (kind === 'image') {
      try {
        const compressed = await compressImage(file, 1440, 0.86);
        uploadBlob = compressed.blob;
        uploadName = compressed.fileName;
      } catch {
        uploadBlob = file;
      }
    } else {
      const videoDuration = await getVideoDuration(file);
      if (videoDuration > MAX_STORY_VIDEO_SECONDS) {
        throw new Error(`Video tin nhanh tối đa ${MAX_STORY_VIDEO_SECONDS} giây.`);
      }
      duration = videoDuration || undefined;
    }

    const formData = new FormData();
    formData.append('file', uploadBlob, uploadName);
    formData.append('type', kind === 'video' ? 'story_video' : 'story_image');

    const res = await api.post<{ url: string; publicId: string }>('/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (evt) => {
        if (evt.total && onProgress) {
          onProgress(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
        }
      },
    });

    onProgress?.(100);
    return {
      url: res.data.url,
      publicId: res.data.publicId,
      duration,
    };
  }

  static async createStory(
    payload: CreateStoryPayload,
  ): Promise<{ story: StoryItem; author: StoryAuthor }> {
    const res = await api.post<{ story: StoryItem; author: StoryAuthor }>('/story', payload);
    return res.data;
  }

  static async markViewed(storyId: string): Promise<{ storyId: string; viewCount: number }> {
    const res = await api.post<{ storyId: string; viewCount: number }>(`/story/${storyId}/view`);
    return res.data;
  }

  static async reactStory(
    storyId: string,
    emoji: string,
  ): Promise<{
    storyId: string;
    myReaction: string | null;
    reactionCount: number;
    reactionSummary: StoryReactionSummary[];
  }> {
    const res = await api.post(`/story/${storyId}/react`, { emoji });
    return res.data;
  }

  static async getViewers(storyId: string): Promise<StoryViewerItem[]> {
    const res = await api.get<{ viewers: StoryViewerItem[] }>(`/story/${storyId}/viewers`);
    return res.data.viewers || [];
  }

  static async updatePrivacy(
    storyId: string,
    privacy: StoryPrivacy,
  ): Promise<{ storyId: string; privacy: StoryPrivacy }> {
    const res = await api.patch<{ storyId: string; privacy: StoryPrivacy }>(
      `/story/${storyId}/privacy`,
      { privacy },
    );
    return res.data;
  }

  static async deleteStory(storyId: string): Promise<{ storyId: string }> {
    const res = await api.delete<{ storyId: string }>(`/story/${storyId}`);
    return res.data;
  }
}

export default StoryService;
