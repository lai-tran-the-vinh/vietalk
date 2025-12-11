import FriendModel from '../models/friend.model';
import { Request, Response, NextFunction } from 'express';
import ConversationModel from '../models/conversation.model';

const pair = (userAId: String, userBId: String) =>
    userAId < userBId ? [userAId, userBId] : [userBId, userAId];

const verifyFriendship = async (
    request: Request,
    response: Response,
    next: NextFunction
) => {
    try {
        const userId = request.user?._id.toString();
        const recipientId = request.body?.recipientId ?? null;
        const memberIds = request.body?.memberIds ?? [];

        if (!recipientId && memberIds.length === 0) {
            return response
                .status(400)
                .json({ message: 'Cần cung cấp recipientId hoặc memberIds.' });
        }

        if (recipientId) {
            if (userId) {
                const [userAId, userBId] = pair(userId, recipientId);
                const isFriend = await FriendModel.findOne({
                    userA: userAId,
                    userB: userBId,
                });

                if (!isFriend) {
                    return response
                        .status(403)
                        .json({ message: 'Chỉ có thể nhắn tin với bạn bè.' });
                }
                return next();
            }
        }

        const isMembersAreFriend = memberIds.map(async (memberId: string) => {
            if (userId) {
                const [userAId, userBId] = pair(userId, memberId);
                const isFriend = await FriendModel.findOne({
                    userA: userAId,
                    userB: userBId,
                });
                return isFriend ? null : memberId;
            }
        });

        const result = await Promise.all(isMembersAreFriend);
        const isNotFriends = result.filter(Boolean);
        if (isNotFriends.length > 0) {
            return response.status(403).json({
                message: `Chỉ có thể thêm bạn bè vào cuộc trò chuyện.`,
                isNotFriends,
            });
        }
        next();
    } catch (error) {
        console.log('Lỗi khi xác minh quan hệ bạn bè:', error);
        return response.status(500).json({ message: 'Lỗi hệ thống' });
    }
};

export default verifyFriendship;
