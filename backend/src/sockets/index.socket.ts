import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import MessageService from '../services/message.service';
import ConversationModel from '../models/conversation.model';
import UserModel from '../models/user.model';
import MessageModel from '../models/message.model';
import type { MediaPayload } from '../services/message.service';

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

            socket.userId = decoded.userId;

            next();
        } catch (err) {
            next(new Error('Unauthorized'));
        }
    });

    const onlineUsers = new Map<string, string>();

    io.on('connection', (socket) => {
        const userId = (socket as any).userId;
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
                    (socket as any).userId,
                    recipientId,
                    content ?? '',
                    conversationId,
                    media,
                    type,
                    isEncrypted,
                    replyTo
                );

                // Gửi về room (bao gồm người gửi & nhận)
                const messageObj = (message as any).toObject();
                io.to(message.conversationId.toString()).emit(
                    'receive_message',
                    { ...messageObj, tempId }
                );

                // Thông báo sidebar cho recipient
                const conversation: any = await ConversationModel.findById(
                    message.conversationId
                )
                    .populate('participants.userId')
                    .lean();

                if (!conversation) return;
                conversation.participants = conversation.participants.map(
                    (p: any) => ({
                        ...p.userId,
                        joinedAt: p.joinedAt,
                    })
                );

                // Notify all participants except the sender
                conversation.participants.forEach((p: any) => {
                    const pId = p._id.toString();
                    if (pId !== (socket as any).userId) {
                        io.to(`user_${pId}`).emit(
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
                    result.updatedConversation.participants.forEach(
                        (p: any) => {
                            const pId = p._id.toString();
                            io.to(`user_${pId}`).emit(
                                'new_message_notification',
                                result.updatedConversation
                            );
                        }
                    );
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
                const userId = (socket as any).userId;
                const conversation: any =
                    await ConversationModel.findById(conversationId).lean();
                if (!conversation) return;

                const lastMessageId = conversation?.lastMessage?._id.toString();
                const lastMessage = (await MessageModel.findById(
                    lastMessageId
                ).lean()) as any;
                const senderId = lastMessage?.senderId?.toString();

                if (senderId && senderId !== userId) {
                    await MessageModel.findOneAndUpdate(
                        { _id: lastMessageId },
                        { status: 'seen' }
                    );
                }
                await ConversationModel.findByIdAndUpdate(
                    conversationId,
                    {
                        [`lastReadMessage.${userId}`]: lastMessageId,
                        $set: {
                            [`unreadCount.${(socket as any).userId}`]: 0,
                        },
                        $addToSet: {
                            seenBy: userId,
                        },
                    },
                    { new: true }
                );

                const populatedConversation: any =
                    await ConversationModel.findById(conversationId)
                        .populate('participants.userId')
                        .populate({ path: 'seenBy', select: 'displayName avatarUrl' })
                        .lean();

                if (!populatedConversation) return;

                populatedConversation.participants =
                    populatedConversation.participants.map((p: any) => ({
                        ...p.userId,
                        joinedAt: p.joinedAt,
                    }));

                if (senderId && senderId !== userId) {
                    io.to(conversationId.toString()).emit('message_seen', {
                        messageId: lastMessageId,
                        conversationId,
                        seenBy: populatedConversation.seenBy,
                    });
                }

                io.to(`user_${userId}`).emit(
                    'marked_as_read',
                    populatedConversation
                );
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
            
            // Kiểm tra xem người nhận có đang online không
            const isOffline = !onlineUsers.has(to);
            if (isOffline) {
                socket.emit('call:response', {
                    from: to,
                    response: 'offline'
                });
                return;
            }

            io.to(`user_${to}`).emit('call:request', {
                from: (socket as any).userId,
                ...rest,
            });
        });

        socket.on('call:response', (data) => {
            const { to, ...rest } = data;
            io.to(`user_${to}`).emit('call:response', {
                from: (socket as any).userId,
                ...rest,
            });
        });

        socket.on('call:signal', (data) => {
            const { to, ...rest } = data;
            io.to(`user_${to}`).emit('call:signal', {
                from: (socket as any).userId,
                ...rest,
            });
        });

        socket.on('disconnect', async () => {
            const userId = (socket as any).userId;

            onlineUsers.delete(userId);

            await UserModel.findByIdAndUpdate(userId, {
                lastOnlineAt: new Date(),
            });

            io.emit('user_offline', { userId });
        });
    });
};

export default runSocket;
