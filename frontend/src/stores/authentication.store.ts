import { create } from 'zustand';
import useMessageStore from './message.store';
import useChatStore from './chat.store';
import type { UserInterface } from '@/interfaces/user.interface';
import UserService from '@/services/user.service';
import AuthenticationService from '@/services/authentication.service.ts';
import database from '@/database/index.database';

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
        lastName: string
    ) => Promise<void>;

    signin: (username: string, password: string) => Promise<void>;

    signout: () => Promise<void>;

    getUserInformation: () => Promise<void>;

    refresh: () => Promise<void>;
}

const useAuthenticationStore = create<AuthenticationStoreInterface>(
    (set, get) => ({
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
            lastname: string
        ) => {
            try {
                set({ loading: true });
                await AuthenticationService.signup(
                    username,
                    password,
                    email,
                    firstname,
                    lastname
                );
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
                const { accessToken } = await AuthenticationService.signin(
                    username,
                    password
                );
                get().setAccessToken(accessToken);
                await get().getUserInformation();
                messageStore.success('Chào mừng bạn quay lại với Vietalk.');
            } catch (error) {
                messageStore.error('Đăng nhập không thành công.');
            } finally {
                set({ loading: false });
            }
        },

        signout: async () => {
            try {
                get().clearState();
                useChatStore.getState().clearState();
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
                messageStore.error(
                    'Có lỗi xảy ra khi lấy thông tin người dùng.'
                );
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
                    getUserInformation();
                }
            } catch (error) {
                messageStore.error(
                    'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại!'
                );
                get().clearState();
            } finally {
                set({ loading: false });
            }
        },
    })
);

export default useAuthenticationStore;
