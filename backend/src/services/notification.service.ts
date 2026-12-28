import prisma, { isValidUuid } from '../helpers/prisma.helper';
import {
    getVapidPublicKey,
    isPushConfigured,
    sendPushToUser,
} from '../helpers/push.helper';

export interface SubscribePayload {
    endpoint: string;
    keys: {
        p256dh: string;
        auth: string;
    };
}

class NotificationService {
    static getVapidConfig = () => {
        const publicKey = getVapidPublicKey();
        return {
            configured: isPushConfigured(),
            publicKey,
        };
    };

    static subscribe = async (
        userId: string,
        subscription: SubscribePayload,
        userAgent?: string
    ) => {
        if (!isValidUuid(userId)) {
            throw Object.assign(new Error('Chưa đăng nhập.'), {
                statusCode: 401,
            });
        }

        const endpoint = subscription?.endpoint?.trim();
        const p256dh = subscription?.keys?.p256dh?.trim();
        const auth = subscription?.keys?.auth?.trim();

        if (!endpoint || !p256dh || !auth) {
            throw Object.assign(
                new Error('Thông tin đăng ký Web Push không hợp lệ.'),
                { statusCode: 400 }
            );
        }

        await prisma.pushSubscription.upsert({
            where: { endpoint },
            create: {
                userId,
                endpoint,
                p256dh,
                auth,
                userAgent: userAgent?.slice(0, 300) || null,
            },
            update: {
                userId,
                p256dh,
                auth,
                userAgent: userAgent?.slice(0, 300) || null,
            },
        });

        return { subscribed: true };
    };

    static unsubscribe = async (userId: string, endpoint?: string) => {
        if (!isValidUuid(userId)) {
            throw Object.assign(new Error('Chưa đăng nhập.'), {
                statusCode: 401,
            });
        }

        if (endpoint?.trim()) {
            await prisma.pushSubscription.deleteMany({
                where: {
                    userId,
                    endpoint: endpoint.trim(),
                },
            });
        } else {
            await prisma.pushSubscription.deleteMany({
                where: { userId },
            });
        }

        return { subscribed: false };
    };

    static sendTestNotification = async (userId: string) => {
        if (!isValidUuid(userId)) {
            throw Object.assign(new Error('Chưa đăng nhập.'), {
                statusCode: 401,
            });
        }

        if (!isPushConfigured()) {
            throw Object.assign(
                new Error('Máy chủ chưa cấu hình khóa VAPID cho Web Push.'),
                { statusCode: 503 }
            );
        }

        const result = await sendPushToUser(userId, {
            title: 'Vietalk',
            body: 'Thông báo đẩy đang hoạt động bình thường trên thiết bị này.',
            tag: 'vietalk-test-notification',
            url: '/chat',
            type: 'test',
        });

        return result;
    };
}

export default NotificationService;
