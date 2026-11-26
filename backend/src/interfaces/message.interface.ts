import mongoose, { Document } from 'mongoose';

export type MessageType = 'text' | 'image' | 'video' | 'voice' | 'file' | 'sticker' | 'call';

export interface MessageReactionInterface {
    userId: mongoose.Types.ObjectId | string;
    emoji: string;
}

export interface ReplyToInterface {
    messageId: mongoose.Types.ObjectId | string;
    senderId: mongoose.Types.ObjectId | string;
    type: MessageType;
    content?: string;
    isEncrypted?: boolean;
    fileUrl?: string;
    fileName?: string;
}

interface MessageInterface extends Document {
    conversationId: mongoose.Types.ObjectId;
    senderId: mongoose.Types.ObjectId;
    type: MessageType;
    content?: string;
    imageUrl?: string;
    fileUrl?: string;
    fileName?: string;
    fileSize?: number;
    mimeType?: string;
    duration?: number;
    status: 'sending' | 'sent' | 'seen' | 'failed';
    isEncrypted?: boolean;
    replyTo?: ReplyToInterface | null;
    reactions?: MessageReactionInterface[];
    isRecalled?: boolean;
    deletedFor?: mongoose.Types.ObjectId[];
    createdAt: Date;
    updatedAt: Date;
}

export default MessageInterface;
