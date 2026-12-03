import type { Request, RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { RATE_LIMITS } from '../config/security.js';
import { otpRateLimited } from '../utils/errors.js';

/**
 * Per-IP / per-account limits for authentication, OTP and SMS-sending endpoints.
 * Store: in-memory (single backend instance). A shared store (e.g. Redis) is a roadmap item.
 * Responses use the contract's 429 OTP_RATE_LIMITED envelope with details.retryAfterSeconds.
 */
function createLimiter(
  config: { windowSeconds: number; limit: number },
  keyGenerator?: (req: Request) => string,
): RequestHandler {
  return rateLimit({
    windowMs: config.windowSeconds * 1000,
    limit: config.limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    ...(keyGenerator ? { keyGenerator } : {}),
    handler: (req, _res, next) => {
      const resetTime = (req as Request & { rateLimit?: { resetTime?: Date } }).rateLimit
        ?.resetTime;
      const retryAfter = resetTime
        ? (resetTime.getTime() - Date.now()) / 1000
        : config.windowSeconds;
      next(otpRateLimited(retryAfter));
    },
  });
}

function usernameKey(req: Request): string {
  const body: unknown = req.body;
  const username =
    typeof body === 'object' && body !== null && 'username' in body ? body.username : undefined;
  const normalized = typeof username === 'string' ? username.trim().toLowerCase().slice(0, 64) : '';
  return `login-user:${normalized}`;
}

function authenticatedUserKey(req: Request): string {
  return `sms-user:${req.auth?.userId ?? 'anonymous'}`;
}

export const loginIpLimiter = createLimiter(RATE_LIMITS.loginPerIp);
export const loginUsernameLimiter = createLimiter(RATE_LIMITS.loginPerUsername, usernameKey);
export const verifyOtpIpLimiter = createLimiter(RATE_LIMITS.verifyOtpPerIp);
export const resendOtpIpLimiter = createLimiter(RATE_LIMITS.resendOtpPerIp);
/** For admin endpoints that send SMS (credentials, password reset). Place after authenticate. */
export const smsActionLimiter = createLimiter(RATE_LIMITS.smsActionsPerUser, authenticatedUserKey);
