import webpush from 'web-push';
import prisma from './prisma.helper';

export interface PushNotificationPayload {
    title: string;
    body: string;
    icon?: string;
    badge?: string;
    tag?: string;
    url?: string;
    type: 'message' | 'friend_request' | 'friend_accepted' | 'call' | 'test';
    conversationId?: string;
    senderId?: string;
    timestamp?: number;
}

let vapidInitialized = false;

const ensureVapidConfigured = (): boolean => {
    const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
    const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
    if (!publicKey || !privateKey) return false;

    if (!vapidInitialized) {
        const subject =
            process.env.VAPID_SUBJECT?.trim() || 'mailto:admin@vietalk.app';
        webpush.setVapidDetails(subject, publicKey, privateKey);
        vapidInitialized = true;
    }
    return true;
};

export const isPushConfigured = (): boolean => ensureVapidConfigured();

export const getVapidPublicKey = (): string | null => {
    return process.env.VAPID_PUBLIC_KEY?.trim() || null;
};

export const buildMessagePushBody = (params: {
    type?: string;
    content?: string | null;
    isEncrypted?: boolean;
    fileName?: string | null;
    isGroup?: boolean;
    senderName?: string;
}): string => {
    const prefix =
        params.isGroup && params.senderName ? `${params.senderName}: ` : '';
    const msgType = params.type || 'text';

    if (msgType === 'image') return `${prefix}Đã gửi một hình ảnh`;
    if (msgType === 'video') return `${prefix}Đã gửi một video`;
    if (msgType === 'voice') return `${prefix}Đã gửi một tin nhắn thoại`;
    if (msgType === 'sticker') return `${prefix}Đã gửi một nhãn dán`;
    if (msgType === 'file') {
        return params.fileName
            ? `${prefix}Đã gửi tệp ${params.fileName}`
            : `${prefix}Đã gửi một tệp đính kèm`;
    }
    if (msgType === 'call') {
        return params.content?.trim() || `${prefix}Cuộc gọi`;
    }

    const content = params.content?.trim() || '';
    const looksEncrypted =
        params.isEncrypted || content.includes('-----BEGIN PGP MESSAGE-----');

    // Không bao giờ lộ bản mã PGP hoặc nội dung E2EE qua dịch vụ đẩy bên thứ 3
    if (looksEncrypted || !content) {
        return `${prefix}Đã gửi một tin nhắn mới`;
    }

    const preview = content.length > 90 ? `${content.slice(0, 90)}...` : content;
    return `${prefix}${preview}`;
};

export const sendPushToUser = async (
    userId: string,
    payload: PushNotificationPayload
): Promise<{ sent: number; failed: number }> => {
    if (!ensureVapidConfigured()) {
        return { sent: 0, failed: 0 };
    }

    const subscriptions = await prisma.pushSubscription.findMany({
        where: { userId },
        select: {
            id: true,
            endpoint: true,
            p256dh: true,
            auth: true,
        },
    });

    if (subscriptions.length === 0) {
        return { sent: 0, failed: 0 };
    }

    const bodyJson = JSON.stringify({
        ...payload,
        icon: payload.icon || '/logo-1-1.svg',
        badge: payload.badge || '/logo-1-1.svg',
        timestamp: payload.timestamp || Date.now(),
    });

    const staleIds: string[] = [];
    let sent = 0;
    let failed = 0;

    await Promise.all(
        subscriptions.map(async (sub) => {
            try {
                await webpush.sendNotification(
                    {
                        endpoint: sub.endpoint,
                        keys: {
                            p256dh: sub.p256dh,
                            auth: sub.auth,
                        },
                    },
                    bodyJson,
                    {
                        TTL: payload.type === 'call' ? 60 : 60 * 60,
                        urgency: payload.type === 'call' ? 'high' : 'normal',
                    }
                );
                sent += 1;
            } catch (err: any) {
                failed += 1;
                const statusCode = err?.statusCode;
                // Subscription hết hạn hoặc người dùng đã thu hồi quyền thông báo
                if (statusCode === 404 || statusCode === 410) {
                    staleIds.push(sub.id);
                } else {
                    console.error(
                        `[WebPush] Gửi thất bại (${statusCode || 'unknown'}):`,
                        err?.message || err
                    );
                }
            }
        })
    );

    if (staleIds.length > 0) {
        await prisma.pushSubscription
            .deleteMany({ where: { id: { in: staleIds } } })
            .catch(() => {});
    }

    return { sent, failed };
};
