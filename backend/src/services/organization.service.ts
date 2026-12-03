import type { BillingModel, OrganizationType, Prisma } from '@prisma/client';
import { getPrisma } from '../config/prisma.js';
import type {
  CreateAdminInput,
  CreateOrganizationInput,
  UpdateOrganizationInput,
} from '../schemas/organization.schema.js';
import { notFound, validationError } from '../utils/errors.js';
import { isUniqueViolation } from '../utils/prismaErrors.js';
import { recordAudit } from './audit.service.js';
import { hashPassword } from './password.service.js';

/**
 * SUPER_ADMIN operations. Organization-level data only: nothing here reads elections, candidates,
 * voters, participation, ballots or results.
 */

const organizationSelect = {
  id: true,
  name: true,
  type: true,
  billingModel: true,
  status: true,
  createdAt: true,
} satisfies Prisma.OrganizationSelect;

type OrganizationRow = Prisma.OrganizationGetPayload<{ select: typeof organizationSelect }>;

function toOrganizationDto(org: OrganizationRow) {
  return { ...org, createdAt: org.createdAt.toISOString() };
}

/** COMPANY → PAID; COMMUNITY and ASSOCIATION → FREE (also a DB CHECK in the first migration). */
export function expectedBillingModel(type: OrganizationType): BillingModel {
  return type === 'COMPANY' ? 'PAID' : 'FREE';
}

function assertBillingConsistent(type: OrganizationType, billingModel: BillingModel): void {
  const expected = expectedBillingModel(type);
  if (billingModel !== expected) {
    throw validationError('billingModel', `${type} organizations must use ${expected}`);
  }
}

/** PROPOSED shape (x-pending-approval): SuperAdminDashboard. */
export async function getSuperAdminDashboard() {
  const prisma = getPrisma();
  const [byStatus, byType, adminCount] = await Promise.all([
    prisma.organization.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.organization.groupBy({ by: ['type'], _count: { _all: true } }),
    prisma.user.count({ where: { role: 'ADMIN' } }),
  ]);

  const statusCount = (status: string) =>
    byStatus.find((row) => row.status === status)?._count._all ?? 0;
  const typeCount = (type: OrganizationType) =>
    byType.find((row) => row.type === type)?._count._all ?? 0;

  const activeOrganizationCount = statusCount('ACTIVE');
  const suspendedOrganizationCount = statusCount('SUSPENDED');
  return {
    organizationCount: activeOrganizationCount + suspendedOrganizationCount,
    activeOrganizationCount,
    suspendedOrganizationCount,
    adminCount,
    organizationsByType: {
      COMPANY: typeCount('COMPANY'),
      COMMUNITY: typeCount('COMMUNITY'),
      ASSOCIATION: typeCount('ASSOCIATION'),
    },
  };
}

export async function listOrganizations() {
  const organizations = await getPrisma().organization.findMany({
    select: organizationSelect,
    orderBy: { createdAt: 'desc' },
  });
  return organizations.map(toOrganizationDto);
}

export async function createOrganization(actorId: string, input: CreateOrganizationInput) {
  assertBillingConsistent(input.type, input.billingModel);
  return getPrisma().$transaction(async (tx) => {
    const organization = await tx.organization.create({
      data: { name: input.name, type: input.type, billingModel: input.billingModel },
      select: organizationSelect,
    });
    await recordAudit(tx, {
      action: 'ORGANIZATION_CREATED',
      actorId,
      organizationId: organization.id,
    });
    return toOrganizationDto(organization);
  });
}

/**
 * Updates name, type/billing model or status. Suspension also bumps tokenVersion for every user of
 * the organization, so existing sessions stay revoked even after reactivation.
 */
export async function updateOrganization(
  actorId: string,
  organizationId: string,
  input: UpdateOrganizationInput,
) {
  return getPrisma().$transaction(async (tx) => {
    const current = await tx.organization.findUnique({
      where: { id: organizationId },
      select: organizationSelect,
    });
    if (!current) throw notFound();

    assertBillingConsistent(input.type ?? current.type, input.billingModel ?? current.billingModel);

    const updated = await tx.organization.update({
      where: { id: organizationId },
      data: {
        name: input.name,
        type: input.type,
        billingModel: input.billingModel,
        status: input.status,
      },
      select: organizationSelect,
    });

    const statusChanged = input.status !== undefined && input.status !== current.status;
    if (statusChanged && input.status === 'SUSPENDED') {
      await tx.user.updateMany({
        where: { organizationId },
        data: { tokenVersion: { increment: 1 } },
      });
    }
    if (statusChanged) {
      await recordAudit(tx, {
        action: input.status === 'SUSPENDED' ? 'ORGANIZATION_SUSPENDED' : 'ORGANIZATION_ACTIVATED',
        actorId,
        organizationId,
      });
    }
    if (input.name !== undefined || input.type !== undefined || input.billingModel !== undefined) {
      await recordAudit(tx, { action: 'ORGANIZATION_UPDATED', actorId, organizationId });
    }
    return toOrganizationDto(updated);
  });
}

/** Creates an ADMIN for the organization. The password is stored as a bcrypt hash and never echoed. */
export async function createOrganizationAdmin(
  actorId: string,
  organizationId: string,
  input: CreateAdminInput,
) {
  const prisma = getPrisma();
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { id: true },
  });
  if (!organization) throw notFound();

  const passwordHash = await hashPassword(input.password);
  try {
    return await prisma.$transaction(async (tx) => {
      const admin = await tx.user.create({
        data: {
          organizationId,
          fullName: input.fullName,
          username: input.username,
          phoneNumber: input.phoneNumber,
          passwordHash,
          role: 'ADMIN',
        },
        select: {
          id: true,
          fullName: true,
          username: true,
          phoneNumber: true,
          organizationId: true,
        },
      });
      await recordAudit(tx, { action: 'ADMIN_CREATED', actorId, organizationId });
      return {
        id: admin.id,
        fullName: admin.fullName,
        username: admin.username,
        phoneNumber: admin.phoneNumber ?? input.phoneNumber,
        role: 'ADMIN' as const,
        organizationId,
      };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw validationError('username', 'Username is already taken');
    throw error;
  }
}
