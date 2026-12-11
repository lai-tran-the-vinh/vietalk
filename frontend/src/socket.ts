import { io, Socket } from 'socket.io-client';
import useNetworkStore from './stores/network.store';

let socket: Socket | null = null;
let browserListenersAttached = false;

const attachBrowserNetworkListeners = () => {
  if (browserListenersAttached || typeof window === 'undefined') return;
  browserListenersAttached = true;

  window.addEventListener('offline', () => {
    useNetworkStore.getState().setBrowserOnline(false);
    if (socket && !socket.connected) {
      useNetworkStore.getState().setSocketState('disconnected');
    }
  });

  window.addEventListener('online', () => {
    useNetworkStore.getState().setBrowserOnline(true);
    // Khi mạng vừa có lại, kích reconnect ngay lập tức thay vì chờ hết thời gian backoff
    if (socket && !socket.connected) {
      useNetworkStore.getState().setSocketState('reconnecting');
      socket.connect();
    }
  });
};

export const initSocket = (token: string) => {
  attachBrowserNetworkListeners();

  if (socket) {
    if ((socket.auth as { token?: string } | undefined)?.token !== token) {
      socket.disconnect();
      socket = null;
    } else {
      return socket;
    }
  }

  useNetworkStore.getState().setSocketState('connecting');

  socket = io(import.meta.env.VITE_SOCKET_URL, {
    auth: { token },
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10_000,
    randomizationFactor: 0.5,
    timeout: 10_000,
  });

  socket.on('connect', () => {
    useNetworkStore.getState().markConnected();
  });

  socket.on('disconnect', (reason) => {
    // Bỏ qua khi chính client chủ động ngắt kết nối (đăng xuất / đổi token)
    if (reason === 'io client disconnect') return;
    useNetworkStore.getState().setSocketState('reconnecting');
    // Nếu server chủ động đá kết nối (ví dụ restart), chủ động reconnect lại
    if (reason === 'io server disconnect' && socket) {
      socket.connect();
    }
  });

  socket.on('connect_error', () => {
    const store = useNetworkStore.getState();
    if (store.hasConnectedOnce || !navigator.onLine) {
      store.setSocketState('reconnecting');
    }
  });

  socket.io.on('reconnect_attempt', (attempt) => {
    useNetworkStore.getState().setReconnectAttempt(attempt);
  });

  socket.io.on('reconnect_failed', () => {
    useNetworkStore.getState().setSocketState('disconnected');
  });

  return socket;
};

export const getSocket = () => socket;

export const forceReconnectSocket = () => {
  if (!socket) return;
  if (!socket.connected) {
    useNetworkStore.getState().setSocketState('reconnecting');
    socket.connect();
  }
};

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  useNetworkStore.getState().reset();
};
