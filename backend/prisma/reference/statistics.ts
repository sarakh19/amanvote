/**
 * Reference aggregate queries (database owner). Return shapes follow docs/openapi.yaml.
 *
 * Foreign keys keep rows consistent but do NOT restrict reads: every caller must pass the
 * organizationId of the authenticated ADMIN/VOTER and enforce the role. Neither ballot nor
 * participation functions may be reachable by SUPER_ADMIN.
 */
import { Prisma, type PrismaClient } from '@prisma/client';

/** Percentage 0–100 with two decimals; 0 when the total is 0. */
export function percentage(part: number, total: number): number {
  return total === 0 ? 0 : Math.round((part / total) * 10_000) / 100;
}

// One snapshot, so the counts of a response always agree with each other.
const SNAPSHOT = { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead };

/** `Dashboard` schema. Returns null if the election is not in this organization. */
export async function participationStats(
  prisma: PrismaClient,
  organizationId: string,
  electionId: string,
) {
  return prisma.$transaction(async (tx) => {
    const election = await tx.election.findFirst({
      where: { id: electionId, organizationId },
      select: { _count: { select: { candidates: true } } },
    });
    if (!election) return null;
    const where = { organizationId, electionId };
    const eligibleVoters = await tx.voterParticipation.count({ where });
    const votedCount = await tx.voterParticipation.count({ where: { ...where, hasVoted: true } });
    return {
      eligibleVoters,
      votedCount,
      notVotedCount: eligibleVoters - votedCount,
      participationRate: percentage(votedCount, eligibleVoters),
      candidateCount: election._count.candidates,
    };
  }, SNAPSHOT);
}

/**
 * `Results` schema. Returns null if the election is not in this organization.
 * The CALLER must first check that the election is closed (RESULTS_NOT_AVAILABLE otherwise).
 * For voters it must also check eligibility.
 */
export async function electionResults(
  prisma: PrismaClient,
  organizationId: string,
  electionId: string,
) {
  return prisma.$transaction(async (tx) => {
    const election = await tx.election.findFirst({
      where: { id: electionId, organizationId },
      select: {
        candidates: { select: { id: true, fullName: true }, orderBy: { fullName: 'asc' } },
      },
    });
    if (!election) return null;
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
      // Candidates with no ballots are included; ties are simply equal counts.
      candidates: election.candidates.map((candidate) => {
        const voteCount = counts.get(candidate.id) ?? 0;
        return { ...candidate, voteCount, percentage: percentage(voteCount, totalVotes) };
      }),
    };
  }, SNAPSHOT);
}

/** `SuperAdminDashboard` schema: organization-level counts only. */
export async function organizationStats(prisma: PrismaClient) {
  return prisma.$transaction(async (tx) => {
    const groups = await tx.organization.groupBy({
      by: ['type', 'status'],
      _count: { _all: true },
    });
    const adminCount = await tx.user.count({ where: { role: 'ADMIN' } });
    const sum = (match: (group: (typeof groups)[number]) => boolean) =>
      groups.filter(match).reduce((total, group) => total + group._count._all, 0);
    return {
      organizationCount: sum(() => true),
      activeOrganizationCount: sum((g) => g.status === 'ACTIVE'),
      suspendedOrganizationCount: sum((g) => g.status === 'SUSPENDED'),
      adminCount,
      organizationsByType: {
        COMPANY: sum((g) => g.type === 'COMPANY'),
        COMMUNITY: sum((g) => g.type === 'COMMUNITY'),
        ASSOCIATION: sum((g) => g.type === 'ASSOCIATION'),
      },
    };
  }, SNAPSHOT);
}
