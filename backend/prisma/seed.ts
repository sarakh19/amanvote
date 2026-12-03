/**
 * Seed SCAFFOLD — owner: database developer (feature/database).
 *
 * Target dataset (synthetic only, see docs/AMANVOTE_MASTER.md "Database contract"):
 *   - one SUPER_ADMIN (organizationId = null)
 *   - three fictional organizations, one per OrganizationType (COMPANY→PAID, COMMUNITY/ASSOCIATION→FREE)
 *   - per organization: one ADMIN, one election, four candidates, synthetic eligible voters
 *   - mock SMS only; never send real SMS; never print or persist plaintext credentials
 *
 * Safety: refuses production, refuses to run without an explicit opt-in, never resets a database.
 * Run (development branch only): AMANVOTE_ALLOW_SEED=1 npm --prefix backend run db:seed
 */
import type { BillingModel, OrganizationType } from '@prisma/client';

export interface SeedOrganization {
  name: string;
  type: OrganizationType;
  billingModel: BillingModel;
}

// Fictional organizations — any resemblance to real entities is unintended.
export const SEED_ORGANIZATIONS: readonly SeedOrganization[] = [
  { name: 'شركة الأفق التجريبية', type: 'COMPANY', billingModel: 'PAID' },
  { name: 'مجتمع الواحة التجريبي', type: 'COMMUNITY', billingModel: 'FREE' },
  { name: 'جمعية النخبة التجريبية', type: 'ASSOCIATION', billingModel: 'FREE' },
];

export const CANDIDATES_PER_ELECTION = 4;

function assertSafeToSeed(): void {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Seeding is not allowed when NODE_ENV=production.');
  }
  if (process.env.AMANVOTE_ALLOW_SEED !== '1') {
    throw new Error(
      'Set AMANVOTE_ALLOW_SEED=1 to confirm you are targeting a development database branch.',
    );
  }
}

async function main(): Promise<void> {
  assertSafeToSeed();
  // TODO(database): implement idempotent upserts with PrismaClient for the dataset described above.
  // Passwords: generate with crypto.randomBytes and store bcrypt hashes only.
  throw new Error('Seed not implemented yet — owned by the database developer (feature/database).');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
