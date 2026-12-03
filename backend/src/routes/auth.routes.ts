import { Router } from 'express';
import * as authController from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import {
  loginIpLimiter,
  loginUsernameLimiter,
  resendOtpIpLimiter,
  verifyOtpIpLimiter,
} from '../middleware/rateLimit.js';

export const authRouter = Router();

authRouter.post('/auth/login', loginIpLimiter, loginUsernameLimiter, authController.login);
authRouter.post('/auth/verify-otp', verifyOtpIpLimiter, authController.verifyOtp);
authRouter.post('/auth/resend-otp', resendOtpIpLimiter, authController.resendOtp);
authRouter.get('/auth/me', authenticate, authController.me);
