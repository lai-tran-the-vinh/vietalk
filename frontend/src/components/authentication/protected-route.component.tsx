import { Navigate, Outlet } from 'react-router';
import { Typography } from 'antd';
import useAuthenticationStore from '@/stores/authentication.store';
import { useEffect, useState } from 'react';
import { initSocket } from '@/socket';
import { useCallStore } from '@/stores/call.store';

const ProtectedRoute = () => {
  const { accessToken, user, refresh, getUserInformation } = useAuthenticationStore();
  const initSocketListeners = useCallStore((state) => state.initSocketListeners);

  // Chỉ hiển thị màn hình chờ lúc khởi động app; không unmount toàn bộ app khi user thao tác (đổi mật khẩu, cập nhật hồ sơ...)
  const [starting, setStarting] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    const init = async () => {
      if (!accessToken) {
        await refresh();
      }
      const latest = useAuthenticationStore.getState();
      if (latest.accessToken && !latest.user) {
        await getUserInformation();
      }
      if (active) setStarting(false);
    };
    init();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (accessToken) {
      initSocket(accessToken);
      const cleanup = initSocketListeners();
      return () => cleanup();
    }
  }, [accessToken, initSocketListeners]);

  if (starting) {
    return (
      <div className="flex w-screen h-svh bg-primary items-center justify-center">
        <Typography.Text className="text-white! font-bold! text-5xl! md:text-7xl! tracking-tight! animate-pulse">
          Vietalk
        </Typography.Text>
      </div>
    );
  }

  if (!accessToken || !user) {
    return <Navigate to="/signin" replace />;
  }

  return <Outlet></Outlet>;
};

export default ProtectedRoute;
