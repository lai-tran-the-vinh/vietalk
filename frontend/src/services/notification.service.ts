import api from '@/helpers/axios.helper';

let audioCtx: AudioContext | null = null;
let lastSoundPlayedAt = 0;

const getAudioContext = (): AudioContext | null => {
  if (typeof window === 'undefined') return null;
  if (!audioCtx || audioCtx.state === 'closed') {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
};

/**
 * Phát âm thanh "ting" nhẹ nhàng bằng Web Audio API (không phụ thuộc file .mp3 ngoài)
 */
export const playNotificationSound = (force = false): void => {
  const now = Date.now();
  if (!force && now - lastSoundPlayedAt < 800) return;
  lastSoundPlayedAt = now;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const t = ctx.currentTime;

    // Nốt 1: A5 (880Hz) nhẹ
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(880, t);
    gain1.gain.setValueAtTime(0.0001, t);
    gain1.gain.linearRampToValueAtTime(0.11, t + 0.015);
    gain1.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(t);
    osc1.stop(t + 0.19);

    // Nốt 2: D6 (1174.66Hz) trong trẻo
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1174.66, t + 0.085);
    gain2.gain.setValueAtTime(0.0001, t + 0.085);
    gain2.gain.linearRampToValueAtTime(0.1, t + 0.1);
    gain2.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(t + 0.085);
    osc2.stop(t + 0.34);
  } catch {
    // Trình duyệt có thể chặn autoplay trước khi người dùng tương tác
  }
};

const urlBase64ToUint8Array = (base64String: string): Uint8Array<ArrayBuffer> => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
};

export interface PushSyncResult {
  ok: boolean;
  permission: NotificationPermission | 'unsupported';
  pushSubscribed: boolean;
  warning?: string;
  error?: string;
}

class NotificationService {
  static getPermissionState(): NotificationPermission | 'unsupported' {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    return Notification.permission;
  }

  static async registerServiceWorker(): Promise<{
    registration: ServiceWorkerRegistration | null;
    warning?: string;
  }> {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return {
        registration: null,
        warning: 'Trình duyệt này không hỗ trợ Service Worker cho Web Push khi tắt tab.',
      };
    }

    try {
      const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      await navigator.serviceWorker.ready;
      return { registration };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      const isSslDevError = /ssl|certificate|security/i.test(msg);
      return {
        registration: null,
        warning: isSslDevError
          ? 'Đang chạy HTTPS tự ký ở local nên trình duyệt tạm chặn Service Worker; thông báo khi mở tab vẫn hoạt động và Web Push khi tắt tab sẽ chạy đầy đủ trên HTTPS chuẩn (Render).'
          : 'Không thể đăng ký Service Worker trên trình duyệt này; vẫn dùng được thông báo khi đang mở tab.',
      };
    }
  }

  static async getVapidConfig(): Promise<{ configured: boolean; publicKey: string | null }> {
    const res = await api.get('/notification/vapid-public-key', { withCredentials: true });
    return {
      configured: Boolean(res.data?.configured),
      publicKey: res.data?.publicKey ?? null,
    };
  }

  static async enableWebPush(requestPermissionIfNeeded = true): Promise<PushSyncResult> {
    const currentPerm = NotificationService.getPermissionState();
    if (currentPerm === 'unsupported') {
      return {
        ok: false,
        permission: 'unsupported',
        pushSubscribed: false,
        error: 'Trình duyệt của bạn không hỗ trợ thông báo đẩy.',
      };
    }

    let permission: NotificationPermission = currentPerm;
    if (permission === 'default' && requestPermissionIfNeeded) {
      permission = await Notification.requestPermission();
    }

    if (permission !== 'granted') {
      return {
        ok: false,
        permission,
        pushSubscribed: false,
        error:
          permission === 'denied'
            ? 'Quyền thông báo đang bị chặn. Hãy bấm biểu tượng ổ khóa trên thanh địa chỉ trình duyệt để cho phép lại.'
            : 'Bạn chưa cấp quyền hiển thị thông báo cho trình duyệt.',
      };
    }

    const { registration, warning } = await NotificationService.registerServiceWorker();
    if (!registration || !('pushManager' in registration)) {
      return {
        ok: true,
        permission,
        pushSubscribed: false,
        warning: warning || 'Trình duyệt hỗ trợ thông báo khi mở tab nhưng không hỗ trợ PushManager.',
      };
    }

    try {
      const vapid = await NotificationService.getVapidConfig();
      if (!vapid.configured || !vapid.publicKey) {
        return {
          ok: true,
          permission,
          pushSubscribed: false,
          warning: 'Máy chủ chưa cấu hình khóa VAPID; tạm dùng thông báo khi mở tab.',
        };
      }

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapid.publicKey),
        });
      }

      const subJson = subscription.toJSON();
      await api.post(
        '/notification/subscribe',
        {
          endpoint: subJson.endpoint,
          keys: subJson.keys,
        },
        { withCredentials: true },
      );

      return {
        ok: true,
        permission,
        pushSubscribed: true,
      };
    } catch (err) {
      console.error('[NotificationService.enableWebPush] Lỗi:', err);
      return {
        ok: true,
        permission,
        pushSubscribed: false,
        warning: 'Chưa đăng ký được Web Push nền; thông báo khi đang mở tab vẫn hoạt động.',
      };
    }
  }

  static async disableWebPush(): Promise<void> {
    let endpoint: string | undefined;

    try {
      if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
        const registration = await navigator.serviceWorker.getRegistration('/sw.js');
        const subscription = await registration?.pushManager?.getSubscription();
        if (subscription) {
          endpoint = subscription.endpoint;
          await subscription.unsubscribe().catch(() => {});
        }
      }
    } catch {
      // Bỏ qua lỗi từ phía trình duyệt khi hủy subscription
    }

    try {
      await api.delete('/notification/unsubscribe', {
        data: endpoint ? { endpoint } : {},
        withCredentials: true,
      });
    } catch {
      // Bỏ qua lỗi mạng khi đăng xuất / tắt thông báo
    }
  }

  static async sendTestPush(): Promise<{ sent: number; failed: number; message?: string }> {
    const res = await api.post('/notification/test', {}, { withCredentials: true });
    return res.data;
  }

  static async showBrowserNotification(params: {
    title: string;
    body: string;
    icon?: string;
    tag?: string;
    url?: string;
    conversationId?: string;
    type?: string;
    onClick?: () => void;
  }): Promise<void> {
    if (NotificationService.getPermissionState() !== 'granted') return;

    try {
      if ('serviceWorker' in navigator) {
        const registration = await navigator.serviceWorker.getRegistration('/sw.js');
        if (registration && 'showNotification' in registration) {
          await registration.showNotification(params.title, {
            body: params.body,
            icon: params.icon || '/logo-1-1.svg',
            badge: '/logo-1-1.svg',
            tag: params.tag,
            data: {
              url: params.url || '/chat',
              conversationId: params.conversationId || null,
              type: params.type || 'message',
            },
          });
          return;
        }
      }

      const notif = new Notification(params.title, {
        body: params.body,
        icon: params.icon || '/logo-1-1.svg',
        tag: params.tag,
      });

      notif.onclick = () => {
        window.focus();
        notif.close();
        params.onClick?.();
      };
    } catch {
      // Bỏ qua nếu hệ điều hành chặn hiển thị
    }
  }
}

export default NotificationService;
