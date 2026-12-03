/**
 * Backend ↔ real PostgreSQL integration tests. The API runs as the restricted runtime role
 * (DATABASE_URL = amanvote_app); fixtures are written with the owner role.
 * Opt-in and local-only — never point this at a shared database:
 *   AMANVOTE_PG_TEST=1 DATABASE_URL=<local app-role url> AMANVOTE_PG_TEST_OWNER_URL=<local owner url> \
 *   npx vitest run tests/integration
 * The database must already have the migrations and prisma/sql/runtime-role.sql applied.
 */
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASSWORD, readWorkbook, workbook } from '../support/fixtures.js';

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);
function isLocal(url: string | undefined): boolean {
  try {
    return Boolean(url) && LOCAL_HOSTS.has(new URL(url as string).hostname);
  } catch {
    return false;
  }
}
const enabled =
  process.env.AMANVOTE_PG_TEST === '1' &&
  isLocal(process.env.DATABASE_URL) &&
  isLocal(process.env.AMANVOTE_PG_TEST_OWNER_URL);

const HOUR = 3600_000;

describe.runIf(enabled)('backend on real PostgreSQL (runtime role)', () => {
  let owner: PrismaClient;
  let app: Express;
  let tokenFor: (user: { id: string; role: string; organizationId: string | null }) => string;
  let outbox: () => readonly { to: string; body: string }[];
  const run = randomUUID().slice(0, 8);
  const ids = {
    org: '',
    otherOrg: '',
    admin: '',
    otherAdmin: '',
    active: '',
    upcoming: '',
    candidates: [] as string[],
    voters: [] as string[],
  };
  const user = (id: string, role = 'VOTER', organizationId: string | null = ids.org) =>
    tokenFor({ id, role, organizationId });
  const vote = (voterId: string, candidateId: string, electionId = ids.active) =>
    request(app)
      .post(`/api/elections/${electionId}/vote`)
      .set('Authorization', `Bearer ${user(voterId)}`)
      .send({ candidateId });

  beforeAll(async () => {
    owner = new PrismaClient({
      datasources: { db: { url: process.env.AMANVOTE_PG_TEST_OWNER_URL as string } },
    });
    const { createApp } = await import('../../src/app.js');
    const { signAccessToken } = await import('../../src/services/token.service.js');
    const { hashPassword } = await import('../../src/services/password.service.js');
    const { getSmsProvider, MockSmsProvider } = await import('../../src/services/sms/index.js');
    app = createApp({ FRONTEND_URL: 'http://localhost:5173', NODE_ENV: 'test' });
    tokenFor = (u) =>
      signAccessToken({
        userId: u.id,
        role: u.role as 'ADMIN' | 'VOTER' | 'SUPER_ADMIN',
        organizationId: u.organizationId,
        tokenVersion: 0,
      });
    outbox = () => {
      const provider = getSmsProvider();
      if (!(provider instanceof MockSmsProvider)) throw new Error('mock SMS expected');
      return provider.outbox();
    };

    const passwordHash = await hashPassword(PASSWORD);
    const org = await owner.organization.create({
      data: { name: `IT ${run}`, type: 'COMMUNITY', billingModel: 'FREE' },
    });
    const otherOrg = await owner.organization.create({
      data: { name: `IT other ${run}`, type: 'COMPANY', billingModel: 'PAID' },
    });
    ids.org = org.id;
    ids.otherOrg = otherOrg.id;
    ids.admin = (
      await owner.user.create({
        data: {
          organizationId: org.id,
          fullName: 'Admin',
          username: `it.admin.${run}`,
          passwordHash,
          role: 'ADMIN',
          phoneNumber: '+966500000001',
        },
      })
    ).id;
    ids.otherAdmin = (
      await owner.user.create({
        data: {
          organizationId: otherOrg.id,
          fullName: 'Other Admin',
          username: `it.other.${run}`,
          passwordHash,
          role: 'ADMIN',
        },
      })
    ).id;
    const now = Date.now();
    ids.active = (
      await owner.election.create({
        data: {
          organizationId: org.id,
          title: 'Active',
          startAt: new Date(now - HOUR),
          endAt: new Date(now + HOUR),
        },
      })
    ).id;
    ids.upcoming = (
      await owner.election.create({
        data: {
          organizationId: org.id,
          title: 'Upcoming',
          startAt: new Date(now + 2 * HOUR),
          endAt: new Date(now + 3 * HOUR),
        },
      })
    ).id;
    for (const name of ['Alpha', 'Beta', 'Gamma']) {
      const c = await owner.candidate.create({
        data: { organizationId: org.id, electionId: ids.active, fullName: name, description: name },
      });
      ids.candidates.push(c.id);
    }
    const voters = Array.from({ length: 60 }, (_, i) => ({
      id: randomUUID(),
      organizationId: org.id,
      fullName: `Voter ${i}`,
      username: `it.v${i}.${run}`,
      nationalId: `00${run}${i}`,
      phoneNumber: `+9665${String(10000000 + i)}`,
      passwordHash,
      role: 'VOTER' as const,
    }));
    await owner.user.createMany({ data: voters });
    ids.voters = voters.map((v) => v.id);
    await owner.voterParticipation.createMany({
      data: ids.voters.map((userId) => ({
        organizationId: org.id,
        electionId: ids.active,
        userId,
      })),
    });
  }, 60_000);

  afterAll(async () => {
    await owner?.$executeRawUnsafe('DROP TRIGGER IF EXISTS "it_fail_ballot" ON "Ballot"');
    await owner?.$executeRawUnsafe('DROP FUNCTION IF EXISTS "it_fail_ballot"()');
    await owner?.$disconnect();
    const { disconnectPrisma } = await import('../../src/config/prisma.js');
    await disconnectPrisma();
  });

  it('the API connects as the restricted runtime role', async () => {
    const { getPrisma } = await import('../../src/config/prisma.js');
    const [row] = await getPrisma().$queryRaw<{ u: string; su: boolean }[]>`
      SELECT current_user::text AS u, (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) AS su`;
    expect(row).toEqual({ u: 'amanvote_app', su: false });
  });

  it('runtime role cannot alter ballots, audit history, users, migrations or the schema', async () => {
    const { getPrisma } = await import('../../src/config/prisma.js');
    const db = getPrisma();
    for (const sql of [
      'UPDATE "Ballot" SET "candidateId" = "candidateId"',
      'DELETE FROM "Ballot"',
      'TRUNCATE "Ballot"',
      'UPDATE "AuditLog" SET "action" = \'x\'',
      'DELETE FROM "AuditLog"',
      'DELETE FROM "User"',
      'DELETE FROM "VoterParticipation"',
      'SELECT * FROM "_prisma_migrations"',
      'CREATE TABLE "Intruder" (id int)',
      'ALTER TABLE "Ballot" DISABLE TRIGGER ALL',
      'DROP TRIGGER "Ballot_immutable_row" ON "Ballot"',
      'SET session_replication_role = replica',
    ]) {
      await expect(db.$executeRawUnsafe(sql), sql).rejects.toThrow(
        /permission denied|must be owner/,
      );
    }
  });

  it('admin login, voter login + OTP work through the real database (Serializable OTP issue)', async () => {
    const admin = await request(app)
      .post('/api/auth/login')
      .send({ username: `IT.ADMIN.${run}`, password: PASSWORD });
    expect(admin.status).toBe(200);
    expect(admin.body.data.requiresOtp).toBe(false);

    const login = await request(app)
      .post('/api/auth/login')
      .send({ username: `it.v59.${run}`, password: PASSWORD });
    expect(login.status).toBe(200);
    const code = /\d{6}/.exec(outbox().at(-1)!.body)![0];
    const wrong = code === '000000' ? '111111' : '000000';
    const bad = await request(app)
      .post('/api/auth/verify-otp')
      .send({ challengeId: login.body.data.challengeId, code: wrong });
    expect(bad.body.error).toMatchObject({
      code: 'OTP_INVALID',
      details: { attemptsRemaining: 1 },
    });
    const ok = await request(app)
      .post('/api/auth/verify-otp')
      .send({ challengeId: login.body.data.challengeId, code });
    expect(ok.status).toBe(200);
    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${ok.body.data.token}`);
    expect(me.body.data.user.id).toBe(ids.voters[59]);
    const stored = await owner.otpChallenge.findMany({ where: { userId: ids.voters[59] } });
    expect(JSON.stringify(stored)).not.toContain(code);
    expect(stored[0]!.consumedAt).not.toBeNull();
  });

  it('concurrent duplicate votes by one voter record exactly one ballot', async () => {
    const before = await owner.ballot.count({ where: { electionId: ids.active } });
    const results = await Promise.all(
      Array.from({ length: 25 }, () => vote(ids.voters[0]!, ids.candidates[0]!)),
    );
    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 200)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(24);
    for (const r of results.filter((x) => x.status === 409)) {
      expect(r.body.error.code).toBe('ALREADY_VOTED');
    }
    expect(await owner.ballot.count({ where: { electionId: ids.active } })).toBe(before + 1);
  }, 60_000);

  it('many voters voting concurrently: one ballot each, counts consistent', async () => {
    const voters = ids.voters.slice(1, 41);
    const results = await Promise.all(voters.map((id, i) => vote(id, ids.candidates[i % 3]!)));
    expect(results.map((r) => r.status).every((s) => s === 200)).toBe(true);
    const ballots = await owner.ballot.count({ where: { electionId: ids.active } });
    const voted = await owner.voterParticipation.count({
      where: { electionId: ids.active, hasVoted: true },
    });
    expect(ballots).toBe(41);
    expect(voted).toBe(41);
  }, 60_000);

  it('a failed ballot insert rolls back hasVoted and leaks no database error', async () => {
    await owner.$executeRawUnsafe(`
      CREATE OR REPLACE FUNCTION "it_fail_ballot"() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'it-secret-failure-detail'; END $$`);
    await owner.$executeRawUnsafe(
      `CREATE TRIGGER "it_fail_ballot" BEFORE INSERT ON "Ballot" FOR EACH ROW
       WHEN (NEW."candidateId" = '${ids.candidates[2]}'::uuid) EXECUTE FUNCTION "it_fail_ballot"()`,
    );
    try {
      const before = await owner.ballot.count({ where: { electionId: ids.active } });
      const res = await vote(ids.voters[45]!, ids.candidates[2]!);
      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL_ERROR');
      expect(JSON.stringify(res.body)).not.toMatch(/it-secret|Ballot|prisma/i);
      const p = await owner.voterParticipation.findFirst({
        where: { electionId: ids.active, userId: ids.voters[45] },
      });
      expect(p!.hasVoted).toBe(false);
      expect(await owner.ballot.count({ where: { electionId: ids.active } })).toBe(before);
    } finally {
      await owner.$executeRawUnsafe('DROP TRIGGER IF EXISTS "it_fail_ballot" ON "Ballot"');
    }
    // The voter can still vote afterwards.
    expect((await vote(ids.voters[45]!, ids.candidates[1]!)).status).toBe(200);
  });

  it('rejects ineligible, other-tenant and invalid-candidate votes without side effects', async () => {
    const outsider = randomUUID();
    await owner.user.create({
      data: {
        id: outsider,
        organizationId: ids.org,
        fullName: 'Outsider',
        username: `it.out.${run}`,
        passwordHash: 'x',
        role: 'VOTER',
      },
    });
    const before = await owner.ballot.count();
    expect((await vote(outsider, ids.candidates[0]!)).body.error.code).toBe('NOT_ELIGIBLE');
    expect((await vote(ids.voters[50]!, randomUUID())).body.error.code).toBe('INVALID_CANDIDATE');
    const notActive = await vote(ids.voters[50]!, ids.candidates[0]!, ids.upcoming);
    expect(notActive.status).toBe(409);
    expect(notActive.body.error.code).toBe('ELECTION_NOT_ACTIVE');
    const foreign = await request(app)
      .get(`/api/admin/elections/${ids.active}/voters`)
      .set('Authorization', `Bearer ${user(ids.otherAdmin, 'ADMIN', ids.otherOrg)}`);
    expect(foreign.status).toBe(404);
    expect(await owner.ballot.count()).toBe(before);
  });

  it('results are hidden until close, then aggregate correctly (RepeatableRead as runtime role)', async () => {
    const adminToken = `Bearer ${user(ids.admin, 'ADMIN')}`;
    const early = await request(app)
      .get(`/api/admin/elections/${ids.active}/results`)
      .set('Authorization', adminToken);
    expect(early.status).toBe(403);
    const dash = await request(app).get('/api/admin/dashboard').set('Authorization', adminToken);
    expect(dash.body.data.stats).toMatchObject({ eligibleVoters: 60, votedCount: 42 });

    await owner.election.update({
      where: { id: ids.active },
      data: { startAt: new Date(Date.now() - 3 * HOUR), endAt: new Date(Date.now() - 1000) },
    });
    const res = await request(app)
      .get(`/api/admin/elections/${ids.active}/results`)
      .set('Authorization', adminToken);
    expect(res.status).toBe(200);
    expect(res.body.data.totalVotes).toBe(42);
    const grouped = await owner.ballot.groupBy({
      by: ['candidateId'],
      where: { electionId: ids.active },
      _count: { _all: true },
    });
    for (const c of res.body.data.candidates) {
      const expected = grouped.find((g) => g.candidateId === c.id)?._count._all ?? 0;
      expect(c.voteCount).toBe(expected);
    }
    const sum = res.body.data.candidates.reduce(
      (s: number, c: { percentage: number }) => s + c.percentage,
      0,
    );
    expect(Math.abs(sum - 100)).toBeLessThan(0.05);
    const voterRes = await request(app)
      .get(`/api/elections/${ids.active}/results`)
      .set('Authorization', `Bearer ${user(ids.voters[0]!)}`);
    expect(voterRes.body.data).toEqual(res.body.data);
  });

  it('Excel import (2,000 rows), credentials, export and candidate delete run under the runtime role', async () => {
    const adminToken = `Bearer ${user(ids.admin, 'ADMIN')}`;
    const rows: unknown[][] = [['national_id', 'full_name', 'phone_number']];
    for (let i = 0; i < 2000; i++) {
      rows.push([`0${run}x${i}`, `Imported ${i}`, `+9665${String(20000000 + i)}`]);
    }
    rows.push([`00${run}5`, 'Existing voter', '+966500000099']); // voter 5 already exists
    rows.push(['bad id!', 'Bad', 'x']);
    const res = await request(app)
      .post(`/api/admin/elections/${ids.upcoming}/voters/import`)
      .set('Authorization', adminToken)
      .attach('file', await workbook(rows), 'voters.xlsx');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ importedCount: 2001, skippedCount: 1 });
    expect(await owner.voterParticipation.count({ where: { electionId: ids.upcoming } })).toBe(
      2001,
    );
    const leadingZero = await owner.user.findFirst({ where: { nationalId: `0${run}x0` } });
    expect(leadingZero?.organizationId).toBe(ids.org);

    const again = await request(app)
      .post(`/api/admin/elections/${ids.upcoming}/voters/import`)
      .set('Authorization', adminToken)
      .attach('file', await workbook(rows.slice(0, 3)), 'voters.xlsx');
    expect(again.body.data).toMatchObject({ importedCount: 0, skippedCount: 2 });

    const send = await request(app)
      .post(`/api/admin/elections/${ids.upcoming}/voters/send-credentials`)
      .set('Authorization', adminToken)
      .send({ voterIds: [leadingZero!.id] });
    expect(send.body.data).toMatchObject({ sentCount: 1, failedCount: 0 });
    const delivery = await owner.smsDelivery.findFirst({
      where: { userId: leadingZero!.id, purpose: 'CREDENTIALS' },
    });
    expect(delivery?.status).toBe('SENT');

    const exported = await request(app)
      .get(`/api/admin/elections/${ids.upcoming}/export/all`)
      .set('Authorization', adminToken)
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(exported.status).toBe(200);
    expect(await readWorkbook(exported.body as Buffer)).toHaveLength(2002);

    const created = await request(app)
      .post(`/api/admin/elections/${ids.upcoming}/candidates`)
      .set('Authorization', adminToken)
      .send({ fullName: 'Temp', description: 'Temp' });
    const del = await request(app)
      .delete(`/api/admin/candidates/${created.body.data.candidate.id}`)
      .set('Authorization', adminToken);
    expect(del.status).toBe(200);
    const audits = await owner.auditLog.count({ where: { organizationId: ids.org } });
    expect(audits).toBeGreaterThan(0);
  }, 120_000);

  it('unique violations from PostgreSQL map to 400, not 500', async () => {
    const superAdmin = await owner.user.create({
      data: {
        fullName: 'Root',
        username: `it.root.${run}`,
        passwordHash: 'x',
        role: 'SUPER_ADMIN',
      },
    });
    const token = `Bearer ${tokenFor({ id: superAdmin.id, role: 'SUPER_ADMIN', organizationId: null })}`;
    const res = await request(app)
      .post(`/api/super-admin/organizations/${ids.org}/admins`)
      .set('Authorization', token)
      .send({
        fullName: 'Dup',
        username: `it.admin.${run}`,
        phoneNumber: '+966511111111',
        password: 'a-long-password-123',
      });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
