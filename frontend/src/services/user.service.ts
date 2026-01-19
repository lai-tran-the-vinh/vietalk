import api from '@/helpers/axios.helper';

class UserService {
    static getUserInformation = async () => {
        const response = await api.get('/user/me', { withCredentials: true });
        return response.data.user;
    };
}

export default UserService;
