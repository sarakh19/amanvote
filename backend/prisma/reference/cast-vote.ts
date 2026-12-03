/**
 * Reference voting transaction (database owner). The backend owns the production endpoint and may
 * copy this into backend/src. Verified by prisma/tests/database.test.ts.
 *
 * - Pass the voter id from the verified JWT, never from the request body. The tenant is read from
 *   that user's row. The caller still checks JWT signature, expiry and tokenVersion.
 * - The conditional updateMany is the duplicate-vote guard. Under READ COMMITTED a concurrent
 *   update of the same row waits, re-checks hasVoted=false and then matches 0 rows.
 *   Do not replace it with "read hasVoted, then update".
 * - Never log the candidate id together with the voter, and never return or log the ballot id.
 * - Privacy limit: both writes share a PostgreSQL transaction id (xmin), so anyone with direct
 *   database access can link a participation row to its ballot. Atomicity requires one transaction.
 * - Interactive transactions need maxWait/timeout headroom under load (Prisma P2028). A P2028 or
 *   P2034 failure rolled back, so retrying the whole function is safe.
 */
import type { PrismaClient } from '@prisma/client';

export type VoteErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'ORGANIZATION_SUSPENDED'
  | 'NOT_FOUND'
  | 'ELECTION_NOT_ACTIVE'
  | 'NOT_ELIGIBLE'
  | 'INVALID_CANDIDATE'
  | 'ALREADY_VOTED';

export class VoteError extends Error {
  constructor(readonly code: VoteErrorCode) {
    super(code);
    this.name = 'VoteError';
  }
}

export interface CastVoteInput {
  voterId: string;
  electionId: string;
  candidateId: string;
  /** Server time. Never take this from the client. */
  now?: Date;
}

export async function castVote(
  prisma: PrismaClient,
  { voterId, electionId, candidateId, now = new Date() }: CastVoteInput,
): Promise<{ hasVoted: true }> {
  return prisma.$transaction(
    async (tx) => {
      const voter = await tx.user.findUnique({
        where: { id: voterId },
        select: {
          role: true,
          isActive: true,
          organizationId: true,
          organization: { select: { status: true } },
        },
      });
      if (!voter?.isActive) throw new VoteError('UNAUTHORIZED');
      const { organizationId } = voter;
      if (voter.role !== 'VOTER' || !organizationId) throw new VoteError('FORBIDDEN');
      if (voter.organization?.status !== 'ACTIVE') throw new VoteError('ORGANIZATION_SUSPENDED');

      const election = await tx.election.findFirst({
        where: { id: electionId, organizationId },
        select: { startAt: true, endAt: true },
      });
      if (!election) throw new VoteError('NOT_FOUND');
      // ACTIVE means startAt <= now < endAt.
      if (now < election.startAt || now >= election.endAt) {
        throw new VoteError('ELECTION_NOT_ACTIVE');
      }

      const participationKey = { organizationId, electionId, userId: voterId };
      const participation = await tx.voterParticipation.findFirst({
        where: participationKey,
        select: { id: true },
      });
      if (!participation) throw new VoteError('NOT_ELIGIBLE');

      const candidate = await tx.candidate.findFirst({
        where: { id: candidateId, electionId, organizationId },
        select: { id: true },
      });
      if (!candidate) throw new VoteError('INVALID_CANDIDATE');

      const claimed = await tx.voterParticipation.updateMany({
        where: { ...participationKey, hasVoted: false },
        data: { hasVoted: true },
      });
      if (claimed.count !== 1) throw new VoteError('ALREADY_VOTED');

      await tx.ballot.create({
        data: { organizationId, electionId, candidateId },
        select: { id: true },
      });
      return { hasVoted: true as const };
    },
    { isolationLevel: 'ReadCommitted', maxWait: 10_000, timeout: 10_000 },
  );
}
