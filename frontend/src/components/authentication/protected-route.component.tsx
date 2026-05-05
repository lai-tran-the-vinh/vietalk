import { Navigate, Outlet } from 'react-router';
import useAuthenticationStore from '@/stores/authentication.store';
import { useEffect, useState } from 'react';
import { initSocket } from '@/socket';
import { useCallStore } from '@/stores/call.store';

const ProtectedRoute = () => {
  const { accessToken, user, loading, refresh, getUserInformation } = useAuthenticationStore();
  const initSocketListeners = useCallStore((state) => state.initSocketListeners);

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
      const cleanup = initSocketListeners();
      return () => cleanup();
    }
  }, [accessToken, initSocketListeners]);

  if (starting || loading) {
    return <div className="flex h-svh items-center justify-center">Đang tải trang...</div>;
  }

  if (!accessToken) {
    return <Navigate to="/signin" replace />;
  }

  return <Outlet></Outlet>;
};

export default ProtectedRoute;
