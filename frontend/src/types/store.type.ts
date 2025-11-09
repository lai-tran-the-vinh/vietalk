import type { User } from './user.type'

export interface AuthenticationState {
    accessToken: string | null
    user: User | null
    loading: boolean

    signup: (
        username: string,
        password: string,
        email: string,
        firstname: string,
        lastname: string
    ) => Promise<void>
}
