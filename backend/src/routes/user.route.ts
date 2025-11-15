import express from 'express';
import UserController from '../controllers/user.controller.js';

const router = express.Router();

router.get('/me', UserController.getInformation);
router.get('/test', UserController.test);

export default router;
