import express from 'express';
import MessageController from '../controllers/message.controller';
import verifyFriendship, {
    verifyGroupMemberShip,
} from '../middlewares/friend.middleware';

const router = express.Router();

router.post('/direct', verifyFriendship, MessageController.sendDirectMessage);
router.post(
    '/group',
    verifyGroupMemberShip,
    MessageController.sendGroupMessage
);

export default router;
