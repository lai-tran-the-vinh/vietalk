import { Request, Response, NextFunction } from 'express';
import prisma, { isValidUuid } from '../helpers/prisma.helper';

const pair = (userAId: string, userBId: string): [string, string] =>
    userAId < userBId ? [userAId, userBId] : [userBId, userAId];

export const verifyGroupMemberShip = async (
    request: Request,
    response: Response,
    next: NextFunction
) => {
    try {
        const { conversationId } = request.body;
        const userId = request.user?._id;

        if (!userId || !isValidUuid(conversationId)) {
            return response
                .status(404)
                .json({ message: 'Cuộc trò chuyện không tồn tại.' });
        }

        const conversation = await prisma.conversation.findUnique({
            where: { id: conversationId },
            include: {
                participants: { select: { userId: true } },
            },
        });

        if (!conversation) {
            return response
                .status(404)
                .json({ message: 'Cuộc trò chuyện không tồn tại.' });
        }

        const isMember = conversation.participants.some(
            (participant) => participant.userId === userId
        );

        if (!isMember) {
            return response.status(403).json({
                message:
                    'Bạn không phải là thành viên của cuộc trò chuyện này.',
            });
        }

        (request as any).conversation = conversation;
        next();
    } catch (error) {
        console.error('Lỗi khi xác minh thành viên nhóm:', error);
        return response.status(500).json({ message: 'Lỗi hệ thống' });
    }
};

const verifyFriendship = async (
    request: Request,
    response: Response,
    next: NextFunction
) => {
    try {
        const userId = request.user?._id;
        const recipientId: string | null = request.body?.recipientId ?? null;
        const memberIds: string[] = request.body?.memberIds ?? [];

        if (!userId) {
            return response.status(401).json({ message: 'Chưa đăng nhập.' });
        }

        if (!recipientId && memberIds.length === 0) {
            return response
                .status(400)
                .json({ message: 'Cần cung cấp recipientId hoặc memberIds.' });
        }

        if (recipientId) {
            if (!isValidUuid(recipientId)) {
                return response
                    .status(403)
                    .json({ message: 'Chỉ có thể nhắn tin với bạn bè.' });
            }
            const [userAId, userBId] = pair(userId, recipientId);
            const isFriend = await prisma.friend.findUnique({
                where: { userAId_userBId: { userAId, userBId } },
                select: { id: true },
            });

            if (!isFriend) {
                return response
                    .status(403)
                    .json({ message: 'Chỉ có thể nhắn tin với bạn bè.' });
            }
            return next();
        }

        const checks = await Promise.all(
            memberIds.map(async (memberId: string) => {
                if (!isValidUuid(memberId)) return memberId;
                const [userAId, userBId] = pair(userId, memberId);
                const isFriend = await prisma.friend.findUnique({
                    where: { userAId_userBId: { userAId, userBId } },
                    select: { id: true },
                });
                return isFriend ? null : memberId;
            })
        );

        const isNotFriends = checks.filter(Boolean);
        if (isNotFriends.length > 0) {
            return response.status(403).json({
                message: 'Chỉ có thể thêm bạn bè vào cuộc trò chuyện.',
                isNotFriends,
            });
        }

        next();
    } catch (error) {
        console.error('Lỗi khi xác minh quan hệ bạn bè:', error);
        return response.status(500).json({ message: 'Lỗi hệ thống' });
    }
};

export default verifyFriendship;
