import api from '@/helpers/axios.helper';

export type FriendStatus = 'none' | 'friend' | 'sent' | 'received';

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
    static getUserInformation = async () => {
        const response = await api.get('/user/me', { withCredentials: true });
        return response.data.user;
    };

    static async searchUsers(keyword: string): Promise<SearchUsersResponse> {
        const res = await api.get('/user/search', {
            params: { keyword },
        });
        return res.data;
    }
}

export default UserService;
