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

// Tự động gọi API refresh token khi hết hạn
api.interceptors.response.use(
    (res) => res,
    async (error) => {
        const originalRequest = error.config;

        // Những API không cần kiểm tra
        if (
            originalRequest.url.include('/authentication/signin') ||
            originalRequest.url.include('/authentication/signup') ||
            originalRequest.url.include('/refresh')
        ) {
            return Promise.reject(error);
        }

        originalRequest._retryCount = originalRequest._retryCount || 0;

        if (error.response?.status === 403 && originalRequest._retryCount < 4) {
            originalRequest._retryCount += 1;
            try {
                const response = await api.post(
                    '/authentication/refresh',
                    {},
                    { withCredentials: true }
                );
                const newAccessToken = response.data.accessToken;
                useAuthenticationStore
                    .getState()
                    .setAccessToken(newAccessToken);
                originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
                return api(originalRequest);
            } catch (refreshError) {
                useAuthenticationStore.getState().clearState();
                return Promise.reject(refreshError);
            }
        }

        return Promise.reject(error);
    }
);

export default api;
