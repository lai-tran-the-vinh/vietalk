import express from 'express';
import verifyFriendship from '../middlewares/friend.middleware';
import ConversationController from '../controllers/conversation.controller';

const { createConversation, getAllConversations, getConversationMessages } =
    ConversationController;

const router = express.Router();

router.post('/', verifyFriendship, createConversation);
router.get('/', getAllConversations);
router.get('/:conversationId/messages', getConversationMessages);

export default router;
