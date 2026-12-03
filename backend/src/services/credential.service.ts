import type { SmsPurpose } from '@prisma/client';
import { getPrisma } from '../config/prisma.js';
import { CREDENTIAL_SEND_CONCURRENCY } from '../config/security.js';
import type { SendCredentialsInput } from '../schemas/voter.schema.js';
import { AppError } from '../utils/AppError.js';
import { mapWithConcurrency } from '../utils/concurrency.js';
import { generateVoterPassword } from '../utils/credentials.js';
import { notFound, smsDeliveryFailed, validationError } from '../utils/errors.js';
import { recordAudit } from './audit.service.js';
import { findOwnedElection } from './election.service.js';
import { hashPassword } from './password.service.js';
import { deliverSms } from './sms.service.js';

/**
 * Voter credential issuance. PROPOSED contract (x-pending-approval, master file Appendix C #3/#4):
 * every send generates a NEW password because plaintext credentials are never stored. Issuing a
 * password also bumps tokenVersion (revokes sessions) and invalidates open OTP challenges.
 * Participation (hasVoted) is never changed.
 */

interface VoterContact {
  id: string;
  username: string;
  phoneNumber: string | null;
}

function credentialsMessage(purpose: SmsPurpose, username: string, password: string): string {
  const intro =
    purpose === 'PASSWORD_RESET' ? 'تمت إعادة تعيين كلمة المرور.' : 'بيانات الدخول الخاصة بك.';
  return `أمان فوت: ${intro} اسم المستخدم: ${username} كلمة المرور: ${password} لا تشاركها مع أي أحد.`;
}

/**
 * Replaces the voter's password, revokes sessions and OTP challenges, then sends the SMS.
 * Throws SMS_DELIVERY_FAILED if the voter has no phone (nothing changed) or delivery fails (the new
 * password is already active; an authorized re-send generates another one).
 */
async function issueCredentials(
  organizationId: string,
  voter: VoterContact,
  purpose: SmsPurpose,
): Promise<void> {
  const phone = voter.phoneNumber;
  if (!phone) throw smsDeliveryFailed();

  const password = generateVoterPassword();
  const passwordHash = await hashPassword(password);
  const prisma = getPrisma();
  const [updated] = await prisma.$transaction([
    prisma.user.updateMany({
      where: { id: voter.id, organizationId, role: 'VOTER' },
      data: { passwordHash, tokenVersion: { increment: 1 } },
    }),
    prisma.otpChallenge.updateMany({
      where: { userId: voter.id, consumedAt: null, invalidatedAt: null },
      data: { invalidatedAt: new Date() },
    }),
  ]);
  if (updated.count !== 1) throw notFound();

  await deliverSms({
    userId: voter.id,
    to: phone,
    purpose,
    body: credentialsMessage(purpose, voter.username, password),
  });
}

/** docs/openapi.yaml SendCredentialsResult. Partial failure is not an HTTP error. */
export async function sendCredentials(
  actorId: string,
  organizationId: string,
  electionId: string,
  input: SendCredentialsInput,
) {
  const prisma = getPrisma();
  await findOwnedElection(prisma, organizationId, electionId);

  const requestedIds = input.voterIds ? [...new Set(input.voterIds)] : undefined;
  const participations = await prisma.voterParticipation.findMany({
    where: {
      organizationId,
      electionId,
      ...(requestedIds ? { userId: { in: requestedIds } } : {}),
    },
    select: { user: { select: { id: true, username: true, phoneNumber: true } } },
  });
  if (requestedIds && participations.length !== requestedIds.length) {
    throw validationError('voterIds', 'Some voters are not eligible for this election');
  }

  const voters = participations.map((participation) => participation.user);
  const outcomes = await mapWithConcurrency(voters, CREDENTIAL_SEND_CONCURRENCY, async (voter) => {
    try {
      await issueCredentials(organizationId, voter, 'CREDENTIALS');
      return { voterId: voter.id, sent: true };
    } catch (error) {
      // Any failure means the voter did not receive usable credentials; the remedy is the same
      // (authorized re-send), so it is reported as SMS_DELIVERY_FAILED. Details stay in server logs.
      if (!(error instanceof AppError)) {
        console.error(
          '[credentials] issuance failed',
          error instanceof Error ? error.name : 'unknown',
        );
      }
      return { voterId: voter.id, sent: false };
    }
  });

  await recordAudit(prisma, { action: 'VOTER_CREDENTIALS_SENT', actorId, organizationId });

  const failures = outcomes
    .filter((outcome) => !outcome.sent)
    .map((outcome) => ({ voterId: outcome.voterId, code: 'SMS_DELIVERY_FAILED' as const }));
  return {
    requestedCount: voters.length,
    sentCount: voters.length - failures.length,
    failedCount: failures.length,
    failures,
  };
}

/** docs/openapi.yaml ResetPasswordResult. SMS failure → 502 SMS_DELIVERY_FAILED. */
export async function resetVoterPassword(actorId: string, organizationId: string, voterId: string) {
  const prisma = getPrisma();
  const voter = await prisma.user.findFirst({
    where: { id: voterId, organizationId, role: 'VOTER' },
    select: { id: true, username: true, phoneNumber: true },
  });
  if (!voter) throw notFound();

  await issueCredentials(organizationId, voter, 'PASSWORD_RESET');
  await recordAudit(prisma, { action: 'VOTER_PASSWORD_RESET', actorId, organizationId });
  return { voterId: voter.id, smsStatus: 'SENT' as const };
}
