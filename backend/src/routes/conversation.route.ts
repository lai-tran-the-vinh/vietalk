import express from 'express';
import verifyFriendship from '../middlewares/friend.middleware';
import ConversationController from '../controllers/conversation.controller';

import protectedRoute from '../middlewares/authorization.middleware';

const {
    createConversation,
    getAllConversations,
    getConversationMessages,
    deleteConversation,
    setConversationMuted,
} = ConversationController;

const router = express.Router();

router.post('/', verifyFriendship, createConversation);
router.get('/', getAllConversations);
router.get('/:conversationId/messages', getConversationMessages);
router.patch('/:conversationId/mute', protectedRoute, setConversationMuted);
router.delete('/:conversationId', protectedRoute, deleteConversation);

export default router;
