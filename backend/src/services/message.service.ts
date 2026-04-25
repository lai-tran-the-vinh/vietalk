import MessageModel from '../models/message.model';
import ConversationModel from '../models/conversation.model';
import updateConversationAfterSendMessage from '../helpers/message.hepler';

class MessageService {
    static sendDirectMessage = async (
        senderId: string,
        recipientId: string,
        content: string,
        conversationId: string
    ) => {
        let conversation;

        if (conversationId) {
            conversation = await ConversationModel.findById(conversationId);
        }

        if (!conversation) {
            conversation = await ConversationModel.create({
                type: 'direct',
                participants: [
                    { userId: senderId, joinedAt: new Date() },
                    { userId: recipientId, joinedAt: new Date() },
                ],
                lastMessageAt: new Date(),
                unreadCount: new Map(),
            });
            await conversation.save();
        }

        const message = await MessageModel.create({
            conversationId: conversation._id,
            senderId,
            content,
            status: 'sending',
        });

        if (message) {
            await MessageModel.findByIdAndUpdate(message._id, {
                status: 'sent',
            });
            await message.save();
        }

        updateConversationAfterSendMessage(
            conversation,
            message,
            senderId?.toString()
        );

        await conversation.save();

        return message;
    };

    static sendGroupMessage = async (
        conversation: any,
        senderId: string,
        content: string
    ) => {
        const message = await MessageModel.create({
            conversationId: conversation._id,
            senderId,
            content,
        });

        updateConversationAfterSendMessage(
            conversation,
            message,
            senderId?.toString()
        );

        await conversation.save();

        return message;
    };
}

export default MessageService;
