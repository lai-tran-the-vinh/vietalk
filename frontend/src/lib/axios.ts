import { useAuthenticationStore } from '@/stores/authentication.store';
import axios from 'axios';

const api = axios.create({
    baseURL:
        import.meta.env.MODE === 'development'
            ? 'http://localhost:3000/api'
            : '/api',
    withCredentials: true,
});

// Gắn access token vô request header
api.interceptors.request.use((config) => {
    const { accessToken } = useAuthenticationStore.getState();

    if (accessToken) {
        config.headers.Authorization = `Bearer ${accessToken}`;
    }

    return config;
});

export default api;
