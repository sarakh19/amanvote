/**
 * Synthetic demo seed — owner: database developer (feature/database).
 *
 * Creates one SUPER_ADMIN and, per fictional organization, one ADMIN, one election (ACTIVE,
 * UPCOMING, CLOSED), four candidates and six voters. All data is fictional; phone numbers use the
 * unassigned country code +999. No SMS is sent.
 *
 * Safety: refuses production, needs explicit opt-in, never deletes or resets anything. Rows have
 * fixed ids and existing rows are left untouched, so re-running adds nothing (and does not change
 * passwords or move election dates).
 *
 * Run (development database only):
 *   AMANVOTE_ALLOW_SEED=1 AMANVOTE_SEED_PASSWORD='<12+ chars>' npm --prefix backend run db:seed
 */
import { PrismaClient, type BillingModel, type OrganizationType } from '@prisma/client';
import bcrypt from 'bcrypt';

const BCRYPT_ROUNDS = 12;
const CANDIDATES_PER_ELECTION = 4;
const VOTERS_PER_ORGANIZATION = 6;
const DAY = 24 * 60 * 60 * 1000;

interface SeedOrganization {
  key: string;
  name: string;
  type: OrganizationType;
  billingModel: BillingModel;
  electionTitle: string;
  /** Election window in days relative to the first seed run. */
  window: [number, number];
  /** Candidate index chosen by each already-recorded (synthetic) ballot. */
  ballots: number[];
}

// Fictional organizations — any resemblance to real entities is unintended.
const ORGANIZATIONS: readonly SeedOrganization[] = [
  {
    key: 'company',
    name: 'شركة الأفق التجريبية',
    type: 'COMPANY',
    billingModel: 'PAID',
    electionTitle: 'انتخابات ممثلي الموظفين (نشطة)',
    window: [-1, 14],
    ballots: [0, 1],
  },
  {
    key: 'community',
    name: 'مجتمع الواحة التجريبي',
    type: 'COMMUNITY',
    billingModel: 'FREE',
    electionTitle: 'انتخابات لجنة الحي (قادمة)',
    window: [7, 14],
    ballots: [],
  },
  {
    key: 'association',
    name: 'جمعية النخبة التجريبية',
    type: 'ASSOCIATION',
    billingModel: 'FREE',
    electionTitle: 'انتخابات مجلس الإدارة (منتهية)',
    window: [-14, -7],
    // Tie between the first two candidates; the fourth has no votes.
    ballots: [0, 0, 1, 1, 2],
  },
];

const CANDIDATE_NAMES = [
  'مرشح تجريبي أول',
  'مرشح تجريبي ثانٍ',
  'مرشح تجريبي ثالث',
  'Demo Candidate Four',
];

/** Deterministic, valid v4-shaped UUID so that re-runs find the same rows. */
function seedId(org: number, kind: number, index: number): string {
  return `00000000-0000-4000-8000-${String(org).padStart(4, '0')}${String(kind).padStart(4, '0')}${String(index).padStart(4, '0')}`;
}

function readSeedPassword(): string {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Seeding is not allowed when NODE_ENV=production.');
  }
  if (process.env.AMANVOTE_ALLOW_SEED !== '1') {
    throw new Error(
      'Set AMANVOTE_ALLOW_SEED=1 to confirm you are targeting a development database branch.',
    );
  }
  const password = process.env.AMANVOTE_SEED_PASSWORD ?? '';
  // bcrypt ignores everything after 72 bytes.
  if (password.length < 12 || Buffer.byteLength(password) > 72) {
    throw new Error('Set AMANVOTE_SEED_PASSWORD (12–72 characters) for the demo accounts.');
  }
  return password;
}

async function main(): Promise<void> {
  const password = readSeedPassword();
  const prisma = new PrismaClient();
  const hash = () => bcrypt.hash(password, BCRYPT_ROUNDS);

  try {
    await prisma.user.upsert({
      where: { id: seedId(0, 1, 1) },
      update: {},
      create: {
        id: seedId(0, 1, 1),
        fullName: 'مشرف المنصة التجريبي',
        username: 'demo.superadmin',
        passwordHash: await hash(),
        role: 'SUPER_ADMIN',
      },
    });

    for (const [index, seed] of ORGANIZATIONS.entries()) {
      const org = index + 1;
      const organizationId = seedId(org, 0, 1);
      const electionId = seedId(org, 2, 1);

      const users = [
        {
          id: seedId(org, 1, 0),
          organizationId,
          fullName: `مسؤول تجريبي ${org}`,
          username: `demo.${seed.key}.admin`,
          nationalId: null,
          phoneNumber: `+999000${org}0000`,
          role: 'ADMIN' as const,
        },
        ...Array.from({ length: VOTERS_PER_ORGANIZATION }, (_, i) => ({
          id: seedId(org, 1, i + 1),
          organizationId,
          fullName: i % 2 === 0 ? `ناخب تجريبي ${i + 1}` : `Demo Voter ${i + 1}`,
          username: `demo.${seed.key}.voter${i + 1}`,
          nationalId: `000${org}00000${i + 1}`,
          phoneNumber: `+999000${org}000${i + 1}`,
          role: 'VOTER' as const,
        })),
      ];
      const withHashes = await Promise.all(
        users.map(async (user) => ({ ...user, passwordHash: await hash() })),
      );

      // One transaction per organization: it is seeded completely or not at all.
      await prisma.$transaction(
        async (tx) => {
          await tx.organization.upsert({
            where: { id: organizationId },
            update: {},
            create: {
              id: organizationId,
              name: seed.name,
              type: seed.type,
              billingModel: seed.billingModel,
            },
          });
          for (const user of withHashes) {
            await tx.user.upsert({ where: { id: user.id }, update: {}, create: user });
          }
          const [startOffset, endOffset] = seed.window;
          await tx.election.upsert({
            where: { id: electionId },
            update: {},
            create: {
              id: electionId,
              organizationId,
              title: seed.electionTitle,
              startAt: new Date(Date.now() + startOffset * DAY),
              endAt: new Date(Date.now() + endOffset * DAY),
            },
          });
          const candidateIds: string[] = [];
          for (let i = 0; i < CANDIDATES_PER_ELECTION; i += 1) {
            const id = seedId(org, 3, i + 1);
            candidateIds.push(id);
            await tx.candidate.upsert({
              where: { id },
              update: {},
              create: {
                id,
                organizationId,
                electionId,
                fullName: CANDIDATE_NAMES[i]!,
                description: 'مرشح وهمي لأغراض العرض التجريبي فقط.',
              },
            });
          }

          // Participation and ballots are written only when the voter list is first created, so a
          // re-run never adds ballots or resets hasVoted.
          const existing = await tx.voterParticipation.count({ where: { electionId } });
          if (existing > 0) return;
          await tx.voterParticipation.createMany({
            data: Array.from({ length: VOTERS_PER_ORGANIZATION }, (_, i) => ({
              id: seedId(org, 4, i + 1),
              organizationId,
              electionId,
              userId: seedId(org, 1, i + 1),
              hasVoted: i < seed.ballots.length,
            })),
          });
          // Random ids; grouped by candidate so insert order does not mirror voter order.
          await tx.ballot.createMany({
            data: [...seed.ballots]
              .sort((a, b) => b - a)
              .map((choice) => ({
                organizationId,
                electionId,
                candidateId: candidateIds[choice]!,
              })),
          });
        },
        { timeout: 30_000 },
      );
    }

    console.info('Seed complete. Accounts (password = AMANVOTE_SEED_PASSWORD):');
    console.info('  demo.superadmin');
    for (const { key } of ORGANIZATIONS) {
      console.info(`  demo.${key}.admin, demo.${key}.voter1 … voter${VOTERS_PER_ORGANIZATION}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
