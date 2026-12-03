import { getPrisma } from '../config/prisma.js';
import { OTP_MAX_ATTEMPTS, OTP_RESEND_WINDOW_SECONDS } from '../config/security.js';
import {
  invalidCredentials,
  otpAttemptsExceeded,
  otpExpired,
  unauthorized,
} from '../utils/errors.js';
import {
  accountStatusSelect,
  assertAccountUsable,
  toAuthUser,
  type AuthUserDto,
} from './account.service.js';
import { recordAudit } from './audit.service.js';
import { issueOtpChallenge, verifyOtpChallenge, type OtpChallengeView } from './otp.service.js';
import { verifyPassword } from './password.service.js';
import { signAccessToken } from './token.service.js';

export interface AuthTokenView {
  token: string;
  user: AuthUserDto;
}

export type LoginView = OtpChallengeView | ({ requiresOtp: false } & AuthTokenView);

const loginSelect = {
  ...accountStatusSelect,
  passwordHash: true,
  phoneNumber: true,
} as const;

function issueToken(user: AuthUserDto & { tokenVersion: number }): AuthTokenView {
  const token = signAccessToken({
    userId: user.id,
    role: user.role,
    organizationId: user.organizationId,
    tokenVersion: user.tokenVersion,
  });
  return { token, user: toAuthUser(user) };
}

/**
 * Password login. VOTER → SMS OTP challenge (the JWT is issued only after OTP success);
 * ADMIN / SUPER_ADMIN → token directly (MVP).
 */
export async function login(username: string, password: string): Promise<LoginView> {
  const prisma = getPrisma();
  const user = await prisma.user.findUnique({
    where: { username: username.toLowerCase() },
    select: loginSelect,
  });

  const passwordOk = await verifyPassword(password, user?.passwordHash);
  if (!user || !passwordOk) {
    if (user) {
      await recordAudit(prisma, {
        action: 'AUTH_LOGIN_FAILED',
        actorId: user.id,
        organizationId: user.organizationId,
      });
    }
    throw invalidCredentials();
  }

  assertAccountUsable(user);

  if (user.role === 'VOTER') {
    const challenge = await issueOtpChallenge(user);
    await recordAudit(prisma, {
      action: 'AUTH_OTP_ISSUED',
      actorId: user.id,
      organizationId: user.organizationId,
    });
    return challenge;
  }

  await recordAudit(prisma, {
    action: 'AUTH_LOGIN_SUCCEEDED',
    actorId: user.id,
    organizationId: user.organizationId,
  });
  return { requiresOtp: false, ...issueToken(user) };
}

/** Completes voter login: verifies the OTP, re-checks the account, then issues the JWT. */
export async function verifyOtp(challengeId: string, code: string): Promise<AuthTokenView> {
  const userId = await verifyOtpChallenge(challengeId, code);
  const prisma = getPrisma();
  const user = await prisma.user.findUnique({ where: { id: userId }, select: accountStatusSelect });
  if (!user || user.role !== 'VOTER') throw otpExpired();
  assertAccountUsable(user);

  await recordAudit(prisma, {
    action: 'AUTH_OTP_VERIFIED',
    actorId: user.id,
    organizationId: user.organizationId,
  });
  return issueToken(user);
}

/**
 * Issues a fresh challenge from an open (possibly expired) one. Consumed, invalidated or exhausted
 * challenges require a new login. Cooldown and issuance caps are enforced by issueOtpChallenge.
 */
export async function resendOtp(challengeId: string): Promise<OtpChallengeView> {
  const prisma = getPrisma();
  const challenge = await prisma.otpChallenge.findUnique({
    where: { id: challengeId },
    select: {
      attempts: true,
      consumedAt: true,
      invalidatedAt: true,
      createdAt: true,
      user: { select: { ...accountStatusSelect, phoneNumber: true } },
    },
  });
  if (!challenge || challenge.consumedAt || challenge.invalidatedAt) throw otpExpired();
  if (challenge.attempts >= OTP_MAX_ATTEMPTS) throw otpAttemptsExceeded();
  if (Date.now() - challenge.createdAt.getTime() > OTP_RESEND_WINDOW_SECONDS * 1000) {
    throw otpExpired();
  }

  const { user } = challenge;
  if (user.role !== 'VOTER') throw otpExpired();
  assertAccountUsable(user);

  const next = await issueOtpChallenge(user);
  await recordAudit(prisma, {
    action: 'AUTH_OTP_ISSUED',
    actorId: user.id,
    organizationId: user.organizationId,
  });
  return next;
}

export async function getCurrentUser(userId: string): Promise<AuthUserDto> {
  const user = await getPrisma().user.findUnique({
    where: { id: userId },
    select: { id: true, fullName: true, role: true, organizationId: true },
  });
  if (!user) throw unauthorized();
  return toAuthUser(user);
}
