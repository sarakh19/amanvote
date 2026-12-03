import { PrismaClient } from '@prisma/client';

let client: PrismaClient | undefined;

/**
 * Lazily creates the shared Prisma client. Nothing connects to the database until a query runs,
 * so the foundation server (health endpoint only) starts without a database.
 */
export function getPrisma(): PrismaClient {
  client ??= new PrismaClient({ log: ['warn', 'error'] });
  return client;
}

export async function disconnectPrisma(): Promise<void> {
  if (client) {
    await client.$disconnect();
    client = undefined;
  }
}
