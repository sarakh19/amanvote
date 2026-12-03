/**
 * Database integration tests. They WRITE data and cannot clean up ballots (immutable), so run them
 * only against a disposable database that already has the migrations applied:
 *   AMANVOTE_DB_TEST=1 DATABASE_URL=... DIRECT_URL=... npx tsx --test prisma/tests/database.test.ts
 * (from backend/). The host must be local unless AMANVOTE_DB_TEST_ALLOW_REMOTE=1 is also set.
 * The runtime-role tests create amanvote_app and give it a new random password on that database.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { Prisma, PrismaClient } from '@prisma/client';
import { castVote, VoteError, type VoteErrorCode } from '../reference/cast-vote.js';
import { electionResults, organizationStats, participationStats } from '../reference/statistics.js';

function assertDisposableTarget(): void {
  assert.equal(process.env.AMANVOTE_DB_TEST, '1', 'Set AMANVOTE_DB_TEST=1 (disposable DB only).');
  const { hostname } = new URL(process.env.DATABASE_URL ?? '');
  if (process.env.AMANVOTE_DB_TEST_ALLOW_REMOTE !== '1') {
    assert.ok(['localhost', '127.0.0.1'].includes(hostname), 'Refusing a non-local database.');
  }
}
assertDisposableTarget();

const prisma = new PrismaClient();
const HOUR = 60 * 60 * 1000;

async function createTenant(voterCount: number) {
  const organization = await prisma.organization.create({
    data: { name: 'Test org', type: 'COMMUNITY', billingModel: 'FREE' },
  });
  const organizationId = organization.id;
  const election = await prisma.election.create({
    data: {
      organizationId,
      title: 'Test election',
      startAt: new Date(Date.now() - HOUR),
      endAt: new Date(Date.now() + HOUR),
    },
  });
  const electionId = election.id;
  const candidates = await Promise.all(
    ['A', 'B', 'C', 'D'].map((fullName) =>
      prisma.candidate.create({
        data: { organizationId, electionId, fullName, description: 'test' },
      }),
    ),
  );
  const voterIds = Array.from({ length: voterCount }, () => randomUUID());
  await prisma.user.createMany({
    data: voterIds.map((id) => ({
      id,
      organizationId,
      fullName: 'Test voter',
      username: `t-${id}`,
      passwordHash: 'not-a-real-hash',
      role: 'VOTER' as const,
    })),
  });
  await prisma.voterParticipation.createMany({
    data: voterIds.map((userId) => ({ organizationId, electionId, userId })),
  });
  return {
    organizationId,
    electionId,
    candidateIds: candidates.map((c) => c.id),
    voterIds,
  };
}

type Tenant = Awaited<ReturnType<typeof createTenant>>;

const voteError = (code: VoteErrorCode) => (error: unknown) =>
  error instanceof VoteError && error.code === code;

/** Matches a Prisma unique/foreign-key code, or a constraint/trigger text from PostgreSQL. */
const dbError = (expected: string) => (error: unknown) =>
  (error instanceof Prisma.PrismaClientKnownRequestError && error.code === expected) ||
  (error instanceof Error && error.message.includes(expected)) ||
  (error instanceof Prisma.PrismaClientKnownRequestError &&
    JSON.stringify(error.meta ?? {}).includes(expected));

const ballots = (electionId: string) => prisma.ballot.count({ where: { electionId } });
const hasVoted = async (electionId: string, userId: string) =>
  (
    await prisma.voterParticipation.findUniqueOrThrow({
      where: { electionId_userId: { electionId, userId } },
    })
  ).hasVoted;

let a: Tenant;
let b: Tenant;

before(async () => {
  a = await createTenant(8);
  b = await createTenant(2);
});
after(() => prisma.$disconnect());

describe('constraints', () => {
  const user = (data: Partial<Prisma.UserUncheckedCreateInput>) =>
    prisma.user.create({
      data: {
        fullName: 'x',
        username: `c-${randomUUID()}`,
        passwordHash: 'x',
        role: 'VOTER',
        organizationId: a.organizationId,
        ...data,
      },
    });

  it('rejects a duplicate username', async () => {
    const username = `dup-${randomUUID()}`;
    await user({ username });
    await assert.rejects(user({ username, organizationId: b.organizationId }), dbError('P2002'));
  });

  it('scopes nationalId uniqueness to the organization and keeps leading zeros', async () => {
    const nationalId = '0000012345';
    const first = await user({ nationalId });
    assert.equal(first.nationalId, nationalId);
    await assert.rejects(user({ nationalId }), dbError('P2002'));
    await user({ nationalId, organizationId: b.organizationId });
  });

  it('enforces role/organization rules', async () => {
    const check = dbError('User_role_organization_check');
    await assert.rejects(user({ role: 'SUPER_ADMIN' }), check);
    await assert.rejects(user({ role: 'ADMIN', organizationId: null }), check);
    await assert.rejects(user({ role: 'VOTER', organizationId: null }), check);
    await user({ role: 'SUPER_ADMIN', organizationId: null });
  });

  it('rejects endAt <= startAt', async () => {
    const at = new Date();
    await assert.rejects(
      prisma.election.create({
        data: { organizationId: a.organizationId, title: 'x', startAt: at, endAt: at },
      }),
      dbError('Election_schedule_check'),
    );
  });

  it('rejects OTP attempts outside 0–2', async () => {
    const otp = (attempts: number) =>
      prisma.otpChallenge.create({
        data: { userId: a.voterIds[0]!, codeHash: 'x', expiresAt: new Date(), attempts },
      });
    await assert.rejects(otp(3), dbError('OtpChallenge_attempts_check'));
    await assert.rejects(otp(-1), dbError('OtpChallenge_attempts_check'));
    await otp(2);
  });

  it('rejects an inconsistent organization type and billing model', async () => {
    await assert.rejects(
      prisma.organization.create({ data: { name: 'x', type: 'COMPANY', billingModel: 'FREE' } }),
      dbError('Organization_type_billing_check'),
    );
  });

  it('rejects duplicate participation', async () => {
    const { organizationId, electionId } = a;
    await assert.rejects(
      prisma.voterParticipation.create({
        data: { organizationId, electionId, userId: a.voterIds[0]! },
      }),
      dbError('P2002'),
    );
  });

  it('rejects non-voters on a participation list, including later role changes', async () => {
    const admin = await user({ role: 'ADMIN' });
    await assert.rejects(
      prisma.voterParticipation.create({
        data: { organizationId: a.organizationId, electionId: a.electionId, userId: admin.id },
      }),
      dbError('Only VOTER accounts'),
    );
    await assert.rejects(
      prisma.user.update({ where: { id: a.voterIds[0]! }, data: { role: 'ADMIN' } }),
      dbError('participation list'),
    );
  });

  it('rejects cross-tenant and cross-election references', async () => {
    const fk = dbError('P2003');
    const { organizationId, electionId } = a;
    await assert.rejects(
      prisma.candidate.create({
        data: { organizationId, electionId: b.electionId, fullName: 'x', description: 'x' },
      }),
      fk,
    );
    await assert.rejects(
      prisma.voterParticipation.create({
        data: { organizationId, electionId, userId: b.voterIds[0]! },
      }),
      fk,
    );
    await assert.rejects(
      prisma.ballot.create({
        data: { organizationId, electionId, candidateId: b.candidateIds[0]! },
      }),
      fk,
    );
    // Same organization, different election.
    const other = await prisma.election.create({
      data: { organizationId, title: 'y', startAt: new Date(0), endAt: new Date(1000) },
    });
    await assert.rejects(
      prisma.ballot.create({
        data: { organizationId, electionId: other.id, candidateId: a.candidateIds[0]! },
      }),
      fk,
    );
  });

  it('stores no voter identifier on ballots', async () => {
    const columns = await prisma.$queryRaw<{ column_name: string }[]>`
      SELECT column_name::text FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = 'Ballot' ORDER BY column_name`;
    assert.deepEqual(
      columns.map((c) => c.column_name),
      ['candidateId', 'electionId', 'id', 'organizationId'],
    );
  });
});

describe('voting transaction', () => {
  const vote = (tenant: Tenant, voter: number, candidate = 0) =>
    castVote(prisma, {
      voterId: tenant.voterIds[voter]!,
      electionId: tenant.electionId,
      candidateId: tenant.candidateIds[candidate]!,
    });

  it('records one vote and rejects a repeat', async () => {
    assert.deepEqual(await vote(a, 0), { hasVoted: true });
    await assert.rejects(vote(a, 0, 1), voteError('ALREADY_VOTED'));
    assert.equal(await ballots(a.electionId), 1);
  });

  it('records exactly one ballot for 20 concurrent attempts by one voter', async () => {
    for (let voter = 1; voter <= 3; voter += 1) {
      const start = await ballots(a.electionId);
      const outcomes = await Promise.allSettled(
        Array.from({ length: 20 }, (_, i) => vote(a, voter, i % 4)),
      );
      assert.equal(outcomes.filter((o) => o.status === 'fulfilled').length, 1);
      for (const outcome of outcomes) {
        if (outcome.status === 'rejected') {
          assert.ok(voteError('ALREADY_VOTED')(outcome.reason), String(outcome.reason));
        }
      }
      assert.equal((await ballots(a.electionId)) - start, 1);
    }
  });

  it('rejects ineligible, cross-tenant, invalid-candidate and out-of-window votes', async () => {
    const start = await ballots(a.electionId);
    const base = { voterId: a.voterIds[4]!, electionId: a.electionId };
    const candidateId = a.candidateIds[0]!;
    const outsider = await prisma.user.create({
      data: {
        organizationId: a.organizationId,
        fullName: 'x',
        username: `o-${randomUUID()}`,
        passwordHash: 'x',
        role: 'VOTER',
      },
    });
    await assert.rejects(
      castVote(prisma, { ...base, voterId: outsider.id, candidateId }),
      voteError('NOT_ELIGIBLE'),
    );
    await assert.rejects(
      castVote(prisma, { ...base, voterId: b.voterIds[0]!, candidateId }),
      voteError('NOT_FOUND'),
    );
    await assert.rejects(
      castVote(prisma, { ...base, candidateId: b.candidateIds[0]! }),
      voteError('INVALID_CANDIDATE'),
    );
    for (const offset of [-2 * HOUR, 2 * HOUR]) {
      await assert.rejects(
        castVote(prisma, { ...base, candidateId, now: new Date(Date.now() + offset) }),
        voteError('ELECTION_NOT_ACTIVE'),
      );
    }
    await prisma.user.update({ where: { id: base.voterId }, data: { isActive: false } });
    await assert.rejects(castVote(prisma, { ...base, candidateId }), voteError('UNAUTHORIZED'));
    await prisma.user.update({ where: { id: base.voterId }, data: { isActive: true } });
    const where = { id: a.organizationId };
    await prisma.organization.update({ where, data: { status: 'SUSPENDED' } });
    await assert.rejects(
      castVote(prisma, { ...base, candidateId }),
      voteError('ORGANIZATION_SUSPENDED'),
    );
    await prisma.organization.update({ where, data: { status: 'ACTIVE' } });
    assert.equal(await ballots(a.electionId), start);
    assert.equal(await hasVoted(a.electionId, base.voterId), false);
  });

  it('rolls back the participation flag when the ballot insert fails', async () => {
    const userId = a.voterIds[5]!;
    const start = await ballots(a.electionId);
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const claimed = await tx.voterParticipation.updateMany({
          where: { electionId: a.electionId, userId, hasVoted: false },
          data: { hasVoted: true },
        });
        assert.equal(claimed.count, 1);
        await tx.ballot.create({
          data: {
            organizationId: a.organizationId,
            electionId: a.electionId,
            candidateId: b.candidateIds[0]!,
          },
        });
      }),
      dbError('P2003'),
    );
    assert.equal(await hasVoted(a.electionId, userId), false);
    assert.equal(await ballots(a.electionId), start);
  });

  it('keeps recorded ballots and referenced candidates', async () => {
    const where = { electionId: a.electionId };
    await assert.rejects(
      prisma.ballot.updateMany({ where, data: { candidateId: a.candidateIds[1]! } }),
      dbError('immutable'),
    );
    await assert.rejects(prisma.ballot.deleteMany({ where }), dbError('immutable'));
    await assert.rejects(prisma.$executeRaw`TRUNCATE "Ballot"`, dbError('immutable'));
    // PostgreSQL 18 reports RESTRICT as 23001, which Prisma 6.9 does not map to P2003, so match
    // the constraint name instead of a Prisma code.
    await assert.rejects(
      prisma.candidate.delete({ where: { id: a.candidateIds[0]! } }),
      dbError('Ballot_candidateId_electionId_organizationId_fkey'),
    );
  });
});

describe('statistics', () => {
  it('computes ties, zero-vote candidates and participation, scoped to the tenant', async () => {
    const t = await createTenant(5);
    for (const [voter, candidate] of [0, 0, 1, 1].entries()) {
      await castVote(prisma, {
        voterId: t.voterIds[voter]!,
        electionId: t.electionId,
        candidateId: t.candidateIds[candidate]!,
      });
    }
    assert.deepEqual(await participationStats(prisma, t.organizationId, t.electionId), {
      eligibleVoters: 5,
      votedCount: 4,
      notVotedCount: 1,
      participationRate: 80,
      candidateCount: 4,
    });
    const results = await electionResults(prisma, t.organizationId, t.electionId);
    assert.equal(results?.totalVotes, 4);
    assert.deepEqual(
      results.candidates.map((c) => [c.fullName, c.voteCount, c.percentage]),
      [
        ['A', 2, 50],
        ['B', 2, 50],
        ['C', 0, 0],
        ['D', 0, 0],
      ],
    );
    assert.equal(await electionResults(prisma, a.organizationId, t.electionId), null);
    assert.equal(await participationStats(prisma, a.organizationId, t.electionId), null);
  });

  it('handles an election with no voters and no ballots', async () => {
    const t = await createTenant(0);
    const stats = await participationStats(prisma, t.organizationId, t.electionId);
    assert.equal(stats?.participationRate, 0);
    const results = await electionResults(prisma, t.organizationId, t.electionId);
    assert.equal(results?.totalVotes, 0);
    assert.ok(results.candidates.every((c) => c.percentage === 0));
  });

  it('returns consistent organization counts', async () => {
    const stats = await organizationStats(prisma);
    const byType = Object.values(stats.organizationsByType).reduce((x, y) => x + y, 0);
    assert.equal(byType, stats.organizationCount);
    assert.equal(
      stats.activeOrganizationCount + stats.suspendedOrganizationCount,
      stats.organizationCount,
    );
  });
});

describe('runtime role', () => {
  let app: PrismaClient;
  let t: Tenant;

  before(async () => {
    execFileSync(
      'npx',
      ['prisma', 'db', 'execute', '--file', 'prisma/sql/runtime-role.sql'].concat([
        '--schema',
        'prisma/schema.prisma',
      ]),
      { stdio: 'pipe' },
    );
    const password = randomBytes(32).toString('base64url');
    await prisma.$executeRawUnsafe(`ALTER ROLE amanvote_app LOGIN PASSWORD '${password}'`);
    const url = new URL(process.env.DATABASE_URL!);
    url.username = 'amanvote_app';
    url.password = password;
    app = new PrismaClient({ datasources: { db: { url: url.toString() } } });
    t = await createTenant(2);
  });
  after(() => app?.$disconnect());

  it('is an unprivileged role with no memberships', async () => {
    const [role] = await app.$queryRaw<Record<string, unknown>[]>`
      SELECT current_user::text AS name, rolsuper, rolcreaterole, rolcreatedb, rolbypassrls,
        rolreplication,
        (SELECT count(*)::int FROM pg_auth_members WHERE member = r.oid) AS memberships
      FROM pg_roles r WHERE rolname = current_user`;
    assert.deepEqual(role, {
      name: 'amanvote_app',
      rolsuper: false,
      rolcreaterole: false,
      rolcreatedb: false,
      rolbypassrls: false,
      rolreplication: false,
      memberships: 0,
    });
  });

  it('can run the voting transaction, aggregates and allowed writes', async () => {
    const { organizationId, electionId } = t;
    await castVote(app, { voterId: t.voterIds[0]!, electionId, candidateId: t.candidateIds[0]! });
    assert.equal((await electionResults(app, organizationId, electionId))?.totalVotes, 1);
    assert.equal((await participationStats(app, organizationId, electionId))?.votedCount, 1);
    // The voter-only trigger locks the user row, which needs UPDATE on "User".
    const voter = await app.user.create({
      data: {
        organizationId,
        fullName: 'x',
        username: `r-${randomUUID()}`,
        passwordHash: 'x',
        role: 'VOTER',
      },
    });
    await app.voterParticipation.create({ data: { organizationId, electionId, userId: voter.id } });
    await app.auditLog.create({ data: { organizationId, action: 'TEST' } });
    await app.candidate.delete({ where: { id: t.candidateIds[3]! } });
  });

  it('cannot alter ballots, protections, audit history or the schema', async () => {
    const forbidden = [
      'UPDATE "Ballot" SET "candidateId" = "candidateId"',
      'DELETE FROM "Ballot"',
      'TRUNCATE "Ballot"',
      'ALTER TABLE "Ballot" DISABLE TRIGGER ALL',
      'DROP TRIGGER "Ballot_immutable_row" ON "Ballot"',
      'CREATE OR REPLACE FUNCTION "amanvote_reject_ballot_change"() RETURNS trigger ' +
        'LANGUAGE plpgsql AS $f$ BEGIN RETURN NEW; END $f$',
      'SET session_replication_role = replica',
      'DROP TABLE "Ballot"',
      'CREATE TABLE "Intruder" (id int)',
      'UPDATE "AuditLog" SET "action" = \'x\'',
      'DELETE FROM "AuditLog"',
      'DELETE FROM "User"',
      'DELETE FROM "VoterParticipation"',
      'SELECT * FROM "_prisma_migrations"',
    ];
    const before = await ballots(t.electionId);
    for (const sql of forbidden) {
      await assert.rejects(
        app.$executeRawUnsafe(sql),
        /permission denied|must be owner/,
        `expected to be refused: ${sql}`,
      );
    }
    assert.equal(await ballots(t.electionId), before);
  });
});

describe('error shapes', () => {
  /** Prisma error class and code, printed so the backend knows what to expect. */
  async function shape(operation: Promise<unknown>): Promise<string> {
    try {
      await operation;
    } catch (error) {
      const { name, code } = error as { name: string; code?: string };
      return `${name} ${code ?? '(no code)'}`;
    }
    return 'no error';
  }

  it('reports how constraint and trigger violations reach Prisma', async (t) => {
    const [server] = await prisma.$queryRaw<{ v: string }[]>`
      SELECT current_setting('server_version') AS v`;
    t.diagnostic(`PostgreSQL ${server!.v}`);
    const { organizationId, electionId } = a;
    const admin = await prisma.user.create({
      data: {
        organizationId,
        fullName: 'x',
        username: `e-${randomUUID()}`,
        passwordHash: 'x',
        role: 'ADMIN',
      },
    });
    const cases: [string, () => Promise<unknown>][] = [
      ['ballot deleteMany (trigger)', () => prisma.ballot.deleteMany({ where: { electionId } })],
      [
        'non-voter participation (trigger)',
        () =>
          prisma.voterParticipation.create({
            data: { organizationId, electionId, userId: admin.id },
          }),
      ],
      [
        'participant role change (trigger)',
        () => prisma.user.update({ where: { id: a.voterIds[0]! }, data: { role: 'ADMIN' } }),
      ],
      [
        'CHECK violation',
        () =>
          prisma.organization.create({
            data: { name: 'x', type: 'COMPANY', billingModel: 'FREE' },
          }),
      ],
      [
        'delete of candidate with ballots',
        () => prisma.candidate.delete({ where: { id: a.candidateIds[0]! } }),
      ],
      ['raw ballot delete (trigger)', () => prisma.$executeRaw`DELETE FROM "Ballot"`],
    ];
    for (const [label, run] of cases) {
      const result = await shape(run());
      assert.notEqual(result, 'no error', label);
      t.diagnostic(`${label}: ${result}`);
    }
  });
});

describe('synthetic load', () => {
  it('700 voters vote with bounded concurrency', async (t) => {
    const [server] = await prisma.$queryRaw<{ v: string }[]>`
      SELECT current_setting('server_version') AS v`;
    const host = new URL(process.env.DATABASE_URL!).hostname;
    t.diagnostic(`PostgreSQL ${server!.v} at ${host.endsWith('.neon.tech') ? 'Neon' : host}`);
    const tenant = await createTenant(700);
    const queue = tenant.voterIds.map((voterId, i) => ({
      voterId,
      electionId: tenant.electionId,
      candidateId: tenant.candidateIds[i % 4]!,
    }));
    const latencies: number[] = [];
    const startedAt = performance.now();
    await Promise.all(
      Array.from({ length: 20 }, async () => {
        for (let next = queue.pop(); next; next = queue.pop()) {
          const from = performance.now();
          await castVote(prisma, next);
          latencies.push(performance.now() - from);
        }
      }),
    );
    const seconds = (performance.now() - startedAt) / 1000;
    latencies.sort((x, y) => x - y);
    const at = (q: number) => latencies[Math.floor(q * (latencies.length - 1))]!.toFixed(1);
    t.diagnostic(
      `700 votes, 20 workers: ${seconds.toFixed(2)} s; ms p50=${at(0.5)} p95=${at(0.95)} max=${at(1)}`,
    );
    let from = performance.now();
    const results = await electionResults(prisma, tenant.organizationId, tenant.electionId);
    t.diagnostic(`results query: ${(performance.now() - from).toFixed(1)} ms`);
    from = performance.now();
    const stats = await participationStats(prisma, tenant.organizationId, tenant.electionId);
    t.diagnostic(`participation query: ${(performance.now() - from).toFixed(1)} ms`);
    assert.equal(results?.totalVotes, 700);
    assert.equal(stats?.votedCount, 700);
  });
});
