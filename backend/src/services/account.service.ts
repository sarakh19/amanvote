import type { OrganizationStatus, Prisma, Role } from '@prisma/client';
import { forbidden, organizationSuspended } from '../utils/errors.js';

/** Fields needed to decide whether an account may authenticate. */
export const accountStatusSelect = {
  id: true,
  fullName: true,
  role: true,
  organizationId: true,
  isActive: true,
  tokenVersion: true,
  organization: { select: { status: true } },
} satisfies Prisma.UserSelect;

export interface AccountStatus {
  isActive: boolean;
  role: Role;
  organizationId: string | null;
  organization: { status: OrganizationStatus } | null;
}

/**
 * Current account and organization status, checked on login, OTP and every authenticated request.
 * Also enforces the role/organization invariant (SUPER_ADMIN has none, others must have one).
 */
export function assertAccountUsable(account: AccountStatus): void {
  if (!account.isActive) throw forbidden('Account is disabled');
  if (account.role === 'SUPER_ADMIN') {
    if (account.organizationId !== null) throw forbidden();
    return;
  }
  if (!account.organizationId || !account.organization) throw forbidden();
  if (account.organization.status !== 'ACTIVE') throw organizationSuspended();
}

export interface AuthUserDto {
  id: string;
  fullName: string;
  role: Role;
  organizationId: string | null;
}

export function toAuthUser(user: AuthUserDto): AuthUserDto {
  return {
    id: user.id,
    fullName: user.fullName,
    role: user.role,
    organizationId: user.organizationId,
  };
}
