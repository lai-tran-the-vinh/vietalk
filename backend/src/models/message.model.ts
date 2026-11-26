import mongoose from 'mongoose';
import MessageInterface from '../interfaces/message.interface';

const replyToSchema = new mongoose.Schema(
    {
        messageId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Message',
            required: true,
        },
        senderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        type: {
            type: String,
            enum: ['text', 'image', 'video', 'voice', 'file', 'sticker', 'call'],
            default: 'text',
        },
        content: { type: String },
        isEncrypted: { type: Boolean, default: false },
        fileUrl: { type: String },
        fileName: { type: String },
    },
    { _id: false }
);

const reactionSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        emoji: {
            type: String,
            required: true,
            trim: true,
        },
    },
    { _id: false }
);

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
            enum: ['text', 'image', 'video', 'voice', 'file', 'sticker', 'call'],
            default: 'text',
        },
        status: {
            type: String,
            enum: ['sending', 'sent', 'seen', 'failed'],
            default: 'sending',
        },
        isEncrypted: {
            type: Boolean,
            default: false,
        },
        content: {
            type: String,
            trim: true,
        },
        imageUrl: {
            type: String,
        },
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
            type: Number,
        },
        replyTo: {
            type: replyToSchema,
            default: null,
        },
        reactions: {
            type: [reactionSchema],
            default: [],
        },
        isRecalled: {
            type: Boolean,
            default: false,
        },
        deletedFor: {
            type: [mongoose.Schema.Types.ObjectId],
            ref: 'User',
            default: [],
        },
    },
    { timestamps: true }
);

messageSchema.index({ conversationId: 1, createdAt: -1 });

const MessageModel =
    mongoose.models.MessageModel ||
    mongoose.model<MessageInterface>('Message', messageSchema);

export default MessageModel;
