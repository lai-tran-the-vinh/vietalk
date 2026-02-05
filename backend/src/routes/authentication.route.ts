import express from 'express';
import AuthenticationController from '../controllers/authentication.controller';

const router = express.Router();

router.post('/signup', AuthenticationController.signup);
router.post('/signin', AuthenticationController.signin);
router.post('/signout', AuthenticationController.signout);
router.post('/refresh', AuthenticationController.refreshToken);

export default router;
