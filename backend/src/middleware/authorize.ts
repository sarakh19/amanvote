import type { Role } from '@prisma/client';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { forbidden, unauthorized } from '../utils/errors.js';
import { authenticate } from './authenticate.js';

/** Must run after authenticate. */
export function requireRole(...roles: Role[]): RequestHandler {
  const allowed = new Set<Role>(roles);
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) throw unauthorized();
    if (!allowed.has(req.auth.role)) throw forbidden();
    next();
  };
}

/** authenticate + role check, for spreading into route definitions. */
export const onlyRoles = (...roles: Role[]): RequestHandler[] => [
  authenticate,
  requireRole(...roles),
];

export function getAuth(req: Request): NonNullable<Request['auth']> {
  if (!req.auth) throw unauthorized();
  return req.auth;
}

/** Organization of the authenticated ADMIN/VOTER. Never read from the request body or query. */
export function getTenantId(req: Request): string {
  const { organizationId } = getAuth(req);
  if (!organizationId) throw forbidden();
  return organizationId;
}
