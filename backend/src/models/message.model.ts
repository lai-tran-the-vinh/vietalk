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
        type: {
            type: String,
            enum: ['text', 'image', 'video', 'voice', 'call'],
            default: 'text',
        },
        status: {
            type: String,
            enum: ['sending', 'sent', 'seen', 'failed'],
            default: 'sending',
        },
        content: {
            type: String,
            trim: true,
        },
        // Legacy field – kept so old messages with imageUrl still render
        imageUrl: {
            type: String,
        },
        // Multimedia fields
        fileUrl: {
            type: String,
        },
        fileName: {
            type: String,
        },
        fileSize: {
            type: Number,
        },
        mimeType: {
            type: String,
        },
        duration: {
            type: Number, // seconds
        },
    },
    { timestamps: true }
);

messageSchema.index({ conversationId: 1, createdAt: -1 });

const MessageModel =
    mongoose.models.MessageModel ||
    mongoose.model<MessageInterface>('Message', messageSchema);

export default MessageModel;
