// Vietalk Service Worker — Web Push Notifications (hoạt động cả khi đã tắt tab trình duyệt)

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {
      title: 'Vietalk',
      body: event.data ? event.data.text() : 'Bạn có thông báo mới',
    };
  }

  const title = data.title || 'Vietalk';
  const options = {
    body: data.body || 'Bạn có thông báo mới',
    icon: data.icon || '/logo-1-1.svg',
    badge: data.badge || '/logo-1-1.svg',
    tag: data.tag || 'vietalk-general',
    renotify: true,
    vibrate: data.type === 'call' ? [250, 120, 250, 120, 250] : [140, 60, 140],
    requireInteraction: data.type === 'call',
    data: {
      url: data.url || '/chat',
      conversationId: data.conversationId || null,
      type: data.type || 'message',
    },
  };

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        // Nếu người dùng đang mở và focus trực tiếp tab Vietalk (trừ nút test), bỏ qua push OS để tránh lặp
        const hasFocusedTab = windowClients.some(
          (client) => client.focused && client.visibilityState === 'visible',
        );
        if (hasFocusedTab && data.type !== 'test') {
          return;
        }
        return self.registration.showNotification(title, options);
      }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const notifData = event.notification.data || {};
  const targetUrl = notifData.url || '/chat';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if ('focus' in client) {
            client.focus();
            client.postMessage({
              type: 'VIETALK_NOTIFICATION_CLICK',
              url: targetUrl,
              conversationId: notifData.conversationId || null,
              notificationType: notifData.type || null,
            });
            return;
          }
        }

        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
      }),
  );
});
