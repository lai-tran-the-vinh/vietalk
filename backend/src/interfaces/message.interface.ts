export type MessageType =
    | 'text'
    | 'image'
    | 'video'
    | 'voice'
    | 'file'
    | 'sticker'
    | 'call';

export type MessageStatus = 'sending' | 'sent' | 'seen' | 'failed';

export interface ReplyToInterface {
    messageId: string;
    senderId: string;
    type: MessageType;
    content?: string;
    isEncrypted?: boolean;
    fileUrl?: string;
    fileName?: string;
}

export interface MessageReactionInterface {
    userId: string;
    emoji: string;
}

export interface MessageInterface {
    _id: string;
    conversationId: string;
    senderId: string;
    type: MessageType;
    status: MessageStatus;
    isEncrypted?: boolean;
    content?: string;
    imageUrl?: string;
    fileUrl?: string;
    fileName?: string;
    fileSize?: number;
    mimeType?: string;
    duration?: number;
    replyTo?: ReplyToInterface | null;
    reactions?: MessageReactionInterface[];
    isRecalled?: boolean;
    createdAt: Date;
    updatedAt: Date;
}

export default MessageInterface;
