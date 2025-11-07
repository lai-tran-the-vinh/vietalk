import express from 'express';
import AuthenticationController from '../controllers/authentication.controller.js';

const router = express.Router();

router.post('/signup', AuthenticationController.signup);
router.post('/signin', AuthenticationController.signin);
router.post('/signout', AuthenticationController.signout);

export default router;