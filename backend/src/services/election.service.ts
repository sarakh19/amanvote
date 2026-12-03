import type { Prisma } from '@prisma/client';
import { getPrisma } from '../config/prisma.js';
import type { CreateElectionInput, UpdateElectionInput } from '../schemas/election.schema.js';
import { computeElectionStatus } from '../utils/election.js';
import { electionFrozen, notFound, validationError } from '../utils/errors.js';
import { recordAudit } from './audit.service.js';

/** ADMIN operations. Every query is scoped by the organization derived from the token. */

export const electionSelect = {
  id: true,
  title: true,
  startAt: true,
  endAt: true,
  timezone: true,
} satisfies Prisma.ElectionSelect;

export type ElectionRow = Prisma.ElectionGetPayload<{ select: typeof electionSelect }>;

/**
 * Election of the given organization, or NOT_FOUND (also for other tenants' elections).
 * Accepts the client or a transaction client.
 */
export async function findOwnedElection(
  db: Pick<Prisma.TransactionClient, 'election'>,
  organizationId: string,
  electionId: string,
): Promise<ElectionRow> {
  const election = await db.election.findFirst({
    where: { id: electionId, organizationId },
    select: electionSelect,
  });
  if (!election) throw notFound();
  return election;
}

export function toElectionDto(election: ElectionRow, now: Date = new Date()) {
  return {
    id: election.id,
    title: election.title,
    startAt: election.startAt.toISOString(),
    endAt: election.endAt.toISOString(),
    timezone: election.timezone,
    status: computeElectionStatus(election, now),
  };
}

export async function listElections(organizationId: string) {
  const elections = await getPrisma().election.findMany({
    where: { organizationId },
    select: electionSelect,
    orderBy: { startAt: 'desc' },
  });
  const now = new Date();
  return elections.map((election) => toElectionDto(election, now));
}

export async function createElection(
  actorId: string,
  organizationId: string,
  input: CreateElectionInput,
) {
  if (input.startAt <= new Date())
    throw validationError('startAt', 'startAt must be in the future');

  return getPrisma().$transaction(async (tx) => {
    const election = await tx.election.create({
      data: {
        organizationId,
        title: input.title,
        startAt: input.startAt,
        endAt: input.endAt,
        timezone: input.timezone,
      },
      select: electionSelect,
    });
    await recordAudit(tx, { action: 'ELECTION_CREATED', actorId, organizationId });
    return toElectionDto(election);
  });
}

/**
 * Only UPCOMING elections can change. The update is conditional on startAt still being in the
 * future, so an election that starts while the request is in flight is not modified.
 */
export async function updateElection(
  actorId: string,
  organizationId: string,
  electionId: string,
  input: UpdateElectionInput,
) {
  return getPrisma().$transaction(async (tx) => {
    const current = await tx.election.findFirst({
      where: { id: electionId, organizationId },
      select: electionSelect,
    });
    if (!current) throw notFound();

    const now = new Date();
    if (computeElectionStatus(current, now) !== 'UPCOMING') throw electionFrozen();

    const startAt = input.startAt ?? current.startAt;
    const endAt = input.endAt ?? current.endAt;
    if (input.startAt && input.startAt <= now) {
      throw validationError('startAt', 'startAt must be in the future');
    }
    if (endAt <= startAt) throw validationError('endAt', 'endAt must be after startAt');

    const result = await tx.election.updateMany({
      where: { id: electionId, organizationId, startAt: { gt: now } },
      data: {
        title: input.title,
        startAt: input.startAt,
        endAt: input.endAt,
        timezone: input.timezone,
      },
    });
    if (result.count !== 1) throw electionFrozen();

    const updated = await tx.election.findUniqueOrThrow({
      where: { id: electionId },
      select: electionSelect,
    });
    await recordAudit(tx, { action: 'ELECTION_UPDATED', actorId, organizationId });
    return toElectionDto(updated);
  });
}
