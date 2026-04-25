import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import MessageService from '../services/message.service';
import ConversationModel from '../models/conversation.model';
import UserModel from '../models/user.model';
import MessageModel from '../models/message.model';

const runSocket = (server: any) => {
    const io = new Server(server, {
        cors: {
            origin: process.env.CLIENT_URL || 'http://localhost:5173',
            credentials: true,
        },
    });

    io.use((socket: any, next) => {
        try {
            const token = socket.handshake.auth?.token;

            if (!token) {
                return next(new Error('Unauthorized'));
            }

            const decoded: any = jwt.verify(
                token,
                process.env.ACCESS_TOKEN_SECRET as string
            ); // hàm verify JWT của bạn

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

        socket.on('send_message', async (data) => {
            try {
                const { recipientId, content, conversationId, tempId } = data;
                const message = await MessageService.sendDirectMessage(
                    (socket as any).userId,
                    recipientId,
                    content,
                    conversationId
                );
                io.to(message.conversationId.toString()).emit(
                    'receive_message',
                    { ...(message as any).toObject(), tempId }
                );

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

                io.to(`user_${recipientId}`).emit(
                    'new_message_notification',
                    conversation
                );
            } catch (error) {
                console.error('Có lỗi trong quá trình gửi tin nhắn:', error);
            }
        });

        socket.on('mark_as_read', async (conversationId) => {
            try {
                const userId = (socket as any).userId;
                const conversation: any =
                    await ConversationModel.findById(conversationId).lean();
                if (!conversation) return;

                const lastMessageId = conversation?.lastMessage?._id.toString();
                const messageNeedToUpdate = await MessageModel.findOneAndUpdate(
                    { _id: lastMessageId },
                    { status: 'seen' }
                );
                await ConversationModel.findByIdAndUpdate(
                        conversationId,
                        {
                            [`lastReadMessage.${userId}`]: lastMessageId,
                            $set: {
                                [`unreadCount.${(socket as any).userId}`]: 0,
                            },
                        },
                        { new: true }
                    );

                // Populate participants để frontend có đủ displayName, avatarUrl...
                const populatedConversation: any = await ConversationModel.findById(conversationId)
                    .populate('participants.userId')
                    .lean();

                if (!populatedConversation) return;

                // Flatten participants về dạng frontend đang dùng
                populatedConversation.participants = populatedConversation.participants.map(
                    (p: any) => ({
                        ...p.userId,
                        joinedAt: p.joinedAt,
                    })
                );

                // Lấy senderId của tin nhắn cuối (người cần được thông báo 'seen')
                const lastMessage = await MessageModel.findById(lastMessageId).lean() as any;
                const senderId = lastMessage?.senderId?.toString();

                // Emit cho người GỬI tin nhắn để cập nhật trạng thái 'seen'
                if (senderId && senderId !== userId) {
                    io.to(`user_${senderId}`).emit('message_seen', {
                        messageId: lastMessageId,
                        conversationId,
                    });
                }

                // Emit sidebar update cho người vừa đọc (chính họ) — đã có participants đầy đủ
                io.to(`user_${userId}`).emit('marked_as_read', populatedConversation);
            } catch (error) {
                console.error(
                    'Có lỗi xảy ra trong quá trình cập nhật tin nhắn chưa đọc:',
                    error
                );
            }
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
