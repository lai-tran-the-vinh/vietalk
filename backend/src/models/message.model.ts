import mongoose from 'mongoose';
import MessageInterface from '../interfaces/message.interface';

const messageSchema = new mongoose.Schema<MessageInterface>(
    {
        conversationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Conversation',
            index: true,
            required: true,
        },
        senderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        status: {
            type: String,
            enum: ['sending', 'sent', 'seen', 'failed'],
        },
        content: {
            type: String,
            trim: true,
        },
        imageUrl: {
            type: String,
        },
    },
    { timestamps: true }
);

messageSchema.index({ conversationId: 1, createdAt: -1 });

const MessageModel =
    mongoose.models.MessageModel ||
    mongoose.model<MessageInterface>('Message', messageSchema);

export default MessageModel;
