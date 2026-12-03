/**
 * Security parameters. Values marked "spec" are fixed by docs/AMANVOTE_MASTER.md
 * ("Authentication and SMS"); values marked "PROPOSED" await owner approval.
 */

/** bcrypt cost factor for password hashes. PROPOSED. */
export const BCRYPT_ROUNDS = 12;

/** spec: six-digit, 120 s validity, two attempts per challenge, 60 s resend cooldown. */
export const OTP_LENGTH = 6;
export const OTP_TTL_SECONDS = 120;
export const OTP_MAX_ATTEMPTS = 2;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;

/** PROPOSED: per-account issuance cap (spec requires "account/IP issuance limits"). */
export const OTP_ISSUE_WINDOW_SECONDS = 15 * 60;
export const OTP_MAX_ISSUES_PER_WINDOW = 5;

/** PROPOSED: a challenge can be used to request a resend for this long after it was issued. */
export const OTP_RESEND_WINDOW_SECONDS = 10 * 60;

/** PROPOSED: access-token lifetime (no refresh tokens in the MVP). */
export const JWT_TTL_SECONDS = 60 * 60;
export const JWT_ISSUER = 'amanvote-backend';
export const JWT_AUDIENCE = 'amanvote-api';
export const JWT_ALGORITHM = 'HS256';

/** PROPOSED: IP / account rate limits (in-memory store: valid for a single backend instance only). */
export const RATE_LIMITS = {
  loginPerIp: { windowSeconds: 15 * 60, limit: 20 },
  loginPerUsername: { windowSeconds: 15 * 60, limit: 10 },
  verifyOtpPerIp: { windowSeconds: 15 * 60, limit: 30 },
  resendOtpPerIp: { windowSeconds: 15 * 60, limit: 10 },
  smsActionsPerUser: { windowSeconds: 15 * 60, limit: 20 },
} as const;
