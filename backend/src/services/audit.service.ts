import type { PrismaClient } from '@prisma/client';

/** Action names only: audit rows never carry choices, credentials, codes or request bodies. */
export type AuditAction =
  | 'AUTH_LOGIN_SUCCEEDED'
  | 'AUTH_LOGIN_FAILED'
  | 'AUTH_OTP_ISSUED'
  | 'AUTH_OTP_VERIFIED'
  | 'ORGANIZATION_CREATED'
  | 'ORGANIZATION_UPDATED'
  | 'ORGANIZATION_SUSPENDED'
  | 'ORGANIZATION_ACTIVATED'
  | 'ADMIN_CREATED'
  | 'ELECTION_CREATED'
  | 'ELECTION_UPDATED'
  | 'CANDIDATE_CREATED'
  | 'CANDIDATE_UPDATED'
  | 'CANDIDATE_DELETED'
  | 'VOTERS_IMPORTED'
  | 'VOTER_CREDENTIALS_SENT'
  | 'VOTER_PASSWORD_RESET'
  | 'VOTERS_EXPORTED';
// Votes are deliberately never audited: a per-voter timestamp could be correlated with ballots.

/** Accepts the client or a transaction client. */
type AuditDb = Pick<PrismaClient, 'auditLog'>;

export async function recordAudit(
  db: AuditDb,
  entry: { action: AuditAction; actorId?: string | null; organizationId?: string | null },
): Promise<void> {
  await db.auditLog.create({
    data: {
      action: entry.action,
      actorId: entry.actorId ?? null,
      organizationId: entry.organizationId ?? null,
    },
  });
}
