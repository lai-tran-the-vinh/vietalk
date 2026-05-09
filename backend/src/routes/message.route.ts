import express from 'express';
import MessageController from '../controllers/message.controller';
import verifyFriendship, {
    verifyGroupMemberShip,
} from '../middlewares/friend.middleware';
import protectedRoute from '../middlewares/authorization.middleware';

const router = express.Router();

// Text messages (existing)
router.post('/direct', verifyFriendship, MessageController.sendDirectMessage);
router.post(
    '/group',
    verifyGroupMemberShip,
    MessageController.sendGroupMessage
);

// Media message via REST (fallback khi không dùng socket)
router.post('/media', protectedRoute, MessageController.sendMediaMessage);

// Search messages (global)
router.get('/search', protectedRoute, MessageController.searchMessages);

export default router;
