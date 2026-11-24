import mongoose, { Document } from 'mongoose';

export type MessageType = 'text' | 'image' | 'video' | 'voice' | 'file' | 'sticker' | 'call';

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
    createdAt: Date;
    updatedAt: Date;
}

export default MessageInterface;
