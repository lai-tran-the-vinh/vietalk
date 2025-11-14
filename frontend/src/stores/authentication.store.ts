import { create } from 'zustand';
import { toast } from 'sonner';
import AuthenticationService from '@/services/authentication.service.ts';
import type { AuthenticationState } from '@/types/authentication.type';
import UserService from '@/services/user.service';

export const useAuthenticationStore = create<AuthenticationState>(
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
                toast.success('Đăng ký thành công!');
            } catch (error) {
                console.error('Đã có lỗi xảy ra:', error);
                toast.error('Đăng ký không thành công!');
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
                toast.success('Chào mừng bạn quay lại với Vietalk.');
            } catch (error) {
                console.error(error);
                toast.error('Đăng nhập không thành công.');
            } finally {
                set({ loading: false });
            }
        },

        signout: async () => {
            try {
                get().clearState();
                await AuthenticationService.signout();
                toast.success('Đăng xuất thành công.');
            } catch (error) {
                console.error(error);
                toast.error('Đã có lỗi xảy ra khi đăng xuất.');
            }
        },

        getUserInformation: async () => {
            try {
                set({ loading: true });
                const user = await UserService.getUserInformation();
                set({ user });
            } catch (error) {
                console.error(error);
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
                    getUserInformation();
                }
            } catch (error) {
                console.error(error);
                toast.error(
                    'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại!'
                );
                get().clearState();
            } finally {
                set({ loading: false });
            }
        },
    })
);
