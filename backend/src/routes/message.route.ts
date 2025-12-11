import express from 'express';
import MessageController from '../controllers/message.controller';
import verifyFriendship from '../middlewares/friend.middleware';

const router = express.Router();

router.post('/direct', verifyFriendship, MessageController.sendDirectMessage);
router.post('/group', MessageController.sendGroupMessage);

export default router;
