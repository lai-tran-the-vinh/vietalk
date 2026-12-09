import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import prisma, { isValidUuid } from '../helpers/prisma.helper';
import ConversationService from '../services/conversation.service';
import MessageService, { type MediaPayload } from '../services/message.service';

let ioInstance: Server | null = null;

export const getIO = (): Server | null => {
    return ioInstance;
};

const runSocket = (server: any) => {
    const io = new Server(server, {
        cors: {
            origin: process.env.CLIENT_URL || 'http://localhost:5173',
            credentials: true,
        },
        maxHttpBufferSize: 1e6, // 1MB
    });
    ioInstance = io;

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

    const onlineUsers = new Map<string, string>();

    io.on('connection', (socket) => {
        const userId: string = (socket as any).userId;
        socket.join(`user_${userId}`);
        onlineUsers.set(userId, socket.id);
        io.emit('user_online', { userId });

        socket.on('join_room', (conversationId) => {
            socket.join(conversationId);
        });

        socket.on('leave_room', (conversationId) => {
            socket.leave(conversationId);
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

        socket.on('send_message', async (data) => {
            try {
                const {
                    recipientId,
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
                } = data;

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

                // Gửi về room (bao gồm người gửi & nhận)
                io.to(message.conversationId).emit('receive_message', {
                    ...message,
                    tempId,
                });

                // Thông báo sidebar cho các thành viên khác
                const conversation =
                    await ConversationService.getConversationById(
                        message.conversationId
                    );
                if (!conversation) return;

                conversation.participants.forEach((p) => {
                    if (p._id !== userId) {
                        io.to(`user_${p._id}`).emit(
                            'new_message_notification',
                            conversation
                        );
                    }
                });
            } catch (error) {
                console.error('Có lỗi trong quá trình gửi tin nhắn:', error);
            }
        });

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

            const isOffline = !onlineUsers.has(to);
            if (isOffline) {
                socket.emit('call:response', {
                    from: to,
                    response: 'offline',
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

        socket.on('disconnect', async () => {
            onlineUsers.delete(userId);

            await prisma.user
                .update({
                    where: { id: userId },
                    data: { lastOnlineAt: new Date() },
                })
                .catch(() => {});

            io.emit('user_offline', { userId });
        });
    });
};

export default runSocket;
