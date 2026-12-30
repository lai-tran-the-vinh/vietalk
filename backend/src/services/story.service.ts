import { PrivacyScope, StoryMediaType } from '@prisma/client';
import prisma, { isValidUuid } from '../helpers/prisma.helper';
import { deleteStoredMedia } from '../helpers/r2.helper';
import {
    USER_SUMMARY_SELECT,
    serializeUserSummary,
} from '../helpers/serializer.helper';

const STORY_TTL_MS = 24 * 60 * 60 * 1000;
const ALLOWED_PRIVACIES = new Set<PrivacyScope>([
    'public',
    'friends',
    'only_me',
]);
const ALLOWED_TYPES = new Set<StoryMediaType>(['image', 'video', 'text']);
const ALLOWED_REACTIONS = new Set(['❤️', '😆', '😮', '😢', '😠', '👍']);
const ALLOWED_BG_STYLES = new Set([
    'ocean',
    'emerald',
    'slate',
    'indigo',
    'amber',
    'rose',
]);

const orderPair = (a: string, b: string): [string, string] =>
    a < b ? [a, b] : [b, a];

const STORY_INCLUDE = {
    author: { select: USER_SUMMARY_SELECT },
    views: {
        select: {
            viewerId: true,
            viewedAt: true,
        },
    },
    reactions: {
        select: {
            userId: true,
            emoji: true,
        },
        orderBy: { createdAt: 'asc' as const },
    },
};

const summarizeReactions = (reactions: Array<{ emoji: string }>) => {
    const map = new Map<string, number>();
    for (const r of reactions) {
        map.set(r.emoji, (map.get(r.emoji) || 0) + 1);
    }
    return Array.from(map.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([emoji, count]) => ({ emoji, count }));
};

const serializeStory = (
    story: {
        id: string;
        authorId: string;
        type: StoryMediaType;
        privacy: PrivacyScope;
        mediaUrl: string | null;
        caption: string | null;
        backgroundStyle: string | null;
        duration: number | null;
        expiresAt: Date;
        createdAt: Date;
        views: Array<{ viewerId: string; viewedAt: Date }>;
        reactions: Array<{ userId: string; emoji: string }>;
    },
    viewerId: string
) => {
    const isMine = story.authorId === viewerId;
    const isViewedByMe =
        isMine || story.views.some((v) => v.viewerId === viewerId);
    const myReaction =
        story.reactions.find((r) => r.userId === viewerId)?.emoji ?? null;

    return {
        _id: story.id,
        authorId: story.authorId,
        type: story.type,
        privacy: story.privacy,
        mediaUrl: story.mediaUrl ?? undefined,
        caption: story.caption ?? '',
        backgroundStyle: story.backgroundStyle ?? undefined,
        duration: story.duration ?? undefined,
        expiresAt: story.expiresAt,
        createdAt: story.createdAt,
        isViewedByMe,
        viewCount: story.views.length,
        myReaction,
        reactionCount: story.reactions.length,
        reactionSummary: summarizeReactions(story.reactions),
    };
};

class StoryService {
    static getFriendIds = async (userId: string): Promise<string[]> => {
        const rows = await prisma.friend.findMany({
            where: {
                OR: [{ userAId: userId }, { userBId: userId }],
            },
            select: { userAId: true, userBId: true },
        });
        return rows.map((r) => (r.userAId === userId ? r.userBId : r.userAId));
    };

    static canUserViewStory = async (
        story: { authorId: string; privacy: PrivacyScope },
        viewerId: string
    ): Promise<boolean> => {
        if (story.authorId === viewerId) return true;
        if (story.privacy === 'only_me') return false;
        if (story.privacy === 'public') return true;

        const [userAId, userBId] = orderPair(story.authorId, viewerId);
        const friendship = await prisma.friend.findUnique({
            where: { userAId_userBId: { userAId, userBId } },
            select: { id: true },
        });
        return Boolean(friendship);
    };

    static getStoryFeed = async (userId: string | undefined) => {
        if (!userId || !isValidUuid(userId)) {
            throw Object.assign(new Error('Chưa đăng nhập.'), {
                statusCode: 401,
            });
        }

        const now = new Date();
        const friendIds = await StoryService.getFriendIds(userId);

        const stories = await prisma.story.findMany({
            where: {
                expiresAt: { gt: now },
                OR: [
                    { authorId: userId },
                    { privacy: 'public' },
                    ...(friendIds.length > 0
                        ? [
                              {
                                  privacy: 'friends' as const,
                                  authorId: { in: friendIds },
                              },
                          ]
                        : []),
                ],
            },
            include: STORY_INCLUDE,
            orderBy: { createdAt: 'asc' },
        });

        const groupMap = new Map<
            string,
            {
                author: ReturnType<typeof serializeUserSummary>;
                stories: ReturnType<typeof serializeStory>[];
                hasUnviewed: boolean;
                latestAt: number;
                isSelf: boolean;
            }
        >();

        for (const row of stories) {
            const serialized = serializeStory(row, userId);
            const existing = groupMap.get(row.authorId);
            const createdTs = row.createdAt.getTime();

            if (!existing) {
                groupMap.set(row.authorId, {
                    author: serializeUserSummary(row.author),
                    stories: [serialized],
                    hasUnviewed:
                        row.authorId !== userId && !serialized.isViewedByMe,
                    latestAt: createdTs,
                    isSelf: row.authorId === userId,
                });
            } else {
                existing.stories.push(serialized);
                if (row.authorId !== userId && !serialized.isViewedByMe) {
                    existing.hasUnviewed = true;
                }
                if (createdTs > existing.latestAt) {
                    existing.latestAt = createdTs;
                }
            }
        }

        const groups = Array.from(groupMap.values()).sort((a, b) => {
            if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
            if (a.hasUnviewed !== b.hasUnviewed) return a.hasUnviewed ? -1 : 1;
            return b.latestAt - a.latestAt;
        });

        return groups.map((g) => ({
            author: g.author,
            stories: g.stories,
            hasUnviewed: g.hasUnviewed,
            latestAt: new Date(g.latestAt).toISOString(),
        }));
    };

    static createStory = async (
        userId: string | undefined,
        payload: {
            type?: string;
            privacy?: string;
            mediaUrl?: string;
            mediaPublicId?: string;
            caption?: string;
            backgroundStyle?: string;
            duration?: number;
        }
    ) => {
        if (!userId || !isValidUuid(userId)) {
            throw Object.assign(new Error('Chưa đăng nhập.'), {
                statusCode: 401,
            });
        }

        const type = (payload.type || 'image') as StoryMediaType;
        if (!ALLOWED_TYPES.has(type)) {
            throw Object.assign(new Error('Định dạng tin nhanh không hợp lệ.'), {
                statusCode: 400,
            });
        }

        const privacy = (payload.privacy || 'friends') as PrivacyScope;
        if (!ALLOWED_PRIVACIES.has(privacy)) {
            throw Object.assign(new Error('Quyền riêng tư không hợp lệ.'), {
                statusCode: 400,
            });
        }

        const caption = (payload.caption || '').trim().slice(0, 300);
        const mediaUrl = (payload.mediaUrl || '').trim();
        const mediaPublicId = (payload.mediaPublicId || '').trim() || null;

        if (type === 'text') {
            if (!caption) {
                throw Object.assign(
                    new Error('Vui lòng nhập nội dung cho tin nhanh.'),
                    { statusCode: 400 }
                );
            }
        } else {
            if (!mediaUrl) {
                throw Object.assign(
                    new Error('Vui lòng chọn ảnh hoặc video để đăng tin.'),
                    { statusCode: 400 }
                );
            }
        }

        const backgroundStyle =
            type === 'text' &&
            payload.backgroundStyle &&
            ALLOWED_BG_STYLES.has(payload.backgroundStyle)
                ? payload.backgroundStyle
                : type === 'text'
                  ? 'ocean'
                  : null;

        const duration =
            type === 'video' &&
            typeof payload.duration === 'number' &&
            Number.isFinite(payload.duration) &&
            payload.duration > 0
                ? Math.min(payload.duration, 65)
                : null;

        const created = await prisma.story.create({
            data: {
                authorId: userId,
                type,
                privacy,
                mediaUrl: type === 'text' ? null : mediaUrl,
                mediaPublicId: type === 'text' ? null : mediaPublicId,
                caption: caption || null,
                backgroundStyle,
                duration,
                expiresAt: new Date(Date.now() + STORY_TTL_MS),
            },
            include: STORY_INCLUDE,
        });

        const friendIds =
            privacy === 'only_me'
                ? []
                : await StoryService.getFriendIds(userId);

        return {
            story: serializeStory(created, userId),
            author: serializeUserSummary(created.author),
            privacy,
            friendIds,
        };
    };

    static markViewed = async (
        storyId: string,
        userId: string | undefined
    ) => {
        if (!userId || !isValidUuid(userId)) {
            throw Object.assign(new Error('Chưa đăng nhập.'), {
                statusCode: 401,
            });
        }
        if (!isValidUuid(storyId)) {
            throw Object.assign(new Error('Tin nhanh không tồn tại.'), {
                statusCode: 404,
            });
        }

        const story = await prisma.story.findUnique({
            where: { id: storyId },
            select: {
                id: true,
                authorId: true,
                privacy: true,
                expiresAt: true,
            },
        });

        if (!story || story.expiresAt <= new Date()) {
            throw Object.assign(
                new Error('Tin nhanh không tồn tại hoặc đã hết hạn.'),
                { statusCode: 404 }
            );
        }

        const allowed = await StoryService.canUserViewStory(story, userId);
        if (!allowed) {
            throw Object.assign(
                new Error('Bạn không có quyền xem tin nhanh này.'),
                { statusCode: 403 }
            );
        }

        if (story.authorId !== userId) {
            await prisma.storyView.upsert({
                where: {
                    storyId_viewerId: { storyId, viewerId: userId },
                },
                create: { storyId, viewerId: userId },
                update: {},
            });
        }

        const viewCount = await prisma.storyView.count({ where: { storyId } });
        return { storyId, authorId: story.authorId, viewCount };
    };

    static reactStory = async (
        storyId: string,
        userId: string | undefined,
        emoji?: string
    ) => {
        if (!userId || !isValidUuid(userId)) {
            throw Object.assign(new Error('Chưa đăng nhập.'), {
                statusCode: 401,
            });
        }
        if (!isValidUuid(storyId)) {
            throw Object.assign(new Error('Tin nhanh không tồn tại.'), {
                statusCode: 404,
            });
        }

        const cleanEmoji = (emoji || '').trim();
        if (cleanEmoji && !ALLOWED_REACTIONS.has(cleanEmoji)) {
            throw Object.assign(new Error('Biểu cảm không hợp lệ.'), {
                statusCode: 400,
            });
        }

        const story = await prisma.story.findUnique({
            where: { id: storyId },
            select: {
                id: true,
                authorId: true,
                privacy: true,
                expiresAt: true,
            },
        });

        if (!story || story.expiresAt <= new Date()) {
            throw Object.assign(
                new Error('Tin nhanh không tồn tại hoặc đã hết hạn.'),
                { statusCode: 404 }
            );
        }

        if (story.authorId === userId) {
            throw Object.assign(
                new Error('Không thể thả cảm xúc vào tin của chính bạn.'),
                { statusCode: 400 }
            );
        }

        const allowed = await StoryService.canUserViewStory(story, userId);
        if (!allowed) {
            throw Object.assign(
                new Error('Bạn không có quyền tương tác với tin nhanh này.'),
                { statusCode: 403 }
            );
        }

        const existing = await prisma.storyReaction.findUnique({
            where: { storyId_userId: { storyId, userId } },
            select: { emoji: true },
        });

        let myReaction: string | null = null;

        if (!cleanEmoji || existing?.emoji === cleanEmoji) {
            if (existing) {
                await prisma.storyReaction.delete({
                    where: { storyId_userId: { storyId, userId } },
                });
            }
            myReaction = null;
        } else {
            await prisma.storyReaction.upsert({
                where: { storyId_userId: { storyId, userId } },
                create: { storyId, userId, emoji: cleanEmoji },
                update: { emoji: cleanEmoji },
            });
            myReaction = cleanEmoji;
        }

        const allReactions = await prisma.storyReaction.findMany({
            where: { storyId },
            select: { emoji: true },
        });

        return {
            storyId,
            authorId: story.authorId,
            myReaction,
            reactionCount: allReactions.length,
            reactionSummary: summarizeReactions(allReactions),
        };
    };

    static getStoryViewers = async (
        storyId: string,
        userId: string | undefined
    ) => {
        if (!userId || !isValidUuid(userId)) {
            throw Object.assign(new Error('Chưa đăng nhập.'), {
                statusCode: 401,
            });
        }
        if (!isValidUuid(storyId)) {
            throw Object.assign(new Error('Tin nhanh không tồn tại.'), {
                statusCode: 404,
            });
        }

        const story = await prisma.story.findUnique({
            where: { id: storyId },
            select: { id: true, authorId: true },
        });

        if (!story) {
            throw Object.assign(new Error('Tin nhanh không tồn tại.'), {
                statusCode: 404,
            });
        }

        if (story.authorId !== userId) {
            throw Object.assign(
                new Error('Chỉ tác giả mới có thể xem danh sách người đã xem.'),
                { statusCode: 403 }
            );
        }

        const [views, reactions] = await Promise.all([
            prisma.storyView.findMany({
                where: { storyId },
                include: { viewer: { select: USER_SUMMARY_SELECT } },
                orderBy: { viewedAt: 'desc' },
            }),
            prisma.storyReaction.findMany({
                where: { storyId },
                select: { userId: true, emoji: true },
            }),
        ]);

        const reactionMap = new Map(reactions.map((r) => [r.userId, r.emoji]));

        return views.map((v) => ({
            ...serializeUserSummary(v.viewer),
            viewedAt: v.viewedAt,
            emoji: reactionMap.get(v.viewerId) ?? null,
        }));
    };

    static updateStoryPrivacy = async (
        storyId: string,
        userId: string | undefined,
        privacy?: string
    ) => {
        if (!userId || !isValidUuid(userId)) {
            throw Object.assign(new Error('Chưa đăng nhập.'), {
                statusCode: 401,
            });
        }
        if (!isValidUuid(storyId)) {
            throw Object.assign(new Error('Tin nhanh không tồn tại.'), {
                statusCode: 404,
            });
        }

        const nextPrivacy = privacy as PrivacyScope;
        if (!ALLOWED_PRIVACIES.has(nextPrivacy)) {
            throw Object.assign(new Error('Quyền riêng tư không hợp lệ.'), {
                statusCode: 400,
            });
        }

        const story = await prisma.story.findUnique({
            where: { id: storyId },
            select: { id: true, authorId: true },
        });

        if (!story) {
            throw Object.assign(new Error('Tin nhanh không tồn tại.'), {
                statusCode: 404,
            });
        }

        if (story.authorId !== userId) {
            throw Object.assign(
                new Error('Bạn không có quyền chỉnh sửa tin nhanh này.'),
                { statusCode: 403 }
            );
        }

        await prisma.story.update({
            where: { id: storyId },
            data: { privacy: nextPrivacy },
        });

        const friendIds = await StoryService.getFriendIds(userId);
        return { storyId, privacy: nextPrivacy, friendIds };
    };

    static deleteStory = async (
        storyId: string,
        userId: string | undefined
    ) => {
        if (!userId || !isValidUuid(userId)) {
            throw Object.assign(new Error('Chưa đăng nhập.'), {
                statusCode: 401,
            });
        }
        if (!isValidUuid(storyId)) {
            throw Object.assign(new Error('Tin nhanh không tồn tại.'), {
                statusCode: 404,
            });
        }

        const story = await prisma.story.findUnique({
            where: { id: storyId },
            select: {
                id: true,
                authorId: true,
                type: true,
                mediaUrl: true,
                mediaPublicId: true,
            },
        });

        if (!story) {
            throw Object.assign(new Error('Tin nhanh không tồn tại.'), {
                statusCode: 404,
            });
        }

        if (story.authorId !== userId) {
            throw Object.assign(
                new Error('Bạn không có quyền xóa tin nhanh này.'),
                { statusCode: 403 }
            );
        }

        await prisma.story.delete({ where: { id: storyId } });

        if (story.mediaPublicId) {
            deleteStoredMedia(story.mediaPublicId, {
                mediaUrl: story.mediaUrl,
                resourceType: story.type === 'video' ? 'video' : 'image',
            }).catch((err) => {
                console.warn(
                    '[Story] Không thể xóa media trên kho lưu trữ:',
                    err?.message
                );
            });
        }

        const friendIds = await StoryService.getFriendIds(userId);
        return { storyId, authorId: story.authorId, friendIds };
    };

    static cleanupExpiredStories = async () => {
        try {
            const expired = await prisma.story.findMany({
                where: { expiresAt: { lte: new Date() } },
                select: {
                    id: true,
                    type: true,
                    mediaUrl: true,
                    mediaPublicId: true,
                },
                take: 50,
            });
            if (expired.length === 0) return;

            for (const item of expired) {
                if (item.mediaPublicId) {
                    await deleteStoredMedia(item.mediaPublicId, {
                        mediaUrl: item.mediaUrl,
                        resourceType:
                            item.type === 'video' ? 'video' : 'image',
                    }).catch(() => {});
                }
            }

            await prisma.story.deleteMany({
                where: { id: { in: expired.map((e) => e.id) } },
            });
        } catch (err) {
            console.warn('[Story] Lỗi dọn tin nhanh hết hạn:', err);
        }
    };

    static scheduleExpiredCleanup = () => {
        void StoryService.cleanupExpiredStories();
        const timer = setInterval(
            () => void StoryService.cleanupExpiredStories(),
            30 * 60 * 1000
        );
        timer.unref?.();
    };
}

export default StoryService;
