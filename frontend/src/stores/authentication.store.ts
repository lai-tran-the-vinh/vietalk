import { create } from 'zustand';
import axios from 'axios';
import useMessageStore from './message.store';
import useChatStore from './chat.store';
import UserService from '@/services/user.service';
import AuthenticationService from '@/services/authentication.service';
import database from '@/database/index.database';
import { disconnectSocket } from '@/socket';
import E2EEService from '@/services/e2ee.service';
import type {
  AuthenticationStoreInterface,
  SignupOtpRequestPayload,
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
  return { message: fallback, retryAfter: undefined };
};

const useAuthenticationStore = create<AuthenticationStoreInterface>((set, get) => ({
  accessToken: null,
  user: null,
  loading: false,

  setAccessToken: (accessToken: string) => {
    set({ accessToken });
  },

  clearState: () => {
    set({ accessToken: null, user: null, loading: false });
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

  verifySignupOtp: async ({
    email,
    otp,
    avatarFile,
    cachedAvatarUrl,
  }: VerifySignupOtpPayload) => {
    const toast = useMessageStore.getState();
    let finalAvatarUrl = cachedAvatarUrl || '';
    try {
      set({ loading: true });

      if (avatarFile && !finalAvatarUrl) {
        try {
          finalAvatarUrl = await AuthenticationService.uploadAvatar(avatarFile);
        } catch {
          toast.error('Không thể tải lên ảnh đại diện. Vui lòng thử lại.');
          return { ok: false, message: 'Không thể tải lên ảnh đại diện.' };
        }
      }

      const { accessToken, message } = await AuthenticationService.verifySignupOtp({
        email,
        otp,
        avatarUrl: finalAvatarUrl || undefined,
      });

      get().setAccessToken(accessToken);
      await get().getUserInformation();
      const userInfo = get().user;
      if (userInfo) {
        await E2EEService.initialize(userInfo._id, userInfo.email, userInfo.displayName).catch(
          console.error,
        );
      }

      toast.success(message || 'Đăng ký thành công!');
      return { ok: true, uploadedAvatarUrl: finalAvatarUrl };
    } catch (error) {
      const { message } = extractApiError(error, 'Xác thực mã OTP không thành công.');
      toast.error(message);
      return { ok: false, uploadedAvatarUrl: finalAvatarUrl, message };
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
        await E2EEService.initialize(userInfo._id, userInfo.email, userInfo.displayName);
      }
      toast.success('Chào mừng bạn quay lại với Vietalk.');
    } catch (error) {
      const { message } = extractApiError(error, 'Đăng nhập không thành công.');
      toast.error(message);
    } finally {
      set({ loading: false });
    }
  },

  signout: async () => {
    const toast = useMessageStore.getState();
    try {
      E2EEService.clearSession();
      get().clearState();
      useChatStore.getState().clearState();
      disconnectSocket();
      await AuthenticationService.signout();
      toast.success('Đăng xuất thành công.');
    } catch {
      toast.error('Đã có lỗi xảy ra khi đăng xuất.');
    }
  },

  getUserInformation: async () => {
    const toast = useMessageStore.getState();
    try {
      set({ loading: true });
      const user = await UserService.getUserInformation();
      set({ user });
      // Sync to IndexedDB
      if (user) {
        await database.users.put({
          _id: user._id,
          username: user.username,
          displayName: user.displayName,
          email: user.email,
          avatarUrl: user.avatar,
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
      // Always try to init E2EE after refresh
      const latestUser = get().user;
      if (latestUser) {
        await E2EEService.initialize(
          latestUser._id,
          latestUser.email,
          latestUser.displayName,
        ).catch(console.error);
      }
    } catch {
      // Không có session hợp lệ — clear state im lặng, không hiện thông báo lỗi
      get().clearState();
    } finally {
      set({ loading: false });
    }
  },
}));

export default useAuthenticationStore;
