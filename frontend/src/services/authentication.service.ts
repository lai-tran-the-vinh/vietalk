import api from '@/lib/axios';

class AuthenticationService {
    static signup = async (
        username: string,
        password: string,
        email: string,
        firstname: string,
        lastname: string
    ) => {
        const response = await api.post(
            '/authentication/signup',
            {
                username,
                password,
                email,
                firstname,
                lastname,
            },
            { withCredentials: true }
        );

        return response.data;
    };

    static signin = async (username: string, password: string) => {
        const response = await api.post(
            '/authentication/signin',
            { username, password },
            { withCredentials: true }
        );
        return response.data;
    };

    static signout = async () => {
        return api.post(
            '/authentication/signout',
            {},
            { withCredentials: true }
        );
    };

    static refresh = async () => {
        const response = await api.post(
            '/authentication/refresh',
            {},
            { withCredentials: true }
        );
        return response.data.accessToken;
    };
}

export default AuthenticationService;
