import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import prisma, { isValidUuid } from '../helpers/prisma.helper';
import ConversationService from '../services/conversation.service';
import MessageService, { type MediaPayload } from '../services/message.service';
import {
    buildMessagePushBody,
    sendPushToUser,
} from '../helpers/push.helper';
import {
    addUserSocket,
    getOnlineUserIds,
    isUserOnline,
    removeUserSocket,
} from '../helpers/presence.helper';

let ioInstance: Server | null = null;

const offlineGraceTimers = new Map<string, ReturnType<typeof setTimeout>>();

// Chống gửi trùng tin nhắn khi client retry cùng tempId sau timeout mạng (TTL 5 phút)
const PROCESSED_TEMP_TTL_MS = 5 * 60 * 1000;
const OFFLINE_GRACE_MS = 3000;
const processedTempMessages = new Map<
    string,
    { message: any; expiresAt: number }
>();

const cleanupProcessedTempMessages = () => {
    const now = Date.now();
    for (const [key, entry] of processedTempMessages.entries()) {
        if (entry.expiresAt <= now) {
            processedTempMessages.delete(key);
        }
    }
};

export const getIO = (): Server | null => {
    return ioInstance;
};

export { isUserOnline, getOnlineUserIds };

const runSocket = (server: any) => {
    const io = new Server(server, {
        cors: {
            origin: process.env.CLIENT_URL || 'http://localhost:5173',
            credentials: true,
        },
        maxHttpBufferSize: 1e6, // 1MB
        connectionStateRecovery: {
            maxDisconnectionDuration: 2 * 60 * 1000, // 2 phút
            skipMiddlewares: false,
        },
    });
    ioInstance = io;

    const cleanupInterval = setInterval(
        cleanupProcessedTempMessages,
        60 * 1000
    );
    cleanupInterval.unref?.();

    io.use((socket: any, next) => {
        try {
            const token = socket.handshake.auth?.token;

            if (!token) {
                return next(new Error('Unauthorized'));
            }

            const decoded: any = jwt.verify(
                token,
                process.env.ACCESS_TOKEN_SECRET as string
            );

            if (!isValidUuid(decoded?.userId)) {
                return next(new Error('Unauthorized'));
            }

            socket.userId = decoded.userId;
            next();
        } catch {
            next(new Error('Unauthorized'));
        }
    });

    io.on('connection', (socket) => {
        const userId: string = (socket as any).userId;
        socket.join(`user_${userId}`);

        // Hủy timer báo offline nếu user vừa reconnect trong thời gian ân hạn
        const pendingOfflineTimer = offlineGraceTimers.get(userId);
        if (pendingOfflineTimer) {
            clearTimeout(pendingOfflineTimer);
            offlineGraceTimers.delete(userId);
        }

        const { wasOffline } = addUserSocket(userId, socket.id);

        // Đồng bộ danh sách người đang online cho socket vừa kết nối/reconnect
        socket.emit('online_users_sync', {
            userIds: getOnlineUserIds(),
        });

        // Chỉ broadcast user_online khi user thực sự chuyển từ offline -> online
        if (wasOffline && !pendingOfflineTimer) {
            io.emit('user_online', { userId });
        }

        socket.on('join_room', (conversationId) => {
            if (conversationId) {
                socket.join(conversationId);
            }
        });

        socket.on('leave_room', (conversationId) => {
            if (conversationId) {
                socket.leave(conversationId);
            }
        });

        socket.on('typing', ({ conversationId }) => {
            if (!conversationId) return;
            socket.to(conversationId).emit('user_typing', {
                conversationId,
                userId,
            });
        });

        socket.on('stop_typing', ({ conversationId }) => {
            if (!conversationId) return;
            socket.to(conversationId).emit('user_stop_typing', {
                conversationId,
                userId,
            });
        });

        socket.on(
            'send_message',
            async (
                data,
                ack?: (response: {
                    ok: boolean;
                    message?: any;
                    error?: string;
                    retryable?: boolean;
                }) => void
            ) => {
                try {
                    const {
                        recipientId: rawRecipientId,
                        receiverId,
                        content,
                        conversationId,
                        tempId,
                        type,
                        fileUrl,
                        fileName,
                        fileSize,
                        mimeType,
                        duration,
                        isEncrypted,
                        replyTo,
                    } = data || {};

                    const recipientId = rawRecipientId || receiverId;

                    // Kiểm tra idempotency theo (userId, tempId) để tránh tạo tin trùng khi retry
                    const dedupKey = tempId ? `${userId}:${tempId}` : null;
                    if (dedupKey) {
                        const cached = processedTempMessages.get(dedupKey);
                        if (cached && cached.expiresAt > Date.now()) {
                            if (typeof ack === 'function') {
                                ack({ ok: true, message: cached.message });
                            }
                            return;
                        }
                    }

                    let media: MediaPayload | undefined;
                    if (fileUrl) {
                        media = {
                            type: type ?? 'image',
                            fileUrl,
                            fileName,
                            fileSize,
                            mimeType,
                            duration,
                        };
                    }

                    const message = await MessageService.sendDirectMessage(
                        userId,
                        recipientId,
                        content ?? '',
                        conversationId,
                        media,
                        type,
                        isEncrypted,
                        replyTo
                    );

                    const payloadWithTemp = {
                        ...message,
                        tempId,
                    };

                    if (dedupKey) {
                        processedTempMessages.set(dedupKey, {
                            message: payloadWithTemp,
                            expiresAt: Date.now() + PROCESSED_TEMP_TTL_MS,
                        });
                    }

                    // Phản hồi ACK ngay cho người gửi biết server đã lưu DB thành công
                    if (typeof ack === 'function') {
                        ack({ ok: true, message: payloadWithTemp });
                    }

                    // Gửi về room (bao gồm người gửi & nhận)
                    io.to(message.conversationId).emit(
                        'receive_message',
                        payloadWithTemp
                    );

                    // Thông báo sidebar cho các thành viên khác
                    const conversation =
                        await ConversationService.getConversationById(
                            message.conversationId
                        );
                    if (!conversation) return;

                    const senderParticipant = conversation.participants.find(
                        (p) => p._id === userId
                    );
                    const senderName =
                        senderParticipant?.displayName || 'Người dùng';
                    const isGroup = conversation.type === 'group';
                    const pushTitle = isGroup
                        ? conversation.group?.name || 'Nhóm trò chuyện'
                        : senderName;
                    const pushBody = buildMessagePushBody({
                        type: message.type,
                        content: message.content,
                        isEncrypted: message.isEncrypted,
                        fileName: message.fileName,
                        isGroup,
                        senderName,
                    });

                    conversation.participants.forEach((p) => {
                        if (p._id !== userId) {
                            io.to(`user_${p._id}`).emit(
                                'new_message_notification',
                                conversation
                            );

                            // Bắn Web Push cho người nhận đã tắt hẳn tab (và không mute hội thoại này)
                            const isMuted = Boolean(
                                conversation.mutedBy?.[p._id]
                            );
                            if (!isMuted && !isUserOnline(p._id)) {
                                void sendPushToUser(p._id, {
                                    title: pushTitle,
                                    body: pushBody,
                                    icon:
                                        (!isGroup &&
                                            senderParticipant?.avatarUrl) ||
                                        '/logo-1-1.svg',
                                    tag: `conv_${conversation._id}`,
                                    url: `/chat?conversationId=${conversation._id}`,
                                    type: 'message',
                                    conversationId: conversation._id,
                                    senderId: userId,
                                });
                            }
                        }
                    });
                } catch (error: any) {
                    console.error('Có lỗi trong quá trình gửi tin nhắn:', error);
                    const statusCode = error?.statusCode;
                    const retryable =
                        !statusCode || statusCode >= 500 || statusCode === 429;
                    if (typeof ack === 'function') {
                        ack({
                            ok: false,
                            error:
                                error?.message ||
                                'Không thể gửi tin nhắn lúc này.',
                            retryable,
                        });
                    }
                }
            }
        );

        socket.on('toggle_reaction', async ({ messageId, emoji }) => {
            try {
                const result = await MessageService.toggleReaction(
                    messageId,
                    userId,
                    emoji
                );
                if (!result) return;
                io.to(result.conversationId).emit(
                    'message_reaction_updated',
                    result
                );
            } catch (error) {
                console.error('Lỗi thả cảm xúc:', error);
            }
        });

        socket.on('recall_message', async ({ messageId }) => {
            try {
                const result = await MessageService.recallMessage(
                    messageId,
                    userId
                );
                if (!result) return;

                io.to(result.conversationId).emit('message_recalled', {
                    conversationId: result.conversationId,
                    messageId: result.messageId,
                });

                if (result.updatedConversation) {
                    result.updatedConversation.participants.forEach((p) => {
                        io.to(`user_${p._id}`).emit(
                            'new_message_notification',
                            result.updatedConversation
                        );
                    });
                }
            } catch (error) {
                console.error('Lỗi thu hồi tin nhắn:', error);
            }
        });

        socket.on('delete_message_for_me', async ({ messageId }) => {
            try {
                const result = await MessageService.deleteMessageForMe(
                    messageId,
                    userId
                );
                if (!result) return;
                io.to(`user_${userId}`).emit('message_deleted_for_me', result);
            } catch (error) {
                console.error('Lỗi xóa tin nhắn phía tôi:', error);
            }
        });

        socket.on('mark_as_read', async (conversationId) => {
            try {
                const result = await MessageService.markConversationAsRead(
                    conversationId,
                    userId
                );
                if (!result) return;

                const { conversation, lastMessageId, senderId } = result;

                if (lastMessageId && senderId && senderId !== userId) {
                    io.to(conversationId.toString()).emit('message_seen', {
                        messageId: lastMessageId,
                        conversationId,
                        seenBy: conversation.seenBy,
                    });
                }

                io.to(`user_${userId}`).emit('marked_as_read', conversation);
            } catch (error) {
                console.error(
                    'Có lỗi xảy ra trong quá trình cập nhật tin nhắn chưa đọc:',
                    error
                );
            }
        });

        /**
         * CALL SIGNALING
         */
        socket.on('call:request', (data) => {
            const { to, ...rest } = data;

            if (!isUserOnline(to)) {
                socket.emit('call:response', {
                    from: to,
                    response: 'offline',
                });

                // Gửi Web Push báo có người vừa gọi trong lúc thiết bị tắt tab
                const callerName =
                    rest?.caller?.displayName ||
                    rest?.caller?.username ||
                    'Ai đó';
                const isVideo = rest?.type === 'video';
                const convId = rest?.conversationId;
                void sendPushToUser(to, {
                    title: callerName,
                    body: isVideo
                        ? 'Đã gọi video cho bạn'
                        : 'Đã gọi thoại cho bạn',
                    icon: rest?.caller?.avatarUrl || '/logo-1-1.svg',
                    tag: `call_${userId}`,
                    url: convId ? `/chat?conversationId=${convId}` : '/chat',
                    type: 'call',
                    conversationId: convId,
                    senderId: userId,
                });
                return;
            }

            io.to(`user_${to}`).emit('call:request', {
                from: userId,
                ...rest,
            });
        });

        socket.on('call:response', (data) => {
            const { to, ...rest } = data;
            io.to(`user_${to}`).emit('call:response', {
                from: userId,
                ...rest,
            });
        });

        socket.on('call:signal', (data) => {
            const { to, ...rest } = data;
            io.to(`user_${to}`).emit('call:signal', {
                from: userId,
                ...rest,
            });
        });

        socket.on('disconnect', () => {
            const { hasRemainingSockets } = removeUserSocket(userId, socket.id);
            if (hasRemainingSockets) {
                // User vẫn còn tab/thiết bị khác đang online
                return;
            }

            // Chờ 3 giây ân hạn phòng trường hợp mạng chập chờn / F5 trang
            const timer = setTimeout(async () => {
                offlineGraceTimers.delete(userId);
                if (isUserOnline(userId)) return;

                const lastOnlineAt = new Date();
                await prisma.user
                    .update({
                        where: { id: userId },
                        data: { lastOnlineAt },
                    })
                    .catch(() => {});

                io.emit('user_offline', { userId, lastOnlineAt });
            }, OFFLINE_GRACE_MS);

            offlineGraceTimers.set(userId, timer);
        });
    });
};

export default runSocket;
