import express from 'express';
import FriendController from '../controllers/friend.controller';

const router = express.Router();

router.post('/request', FriendController.sendFriendRequest);
router.post('/request/:requestId/accept', FriendController.acceptFriendRequest);
router.post(
    '/request/:requestId/decline',
    FriendController.declineFriendRequest
);
router.delete(
  '/request/:requestId',
  FriendController.cancelFriendRequest
);
router.delete('/:userId', FriendController.removeFriend);
router.get('/', FriendController.getAllFriends);
router.get('/requests', FriendController.getAllFriendRequests);

export default router;
