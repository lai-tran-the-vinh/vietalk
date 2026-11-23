import { create } from 'zustand';
import useMessageStore from './message.store';
import useChatStore from './chat.store';
import type { UserInterface } from '@/interfaces/user.interface';
import UserService from '@/services/user.service';
import AuthenticationService from '@/services/authentication.service.ts';
import database from '@/database/index.database';
import { disconnectSocket } from '@/socket';
import E2EEService from '@/services/e2ee.service';

const messageStore = useMessageStore.getState();

export interface AuthenticationStoreInterface {
  accessToken: string | null;
  user: UserInterface | null;
  loading: boolean;

  setAccessToken: (accessToken: string) => void;

  clearState: () => void;

  signup: (
    username: string,
    password: string,
    email: string,
    firstName: string,
    lastName: string,
    avatarUrl?: string,
  ) => Promise<void>;

  signin: (username: string, password: string) => Promise<void>;

  signout: () => Promise<void>;

  getUserInformation: () => Promise<void>;

  refresh: () => Promise<void>;
}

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

  signup: async (
    username: string,
    password: string,
    email: string,
    firstname: string,
    lastname: string,
    avatarUrl?: string,
  ) => {
    try {
      set({ loading: true });
      await AuthenticationService.signup(username, password, email, firstname, lastname, avatarUrl);
      messageStore.success('Đăng ký thành công!');
    } catch (error) {
      messageStore.error('Đăng ký không thành công!');
    } finally {
      set({ loading: false });
    }
  },

  signin: async (username: string, password: string) => {
    try {
      set({ loading: true });
      const { accessToken } = await AuthenticationService.signin(username, password);
      get().setAccessToken(accessToken);
      await get().getUserInformation();
      const userInfo = get().user;
      if (userInfo) {
        await E2EEService.initialize(userInfo._id, userInfo.email, userInfo.displayName);
      }
      messageStore.success('Chào mừng bạn quay lại với Vietalk.');
    } catch (error) {
      messageStore.error('Đăng nhập không thành công.');
    } finally {
      set({ loading: false });
    }
  },

  signout: async () => {
    try {
      E2EEService.clearSession();
      get().clearState();
      useChatStore.getState().clearState();
      disconnectSocket();
      await AuthenticationService.signout();
      messageStore.success('Đăng xuất thành công.');
    } catch (error) {
      messageStore.error('Đã có lỗi xảy ra khi đăng xuất.');
    }
  },

  getUserInformation: async () => {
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
    } catch (error) {
      set({ user: null, accessToken: null });
      messageStore.error('Có lỗi xảy ra khi lấy thông tin người dùng.');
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
    } catch (error) {
      // Không có session hợp lệ — clear state im lặng, không hiện thông báo lỗi
      get().clearState();
    } finally {
      set({ loading: false });
    }
  },
}));

export default useAuthenticationStore;
