import { create } from 'zustand';

export type SocketConnectionState =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected';

interface NetworkStoreState {
  isBrowserOnline: boolean;
  socketState: SocketConnectionState;
  hasConnectedOnce: boolean;
  reconnectAttempt: number;
  showReconnectedBanner: boolean;

  setBrowserOnline: (online: boolean) => void;
  setSocketState: (state: SocketConnectionState) => void;
  setReconnectAttempt: (attempt: number) => void;
  markConnected: () => void;
  reset: () => void;
}

let reconnectedBannerTimer: ReturnType<typeof setTimeout> | null = null;

const clearBannerTimer = () => {
  if (reconnectedBannerTimer) {
    clearTimeout(reconnectedBannerTimer);
    reconnectedBannerTimer = null;
  }
};

const useNetworkStore = create<NetworkStoreState>((set, get) => ({
  isBrowserOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  socketState: 'idle',
  hasConnectedOnce: false,
  reconnectAttempt: 0,
  showReconnectedBanner: false,

  setBrowserOnline: (online) => {
    set({ isBrowserOnline: online });
    if (!online) {
      clearBannerTimer();
      set({ showReconnectedBanner: false });
    }
  },

  setSocketState: (socketState) => {
    if (socketState === 'reconnecting' || socketState === 'disconnected') {
      clearBannerTimer();
      set({ socketState, showReconnectedBanner: false });
    } else {
      set({ socketState });
    }
  },

  setReconnectAttempt: (reconnectAttempt) => {
    set({ reconnectAttempt, socketState: 'reconnecting' });
  },

  markConnected: () => {
    const { hasConnectedOnce, socketState, isBrowserOnline } = get();
    const recoveredFromDrop =
      hasConnectedOnce &&
      (socketState === 'reconnecting' || socketState === 'disconnected' || !isBrowserOnline);

    clearBannerTimer();
    set({
      isBrowserOnline: true,
      socketState: 'connected',
      hasConnectedOnce: true,
      reconnectAttempt: 0,
      showReconnectedBanner: recoveredFromDrop,
    });

    if (recoveredFromDrop) {
      reconnectedBannerTimer = setTimeout(() => {
        reconnectedBannerTimer = null;
        set({ showReconnectedBanner: false });
      }, 2500);
    }
  },

  reset: () => {
    clearBannerTimer();
    set({
      isBrowserOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
      socketState: 'idle',
      hasConnectedOnce: false,
      reconnectAttempt: 0,
      showReconnectedBanner: false,
    });
  },
}));

export default useNetworkStore;
