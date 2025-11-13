import api from '@/lib/axios';

class UserService {
    static getUserInformation = async () => {
        const response = await api.get('/user/me', { withCredentials: true });
        return response.data.user;
    };
}

export default UserService;
