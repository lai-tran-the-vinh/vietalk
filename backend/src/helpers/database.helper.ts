import prisma from './prisma.helper';

const CLEANUP_INTERVAL_MS = 60 * 60 * 1000; // Dọn bản ghi hết hạn mỗi 1 giờ (thay thế TTL index của MongoDB)
let cleanupTimer: ReturnType<typeof setInterval> | null = null;

export const cleanupExpiredRecords = async (): Promise<void> => {
    const now = new Date();
    try {
        await Promise.all([
            prisma.pendingSignup.deleteMany({
                where: { expiresAt: { lt: now } },
            }),
            prisma.passwordReset.deleteMany({
                where: { expiresAt: { lt: now } },
            }),
            prisma.session.deleteMany({
                where: { expiresAt: { lt: now } },
            }),
        ]);
    } catch (error) {
        console.error('[PostgreSQL] Lỗi khi dọn bản ghi hết hạn:', error);
    }
};

const connectToDatabase = async (): Promise<void> => {
    try {
        await prisma.$connect();
        console.log('Kết nối đến cơ sở dữ liệu PostgreSQL thành công.');

        // Chạy dọn bản ghi hết hạn ngay khi khởi động và định kỳ mỗi giờ
        void cleanupExpiredRecords();
        if (cleanupTimer) {
            clearInterval(cleanupTimer);
        }
        cleanupTimer = setInterval(() => {
            void cleanupExpiredRecords();
        }, CLEANUP_INTERVAL_MS);
        cleanupTimer.unref?.();
    } catch (error) {
        console.error('Lỗi kết nối đến cơ sở dữ liệu PostgreSQL:', error);
        throw error;
    }
};

export default connectToDatabase;
