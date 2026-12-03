import { getPrisma } from '../config/prisma.js';
import {
  electionSelect,
  findOwnedElection,
  toElectionDto,
  type ElectionRow,
} from './election.service.js';
import { EMPTY_STATS, participationStats } from './results.service.js';

/**
 * GET /admin/dashboard — PROPOSED contract (x-pending-approval, master file Appendix C #1):
 * electionId given → that election (must belong to the organization, else NOT_FOUND);
 * otherwise the ACTIVE election (earliest endAt), else the next UPCOMING (earliest startAt),
 * else the most recently CLOSED (latest endAt). No elections → election null and zero stats.
 */
export async function getAdminDashboard(organizationId: string, electionId?: string) {
  const prisma = getPrisma();
  const now = new Date();
  let election: ElectionRow | null;

  if (electionId) {
    election = await findOwnedElection(prisma, organizationId, electionId);
  } else {
    election =
      (await prisma.election.findFirst({
        where: { organizationId, startAt: { lte: now }, endAt: { gt: now } },
        select: electionSelect,
        orderBy: { endAt: 'asc' },
      })) ??
      (await prisma.election.findFirst({
        where: { organizationId, startAt: { gt: now } },
        select: electionSelect,
        orderBy: { startAt: 'asc' },
      })) ??
      (await prisma.election.findFirst({
        where: { organizationId, endAt: { lte: now } },
        select: electionSelect,
        orderBy: { endAt: 'desc' },
      }));
  }

  if (!election) return { election: null, stats: { ...EMPTY_STATS } };
  return {
    election: toElectionDto(election, now),
    stats: await participationStats(organizationId, election.id),
  };
}
