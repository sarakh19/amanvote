import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { getEnv } from '../config/env.js';
import { getPrisma } from '../config/prisma.js';
import {
  OTP_ISSUE_WINDOW_SECONDS,
  OTP_LENGTH,
  OTP_MAX_ATTEMPTS,
  OTP_MAX_ISSUES_PER_WINDOW,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_TTL_SECONDS,
} from '../config/security.js';
import {
  otpAttemptsExceeded,
  otpExpired,
  otpInvalid,
  otpRateLimited,
  smsDeliveryFailed,
} from '../utils/errors.js';
import { maskPhone } from '../utils/phone.js';
import { isSerializationFailure } from '../utils/prismaErrors.js';
import { deliverSms } from './sms.service.js';

/** docs/openapi.yaml OtpChallenge. */
export interface OtpChallengeView {
  requiresOtp: true;
  challengeId: string;
  expiresIn: number;
  attemptsRemaining: number;
  maskedPhone: string;
}

/** Cryptographically random, uniformly distributed six-digit code. */
function generateCode(): string {
  return randomInt(0, 10 ** OTP_LENGTH)
    .toString()
    .padStart(OTP_LENGTH, '0');
}

/** Keyed hash bound to the challenge id, so a hash cannot be replayed on another challenge. */
function hashCode(challengeId: string, code: string): string {
  return createHmac('sha256', getEnv().OTP_SECRET).update(`${challengeId}:${code}`).digest('hex');
}

function codeMatches(challengeId: string, code: string, storedHash: string): boolean {
  const expected = Buffer.from(storedHash, 'hex');
  const actual = Buffer.from(hashCode(challengeId, code), 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function otpMessage(code: string): string {
  const minutes = Math.round(OTP_TTL_SECONDS / 60);
  return `أمان فوت: رمز التحقق ${code}. صالح لمدة ${minutes} دقيقة. لا تشاركه مع أي أحد.`;
}

/**
 * Issues a challenge for a password-verified voter. Enforces the 60 s cooldown and the per-account
 * cap, invalidates earlier open challenges, then sends the SMS. Callers must already have checked
 * the password and the account/organization status.
 */
export async function issueOtpChallenge(user: {
  id: string;
  phoneNumber: string | null;
}): Promise<OtpChallengeView> {
  const phone = user.phoneNumber;
  if (!phone) {
    console.error('[otp] voter has no phone number; cannot issue challenge');
    throw smsDeliveryFailed();
  }

  const prisma = getPrisma();
  const now = new Date();
  const challengeId = randomUUID();
  const code = generateCode();

  try {
    await prisma.$transaction(
      async (tx) => {
        const recent = await tx.otpChallenge.findMany({
          where: {
            userId: user.id,
            createdAt: { gt: new Date(now.getTime() - OTP_ISSUE_WINDOW_SECONDS * 1000) },
          },
          select: { createdAt: true },
          orderBy: { createdAt: 'desc' },
        });

        const latest = recent[0];
        if (latest) {
          const elapsed = (now.getTime() - latest.createdAt.getTime()) / 1000;
          if (elapsed < OTP_RESEND_COOLDOWN_SECONDS) {
            throw otpRateLimited(OTP_RESEND_COOLDOWN_SECONDS - elapsed);
          }
        }
        const oldest = recent[recent.length - 1];
        if (oldest && recent.length >= OTP_MAX_ISSUES_PER_WINDOW) {
          const reopensAt = oldest.createdAt.getTime() + OTP_ISSUE_WINDOW_SECONDS * 1000;
          throw otpRateLimited((reopensAt - now.getTime()) / 1000);
        }

        // Resend (or a new login) invalidates every earlier open challenge.
        await tx.otpChallenge.updateMany({
          where: { userId: user.id, consumedAt: null, invalidatedAt: null },
          data: { invalidatedAt: now },
        });
        await tx.otpChallenge.create({
          data: {
            id: challengeId,
            userId: user.id,
            codeHash: hashCode(challengeId, code),
            expiresAt: new Date(now.getTime() + OTP_TTL_SECONDS * 1000),
            createdAt: now,
          },
        });
      },
      // Serializable: two concurrent issuances cannot both pass the cooldown check.
      { isolationLevel: 'Serializable' },
    );
  } catch (error) {
    if (isSerializationFailure(error)) throw otpRateLimited(OTP_RESEND_COOLDOWN_SECONDS);
    throw error;
  }

  try {
    await deliverSms({ userId: user.id, to: phone, purpose: 'OTP', body: otpMessage(code) });
  } catch (error) {
    // An undelivered code must not stay usable.
    await prisma.otpChallenge.updateMany({
      where: { id: challengeId, consumedAt: null },
      data: { invalidatedAt: new Date() },
    });
    throw error;
  }

  return {
    requiresOtp: true,
    challengeId,
    expiresIn: OTP_TTL_SECONDS,
    attemptsRemaining: OTP_MAX_ATTEMPTS,
    maskedPhone: maskPhone(phone),
  };
}

/**
 * Verifies a code. Each attempt is reserved atomically before comparison (no more than two guesses,
 * even under concurrency); success consumes the challenge with a conditional update (single use).
 * Returns the challenge's user id.
 */
export async function verifyOtpChallenge(challengeId: string, code: string): Promise<string> {
  const prisma = getPrisma();
  const now = new Date();

  const challenge = await prisma.otpChallenge.findUnique({
    where: { id: challengeId },
    select: {
      userId: true,
      codeHash: true,
      expiresAt: true,
      attempts: true,
      consumedAt: true,
      invalidatedAt: true,
    },
  });
  if (!challenge || challenge.consumedAt || challenge.invalidatedAt) throw otpExpired();
  if (challenge.attempts >= OTP_MAX_ATTEMPTS) throw otpAttemptsExceeded();
  if (challenge.expiresAt <= now) throw otpExpired();

  const reserved = await prisma.otpChallenge.updateMany({
    where: {
      id: challengeId,
      consumedAt: null,
      invalidatedAt: null,
      attempts: { lt: OTP_MAX_ATTEMPTS },
      expiresAt: { gt: now },
    },
    data: { attempts: { increment: 1 } },
  });
  if (reserved.count !== 1) throw otpAttemptsExceeded();

  const current = await prisma.otpChallenge.findUnique({
    where: { id: challengeId },
    select: { attempts: true },
  });
  const attemptsUsed = current?.attempts ?? OTP_MAX_ATTEMPTS;

  if (codeMatches(challengeId, code, challenge.codeHash)) {
    const consumed = await prisma.otpChallenge.updateMany({
      where: {
        id: challengeId,
        consumedAt: null,
        invalidatedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: { consumedAt: new Date() },
    });
    if (consumed.count !== 1) throw otpExpired();
    return challenge.userId;
  }

  const remaining = Math.max(0, OTP_MAX_ATTEMPTS - attemptsUsed);
  if (remaining === 0) {
    await prisma.otpChallenge.updateMany({
      where: { id: challengeId, consumedAt: null, invalidatedAt: null },
      data: { invalidatedAt: new Date() },
    });
    throw otpAttemptsExceeded();
  }
  throw otpInvalid(remaining);
}
