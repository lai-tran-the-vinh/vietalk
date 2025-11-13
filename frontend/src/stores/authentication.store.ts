import { create } from 'zustand';
import { toast } from 'sonner';
import AuthenticationService from '@/services/authentication.service.ts';
import type { AuthenticationState } from '@/types/authentication.type';

export const useAuthenticationStore = create<AuthenticationState>(
    (set, get) => ({
        accessToken: null,
        user: null,
        loading: false,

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
                set({ accessToken });
                toast.success('Chào mừng bạn quay lại với Vietalk.');
            } catch (error) {
                console.error(error);
                toast.error('Đăng nhập không thành công.');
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
    })
);
