import { Request, Response } from 'express';
import MessageService, { type MediaPayload } from '../services/message.service';
import ConversationModel from '../models/conversation.model';

class MessageController {
    // [POST] /api/messages/direct
    static sendDirectMessage = async (request: Request, response: Response) => {
        try {
            const {
                recipientId,
                content,
                conversationId,
                // Media fields (optional)
                type,
                fileUrl,
                fileName,
                fileSize,
                mimeType,
                duration,
                isEncrypted,
            } = request.body;

            const senderId = request.user?._id;

            // Validate: phải có content hoặc file
            if (!content && !fileUrl) {
                return response.status(400).json({
                    message: 'Tin nhắn phải có nội dung hoặc file đính kèm.',
                });
            }

            let media: MediaPayload | undefined;
            if (fileUrl) {
                media = {
                    type: type ?? 'text',
                    fileUrl,
                    fileName,
                    fileSize,
                    mimeType,
                    duration,
                };
            }

            const message = await MessageService.sendDirectMessage(
                senderId?.toString() || '',
                recipientId,
                content ?? '',
                conversationId,
                media,
                type,
                isEncrypted
            );

            return response.status(201).json({ message });
        } catch (error) {
            console.error('Lỗi xảy ra khi gửi tin nhắn trực tiếp:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    // [POST] /api/messages/group
    static sendGroupMessage = async (request: Request, response: Response) => {
        try {
            const {
                content,
                type,
                fileUrl,
                fileName,
                fileSize,
                mimeType,
                duration,
            } = request.body;

            const conversation = (request as any).conversation;
            const senderId = request.user?._id;

            if (!content && !fileUrl) {
                return response.status(400).json({
                    message: 'Tin nhắn phải có nội dung hoặc file đính kèm.',
                });
            }

            let media: MediaPayload | undefined;
            if (fileUrl) {
                media = {
                    type: type ?? 'text',
                    fileUrl,
                    fileName,
                    fileSize,
                    mimeType,
                    duration,
                };
            }

            const message = await MessageService.sendGroupMessage(
                conversation,
                senderId?.toString() || '',
                content ?? '',
                media
            );

            return response.status(201).json({ message });
        } catch (error) {
            console.error('Lỗi khi gửi tin nhắn nhóm:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    // [POST] /api/messages/media  – Upload & save media message (REST fallback)
    static sendMediaMessage = async (request: Request, response: Response) => {
        try {
            const {
                conversationId,
                content,
                type,
                fileUrl,
                fileName,
                fileSize,
                mimeType,
                duration,
            } = request.body;

            const senderId = request.user?._id?.toString() || '';

            if (!fileUrl || !type) {
                return response.status(400).json({
                    message: 'fileUrl và type là bắt buộc.',
                });
            }

            const conversation =
                await ConversationModel.findById(conversationId);
            if (!conversation) {
                return response
                    .status(404)
                    .json({ message: 'Conversation không tồn tại.' });
            }

            const media: MediaPayload = {
                type,
                fileUrl,
                fileName,
                fileSize,
                mimeType,
                duration,
            };

            const message = await MessageService.sendMediaMessage(
                senderId,
                conversationId,
                media,
                content
            );

            return response.status(201).json({ message });
        } catch (error) {
            console.error('Lỗi khi gửi media message:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };

    // [GET] /api/messages/search?q=...
    static searchMessages = async (request: Request, response: Response) => {
        try {
            const query = request.query.q as string;
            const userId = request.user?._id?.toString() || '';

            if (!query) {
                return response
                    .status(400)
                    .json({ message: 'Thiếu từ khóa tìm kiếm.' });
            }

            const messages = await MessageService.searchMessages(userId, query);

            return response.status(200).json({
                success: true,
                data: messages,
            });
        } catch (error) {
            console.error('Lỗi khi tìm kiếm tin nhắn:', error);
            return response.status(500).json({ message: 'Lỗi hệ thống.' });
        }
    };
}

export default MessageController;
