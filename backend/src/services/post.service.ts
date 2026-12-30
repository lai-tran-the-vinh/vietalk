import { PostMediaType, PrivacyScope } from '@prisma/client';
import prisma, { isValidUuid } from '../helpers/prisma.helper';
import { deleteStoredMedia } from '../helpers/r2.helper';
import {
    USER_SUMMARY_SELECT,
    serializeUserSummary,
} from '../helpers/serializer.helper';

const ALLOWED_PRIVACIES = new Set<PrivacyScope>([
    'public',
    'friends',
    'only_me',
]);
const ALLOWED_MEDIA_TYPES = new Set<PostMediaType>(['image', 'video']);
const ALLOWED_REACTIONS = new Set(['❤️', '😆', '😮', '😢', '😠', '👍']);
const MAX_MEDIA_PER_POST = 10;
const MAX_CONTENT_LENGTH = 5000;
const MAX_COMMENT_LENGTH = 1000;

const orderPair = (a: string, b: string): [string, string] =>
    a < b ? [a, b] : [b, a];

const POST_INCLUDE = {
    author: { select: USER_SUMMARY_SELECT },
    media: {
        orderBy: { order: 'asc' as const },
    },
    reactions: {
        select: {
            userId: true,
            emoji: true,
        },
        orderBy: { createdAt: 'asc' as const },
    },
    _count: {
        select: { comments: true },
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

type PostRow = {
    id: string;
    authorId: string;
    content: string | null;
    privacy: PrivacyScope;
    createdAt: Date;
    updatedAt: Date;
    author: {
        id: string;
        username: string;
        displayName: string;
        avatarUrl: string | null;
        lastOnlineAt?: Date;
    };
    media: Array<{
        id: string;
        type: PostMediaType;
        url: string;
        publicId: string | null;
        order: number;
    }>;
    reactions: Array<{ userId: string; emoji: string }>;
    _count: { comments: number };
};

const serializePost = (post: PostRow, viewerId: string) => {
    const myReaction =
        post.reactions.find((r) => r.userId === viewerId)?.emoji ?? null;

    return {
        _id: post.id,
        author: serializeUserSummary(post.author),
        content: post.content ?? '',
        privacy: post.privacy,
        media: post.media.map((m) => ({
            _id: m.id,
            type: m.type,
            url: m.url,
            publicId: m.publicId ?? undefined,
            order: m.order,
        })),
        createdAt: post.createdAt,
        updatedAt: post.updatedAt,
        myReaction,
        reactionCount: post.reactions.length,
        reactionSummary: summarizeReactions(post.reactions),
        commentCount: post._count.comments,
    };
};

interface PostMediaInput {
    type?: string;
    url?: string;
    publicId?: string;
}

const sanitizeMediaInputs = (raw?: unknown): Array<{
    type: PostMediaType;
    url: string;
    publicId: string | null;
}> => {
    if (!Array.isArray(raw)) return [];
    const cleaned: Array<{
        type: PostMediaType;
        url: string;
        publicId: string | null;
    }> = [];

    for (const item of raw.slice(0, MAX_MEDIA_PER_POST)) {
        const entry = item as PostMediaInput;
        const url = typeof entry?.url === 'string' ? entry.url.trim() : '';
        if (!url) continue;
        const type = ALLOWED_MEDIA_TYPES.has(entry.type as PostMediaType)
            ? (entry.type as PostMediaType)
            : 'image';
        const publicId =
            typeof entry.publicId === 'string' && entry.publicId.trim()
                ? entry.publicId.trim()
                : null;
        cleaned.push({ type, url, publicId });
    }

    return cleaned;
};

class PostService {
    static getFriendIds = async (userId: string): Promise<string[]> => {
        const rows = await prisma.friend.findMany({
            where: {
                OR: [{ userAId: userId }, { userBId: userId }],
            },
            select: { userAId: true, userBId: true },
        });
        return rows.map((r) => (r.userAId === userId ? r.userBId : r.userAId));
    };

    static canUserViewPost = async (
        post: { authorId: string; privacy: PrivacyScope },
        viewerId: string
    ): Promise<boolean> => {
        if (post.authorId === viewerId) return true;
        if (post.privacy === 'only_me') return false;
        if (post.privacy === 'public') return true;

        const [userAId, userBId] = orderPair(post.authorId, viewerId);
        const friendship = await prisma.friend.findUnique({
            where: { userAId_userBId: { userAId, userBId } },
            select: { id: true },
        });
        return Boolean(friendship);
    };

    static getFeed = async (
        userId: string | undefined,
        options: {
            filter?: string;
            authorId?: string;
            mediaOnly?: boolean;
            cursor?: string;
            limit?: number;
        }
    ) => {
        if (!userId || !isValidUuid(userId)) {
            throw Object.assign(new Error('Chưa đăng nhập.'), {
                statusCode: 401,
            });
        }

        const filter = options.filter || 'all';
        const safeLimit = Math.min(Math.max(Number(options.limit) || 10, 1), 30);

        let cursorDate: Date | undefined;
        if (options.cursor) {
            const parsed = new Date(options.cursor);
            if (!Number.isNaN(parsed.getTime())) {
                cursorDate = parsed;
            }
        }

        let visibilityWhere: Record<string, unknown>;

        if (options.authorId) {
            if (!isValidUuid(options.authorId)) {
                return { posts: [], nextCursor: null };
            }
            if (options.authorId === userId) {
                visibilityWhere = { authorId: userId };
            } else {
                const [userAId, userBId] = orderPair(options.authorId, userId);
                const friendship = await prisma.friend.findUnique({
                    where: { userAId_userBId: { userAId, userBId } },
                    select: { id: true },
                });
                visibilityWhere = friendship
                    ? {
                          authorId: options.authorId,
                          privacy: {
                              in: ['public' as const, 'friends' as const],
                          },
                      }
                    : {
                          authorId: options.authorId,
                          privacy: 'public' as const,
                      };
            }
        } else {
            const friendIds =
                filter === 'all' || filter === 'friends'
                    ? await PostService.getFriendIds(userId)
                    : [];

            if (filter === 'mine') {
                visibilityWhere = { authorId: userId };
            } else if (filter === 'public') {
                visibilityWhere = { privacy: 'public' as const };
            } else if (filter === 'friends') {
                visibilityWhere = {
                    privacy: 'friends' as const,
                    authorId: { in: [userId, ...friendIds] },
                };
            } else {
                visibilityWhere = {
                    OR: [
                        { authorId: userId },
                        { privacy: 'public' as const },
                        ...(friendIds.length > 0
                            ? [
                                  {
                                      privacy: 'friends' as const,
                                      authorId: { in: friendIds },
                                  },
                              ]
                            : []),
                    ],
                };
            }
        }

        const rows = await prisma.post.findMany({
            where: {
                AND: [
                    visibilityWhere,
                    ...(options.mediaOnly ? [{ media: { some: {} } }] : []),
                    ...(cursorDate ? [{ createdAt: { lt: cursorDate } }] : []),
                ],
            },
            include: POST_INCLUDE,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: safeLimit + 1,
        });

        let nextCursor: string | null = null;
        if (rows.length > safeLimit) {
            rows.pop();
            const oldest = rows[rows.length - 1];
            nextCursor = oldest?.createdAt.toISOString() || null;
        }

        return {
            posts: rows.map((row) => serializePost(row, userId)),
            nextCursor,
        };
    };

    static getPostById = async (
        postId: string,
        userId: string | undefined
    ) => {
        if (!userId || !isValidUuid(userId)) {
            throw Object.assign(new Error('Chưa đăng nhập.'), {
                statusCode: 401,
            });
        }
        if (!isValidUuid(postId)) {
            throw Object.assign(new Error('Bài viết không tồn tại.'), {
                statusCode: 404,
            });
        }

        const post = await prisma.post.findUnique({
            where: { id: postId },
            include: POST_INCLUDE,
        });

        if (!post) {
            throw Object.assign(new Error('Bài viết không tồn tại.'), {
                statusCode: 404,
            });
        }

        const allowed = await PostService.canUserViewPost(post, userId);
        if (!allowed) {
            throw Object.assign(
                new Error('Bạn không có quyền xem bài viết này.'),
                { statusCode: 403 }
            );
        }

        return serializePost(post, userId);
    };

    static createPost = async (
        userId: string | undefined,
        payload: {
            content?: string;
            privacy?: string;
            media?: unknown;
        }
    ) => {
        if (!userId || !isValidUuid(userId)) {
            throw Object.assign(new Error('Chưa đăng nhập.'), {
                statusCode: 401,
            });
        }

        const privacy = (payload.privacy || 'friends') as PrivacyScope;
        if (!ALLOWED_PRIVACIES.has(privacy)) {
            throw Object.assign(new Error('Quyền riêng tư không hợp lệ.'), {
                statusCode: 400,
            });
        }

        const content =
            typeof payload.content === 'string'
                ? payload.content.trim().slice(0, MAX_CONTENT_LENGTH)
                : '';
        const mediaItems = sanitizeMediaInputs(payload.media);

        if (!content && mediaItems.length === 0) {
            throw Object.assign(
                new Error('Vui lòng nhập nội dung hoặc thêm ít nhất một ảnh/video.'),
                { statusCode: 400 }
            );
        }

        const created = await prisma.post.create({
            data: {
                authorId: userId,
                content: content || null,
                privacy,
                ...(mediaItems.length > 0
                    ? {
                          media: {
                              create: mediaItems.map((m, idx) => ({
                                  type: m.type,
                                  url: m.url,
                                  publicId: m.publicId,
                                  order: idx,
                              })),
                          },
                      }
                    : {}),
            },
            include: POST_INCLUDE,
        });

        const friendIds =
            privacy === 'only_me'
                ? []
                : await PostService.getFriendIds(userId);

        return {
            post: serializePost(created, userId),
            privacy,
            friendIds,
        };
    };

    static updatePost = async (
        postId: string,
        userId: string | undefined,
        payload: {
            content?: string;
            privacy?: string;
            keepMediaIds?: string[];
            newMedia?: unknown;
        }
    ) => {
        if (!userId || !isValidUuid(userId)) {
            throw Object.assign(new Error('Chưa đăng nhập.'), {
                statusCode: 401,
            });
        }
        if (!isValidUuid(postId)) {
            throw Object.assign(new Error('Bài viết không tồn tại.'), {
                statusCode: 404,
            });
        }

        const existing = await prisma.post.findUnique({
            where: { id: postId },
            include: { media: { orderBy: { order: 'asc' } } },
        });

        if (!existing) {
            throw Object.assign(new Error('Bài viết không tồn tại.'), {
                statusCode: 404,
            });
        }

        if (existing.authorId !== userId) {
            throw Object.assign(
                new Error('Bạn không có quyền chỉnh sửa bài viết này.'),
                { statusCode: 403 }
            );
        }

        let nextPrivacy = existing.privacy;
        if (payload.privacy !== undefined) {
            if (!ALLOWED_PRIVACIES.has(payload.privacy as PrivacyScope)) {
                throw Object.assign(new Error('Quyền riêng tư không hợp lệ.'), {
                    statusCode: 400,
                });
            }
            nextPrivacy = payload.privacy as PrivacyScope;
        }

        const nextContent =
            payload.content !== undefined
                ? String(payload.content || '')
                      .trim()
                      .slice(0, MAX_CONTENT_LENGTH)
                : existing.content || '';

        const hasMediaChanges =
            Array.isArray(payload.keepMediaIds) || Array.isArray(payload.newMedia);

        const keepIdSet = Array.isArray(payload.keepMediaIds)
            ? new Set(payload.keepMediaIds)
            : new Set(existing.media.map((m) => m.id));

        const keptMedia = existing.media.filter((m) => keepIdSet.has(m.id));
        const removedMedia = existing.media.filter((m) => !keepIdSet.has(m.id));
        const addedMedia = hasMediaChanges
            ? sanitizeMediaInputs(payload.newMedia).slice(
                  0,
                  Math.max(0, MAX_MEDIA_PER_POST - keptMedia.length)
              )
            : [];

        const totalMediaAfter = keptMedia.length + addedMedia.length;
        if (!nextContent && totalMediaAfter === 0) {
            throw Object.assign(
                new Error('Bài viết cần có nội dung hoặc ít nhất một ảnh/video.'),
                { statusCode: 400 }
            );
        }

        const updated = await prisma.$transaction(async (tx) => {
            if (removedMedia.length > 0) {
                await tx.postMedia.deleteMany({
                    where: { id: { in: removedMedia.map((m) => m.id) } },
                });
            }

            if (addedMedia.length > 0) {
                const startOrder =
                    keptMedia.length > 0
                        ? Math.max(...keptMedia.map((m) => m.order)) + 1
                        : 0;
                await tx.postMedia.createMany({
                    data: addedMedia.map((m, idx) => ({
                        postId,
                        type: m.type,
                        url: m.url,
                        publicId: m.publicId,
                        order: startOrder + idx,
                    })),
                });
            }

            return tx.post.update({
                where: { id: postId },
                data: {
                    content: nextContent || null,
                    privacy: nextPrivacy,
                },
                include: POST_INCLUDE,
            });
        });

        for (const item of removedMedia) {
            if (item.publicId) {
                deleteStoredMedia(item.publicId, {
                    mediaUrl: item.url,
                    resourceType: item.type === 'video' ? 'video' : 'image',
                }).catch(() => {});
            }
        }

        const friendIds = await PostService.getFriendIds(userId);
        return {
            post: serializePost(updated, userId),
            privacy: nextPrivacy,
            friendIds,
        };
    };

    static deletePost = async (
        postId: string,
        userId: string | undefined
    ) => {
        if (!userId || !isValidUuid(userId)) {
            throw Object.assign(new Error('Chưa đăng nhập.'), {
                statusCode: 401,
            });
        }
        if (!isValidUuid(postId)) {
            throw Object.assign(new Error('Bài viết không tồn tại.'), {
                statusCode: 404,
            });
        }

        const post = await prisma.post.findUnique({
            where: { id: postId },
            include: {
                media: {
                    select: { url: true, publicId: true, type: true },
                },
            },
        });

        if (!post) {
            throw Object.assign(new Error('Bài viết không tồn tại.'), {
                statusCode: 404,
            });
        }

        if (post.authorId !== userId) {
            throw Object.assign(
                new Error('Bạn không có quyền xóa bài viết này.'),
                { statusCode: 403 }
            );
        }

        await prisma.post.delete({ where: { id: postId } });

        for (const item of post.media) {
            if (item.publicId) {
                deleteStoredMedia(item.publicId, {
                    mediaUrl: item.url,
                    resourceType: item.type === 'video' ? 'video' : 'image',
                }).catch((err) => {
                    console.warn('[Post] Không thể xóa media trên R2:', err?.message);
                });
            }
        }

        const friendIds = await PostService.getFriendIds(userId);
        return { postId, authorId: post.authorId, friendIds };
    };

    static reactPost = async (
        postId: string,
        userId: string | undefined,
        emoji?: string
    ) => {
        if (!userId || !isValidUuid(userId)) {
            throw Object.assign(new Error('Chưa đăng nhập.'), {
                statusCode: 401,
            });
        }
        if (!isValidUuid(postId)) {
            throw Object.assign(new Error('Bài viết không tồn tại.'), {
                statusCode: 404,
            });
        }

        const cleanEmoji = (emoji || '').trim();
        if (cleanEmoji && !ALLOWED_REACTIONS.has(cleanEmoji)) {
            throw Object.assign(new Error('Biểu cảm không hợp lệ.'), {
                statusCode: 400,
            });
        }

        const post = await prisma.post.findUnique({
            where: { id: postId },
            select: { id: true, authorId: true, privacy: true },
        });

        if (!post) {
            throw Object.assign(new Error('Bài viết không tồn tại.'), {
                statusCode: 404,
            });
        }

        const allowed = await PostService.canUserViewPost(post, userId);
        if (!allowed) {
            throw Object.assign(
                new Error('Bạn không có quyền tương tác với bài viết này.'),
                { statusCode: 403 }
            );
        }

        const existing = await prisma.postReaction.findUnique({
            where: { postId_userId: { postId, userId } },
            select: { emoji: true },
        });

        let myReaction: string | null = null;
        if (!cleanEmoji || existing?.emoji === cleanEmoji) {
            if (existing) {
                await prisma.postReaction.delete({
                    where: { postId_userId: { postId, userId } },
                });
            }
            myReaction = null;
        } else {
            await prisma.postReaction.upsert({
                where: { postId_userId: { postId, userId } },
                create: { postId, userId, emoji: cleanEmoji },
                update: { emoji: cleanEmoji },
            });
            myReaction = cleanEmoji;
        }

        const allReactions = await prisma.postReaction.findMany({
            where: { postId },
            select: { emoji: true },
        });

        const friendIds =
            post.privacy === 'friends'
                ? await PostService.getFriendIds(post.authorId)
                : [];

        return {
            postId,
            authorId: post.authorId,
            privacy: post.privacy,
            friendIds,
            myReaction,
            reactionCount: allReactions.length,
            reactionSummary: summarizeReactions(allReactions),
        };
    };

    static getComments = async (
        postId: string,
        userId: string | undefined
    ) => {
        if (!userId || !isValidUuid(userId)) {
            throw Object.assign(new Error('Chưa đăng nhập.'), {
                statusCode: 401,
            });
        }
        if (!isValidUuid(postId)) {
            throw Object.assign(new Error('Bài viết không tồn tại.'), {
                statusCode: 404,
            });
        }

        const post = await prisma.post.findUnique({
            where: { id: postId },
            select: { id: true, authorId: true, privacy: true },
        });

        if (!post) {
            throw Object.assign(new Error('Bài viết không tồn tại.'), {
                statusCode: 404,
            });
        }

        const allowed = await PostService.canUserViewPost(post, userId);
        if (!allowed) {
            throw Object.assign(
                new Error('Bạn không có quyền xem bình luận của bài viết này.'),
                { statusCode: 403 }
            );
        }

        const rows = await prisma.postComment.findMany({
            where: { postId },
            include: { author: { select: USER_SUMMARY_SELECT } },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            take: 200,
        });

        return rows.map((row) => ({
            _id: row.id,
            postId: row.postId,
            author: serializeUserSummary(row.author),
            content: row.content,
            createdAt: row.createdAt,
        }));
    };

    static createComment = async (
        postId: string,
        userId: string | undefined,
        rawContent?: string
    ) => {
        if (!userId || !isValidUuid(userId)) {
            throw Object.assign(new Error('Chưa đăng nhập.'), {
                statusCode: 401,
            });
        }
        if (!isValidUuid(postId)) {
            throw Object.assign(new Error('Bài viết không tồn tại.'), {
                statusCode: 404,
            });
        }

        const content = (rawContent || '').trim().slice(0, MAX_COMMENT_LENGTH);
        if (!content) {
            throw Object.assign(
                new Error('Nội dung bình luận không được để trống.'),
                { statusCode: 400 }
            );
        }

        const post = await prisma.post.findUnique({
            where: { id: postId },
            select: { id: true, authorId: true, privacy: true },
        });

        if (!post) {
            throw Object.assign(new Error('Bài viết không tồn tại.'), {
                statusCode: 404,
            });
        }

        const allowed = await PostService.canUserViewPost(post, userId);
        if (!allowed) {
            throw Object.assign(
                new Error('Bạn không có quyền bình luận bài viết này.'),
                { statusCode: 403 }
            );
        }

        const created = await prisma.postComment.create({
            data: { postId, authorId: userId, content },
            include: { author: { select: USER_SUMMARY_SELECT } },
        });
        const commentCount = await prisma.postComment.count({
            where: { postId },
        });
        const friendIds =
            post.privacy === 'friends'
                ? await PostService.getFriendIds(post.authorId)
                : [];

        return {
            postId,
            authorId: post.authorId,
            privacy: post.privacy,
            friendIds,
            commentCount,
            comment: {
                _id: created.id,
                postId: created.postId,
                author: serializeUserSummary(created.author),
                content: created.content,
                createdAt: created.createdAt,
            },
        };
    };

    static deleteComment = async (
        postId: string,
        commentId: string,
        userId: string | undefined
    ) => {
        if (!userId || !isValidUuid(userId)) {
            throw Object.assign(new Error('Chưa đăng nhập.'), {
                statusCode: 401,
            });
        }
        if (!isValidUuid(postId) || !isValidUuid(commentId)) {
            throw Object.assign(new Error('Bình luận không tồn tại.'), {
                statusCode: 404,
            });
        }

        const comment = await prisma.postComment.findUnique({
            where: { id: commentId },
            include: {
                post: { select: { id: true, authorId: true, privacy: true } },
            },
        });

        if (!comment || comment.postId !== postId) {
            throw Object.assign(new Error('Bình luận không tồn tại.'), {
                statusCode: 404,
            });
        }

        if (
            comment.authorId !== userId &&
            comment.post.authorId !== userId
        ) {
            throw Object.assign(
                new Error('Bạn không có quyền xóa bình luận này.'),
                { statusCode: 403 }
            );
        }

        await prisma.postComment.delete({ where: { id: commentId } });
        const commentCount = await prisma.postComment.count({
            where: { postId },
        });
        const friendIds =
            comment.post.privacy === 'friends'
                ? await PostService.getFriendIds(comment.post.authorId)
                : [];

        return {
            postId,
            commentId,
            authorId: comment.post.authorId,
            privacy: comment.post.privacy,
            friendIds,
            commentCount,
        };
    };
}

export default PostService;
