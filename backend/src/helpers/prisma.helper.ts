import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
    prisma?: PrismaClient;
};

const buildDatasourceUrl = (): string | undefined => {
    const raw = process.env.DATABASE_URL?.trim();
    if (!raw) return undefined;

    try {
        const parsed = new URL(raw);
        // Tăng connect_timeout lên 15s (mặc định 5s dễ timeout khi Neon Serverless đang ngủ/cold-start)
        if (!parsed.searchParams.has('connect_timeout')) {
            parsed.searchParams.set('connect_timeout', '15');
        }
        if (!parsed.searchParams.has('pool_timeout')) {
            parsed.searchParams.set('pool_timeout', '15');
        }
        return parsed.toString();
    } catch {
        return raw;
    }
};

const datasourceUrl = buildDatasourceUrl();

const prisma =
    globalForPrisma.prisma ??
    new PrismaClient({
        ...(datasourceUrl ? { datasources: { db: { url: datasourceUrl } } } : {}),
        log:
            process.env.NODE_ENV === 'development'
                ? ['warn', 'error']
                : ['error'],
    });

if (process.env.NODE_ENV !== 'production') {
    globalForPrisma.prisma = prisma;
}

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isValidUuid = (value?: string | null): value is string =>
    typeof value === 'string' && UUID_REGEX.test(value.trim());

export default prisma;
