import express from 'express';
import UserController from '../controllers/user.controller';

const router = express.Router();

router.get('/me', UserController.getInformation);
router.patch('/profile', UserController.updateProfile);
router.patch('/avatar', UserController.updateAvatar);
router.patch('/cover', UserController.updateCover);
router.patch('/password', UserController.changePassword);
router.get('/search', UserController.searchUsers);
router.get('/test', UserController.test);
router.post('/pgp-key', UserController.savePgpKey);
router.get('/pgp-key/:userId', UserController.getPgpKey);
router.get('/pgp-key-backup', UserController.getPgpKeyBackup);
router.put('/pgp-key-backup', UserController.savePgpKeyBackup);
router.delete('/pgp-key-backup', UserController.deletePgpKeyBackup);

export default router;
