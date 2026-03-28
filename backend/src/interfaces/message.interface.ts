import mongoose, { Document } from 'mongoose';

interface MessageInterface extends Document {
    conversationId: mongoose.Types.ObjectId;
    senderId: mongoose.Types.ObjectId;
    content?: string;
    imageUrl?: string;
    status: 'sending' | 'sent' | 'seen' | 'failed';
    createdAt: Date;
    updatedAt: Date;
}

export default MessageInterface;
