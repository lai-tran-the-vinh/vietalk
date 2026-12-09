import prisma, { isValidUuid } from '../helpers/prisma.helper';
import {
    CONVERSATION_INCLUDE,
    serializeConversation,
    serializeUserSummary,
} from '../helpers/serializer.helper';

const orderPair = (a: string, b: string): [string, string] =>
    a < b ? [a, b] : [b, a];

class FriendService {
    static sendFriendRequest = async (
        from: string | undefined,
        to: string,
        message?: string
    ) => {
        if (!from || !isValidUuid(from)) {
            throw Object.assign(new Error('Chưa đăng nhập.'), {
                statusCode: 401,
            });
        }

        if (!message || message.trim() === '') {
            throw Object.assign(
                new Error('Vui lòng nhập lời nhắn kết bạn.'),
                { statusCode: 400 }
            );
        }

        if (!isValidUuid(to)) {
            throw Object.assign(new Error('Người dùng không tồn tại.'), {
                statusCode: 404,
            });
        }

        if (from === to) {
            throw Object.assign(
                new Error('Bạn không thể gửi lời mời kết bạn cho chính mình.'),
                { statusCode: 400 }
            );
        }

        const userExist = await prisma.user.findUnique({
            where: { id: to },
            select: { id: true },
        });
        if (!userExist) {
            throw Object.assign(new Error('Người dùng không tồn tại.'), {
                statusCode: 404,
            });
        }

        const [userAId, userBId] = orderPair(from, to);

        const [alreadyFriend, existingRequest] = await Promise.all([
            prisma.friend.findUnique({
                where: { userAId_userBId: { userAId, userBId } },
                select: { id: true },
            }),
            prisma.friendRequest.findFirst({
                where: {
                    OR: [
                        { fromId: from, toId: to },
                        { fromId: to, toId: from },
                    ],
                },
                select: { id: true },
            }),
        ]);

        if (alreadyFriend) {
            throw Object.assign(
                new Error('Bạn đã là bạn bè với người dùng này.'),
                { statusCode: 400 }
            );
        }

        if (existingRequest) {
            throw Object.assign(
                new Error(
                    'Đã có lời mời kết bạn đang chờ xử lý giữa hai người dùng.'
                ),
                { statusCode: 400 }
            );
        }

        const created = await prisma.friendRequest.create({
            data: {
                fromId: from,
                toId: to,
                message: message.trim().slice(0, 300),
            },
        });

        return {
            _id: created.id,
            from: created.fromId,
            to: created.toId,
            message: created.message,
            createdAt: created.createdAt,
            updatedAt: created.updatedAt,
        };
    };

    static acceptFriendRequest = async (
        requestId: string,
        userId: string | undefined
    ) => {
        if (!userId || !isValidUuid(userId)) {
            throw Object.assign(new Error('Chưa đăng nhập.'), {
                statusCode: 401,
            });
        }

        if (!isValidUuid(requestId)) {
            throw Object.assign(new Error('Yêu cầu kết bạn không tồn tại.'), {
                statusCode: 404,
            });
        }

        const requestData = await prisma.friendRequest.findUnique({
            where: { id: requestId },
            include: {
                from: {
                    select: {
                        id: true,
                        username: true,
                        displayName: true,
                        avatarUrl: true,
                    },
                },
            },
        });

        if (!requestData) {
            throw Object.assign(new Error('Yêu cầu kết bạn không tồn tại.'), {
                statusCode: 404,
            });
        }

        if (requestData.toId !== userId) {
            throw Object.assign(
                new Error('Bạn không có quyền chấp nhận yêu cầu này.'),
                { statusCode: 403 }
            );
        }

        const [userAId, userBId] = orderPair(
            requestData.fromId,
            requestData.toId
        );

        // ACID Transaction: tạo quan hệ bạn bè + xóa lời mời + tìm hoặc tạo hội thoại 1-1
        const { friend, conversation } = await prisma.$transaction(
            async (tx) => {
                const createdFriend = await tx.friend.upsert({
                    where: { userAId_userBId: { userAId, userBId } },
                    create: { userAId, userBId },
                    update: {},
                });

                await tx.friendRequest.delete({ where: { id: requestId } });

                let conv = await tx.conversation.findFirst({
                    where: {
                        type: 'direct',
                        AND: [
                            {
                                participants: {
                                    some: { userId: requestData.fromId },
                                },
                            },
                            {
                                participants: {
                                    some: { userId: requestData.toId },
                                },
                            },
                        ],
                    },
                    include: CONVERSATION_INCLUDE,
                });

                if (!conv) {
                    conv = await tx.conversation.create({
                        data: {
                            type: 'direct',
                            lastMessageAt: new Date(),
                            participants: {
                                create: [
                                    { userId: requestData.fromId },
                                    { userId: requestData.toId },
                                ],
                            },
                        },
                        include: CONVERSATION_INCLUDE,
                    });
                }

                return { friend: createdFriend, conversation: conv };
            }
        );

        return {
            friend,
            conversation: serializeConversation(conversation),
            fromUser: serializeUserSummary(requestData.from),
            fromId: requestData.fromId,
            toId: requestData.toId,
        };
    };

    static declineFriendRequest = async (
        requestId: string,
        userId: string | undefined
    ) => {
        if (!isValidUuid(requestId)) {
            throw Object.assign(new Error('Yêu cầu kết bạn không tồn tại.'), {
                statusCode: 404,
            });
        }

        const requestData = await prisma.friendRequest.findUnique({
            where: { id: requestId },
        });

        if (!requestData) {
            throw Object.assign(new Error('Yêu cầu kết bạn không tồn tại.'), {
                statusCode: 404,
            });
        }

        if (requestData.toId !== userId) {
            throw Object.assign(
                new Error('Bạn không có quyền từ chối yêu cầu này.'),
                { statusCode: 403 }
            );
        }

        await prisma.friendRequest.delete({ where: { id: requestId } });
        return { fromId: requestData.fromId, toId: requestData.toId };
    };

    static cancelFriendRequest = async (
        requestId: string,
        userId: string | undefined
    ) => {
        if (!isValidUuid(requestId)) {
            throw Object.assign(new Error('Yêu cầu kết bạn không tồn tại.'), {
                statusCode: 404,
            });
        }

        const requestData = await prisma.friendRequest.findUnique({
            where: { id: requestId },
        });

        if (!requestData) {
            throw Object.assign(new Error('Yêu cầu kết bạn không tồn tại.'), {
                statusCode: 404,
            });
        }

        if (requestData.fromId !== userId) {
            throw Object.assign(
                new Error('Bạn không có quyền hủy yêu cầu này.'),
                { statusCode: 403 }
            );
        }

        await prisma.friendRequest.delete({ where: { id: requestId } });
        return { fromId: requestData.fromId, toId: requestData.toId };
    };

    static removeFriend = async (
        currentUserId: string | undefined,
        targetUserId: string
    ) => {
        if (!currentUserId || !isValidUuid(targetUserId)) {
            throw Object.assign(new Error('Hai người chưa là bạn bè.'), {
                statusCode: 404,
            });
        }

        const [userAId, userBId] = orderPair(currentUserId, targetUserId);
        const deleted = await prisma.friend.deleteMany({
            where: { userAId, userBId },
        });

        if (deleted.count === 0) {
            throw Object.assign(new Error('Hai người chưa là bạn bè.'), {
                statusCode: 404,
            });
        }
    };

    static getAllFriends = async (userId: string | undefined) => {
        if (!userId) return [];

        const friendships = await prisma.friend.findMany({
            where: {
                OR: [{ userAId: userId }, { userBId: userId }],
            },
            include: {
                userA: {
                    select: {
                        id: true,
                        username: true,
                        displayName: true,
                        avatarUrl: true,
                    },
                },
                userB: {
                    select: {
                        id: true,
                        username: true,
                        displayName: true,
                        avatarUrl: true,
                    },
                },
            },
        });

        return friendships.map((f) =>
            serializeUserSummary(f.userAId === userId ? f.userB : f.userA)
        );
    };

    static getAllFriendRequests = async (userId: string | undefined) => {
        if (!userId) return { sent: [], received: [] };

        const userSelect = {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
        };

        const [sentRows, receivedRows] = await Promise.all([
            prisma.friendRequest.findMany({
                where: { fromId: userId },
                include: {
                    from: { select: userSelect },
                    to: { select: userSelect },
                },
                orderBy: { createdAt: 'desc' },
            }),
            prisma.friendRequest.findMany({
                where: { toId: userId },
                include: {
                    from: { select: userSelect },
                    to: { select: userSelect },
                },
                orderBy: { createdAt: 'desc' },
            }),
        ]);

        const mapRow = (r: (typeof sentRows)[number]) => ({
            _id: r.id,
            from: serializeUserSummary(r.from),
            to: serializeUserSummary(r.to),
            message: r.message,
            createdAt: r.createdAt,
            updatedAt: r.updatedAt,
        });

        return {
            sent: sentRows.map(mapRow),
            received: receivedRows.map(mapRow),
        };
    };
}

export default FriendService;
