import express from 'express';
import AuthenticationController from '../controllers/authentication.controller';
import {
    checkAvailabilityRateLimiter,
    otpRequestRateLimiter,
    otpVerifyRateLimiter,
} from '../middlewares/rate-limit.middleware';

const router = express.Router();

router.get(
    '/check-availability',
    checkAvailabilityRateLimiter,
    AuthenticationController.checkAvailability
);
router.post(
    '/signup/request-otp',
    otpRequestRateLimiter,
    AuthenticationController.requestSignupOtp
);
router.post(
    '/signup/resend-otp',
    otpRequestRateLimiter,
    AuthenticationController.resendSignupOtp
);
router.post(
    '/signup/verify-otp',
    otpVerifyRateLimiter,
    AuthenticationController.verifySignupOtp
);

router.post(
    '/forgot-password/request-otp',
    otpRequestRateLimiter,
    AuthenticationController.requestPasswordResetOtp
);
router.post(
    '/forgot-password/resend-otp',
    otpRequestRateLimiter,
    AuthenticationController.resendPasswordResetOtp
);
router.post(
    '/forgot-password/reset',
    otpVerifyRateLimiter,
    AuthenticationController.resetPasswordWithOtp
);

router.post('/signup', AuthenticationController.signup);
router.post('/signin', AuthenticationController.signin);
router.post('/signout', AuthenticationController.signout);
router.post('/refresh', AuthenticationController.refreshToken);

export default router;
