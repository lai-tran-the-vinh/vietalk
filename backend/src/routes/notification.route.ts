import express from 'express';
import NotificationController from '../controllers/notification.controller';

const router = express.Router();

router.get('/vapid-public-key', NotificationController.getVapidPublicKey);
router.post('/subscribe', NotificationController.subscribe);
router.delete('/unsubscribe', NotificationController.unsubscribe);
router.post('/test', NotificationController.sendTest);

export default router;
