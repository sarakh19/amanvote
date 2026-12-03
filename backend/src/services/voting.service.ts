import type { Prisma } from '@prisma/client';
import { getPrisma } from '../config/prisma.js';
import { computeElectionStatus } from '../utils/election.js';
import {
  alreadyVoted,
  electionNotActive,
  forbidden,
  invalidCandidate,
  notEligible,
  notFound,
} from '../utils/errors.js';
import { isRetryableTransactionError } from '../utils/prismaErrors.js';
import { assertAccountUsable } from './account.service.js';
import { electionSelect, findOwnedElection, toElectionDto } from './election.service.js';

/**
 * VOTER operations. The voter id and organization come from the verified token only.
 * Nothing here logs or returns a link between a voter and a candidate, and ballot ids are never
 * returned. Vote counts are never exposed here (results.service enforces "closed" separately).
 */

const candidateSelect = {
  id: true,
  fullName: true,
  description: true,
  photoUrl: true,
} satisfies Prisma.CandidateSelect;

/** Election in the voter's organization and the voter's participation row, or 404 / NOT_ELIGIBLE. */
async function requireEligibility(userId: string, organizationId: string, electionId: string) {
  const prisma = getPrisma();
  const election = await findOwnedElection(prisma, organizationId, electionId);
  const participation = await prisma.voterParticipation.findFirst({
    where: { organizationId, electionId, userId },
    select: { hasVoted: true },
  });
  if (!participation) throw notEligible();
  return { election, hasVoted: participation.hasVoted };
}

/** PROPOSED (x-pending-approval, Appendix C #7): every election the voter is eligible for, any status. */
export async function listEligibleElections(userId: string, organizationId: string) {
  const participations = await getPrisma().voterParticipation.findMany({
    where: { userId, organizationId },
    select: { election: { select: electionSelect } },
    orderBy: { election: { startAt: 'asc' } },
  });
  const now = new Date();
  return participations.map(({ election }) => toElectionDto(election, now));
}

/** Candidates of an eligible election — never vote counts. */
export async function listCandidatesForVoter(
  userId: string,
  organizationId: string,
  electionId: string,
) {
  await requireEligibility(userId, organizationId, electionId);
  return getPrisma().candidate.findMany({
    where: { organizationId, electionId },
    select: candidateSelect,
    orderBy: { fullName: 'asc' },
  });
}

/** Whether the voter has voted — never which candidate. */
export async function getVoteStatus(userId: string, organizationId: string, electionId: string) {
  const { hasVoted } = await requireEligibility(userId, organizationId, electionId);
  return { hasVoted };
}

/**
 * The voting transaction (master file "Voting transaction"), one atomic Prisma transaction:
 * 1. voter active, role VOTER, organization ACTIVE (re-read inside the transaction);
 * 2. election belongs to the voter's organization and is ACTIVE by server time;
 * 3. voter is eligible; 4. candidate belongs to the election;
 * 5–6. conditional update hasVoted false → true must affect exactly one row (duplicate-vote guard:
 *      under READ COMMITTED a concurrent update waits, re-checks and matches 0 rows);
 * 7. anonymous Ballot without voter identifier or timestamp; 8. commit both or roll back both.
 */
async function castVoteOnce(
  userId: string,
  organizationId: string,
  electionId: string,
  candidateId: string,
): Promise<{ hasVoted: true }> {
  return getPrisma().$transaction(
    async (tx) => {
      const voter = await tx.user.findUnique({
        where: { id: userId },
        select: {
          role: true,
          isActive: true,
          organizationId: true,
          organization: { select: { status: true } },
        },
      });
      if (!voter) throw notFound();
      assertAccountUsable(voter);
      if (voter.role !== 'VOTER' || voter.organizationId !== organizationId) throw forbidden();

      const election = await tx.election.findFirst({
        where: { id: electionId, organizationId },
        select: { startAt: true, endAt: true },
      });
      if (!election) throw notFound();
      if (computeElectionStatus(election, new Date()) !== 'ACTIVE') throw electionNotActive();

      const participationKey = { organizationId, electionId, userId };
      const participation = await tx.voterParticipation.findFirst({
        where: participationKey,
        select: { id: true },
      });
      if (!participation) throw notEligible();

      const candidate = await tx.candidate.findFirst({
        where: { id: candidateId, electionId, organizationId },
        select: { id: true },
      });
      if (!candidate) throw invalidCandidate();

      const claimed = await tx.voterParticipation.updateMany({
        where: { ...participationKey, hasVoted: false },
        data: { hasVoted: true },
      });
      if (claimed.count !== 1) throw alreadyVoted();

      await tx.ballot.create({
        data: { organizationId, electionId, candidateId },
        select: { id: true },
      });
      return { hasVoted: true as const };
    },
    { isolationLevel: 'ReadCommitted', maxWait: 10_000, timeout: 10_000 },
  );
}

/** Retries once when the transaction was rolled back by a conflict or timeout (safe: nothing committed). */
export async function castVote(
  userId: string,
  organizationId: string,
  electionId: string,
  candidateId: string,
): Promise<{ hasVoted: true }> {
  try {
    return await castVoteOnce(userId, organizationId, electionId, candidateId);
  } catch (error) {
    if (!isRetryableTransactionError(error)) throw error;
    return castVoteOnce(userId, organizationId, electionId, candidateId);
  }
}
