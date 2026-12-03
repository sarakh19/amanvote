import type { Role } from '@prisma/client';

declare global {
  namespace Express {
    interface Request {
      /** Populated by the authentication middleware (backend owner). Tenant is always derived from here. */
      auth?: {
        userId: string;
        role: Role;
        organizationId: string | null;
        tokenVersion: number;
      };
    }
  }
}

export {};
