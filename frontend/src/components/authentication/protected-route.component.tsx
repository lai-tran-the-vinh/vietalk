import { Navigate, Outlet } from 'react-router';
import useAuthenticationStore from '@/stores/authentication.store';
import { useEffect, useState } from 'react';
import { initSocket } from '@/socket';

const ProtectedRoute = () => {
    const { accessToken, user, loading, refresh, getUserInformation } =
        useAuthenticationStore();

    // Xác định ứng dụng có đang ở trạng thái khởi động hay không?
    const [starting, setStarting] = useState<boolean>(true);

    const init = async () => {
        // Có thể xảy ra khi làm mới trang
        if (!accessToken) {
            await refresh();
        }

        if (accessToken && !user) {
            await getUserInformation();
        }

        setStarting(false);
    };

    useEffect(() => {
        init();
    }, []);

    useEffect(() => {
        if (accessToken) {
            initSocket(accessToken);
        }
    }, [accessToken]);

    if (starting || loading) {
        return (
            <div className="flex h-screen items-center justify-center">
                Đang tải trang...
            </div>
        );
    }

    if (!accessToken) {
        return <Navigate to="/signin" replace />;
    }

    return <Outlet></Outlet>;
};

export default ProtectedRoute;
