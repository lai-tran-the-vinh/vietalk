import type { User } from './user.type';

export interface AuthenticationState {
    accessToken: string | null;
    user: User | null;
    loading: boolean;

    setAccessToken: (accessToken: string) => void;

    clearState: () => void;

    signup: (
        username: string,
        password: string,
        email: string,
        firstname: string,
        lastname: string
    ) => Promise<void>;

    signin: (username: string, password: string) => Promise<void>;

    signout: () => Promise<void>;

    getUserInformation: () => Promise<void>;

    refresh: () => Promise<void>;
}
