import type { Prisma } from '@prisma/client';
import { getPrisma } from '../config/prisma.js';
import type { CreateCandidateInput, UpdateCandidateInput } from '../schemas/candidate.schema.js';
import { computeElectionStatus } from '../utils/election.js';
import { electionFrozen, notFound } from '../utils/errors.js';
import { recordAudit } from './audit.service.js';

/**
 * ADMIN candidate management. Scoped by the token's organization; candidates of other tenants are
 * reported as NOT_FOUND. Candidates are frozen once their election starts.
 */

const candidateSelect = {
  id: true,
  fullName: true,
  description: true,
  photoUrl: true,
} satisfies Prisma.CandidateSelect;

async function findOwnedElection(
  db: Pick<Prisma.TransactionClient, 'election'>,
  organizationId: string,
  electionId: string,
) {
  const election = await db.election.findFirst({
    where: { id: electionId, organizationId },
    select: { id: true, startAt: true, endAt: true },
  });
  if (!election) throw notFound();
  return election;
}

export async function listCandidates(organizationId: string, electionId: string) {
  const prisma = getPrisma();
  await findOwnedElection(prisma, organizationId, electionId);
  return prisma.candidate.findMany({
    where: { electionId, organizationId },
    select: candidateSelect,
    orderBy: { fullName: 'asc' },
  });
}

export async function createCandidate(
  actorId: string,
  organizationId: string,
  electionId: string,
  input: CreateCandidateInput,
) {
  return getPrisma().$transaction(async (tx) => {
    const election = await findOwnedElection(tx, organizationId, electionId);
    if (computeElectionStatus(election) !== 'UPCOMING') throw electionFrozen();

    const candidate = await tx.candidate.create({
      data: {
        organizationId,
        electionId,
        fullName: input.fullName,
        description: input.description,
        photoUrl: input.photoUrl ?? null,
      },
      select: candidateSelect,
    });
    await recordAudit(tx, { action: 'CANDIDATE_CREATED', actorId, organizationId });
    return candidate;
  });
}

async function findOwnedCandidate(
  db: Pick<Prisma.TransactionClient, 'candidate'>,
  organizationId: string,
  candidateId: string,
) {
  const candidate = await db.candidate.findFirst({
    where: { id: candidateId, organizationId },
    select: { id: true, election: { select: { startAt: true, endAt: true } } },
  });
  if (!candidate) throw notFound();
  return candidate;
}

export async function updateCandidate(
  actorId: string,
  organizationId: string,
  candidateId: string,
  input: UpdateCandidateInput,
) {
  return getPrisma().$transaction(async (tx) => {
    const candidate = await findOwnedCandidate(tx, organizationId, candidateId);
    const now = new Date();
    if (computeElectionStatus(candidate.election, now) !== 'UPCOMING') throw electionFrozen();

    // Conditional on the election still being upcoming at write time.
    const result = await tx.candidate.updateMany({
      where: { id: candidateId, organizationId, election: { startAt: { gt: now } } },
      data: { fullName: input.fullName, description: input.description, photoUrl: input.photoUrl },
    });
    if (result.count !== 1) throw electionFrozen();

    const updated = await tx.candidate.findUniqueOrThrow({
      where: { id: candidateId },
      select: candidateSelect,
    });
    await recordAudit(tx, { action: 'CANDIDATE_UPDATED', actorId, organizationId });
    return updated;
  });
}

export async function deleteCandidate(
  actorId: string,
  organizationId: string,
  candidateId: string,
): Promise<void> {
  await getPrisma().$transaction(async (tx) => {
    const candidate = await findOwnedCandidate(tx, organizationId, candidateId);
    const now = new Date();
    if (computeElectionStatus(candidate.election, now) !== 'UPCOMING') throw electionFrozen();

    const result = await tx.candidate.deleteMany({
      where: { id: candidateId, organizationId, election: { startAt: { gt: now } } },
    });
    if (result.count !== 1) throw electionFrozen();
    await recordAudit(tx, { action: 'CANDIDATE_DELETED', actorId, organizationId });
  });
}
