import { create } from 'zustand';
import axios from 'axios';
import useMessageStore from './message.store';
import useChatStore from './chat.store';
import useFriendStore from './friend.store';
import useNotificationStore from './notification.store';
import useStoryStore from './story.store';
import usePostStore from './post.store';
import UserService from '@/services/user.service';
import AuthenticationService from '@/services/authentication.service';
import database, { clearLocalCache } from '@/database/index.database';
import { disconnectSocket } from '@/socket';
import E2EEService from '@/services/e2ee.service';
import type {
  AuthenticationStoreInterface,
  ChangePasswordPayload,
  ResetPasswordWithOtpPayload,
  SignupOtpRequestPayload,
  UpdateProfilePayload,
  VerifySignupOtpPayload,
} from '@/interfaces/authentication.interface';

export type { AuthenticationStoreInterface };

const extractApiError = (error: unknown, fallback: string) => {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string; retryAfter?: number } | undefined;
    return {
      message: data?.message || fallback,
      retryAfter: data?.retryAfter,
    };
  }
  if (error instanceof Error && error.message) {
    return { message: error.message, retryAfter: undefined };
  }
  return { message: fallback, retryAfter: undefined };
};

const useAuthenticationStore = create<AuthenticationStoreInterface>((set, get) => ({
  accessToken: null,
  user: null,
  loading: false,
  e2eeStatus: 'idle',
  hasE2eeBackup: false,
  e2eeBackupUpdatedAt: null,

  setAccessToken: (accessToken: string) => {
    set({ accessToken });
  },

  clearState: () => {
    set({
      accessToken: null,
      user: null,
      loading: false,
      e2eeStatus: 'idle',
      hasE2eeBackup: false,
      e2eeBackupUpdatedAt: null,
    });
  },

  requestSignupOtp: async (payload: SignupOtpRequestPayload) => {
    const toast = useMessageStore.getState();
    try {
      set({ loading: true });
      const data = await AuthenticationService.requestSignupOtp(payload);
      toast.success(data.message || 'Đã gửi mã xác thực đến email của bạn.');
      return { ok: true, data };
    } catch (error) {
      const { message, retryAfter } = extractApiError(
        error,
        'Không thể gửi mã xác thực. Vui lòng thử lại.',
      );
      toast.error(message);
      return { ok: false, message, retryAfter };
    } finally {
      set({ loading: false });
    }
  },

  resendSignupOtp: async (email: string) => {
    const toast = useMessageStore.getState();
    try {
      set({ loading: true });
      const data = await AuthenticationService.resendSignupOtp(email);
      toast.success(data.message || 'Đã gửi lại mã xác thực mới.');
      return { ok: true, data };
    } catch (error) {
      const { message, retryAfter } = extractApiError(
        error,
        'Không thể gửi lại mã xác thực. Vui lòng thử lại.',
      );
      toast.error(message);
      return { ok: false, message, retryAfter };
    } finally {
      set({ loading: false });
    }
  },

  verifySignupOtp: async ({ email, otp }: VerifySignupOtpPayload) => {
    const toast = useMessageStore.getState();
    try {
      set({ loading: true });

      const { accessToken, message } = await AuthenticationService.verifySignupOtp({
        email,
        otp,
      });

      get().setAccessToken(accessToken);
      await get().getUserInformation();
      const userInfo = get().user;
      if (userInfo) {
        const initRes = await E2EEService.initialize(
          userInfo._id,
          userInfo.email,
          userInfo.displayName,
        ).catch(() => null);
        if (initRes) {
          set({
            e2eeStatus: initRes.status,
            hasE2eeBackup: initRes.hasBackup,
            e2eeBackupUpdatedAt: initRes.updatedAt,
          });
        }
      }

      toast.success(message || 'Xác thực email thành công!');
      return { ok: true };
    } catch (error) {
      const { message } = extractApiError(error, 'Xác thực mã OTP không thành công.');
      toast.error(message);
      return { ok: false, message };
    } finally {
      set({ loading: false });
    }
  },

  requestPasswordResetOtp: async (email: string) => {
    const toast = useMessageStore.getState();
    try {
      set({ loading: true });
      const data = await AuthenticationService.requestPasswordResetOtp(email);
      toast.success(data.message || 'Đã gửi mã đặt lại mật khẩu đến email của bạn.');
      return { ok: true, data };
    } catch (error) {
      const { message, retryAfter } = extractApiError(
        error,
        'Không thể gửi mã đặt lại mật khẩu.',
      );
      toast.error(message);
      return { ok: false, message, retryAfter };
    } finally {
      set({ loading: false });
    }
  },

  resendPasswordResetOtp: async (email: string) => {
    const toast = useMessageStore.getState();
    try {
      set({ loading: true });
      const data = await AuthenticationService.resendPasswordResetOtp(email);
      toast.success(data.message || 'Đã gửi lại mã xác thực mới.');
      return { ok: true, data };
    } catch (error) {
      const { message, retryAfter } = extractApiError(
        error,
        'Không thể gửi lại mã xác thực.',
      );
      toast.error(message);
      return { ok: false, message, retryAfter };
    } finally {
      set({ loading: false });
    }
  },

  resetPasswordWithOtp: async (payload: ResetPasswordWithOtpPayload) => {
    const toast = useMessageStore.getState();
    try {
      set({ loading: true });
      const data = await AuthenticationService.resetPasswordWithOtp(payload);
      toast.success(data.message || 'Đặt lại mật khẩu thành công!');
      return { ok: true };
    } catch (error) {
      const { message } = extractApiError(error, 'Không thể đặt lại mật khẩu.');
      toast.error(message);
      return { ok: false, message };
    } finally {
      set({ loading: false });
    }
  },

  updateAvatar: async (file: File) => {
    const toast = useMessageStore.getState();
    try {
      set({ loading: true });
      const { url, publicId } = await UserService.uploadAvatar(file);
      const updatedUser = await UserService.updateAvatar(url, publicId);
      set({ user: updatedUser });

      if (updatedUser) {
        await database.users.put({
          _id: updatedUser._id,
          username: updatedUser.username,
          displayName: updatedUser.displayName,
          email: updatedUser.email,
          avatarUrl: updatedUser.avatarUrl,
          coverUrl: updatedUser.coverUrl,
          bio: updatedUser.bio,
          phone: updatedUser.phone,
        });
      }

      toast.success('Đã cập nhật ảnh đại diện!');
      return true;
    } catch (error) {
      const { message } = extractApiError(error, 'Không thể cập nhật ảnh đại diện.');
      toast.error(message);
      return false;
    } finally {
      set({ loading: false });
    }
  },

  deleteAvatar: async () => {
    const toast = useMessageStore.getState();
    try {
      set({ loading: true });
      const updatedUser = await UserService.deleteAvatar();
      set({ user: updatedUser });

      if (updatedUser) {
        await database.users.put({
          _id: updatedUser._id,
          username: updatedUser.username,
          displayName: updatedUser.displayName,
          email: updatedUser.email,
          avatarUrl: updatedUser.avatarUrl,
          coverUrl: updatedUser.coverUrl,
          bio: updatedUser.bio,
          phone: updatedUser.phone,
        });
      }

      toast.success('Đã xóa ảnh đại diện.');
      return true;
    } catch (error) {
      const { message } = extractApiError(error, 'Không thể xóa ảnh đại diện.');
      toast.error(message);
      return false;
    } finally {
      set({ loading: false });
    }
  },

  updateCover: async (file: File) => {
    const toast = useMessageStore.getState();
    try {
      set({ loading: true });
      const { url, publicId } = await UserService.uploadCover(file);
      const updatedUser = await UserService.updateCover(url, publicId);
      set({ user: updatedUser });

      if (updatedUser) {
        await database.users.put({
          _id: updatedUser._id,
          username: updatedUser.username,
          displayName: updatedUser.displayName,
          email: updatedUser.email,
          avatarUrl: updatedUser.avatarUrl,
          coverUrl: updatedUser.coverUrl,
          bio: updatedUser.bio,
          phone: updatedUser.phone,
        });
      }

      toast.success('Đã cập nhật ảnh bìa!');
      return true;
    } catch (error) {
      const { message } = extractApiError(error, 'Không thể cập nhật ảnh bìa.');
      toast.error(message);
      return false;
    } finally {
      set({ loading: false });
    }
  },

  deleteCover: async () => {
    const toast = useMessageStore.getState();
    try {
      set({ loading: true });
      const updatedUser = await UserService.deleteCover();
      set({ user: updatedUser });

      if (updatedUser) {
        await database.users.put({
          _id: updatedUser._id,
          username: updatedUser.username,
          displayName: updatedUser.displayName,
          email: updatedUser.email,
          avatarUrl: updatedUser.avatarUrl,
          coverUrl: updatedUser.coverUrl,
          bio: updatedUser.bio,
          phone: updatedUser.phone,
        });
      }

      toast.success('Đã xóa ảnh bìa.');
      return true;
    } catch (error) {
      const { message } = extractApiError(error, 'Không thể xóa ảnh bìa.');
      toast.error(message);
      return false;
    } finally {
      set({ loading: false });
    }
  },

  updateProfile: async (payload: UpdateProfilePayload) => {
    const toast = useMessageStore.getState();
    try {
      set({ loading: true });
      const updatedUser = await UserService.updateProfile(payload);
      set({ user: updatedUser });

      if (updatedUser) {
        await database.users.put({
          _id: updatedUser._id,
          username: updatedUser.username,
          displayName: updatedUser.displayName,
          email: updatedUser.email,
          avatarUrl: updatedUser.avatarUrl,
          coverUrl: updatedUser.coverUrl,
          bio: updatedUser.bio,
          phone: updatedUser.phone,
        });
      }

      toast.success('Đã cập nhật thông tin cá nhân!');
      return true;
    } catch (error) {
      const { message } = extractApiError(error, 'Không thể cập nhật thông tin cá nhân.');
      toast.error(message);
      return false;
    } finally {
      set({ loading: false });
    }
  },

  changePassword: async (payload: ChangePasswordPayload) => {
    const toast = useMessageStore.getState();
    try {
      set({ loading: true });
      const res = await UserService.changePassword(payload);
      toast.success(res.message || 'Đổi mật khẩu thành công!');
      return true;
    } catch (error) {
      const { message } = extractApiError(error, 'Không thể đổi mật khẩu.');
      toast.error(message);
      return false;
    } finally {
      set({ loading: false });
    }
  },

  backupE2eeKey: async (pin: string) => {
    const toast = useMessageStore.getState();
    try {
      set({ loading: true });
      const res = await E2EEService.backupCurrentKeyWithPin(pin);
      set({
        hasE2eeBackup: res.hasBackup,
        e2eeBackupUpdatedAt: res.updatedAt,
      });
      toast.success('Đã sao lưu khóa mã hóa E2EE an toàn!');
      return true;
    } catch (error) {
      const { message } = extractApiError(error, 'Không thể sao lưu khóa mã hóa.');
      toast.error(message);
      return false;
    } finally {
      set({ loading: false });
    }
  },

  restoreE2eeKey: async (pin: string) => {
    const toast = useMessageStore.getState();
    const user = get().user;
    if (!user?._id) {
      return { ok: false, message: 'Chưa xác định được tài khoản.' };
    }
    try {
      set({ loading: true });
      const res = await E2EEService.restoreKeyWithPin(user._id, pin);
      set({
        e2eeStatus: 'ready',
        hasE2eeBackup: true,
        e2eeBackupUpdatedAt: res.updatedAt,
      });

      // Xóa cache tin nhắn chưa giải mã cục bộ và đồng bộ giải mã lại từ server
      await Promise.all([database.messages.clear(), database.conversations.clear()]).catch(
        () => {},
      );
      const chatStore = useChatStore.getState();
      await chatStore.getAllConversations(true);
      if (chatStore.selectedConversation?._id) {
        await chatStore.getConversationMessages(chatStore.selectedConversation._id, null);
      }

      toast.success('Khôi phục khóa mã hóa thành công!');
      return { ok: true };
    } catch (error) {
      const { message } = extractApiError(error, 'Mã PIN khôi phục không chính xác.');
      return { ok: false, message };
    } finally {
      set({ loading: false });
    }
  },

  resetE2eeKey: async () => {
    const toast = useMessageStore.getState();
    const user = get().user;
    if (!user?._id) return false;
    try {
      set({ loading: true });
      await E2EEService.resetAndGenerateNewKey(user._id, user.email, user.displayName);
      set({
        e2eeStatus: 'ready',
        hasE2eeBackup: false,
        e2eeBackupUpdatedAt: null,
      });
      toast.success('Đã tạo khóa mã hóa mới cho thiết bị này.');
      return true;
    } catch (error) {
      const { message } = extractApiError(error, 'Không thể tạo khóa mã hóa mới.');
      toast.error(message);
      return false;
    } finally {
      set({ loading: false });
    }
  },

  deleteE2eeBackup: async () => {
    const toast = useMessageStore.getState();
    try {
      set({ loading: true });
      await E2EEService.deleteBackup();
      set({
        hasE2eeBackup: false,
        e2eeBackupUpdatedAt: null,
      });
      toast.success('Đã xóa bản sao lưu khóa mã hóa khỏi máy chủ.');
      return true;
    } catch (error) {
      const { message } = extractApiError(error, 'Không thể xóa bản sao lưu.');
      toast.error(message);
      return false;
    } finally {
      set({ loading: false });
    }
  },

  signup: async (
    username: string,
    password: string,
    email: string,
    firstname: string,
    lastname: string,
    avatarUrl?: string,
  ) => {
    const toast = useMessageStore.getState();
    try {
      set({ loading: true });
      await AuthenticationService.signup(username, password, email, firstname, lastname, avatarUrl);
      toast.success('Đăng ký thành công!');
      return true;
    } catch (error) {
      const { message } = extractApiError(error, 'Đăng ký không thành công!');
      toast.error(message);
      return false;
    } finally {
      set({ loading: false });
    }
  },

  signin: async (username: string, password: string) => {
    const toast = useMessageStore.getState();
    try {
      set({ loading: true });
      const { accessToken } = await AuthenticationService.signin(username, password);
      get().setAccessToken(accessToken);
      await get().getUserInformation();
      const userInfo = get().user;
      if (userInfo) {
        const initRes = await E2EEService.initialize(
          userInfo._id,
          userInfo.email,
          userInfo.displayName,
        );
        set({
          e2eeStatus: initRes.status,
          hasE2eeBackup: initRes.hasBackup,
          e2eeBackupUpdatedAt: initRes.updatedAt,
        });
      }
      toast.success('Chào mừng bạn quay lại với Vietalk.');
      return true;
    } catch (error) {
      const { message } = extractApiError(error, 'Đăng nhập không thành công.');
      toast.error(message);
      return false;
    } finally {
      set({ loading: false });
    }
  },

  signout: async () => {
    const toast = useMessageStore.getState();
    let failed = false;
    try {
      // Gỡ Web Push subscription trên server trước khi hủy phiên đăng nhập
      await useNotificationStore.getState().cleanupOnSignout();
      await AuthenticationService.signout();
    } catch {
      failed = true;
    } finally {
      E2EEService.clearSession();
      disconnectSocket();
      await clearLocalCache();
      useChatStore.getState().clearState();
      useFriendStore.getState().clearState();
      useStoryStore.getState().clearState();
      usePostStore.getState().clearState();
      get().clearState();
    }

    if (failed) {
      toast.error('Đã có lỗi xảy ra khi đăng xuất.');
    } else {
      toast.success('Đăng xuất thành công.');
    }
  },

  getUserInformation: async () => {
    const toast = useMessageStore.getState();
    try {
      set({ loading: true });
      const user = await UserService.getUserInformation();
      set({ user });
      if (user) {
        await database.users.put({
          _id: user._id,
          username: user.username,
          displayName: user.displayName,
          email: user.email,
          avatarUrl: user.avatarUrl,
          coverUrl: user.coverUrl,
          bio: user.bio,
          phone: user.phone,
        });
      }
    } catch {
      set({ user: null, accessToken: null });
      toast.error('Có lỗi xảy ra khi lấy thông tin người dùng.');
    } finally {
      set({ loading: false });
    }
  },

  refresh: async () => {
    try {
      set({ loading: true });
      const { user, getUserInformation } = get();
      const accessToken = await AuthenticationService.refresh();
      get().setAccessToken(accessToken);
      if (!user) {
        await getUserInformation();
      }
      const latestUser = get().user;
      if (latestUser) {
        const initRes = await E2EEService.initialize(
          latestUser._id,
          latestUser.email,
          latestUser.displayName,
        ).catch(() => null);
        if (initRes) {
          set({
            e2eeStatus: initRes.status,
            hasE2eeBackup: initRes.hasBackup,
            e2eeBackupUpdatedAt: initRes.updatedAt,
          });
        }
      }
    } catch {
      get().clearState();
    } finally {
      set({ loading: false });
    }
  },
}));

export default useAuthenticationStore;
