import { Request, Response } from 'express';
import { PrivacyScope } from '@prisma/client';
import PostService from '../services/post.service';
import { getIO } from '../sockets/index.socket';

const emitByPrivacy = (
    eventName: string,
    payload: Record<string, unknown>,
    privacy: PrivacyScope,
    authorId: string,
    friendIds: string[]
) => {
    try {
        const io = getIO();
        if (!io) return;

        if (privacy === 'public') {
            io.emit(eventName, payload);
        } else if (privacy === 'friends') {
            const targets = new Set<string>([authorId, ...friendIds]);
            for (const uid of targets) {
                io.to(`user_${uid}`).emit(eventName, payload);
            }
        } else {
            io.to(`user_${authorId}`).emit(eventName, payload);
        }
    } catch (err) {
        console.error(`Lỗi bắn socket ${eventName}:`, err);
    }
};

class PostController {
    // [GET] /api/post?filter=all|friends|public|mine&authorId=...&mediaOnly=true&cursor=...&limit=10
    static getFeed = async (request: Request, response: Response) => {
        try {
            const userId = request.user?._id;
            const filter =
                typeof request.query.filter === 'string'
                    ? request.query.filter
                    : 'all';
            const authorId =
                typeof request.query.authorId === 'string' &&
                request.query.authorId.trim()
                    ? request.query.authorId.trim()
                    : undefined;
            const mediaOnly = request.query.mediaOnly === 'true';
            const cursor =
                typeof request.query.cursor === 'string'
                    ? request.query.cursor
                    : undefined;
            const limit =
                typeof request.query.limit === 'string'
                    ? Number(request.query.limit)
                    : 10;

            const result = await PostService.getFeed(userId, {
                filter,
                authorId,
                mediaOnly,
                cursor,
                limit,
            });
            return response.status(200).json(result);
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('Lỗi tải bảng tin bài viết:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    // [GET] /api/post/:postId
    static getPostById = async (request: Request, response: Response) => {
        try {
            const userId = request.user?._id;
            const { postId } = request.params;
            const post = await PostService.getPostById(postId, userId);
            return response.status(200).json({ post });
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('Lỗi tải chi tiết bài viết:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    // [POST] /api/post
    static createPost = async (request: Request, response: Response) => {
        try {
            const userId = request.user?._id;
            const { post, privacy, friendIds } = await PostService.createPost(
                userId,
                request.body || {}
            );

            emitByPrivacy(
                'post_created',
                { postId: post._id, authorId: userId, privacy },
                privacy,
                String(userId),
                friendIds
            );

            return response.status(201).json({
                message: 'Đã đăng bài viết.',
                post,
            });
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('Lỗi đăng bài viết:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    // [PATCH] /api/post/:postId
    static updatePost = async (request: Request, response: Response) => {
        try {
            const userId = request.user?._id;
            const { postId } = request.params;
            const { post, privacy, friendIds } = await PostService.updatePost(
                postId,
                userId,
                request.body || {}
            );

            emitByPrivacy(
                'post_updated',
                { postId: post._id, authorId: userId, privacy },
                privacy === 'only_me' ? 'friends' : privacy,
                String(userId),
                friendIds
            );

            return response.status(200).json({
                message: 'Đã cập nhật bài viết.',
                post,
            });
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('Lỗi cập nhật bài viết:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    // [DELETE] /api/post/:postId
    static deletePost = async (request: Request, response: Response) => {
        try {
            const userId = request.user?._id;
            const { postId } = request.params;
            const result = await PostService.deletePost(postId, userId);

            try {
                const io = getIO();
                io?.emit('post_deleted', {
                    postId: result.postId,
                    authorId: result.authorId,
                });
            } catch {
                // Bỏ qua lỗi socket phụ
            }

            return response.status(200).json({
                message: 'Đã xóa bài viết.',
                postId: result.postId,
            });
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('Lỗi xóa bài viết:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    // [POST] /api/post/:postId/react
    static reactPost = async (request: Request, response: Response) => {
        try {
            const userId = request.user?._id;
            const { postId } = request.params;
            const { emoji } = request.body || {};

            const result = await PostService.reactPost(postId, userId, emoji);

            emitByPrivacy(
                'post_reacted',
                {
                    postId: result.postId,
                    reactorId: userId,
                    reactionCount: result.reactionCount,
                    reactionSummary: result.reactionSummary,
                },
                result.privacy,
                result.authorId,
                result.friendIds
            );

            return response.status(200).json({
                postId: result.postId,
                myReaction: result.myReaction,
                reactionCount: result.reactionCount,
                reactionSummary: result.reactionSummary,
            });
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('Lỗi thả cảm xúc bài viết:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    // [GET] /api/post/:postId/comments
    static getComments = async (request: Request, response: Response) => {
        try {
            const userId = request.user?._id;
            const { postId } = request.params;
            const comments = await PostService.getComments(postId, userId);
            return response.status(200).json({ comments });
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('Lỗi tải bình luận:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    // [POST] /api/post/:postId/comments
    static createComment = async (request: Request, response: Response) => {
        try {
            const userId = request.user?._id;
            const { postId } = request.params;
            const { content } = request.body || {};

            const result = await PostService.createComment(
                postId,
                userId,
                content
            );

            emitByPrivacy(
                'post_commented',
                {
                    postId: result.postId,
                    comment: result.comment,
                    commentCount: result.commentCount,
                },
                result.privacy,
                result.authorId,
                result.friendIds
            );

            return response.status(201).json({
                comment: result.comment,
                commentCount: result.commentCount,
            });
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('Lỗi đăng bình luận:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    // [DELETE] /api/post/:postId/comments/:commentId
    static deleteComment = async (request: Request, response: Response) => {
        try {
            const userId = request.user?._id;
            const { postId, commentId } = request.params;

            const result = await PostService.deleteComment(
                postId,
                commentId,
                userId
            );

            emitByPrivacy(
                'post_comment_deleted',
                {
                    postId: result.postId,
                    commentId: result.commentId,
                    commentCount: result.commentCount,
                },
                result.privacy,
                result.authorId,
                result.friendIds
            );

            return response.status(200).json({
                message: 'Đã xóa bình luận.',
                postId: result.postId,
                commentId: result.commentId,
                commentCount: result.commentCount,
            });
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('Lỗi xóa bình luận:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };
}

export default PostController;
