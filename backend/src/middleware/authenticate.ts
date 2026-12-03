import type { NextFunction, Request, Response } from 'express';
import { getPrisma } from '../config/prisma.js';
import { accountStatusSelect, assertAccountUsable } from '../services/account.service.js';
import { verifyAccessToken } from '../services/token.service.js';
import { unauthorized } from '../utils/errors.js';

const BEARER = /^Bearer ([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)$/;

/**
 * Verifies the JWT (signature, algorithm, expiry), then re-reads the account on every request:
 * tokenVersion must match (revocation), role and organization must match the token, the account
 * must be active and its organization ACTIVE. Populates req.auth — the only tenant source.
 */
export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const token = BEARER.exec(req.get('authorization') ?? '')?.[1];
  if (!token) throw unauthorized();

  const claims = verifyAccessToken(token);
  const user = await getPrisma().user.findUnique({
    where: { id: claims.userId },
    select: accountStatusSelect,
  });
  if (
    !user ||
    user.tokenVersion !== claims.tokenVersion ||
    user.role !== claims.role ||
    user.organizationId !== claims.organizationId
  ) {
    throw unauthorized('Session is no longer valid');
  }
  assertAccountUsable(user);

  req.auth = {
    userId: user.id,
    role: user.role,
    organizationId: user.organizationId,
    tokenVersion: user.tokenVersion,
  };
  next();
}
