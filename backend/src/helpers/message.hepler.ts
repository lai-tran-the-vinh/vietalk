import MessageInterface from '../interfaces/message.interface';
import ConversationInterface from '../interfaces/conversation.interface';

const updateConversationAfterSendMessage = (
    conversation: ConversationInterface,
    message: MessageInterface,
    senderId: String | undefined
) => {
    conversation.set({
        seenBy: [],
        lastMessageAt: message.createdAt,
        lastMessage: {
            _id: message._id,
            content: message.content,
            type: message.type,
            senderId,
            createdAt: message.createdAt,
        },
    });

    conversation.participants.forEach((participant) => {
        const memberId = participant.userId.toString();
        const isSender = memberId === senderId?.toString();
        const unseenMessageQuantity =
            conversation.unreadCount.get(memberId) || 0;

        conversation.unreadCount.set(
            memberId,
            isSender ? 0 : unseenMessageQuantity + 1
        );
    });
};

export default updateConversationAfterSendMessage;
