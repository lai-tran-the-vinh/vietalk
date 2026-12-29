import prisma from './prisma.helper';

const CLEANUP_INTERVAL_MS = 60 * 60 * 1000; // Dọn bản ghi hết hạn mỗi 1 giờ (thay thế TTL index của MongoDB)
const MAX_CONNECT_ATTEMPTS = 5;
const CONNECT_RETRY_DELAY_MS = 2500;

let cleanupTimer: ReturnType<typeof setInterval> | null = null;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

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
    let lastError: unknown;

    for (let attempt = 1; attempt <= MAX_CONNECT_ATTEMPTS; attempt += 1) {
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
            return;
        } catch (error) {
            lastError = error;
            if (attempt < MAX_CONNECT_ATTEMPTS) {
                console.warn(
                    `[PostgreSQL] Chưa kết nối được (lần ${attempt}/${MAX_CONNECT_ATTEMPTS}) — thử lại sau ${CONNECT_RETRY_DELAY_MS / 1000}s...`
                );
                await sleep(CONNECT_RETRY_DELAY_MS);
            }
        }
    }

    console.error('Lỗi kết nối đến cơ sở dữ liệu PostgreSQL:', lastError);
    throw lastError;
};

export default connectToDatabase;
