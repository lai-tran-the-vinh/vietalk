import mongoose, { Document } from 'mongoose';

export interface ParticipantInterface {
    userId: String;
    joinedAt: Date;
}

export interface GroupInterface {
    name: String;
    createdBy: mongoose.Types.ObjectId;
}

export interface LastMessageInterface {
    _id: String;
    content: String;
    senderId: mongoose.Types.ObjectId;
    createdAt: Date;
}

interface ConversationInterface extends Document {
    type: String;
    participants: ParticipantInterface[];
    group?: GroupInterface;
    lastMessageAt: Date;
    seenBy: mongoose.Types.ObjectId[];
    lastMessage: LastMessageInterface;
    unreadCount: Map<string, number>;
}

export default ConversationInterface;
