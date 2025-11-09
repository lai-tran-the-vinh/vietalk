import api from '@/lib/axios'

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
        )

        return response.data;
    }
}

export default AuthenticationService
