import { Request, Response } from 'express';
import StoryService from '../services/story.service';
import { getIO } from '../sockets/index.socket';

class StoryController {
    // [GET] /api/story
    static getStoryFeed = async (request: Request, response: Response) => {
        try {
            const userId = request.user?._id;
            const groups = await StoryService.getStoryFeed(userId);
            return response.status(200).json({ groups });
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('Lỗi tải danh sách tin nhanh:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    // [POST] /api/story
    static createStory = async (request: Request, response: Response) => {
        try {
            const userId = request.user?._id;
            const { story, author, privacy, friendIds } =
                await StoryService.createStory(userId, request.body || {});

            try {
                const io = getIO();
                if (io) {
                    if (privacy === 'public') {
                        io.emit('story_updated', {
                            type: 'created',
                            authorId: userId,
                            storyId: story._id,
                        });
                    } else if (privacy === 'friends') {
                        for (const fid of friendIds) {
                            io.to(`user_${fid}`).emit('story_updated', {
                                type: 'created',
                                authorId: userId,
                                storyId: story._id,
                            });
                        }
                    }
                }
            } catch (socketErr) {
                console.error('Lỗi bắn socket story_updated:', socketErr);
            }

            return response.status(201).json({
                message: 'Đã đăng tin nhanh.',
                story,
                author,
            });
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('Lỗi đăng tin nhanh:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    // [POST] /api/story/:storyId/view
    static markViewed = async (request: Request, response: Response) => {
        try {
            const userId = request.user?._id;
            const { storyId } = request.params;
            const result = await StoryService.markViewed(storyId, userId);

            try {
                const io = getIO();
                if (io && result.authorId !== userId) {
                    io.to(`user_${result.authorId}`).emit('story_viewed', {
                        storyId: result.storyId,
                        viewCount: result.viewCount,
                    });
                }
            } catch {
                // Bỏ qua lỗi socket phụ
            }

            return response.status(200).json(result);
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('Lỗi ghi nhận lượt xem tin nhanh:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    // [POST] /api/story/:storyId/react
    static reactStory = async (request: Request, response: Response) => {
        try {
            const userId = request.user?._id;
            const { storyId } = request.params;
            const { emoji } = request.body || {};

            const result = await StoryService.reactStory(
                storyId,
                userId,
                emoji
            );

            try {
                const io = getIO();
                if (io && result.authorId !== userId) {
                    io.to(`user_${result.authorId}`).emit('story_reacted', {
                        storyId: result.storyId,
                        reactionCount: result.reactionCount,
                        reactionSummary: result.reactionSummary,
                    });
                }
            } catch {
                // Bỏ qua lỗi socket phụ
            }

            return response.status(200).json(result);
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('Lỗi thả cảm xúc tin nhanh:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    // [GET] /api/story/:storyId/viewers
    static getStoryViewers = async (request: Request, response: Response) => {
        try {
            const userId = request.user?._id;
            const { storyId } = request.params;
            const viewers = await StoryService.getStoryViewers(storyId, userId);
            return response.status(200).json({ viewers });
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('Lỗi tải danh sách người xem tin nhanh:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    // [PATCH] /api/story/:storyId/privacy
    static updateStoryPrivacy = async (
        request: Request,
        response: Response
    ) => {
        try {
            const userId = request.user?._id;
            const { storyId } = request.params;
            const { privacy } = request.body || {};

            const result = await StoryService.updateStoryPrivacy(
                storyId,
                userId,
                privacy
            );

            try {
                const io = getIO();
                if (io) {
                    if (result.privacy === 'public') {
                        io.emit('story_updated', {
                            type: 'privacy',
                            authorId: userId,
                            storyId: result.storyId,
                        });
                    } else {
                        for (const fid of result.friendIds) {
                            io.to(`user_${fid}`).emit('story_updated', {
                                type: 'privacy',
                                authorId: userId,
                                storyId: result.storyId,
                            });
                        }
                    }
                }
            } catch {
                // Bỏ qua lỗi socket phụ
            }

            return response.status(200).json({
                message: 'Đã cập nhật quyền riêng tư.',
                storyId: result.storyId,
                privacy: result.privacy,
            });
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('Lỗi cập nhật quyền riêng tư tin nhanh:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    // [DELETE] /api/story/:storyId
    static deleteStory = async (request: Request, response: Response) => {
        try {
            const userId = request.user?._id;
            const { storyId } = request.params;
            const result = await StoryService.deleteStory(storyId, userId);

            try {
                const io = getIO();
                if (io) {
                    io.emit('story_deleted', {
                        storyId: result.storyId,
                        authorId: result.authorId,
                    });
                }
            } catch {
                // Bỏ qua lỗi socket phụ
            }

            return response
                .status(200)
                .json({ message: 'Đã xóa tin nhanh.', storyId: result.storyId });
        } catch (error: any) {
            if (error.statusCode) {
                return response
                    .status(error.statusCode)
                    .json({ message: error.message });
            }
            console.error('Lỗi xóa tin nhanh:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };
}

export default StoryController;
