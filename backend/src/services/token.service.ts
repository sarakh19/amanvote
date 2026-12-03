import type { Role } from '@prisma/client';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import { getEnv } from '../config/env.js';
import { JWT_ALGORITHM, JWT_AUDIENCE, JWT_ISSUER, JWT_TTL_SECONDS } from '../config/security.js';
import { unauthorized } from '../utils/errors.js';

export interface AccessTokenClaims {
  userId: string;
  role: Role;
  organizationId: string | null;
  tokenVersion: number;
}

const ROLES: readonly string[] = ['SUPER_ADMIN', 'ADMIN', 'VOTER'];

export function signAccessToken(claims: AccessTokenClaims): string {
  return jwt.sign(
    { role: claims.role, org: claims.organizationId, tv: claims.tokenVersion },
    getEnv().JWT_SECRET,
    {
      algorithm: JWT_ALGORITHM,
      expiresIn: JWT_TTL_SECONDS,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      subject: claims.userId,
    },
  );
}

/** Verifies signature, algorithm, expiry, issuer and audience, then the claim shapes. */
export function verifyAccessToken(token: string): AccessTokenClaims {
  let payload: string | JwtPayload;
  try {
    payload = jwt.verify(token, getEnv().JWT_SECRET, {
      algorithms: [JWT_ALGORITHM],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
  } catch {
    throw unauthorized('Invalid or expired token');
  }
  if (typeof payload === 'string') throw unauthorized('Invalid or expired token');

  const { sub, role, org, tv } = payload as Record<string, unknown>;
  const valid =
    typeof sub === 'string' &&
    typeof role === 'string' &&
    ROLES.includes(role) &&
    (org === null || typeof org === 'string') &&
    typeof tv === 'number' &&
    Number.isInteger(tv);
  if (!valid) throw unauthorized('Invalid or expired token');

  return {
    userId: sub as string,
    role: role as Role,
    organizationId: org as string | null,
    tokenVersion: tv as number,
  };
}
