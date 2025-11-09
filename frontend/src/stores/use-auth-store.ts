import { create } from 'zustand'
import { toast } from 'sonner'
import AuthenticationService from '@/services/authentication.service.ts'
import type { AuthenticationState } from '@/types/store.type.ts'

export const useAuthenticationStore = create<AuthenticationState>(
    (set, get) => ({
        accessToken: null,
        user: null,
        loading: false,

        signup: async (
            username: string,
            password: string,
            email: string,
            firstname: string,
            lastname: string
        ) => {
            try {
                set({ loading: true })
                await AuthenticationService.signup(
                    username,
                    password,
                    email,
                    firstname,
                    lastname
                )
                toast.success(
                    'Đăng ký thành công!'
                )
            } catch (error) {
                console.error('Đã có lỗi xảy ra:', error)
                toast.error('Đăng ký không thành công!')
            } finally {
                set({ loading: false })
            }
        },
    })
)
