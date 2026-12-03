import { Prisma } from '@prisma/client';
import { getPrisma } from '../config/prisma.js';
import { computeElectionStatus } from '../utils/election.js';
import { notEligible, resultsNotAvailable } from '../utils/errors.js';
import { findOwnedElection } from './election.service.js';

/**
 * Aggregates only: no query here returns ballot ids or links a voter to a candidate.
 * Shapes follow docs/openapi.yaml (Dashboard, Results); logic mirrors the database owner's
 * reference (backend/prisma/reference/statistics.ts on feature/database).
 */

/** One snapshot, so the counts in a response agree with each other. */
const SNAPSHOT = { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead };

/** 0–100 with two decimals; 0 when the total is 0. */
export function percentage(part: number, total: number): number {
  return total === 0 ? 0 : Math.round((part / total) * 10_000) / 100;
}

export interface ParticipationStats {
  eligibleVoters: number;
  votedCount: number;
  notVotedCount: number;
  participationRate: number;
  candidateCount: number;
}

export const EMPTY_STATS: ParticipationStats = {
  eligibleVoters: 0,
  votedCount: 0,
  notVotedCount: 0,
  participationRate: 0,
  candidateCount: 0,
};

/** docs/openapi.yaml Dashboard. Caller must have verified the election belongs to the organization. */
export async function participationStats(
  organizationId: string,
  electionId: string,
): Promise<ParticipationStats> {
  return getPrisma().$transaction(async (tx) => {
    const where = { organizationId, electionId };
    const eligibleVoters = await tx.voterParticipation.count({ where });
    const votedCount = await tx.voterParticipation.count({ where: { ...where, hasVoted: true } });
    const candidateCount = await tx.candidate.count({ where });
    return {
      eligibleVoters,
      votedCount,
      notVotedCount: eligibleVoters - votedCount,
      participationRate: percentage(votedCount, eligibleVoters),
      candidateCount,
    };
  }, SNAPSHOT);
}

/**
 * docs/openapi.yaml Results. Candidates without ballots are included with 0; ties are equal
 * counts (no winner field); zero votes → every percentage 0. Callers enforce "closed" first.
 */
async function aggregateResults(organizationId: string, electionId: string) {
  return getPrisma().$transaction(async (tx) => {
    const candidates = await tx.candidate.findMany({
      where: { organizationId, electionId },
      select: { id: true, fullName: true },
      orderBy: { fullName: 'asc' },
    });
    const grouped = await tx.ballot.groupBy({
      by: ['candidateId'],
      where: { organizationId, electionId },
      _count: { _all: true },
    });
    const counts = new Map(grouped.map((row) => [row.candidateId, row._count._all]));
    const totalVotes = grouped.reduce((sum, row) => sum + row._count._all, 0);
    return {
      electionId,
      totalVotes,
      candidates: candidates.map((candidate) => {
        const voteCount = counts.get(candidate.id) ?? 0;
        return { ...candidate, voteCount, percentage: percentage(voteCount, totalVotes) };
      }),
    };
  }, SNAPSHOT);
}

/** ADMIN: own organization's election, only after it closes. */
export async function getAdminResults(organizationId: string, electionId: string) {
  const election = await findOwnedElection(getPrisma(), organizationId, electionId);
  if (computeElectionStatus(election) !== 'CLOSED') throw resultsNotAvailable();
  return aggregateResults(organizationId, electionId);
}

/** VOTER: must be eligible for the election; only after it closes. */
export async function getVoterResults(userId: string, organizationId: string, electionId: string) {
  const prisma = getPrisma();
  const election = await findOwnedElection(prisma, organizationId, electionId);
  const participation = await prisma.voterParticipation.findFirst({
    where: { organizationId, electionId, userId },
    select: { id: true },
  });
  if (!participation) throw notEligible();
  if (computeElectionStatus(election) !== 'CLOSED') throw resultsNotAvailable();
  return aggregateResults(organizationId, electionId);
}
