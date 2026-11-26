import { NextFunction, Request, Response } from 'express';

interface RateLimitOptions {
    windowMs: number;
    maxRequests: number;
    message: string;
}

interface BucketEntry {
    count: number;
    resetAt: number;
}

/**
 * Middleware giới hạn tần suất theo IP (in-memory, tự dọn rác định kỳ)
 * Dùng để chặn quét username/email hàng loạt và spam gửi mã OTP.
 */
export const createRateLimiter = ({
    windowMs,
    maxRequests,
    message,
}: RateLimitOptions) => {
    const buckets = new Map<string, BucketEntry>();

    const cleanupTimer = setInterval(() => {
        const now = Date.now();
        for (const [key, entry] of buckets.entries()) {
            if (entry.resetAt <= now) {
                buckets.delete(key);
            }
        }
    }, Math.max(windowMs, 60_000));
    cleanupTimer.unref?.();

    return (req: Request, res: Response, next: NextFunction) => {
        const forwarded = req.headers['x-forwarded-for'];
        const ip =
            (Array.isArray(forwarded)
                ? forwarded[0]
                : forwarded?.split(',')[0]?.trim()) ||
            req.ip ||
            req.socket.remoteAddress ||
            'unknown';

        const now = Date.now();
        const entry = buckets.get(ip);

        if (!entry || entry.resetAt <= now) {
            buckets.set(ip, { count: 1, resetAt: now + windowMs });
            return next();
        }

        if (entry.count >= maxRequests) {
            const retryAfter = Math.max(
                1,
                Math.ceil((entry.resetAt - now) / 1000)
            );
            res.setHeader('Retry-After', String(retryAfter));
            return res.status(429).json({ message, retryAfter });
        }

        entry.count += 1;
        return next();
    };
};

export const checkAvailabilityRateLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 40,
    message: 'Bạn kiểm tra quá nhanh, vui lòng thử lại sau ít giây.',
});

export const otpRequestRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 10,
    message: 'Bạn đã yêu cầu gửi mã xác thực quá nhiều lần. Vui lòng thử lại sau 15 phút.',
});

export const otpVerifyRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 20,
    message: 'Bạn thử xác thực quá nhiều lần. Vui lòng thử lại sau ít phút.',
});
