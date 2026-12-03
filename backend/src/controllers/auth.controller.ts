import type { Request, Response } from 'express';
import { getAuth } from '../middleware/authorize.js';
import { loginSchema, resendOtpSchema, verifyOtpSchema } from '../schemas/auth.schema.js';
import * as authService from '../services/auth.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

export async function login(req: Request, res: Response): Promise<void> {
  const { username, password } = loginSchema.parse(req.body);
  sendSuccess(res, await authService.login(username, password));
}

export async function verifyOtp(req: Request, res: Response): Promise<void> {
  const { challengeId, code } = verifyOtpSchema.parse(req.body);
  sendSuccess(res, await authService.verifyOtp(challengeId, code));
}

export async function resendOtp(req: Request, res: Response): Promise<void> {
  const { challengeId } = resendOtpSchema.parse(req.body);
  sendSuccess(res, await authService.resendOtp(challengeId));
}

export async function me(req: Request, res: Response): Promise<void> {
  const user = await authService.getCurrentUser(getAuth(req).userId);
  sendSuccess(res, { user });
}
