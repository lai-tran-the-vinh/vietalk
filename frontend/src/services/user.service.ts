import api from '@/helpers/axios.helper';
import type { UserInterface } from '@/interfaces/user.interface';
import type {
  ChangePasswordPayload,
  PgpKeyBackupResponse,
  SavePgpKeyBackupPayload,
  UpdateProfilePayload,
} from '@/interfaces/authentication.interface';

export type FriendStatus = 'none' | 'friend' | 'sent' | 'received';
export type ProfileFriendStatus = 'self' | FriendStatus;

export interface UserProfileDetail {
  _id: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  coverUrl?: string;
  bio?: string;
  email?: string;
  phone?: string;
  createdAt?: string;
  lastOnlineAt?: string;
  isSelf: boolean;
  friendStatus: ProfileFriendStatus;
  friendRequestId?: string;
  friendCount: number;
  postCount: number;
}

export interface UserSearchItem {
  _id: string;
  username: string;
  displayName?: string;
  avatarUrl?: string;
  status: FriendStatus;
  requestId?: string;
}

export interface SearchUsersResponse {
  success: boolean;
  message: string;
  data: UserSearchItem[];
}

class UserService {
  static getUserInformation = async (): Promise<UserInterface> => {
    const response = await api.get('/user/me', { withCredentials: true });
    return response.data.data;
  };

  static getUserProfile = async (userId: string): Promise<UserProfileDetail> => {
    const response = await api.get<{ success: boolean; data: UserProfileDetail }>(
      `/user/profile/${userId}`,
      { withCredentials: true },
    );
    return response.data.data;
  };

  static uploadAvatar = async (file: File): Promise<{ url: string; publicId?: string }> => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('type', 'avatar');

    const response = await api.post<{ url: string; publicId?: string }>('/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  };

  static updateAvatar = async (avatarUrl: string, avatarId?: string): Promise<UserInterface> => {
    const response = await api.patch<{ success: boolean; data: UserInterface }>(
      '/user/avatar',
      { avatarUrl, avatarId },
      { withCredentials: true },
    );
    return response.data.data;
  };

  static deleteAvatar = async (): Promise<UserInterface> => {
    const response = await api.delete<{ success: boolean; data: UserInterface }>('/user/avatar', {
      withCredentials: true,
    });
    return response.data.data;
  };

  static uploadCover = async (file: File): Promise<{ url: string; publicId?: string }> => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('type', 'cover');

    const response = await api.post<{ url: string; publicId?: string }>('/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  };

  static updateCover = async (coverUrl: string, coverId?: string): Promise<UserInterface> => {
    const response = await api.patch<{ success: boolean; data: UserInterface }>(
      '/user/cover',
      { coverUrl, coverId },
      { withCredentials: true },
    );
    return response.data.data;
  };

  static deleteCover = async (): Promise<UserInterface> => {
    const response = await api.delete<{ success: boolean; data: UserInterface }>('/user/cover', {
      withCredentials: true,
    });
    return response.data.data;
  };

  static updateProfile = async (payload: UpdateProfilePayload): Promise<UserInterface> => {
    const response = await api.patch<{ success: boolean; data: UserInterface }>(
      '/user/profile',
      payload,
      { withCredentials: true },
    );
    return response.data.data;
  };

  static changePassword = async (payload: ChangePasswordPayload): Promise<{ message: string }> => {
    const response = await api.patch<{ success: boolean; message: string }>(
      '/user/password',
      payload,
      { withCredentials: true },
    );
    return response.data;
  };

  static getPgpKeyBackup = async (): Promise<PgpKeyBackupResponse> => {
    const response = await api.get<{ success: boolean; data: PgpKeyBackupResponse }>(
      '/user/pgp-key-backup',
      { withCredentials: true },
    );
    return response.data.data;
  };

  static savePgpKeyBackup = async (
    payload: SavePgpKeyBackupPayload,
  ): Promise<{ hasBackup: boolean; updatedAt: string | null }> => {
    const response = await api.put<{
      success: boolean;
      data: { hasBackup: boolean; updatedAt: string | null };
    }>('/user/pgp-key-backup', payload, { withCredentials: true });
    return response.data.data;
  };

  static deletePgpKeyBackup = async (): Promise<void> => {
    await api.delete('/user/pgp-key-backup', { withCredentials: true });
  };

  static async searchUsers(keyword: string): Promise<SearchUsersResponse> {
    const res = await api.get('/user/search', {
      params: { keyword },
    });
    return res.data;
  }
}

export default UserService;
