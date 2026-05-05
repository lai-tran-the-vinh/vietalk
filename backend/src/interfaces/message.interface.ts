import mongoose, { Document } from 'mongoose';

export type MessageType = 'text' | 'image' | 'video' | 'voice' | 'call';

interface MessageInterface extends Document {
    conversationId: mongoose.Types.ObjectId;
    senderId: mongoose.Types.ObjectId;
    type: MessageType;
    content?: string;
    // Legacy field – kept for backward compat
    imageUrl?: string;
    // Multimedia fields
    fileUrl?: string;
    fileName?: string;
    fileSize?: number;
    mimeType?: string;
    duration?: number; // seconds – for voice/video
    status: 'sending' | 'sent' | 'seen' | 'failed';
    createdAt: Date;
    updatedAt: Date;
}

export default MessageInterface;
