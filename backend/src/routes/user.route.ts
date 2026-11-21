import express from 'express';
import UserController from '../controllers/user.controller';

const router = express.Router();

router.get('/me', UserController.getInformation);
router.get('/search', UserController.searchUsers);
router.get('/test', UserController.test);
router.post('/pgp-key', UserController.savePgpKey);
router.get('/pgp-key/:userId', UserController.getPgpKey);

export default router;
