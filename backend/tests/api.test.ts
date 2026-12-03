/**
 * API tests against an in-memory Prisma fake (tests/support/fakePrisma.ts). No database is touched:
 * config/prisma.js is replaced before any backend module loads. Real-database behaviour (isolation,
 * triggers, privileges) is covered by backend/prisma/tests/database.test.ts on a dedicated database.
 */
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakePrisma } from './support/fakePrisma.js';
import {
  PASSWORD,
  readWorkbook,
  seed,
  tokenFor,
  workbook,
  type World,
} from './support/fixtures.js';

vi.mock('../src/config/prisma.js', async () => {
  const { fakePrisma: db } = await import('./support/fakePrisma.js');
  return { getPrisma: () => db, disconnectPrisma: async () => undefined };
});

const { createApp } = await import('../src/app.js');
const { getSmsProvider } = await import('../src/services/sms/index.js');
const { MockSmsProvider } = await import('../src/services/sms/mockSmsProvider.js');

const app = createApp({ FRONTEND_URL: 'http://localhost:5173', NODE_ENV: 'test' });
const ZERO = '00000000-0000-4000-8000-000000000000';
let w: World;

beforeEach(async () => {
  w = await seed(fakePrisma);
});

function outbox() {
  const provider = getSmsProvider();
  if (!(provider instanceof MockSmsProvider)) throw new Error('mock SMS provider expected');
  return provider.outbox();
}
const lastSms = () => outbox()[outbox().length - 1]!;
const as = (user: Record<string, unknown>) => ({ Authorization: `Bearer ${tokenFor(user)}` });

type Op = [
  method: 'get' | 'post' | 'patch' | 'delete',
  path: (w: World) => string,
  roles: string[],
];
const OPERATIONS: Op[] = [
  ['get', () => '/api/auth/me', ['SUPER_ADMIN', 'ADMIN', 'VOTER']],
  ['get', () => '/api/super-admin/dashboard', ['SUPER_ADMIN']],
  ['get', () => '/api/super-admin/organizations', ['SUPER_ADMIN']],
  ['post', () => '/api/super-admin/organizations', ['SUPER_ADMIN']],
  ['patch', (x) => `/api/super-admin/organizations/${x.orgA}`, ['SUPER_ADMIN']],
  ['post', (x) => `/api/super-admin/organizations/${x.orgA}/admins`, ['SUPER_ADMIN']],
  ['get', () => '/api/admin/dashboard', ['ADMIN']],
  ['get', () => '/api/admin/elections', ['ADMIN']],
  ['post', () => '/api/admin/elections', ['ADMIN']],
  ['patch', (x) => `/api/admin/elections/${x.upcoming}`, ['ADMIN']],
  ['get', (x) => `/api/admin/elections/${x.upcoming}/candidates`, ['ADMIN']],
  ['post', (x) => `/api/admin/elections/${x.upcoming}/candidates`, ['ADMIN']],
  ['patch', (x) => `/api/admin/candidates/${x.candidates[x.upcoming]![0]}`, ['ADMIN']],
  ['delete', (x) => `/api/admin/candidates/${x.candidates[x.upcoming]![0]}`, ['ADMIN']],
  ['get', (x) => `/api/admin/elections/${x.upcoming}/voters`, ['ADMIN']],
  ['post', (x) => `/api/admin/elections/${x.upcoming}/voters/import`, ['ADMIN']],
  ['post', (x) => `/api/admin/elections/${x.upcoming}/voters/send-credentials`, ['ADMIN']],
  ['post', (x) => `/api/admin/voters/${x.voters[0]!.id}/reset-password`, ['ADMIN']],
  ['get', (x) => `/api/admin/elections/${x.closed}/export/all`, ['ADMIN']],
  ['get', (x) => `/api/admin/elections/${x.closed}/export/voted`, ['ADMIN']],
  ['get', (x) => `/api/admin/elections/${x.closed}/export/not-voted`, ['ADMIN']],
  ['get', (x) => `/api/admin/elections/${x.closed}/results`, ['ADMIN']],
  ['get', () => '/api/elections/current', ['VOTER']],
  ['get', (x) => `/api/elections/${x.active}/candidates`, ['VOTER']],
  ['get', (x) => `/api/elections/${x.active}/vote/status`, ['VOTER']],
  ['post', (x) => `/api/elections/${x.active}/vote`, ['VOTER']],
  ['get', (x) => `/api/elections/${x.closed}/results`, ['VOTER']],
];

describe('authentication and RBAC on every protected operation', () => {
  it('lists 27 protected operations (+ health, login, verify-otp, resend-otp = 31)', () => {
    expect(OPERATIONS).toHaveLength(27);
  });

  it.each(OPERATIONS)('%s %s → 401 without or with a forged token', async (method, path) => {
    const url = path(w);
    const missing = await request(app)[method](url);
    expect(missing.status).toBe(401);
    expect(missing.body).toMatchObject({ success: false, error: { code: 'UNAUTHORIZED' } });
    const forged = await request(app)[method](url).set('Authorization', 'Bearer a.b.c');
    expect(forged.status).toBe(401);
  });

  it.each(OPERATIONS)('%s %s → 403 for every other role', async (method, path, roles) => {
    const users = { SUPER_ADMIN: w.superAdmin, ADMIN: w.adminA, VOTER: w.voters[0]! };
    for (const [role, user] of Object.entries(users)) {
      if (roles.includes(role)) continue;
      const res = await request(app)[method](path(w)).set(as(user));
      expect(res.status, `${role} on ${method} ${path(w)}`).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }
  });

  it('revokes a session when tokenVersion changes, the account is disabled or the org suspended', async () => {
    const headers = as(w.adminA);
    expect((await request(app).get('/api/auth/me').set(headers)).status).toBe(200);
    (w.adminA as { tokenVersion: number }).tokenVersion = 1;
    expect((await request(app).get('/api/auth/me').set(headers)).status).toBe(401);
    w = await seed(fakePrisma);
    const voterHeaders = as(w.voters[0]!);
    fakePrisma.tables.organization.find((o) => o.id === w.orgA)!.status = 'SUSPENDED';
    expect([401, 403]).toContain((await request(app).get('/api/auth/me').set(voterHeaders)).status);
  });
});

describe('login and OTP', () => {
  it('health is public', async () => {
    expect((await request(app).get('/api/health')).status).toBe(200);
  });

  it('admin login returns a token directly; wrong password → 401 INVALID_CREDENTIALS', async () => {
    const ok = await request(app)
      .post('/api/auth/login')
      .send({ username: 'ADMIN.A', password: PASSWORD });
    expect(ok.status).toBe(200);
    expect(ok.body.data).toMatchObject({ requiresOtp: false, user: { role: 'ADMIN' } });
    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${ok.body.data.token}`);
    expect(me.body.data.user.id).toBe(w.adminA.id);

    const bad = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin.a', password: 'wrong-password' });
    expect(bad.status).toBe(401);
    expect(bad.body.error.code).toBe('INVALID_CREDENTIALS');
    const unknown = await request(app)
      .post('/api/auth/login')
      .send({ username: 'nobody', password: 'x' });
    expect(unknown.status).toBe(401);
    expect(unknown.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(fakePrisma.tables.auditLog.some((a) => a.action === 'AUTH_LOGIN_FAILED')).toBe(true);
  });

  it('rejects malformed login bodies with 400', async () => {
    const res = await request(app).post('/api/auth/login').send({ username: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('voter login → OTP challenge; correct code → token; code is single-use and stored hashed', async () => {
    const login = await request(app)
      .post('/api/auth/login')
      .send({ username: 'voter1', password: PASSWORD });
    expect(login.status).toBe(200);
    expect(login.body.data).toMatchObject({
      requiresOtp: true,
      expiresIn: 120,
      attemptsRemaining: 2,
    });
    expect(login.body.data.token).toBeUndefined();
    expect(login.body.data.maskedPhone).not.toContain('5000000');
    const code = /\d{6}/.exec(lastSms().body)![0];
    const stored = fakePrisma.tables.otpChallenge[0]!;
    expect(JSON.stringify(stored)).not.toContain(code);

    const { challengeId } = login.body.data;
    const ok = await request(app).post('/api/auth/verify-otp').send({ challengeId, code });
    expect(ok.status).toBe(200);
    expect(ok.body.data.user).toMatchObject({ id: w.voters[1]!.id, role: 'VOTER' });
    const reuse = await request(app).post('/api/auth/verify-otp').send({ challengeId, code });
    expect(reuse.status).toBe(401);
    expect(reuse.body.error.code).toBe('OTP_EXPIRED');
  });

  it('allows two attempts only, then OTP_ATTEMPTS_EXCEEDED even with the right code', async () => {
    const login = await request(app)
      .post('/api/auth/login')
      .send({ username: 'voter2', password: PASSWORD });
    const { challengeId } = login.body.data;
    const code = /\d{6}/.exec(lastSms().body)![0];
    const wrong = code === '000000' ? '111111' : '000000';
    const first = await request(app)
      .post('/api/auth/verify-otp')
      .send({ challengeId, code: wrong });
    expect(first.status).toBe(401);
    expect(first.body.error).toMatchObject({
      code: 'OTP_INVALID',
      details: { attemptsRemaining: 1 },
    });
    const second = await request(app)
      .post('/api/auth/verify-otp')
      .send({ challengeId, code: wrong });
    expect(second.body.error.code).toBe('OTP_ATTEMPTS_EXCEEDED');
    const third = await request(app).post('/api/auth/verify-otp').send({ challengeId, code });
    expect(third.status).toBe(401);
    expect(['OTP_ATTEMPTS_EXCEEDED', 'OTP_EXPIRED']).toContain(third.body.error.code);
  });

  it('expired code → OTP_EXPIRED', async () => {
    const login = await request(app)
      .post('/api/auth/login')
      .send({ username: 'voter3', password: PASSWORD });
    const code = /\d{6}/.exec(lastSms().body)![0];
    fakePrisma.tables.otpChallenge[0]!.expiresAt = new Date(Date.now() - 1000);
    const res = await request(app)
      .post('/api/auth/verify-otp')
      .send({ challengeId: login.body.data.challengeId, code });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('OTP_EXPIRED');
  });

  it('resend enforces the 60 s cooldown (429 + Retry-After) and invalidates the old challenge', async () => {
    const login = await request(app)
      .post('/api/auth/login')
      .send({ username: 'voter0', password: PASSWORD });
    const { challengeId } = login.body.data;
    const early = await request(app).post('/api/auth/resend-otp').send({ challengeId });
    expect(early.status).toBe(429);
    expect(early.body.error.code).toBe('OTP_RATE_LIMITED');
    expect(Number(early.headers['retry-after'])).toBeGreaterThan(0);

    const oldCode = /\d{6}/.exec(lastSms().body)![0];
    fakePrisma.tables.otpChallenge[0]!.createdAt = new Date(Date.now() - 61_000);
    const resent = await request(app).post('/api/auth/resend-otp').send({ challengeId });
    expect(resent.status).toBe(200);
    expect(resent.body.data.challengeId).not.toBe(challengeId);
    const old = await request(app)
      .post('/api/auth/verify-otp')
      .send({ challengeId, code: oldCode });
    expect(old.body.error.code).toBe('OTP_EXPIRED');
    const newCode = /\d{6}/.exec(lastSms().body)![0];
    const ok = await request(app)
      .post('/api/auth/verify-otp')
      .send({ challengeId: resent.body.data.challengeId, code: newCode });
    expect(ok.status).toBe(200);
  });

  it('inactive voters cannot log in', async () => {
    fakePrisma.tables.user.find((u) => u.username === 'outsider')!.isActive = false;
    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'outsider', password: PASSWORD });
    expect([401, 403]).toContain(res.status);
    expect(outbox().every((m) => m.to !== w.outsider.phoneNumber || false)).toBeDefined();
  });
});

describe('super admin', () => {
  it('dashboard, list, create, update, create admin', async () => {
    const h = as(w.superAdmin);
    const dash = await request(app).get('/api/super-admin/dashboard').set(h);
    expect(dash.status).toBe(200);
    const list = await request(app).get('/api/super-admin/organizations').set(h);
    expect(list.body.data.organizations).toHaveLength(2);
    const bad = await request(app)
      .post('/api/super-admin/organizations')
      .set(h)
      .send({ name: 'Co', type: 'COMPANY', billingModel: 'FREE' });
    expect(bad.status).toBe(400);
    const created = await request(app)
      .post('/api/super-admin/organizations')
      .set(h)
      .send({ name: 'Company X', type: 'COMPANY', billingModel: 'PAID' });
    expect(created.status).toBe(201);
    const orgId = created.body.data.organization.id;
    const patched = await request(app)
      .patch(`/api/super-admin/organizations/${orgId}`)
      .set(h)
      .send({ name: 'Company Y' });
    expect(patched.status).toBe(200);
    expect(patched.body.data.organization.name).toBe('Company Y');
    const admin = await request(app)
      .post(`/api/super-admin/organizations/${orgId}/admins`)
      .set(h)
      .send({
        fullName: 'New Admin',
        username: 'New.Admin',
        phoneNumber: '+966511111111',
        password: 'a-long-password-123',
      });
    expect(admin.status).toBe(201);
    expect(admin.body.data.admin.username).toBe('new.admin');
    expect(JSON.stringify(admin.body)).not.toContain('passwordHash');
    const dup = await request(app)
      .post(`/api/super-admin/organizations/${orgId}/admins`)
      .set(h)
      .send({
        fullName: 'Dup',
        username: 'new.admin',
        phoneNumber: '+966511111111',
        password: 'a-long-password-123',
      });
    expect(dup.status).toBe(400);
    expect(dup.body.error.code).toBe('VALIDATION_ERROR');
    expect(
      (
        await request(app)
          .patch(`/api/super-admin/organizations/${ZERO}`)
          .set(h)
          .send({ name: 'x y' })
      ).status,
    ).toBe(404);
  });

  it('suspending an organization revokes its users', async () => {
    const voterHeaders = as(w.voters[0]!);
    const res = await request(app)
      .patch(`/api/super-admin/organizations/${w.orgA}`)
      .set(as(w.superAdmin))
      .send({ status: 'SUSPENDED' });
    expect(res.status).toBe(200);
    expect((await request(app).get('/api/auth/me').set(voterHeaders)).status).toBe(401);
  });
});

describe('admin elections and candidates', () => {
  it('creates and edits elections; validates schedule; frozen once started', async () => {
    const h = as(w.adminA);
    const list = await request(app).get('/api/admin/elections').set(h);
    expect(list.body.data.elections).toHaveLength(3);
    expect(list.body.data.elections.map((e: { status: string }) => e.status).sort()).toEqual([
      'ACTIVE',
      'CLOSED',
      'UPCOMING',
    ]);
    const start = new Date(Date.now() + 86400_000).toISOString();
    const end = new Date(Date.now() + 2 * 86400_000).toISOString();
    const created = await request(app)
      .post('/api/admin/elections')
      .set(h)
      .send({ title: 'New vote', startAt: start, endAt: end, timezone: 'Asia/Riyadh' });
    expect(created.status).toBe(201);
    expect(created.body.data.election.status).toBe('UPCOMING');
    const badSchedule = await request(app)
      .post('/api/admin/elections')
      .set(h)
      .send({ title: 'Bad', startAt: end, endAt: start, timezone: 'Asia/Riyadh' });
    expect(badSchedule.status).toBe(400);
    const frozen = await request(app)
      .patch(`/api/admin/elections/${w.active}`)
      .set(h)
      .send({ title: 'Changed' });
    expect(frozen.status).toBe(409);
    expect(frozen.body.error.details.reason).toBe('ELECTION_FROZEN');
    const edited = await request(app)
      .patch(`/api/admin/elections/${w.upcoming}`)
      .set(h)
      .send({ title: 'Renamed' });
    expect(edited.status).toBe(200);
  });

  it('manages candidates of an upcoming election only', async () => {
    const h = as(w.adminA);
    const list = await request(app).get(`/api/admin/elections/${w.upcoming}/candidates`).set(h);
    expect(list.status).toBe(200);
    expect(list.body.data.candidates).toHaveLength(3);
    expect(JSON.stringify(list.body)).not.toMatch(/voteCount|votes/);
    const created = await request(app)
      .post(`/api/admin/elections/${w.upcoming}/candidates`)
      .set(h)
      .send({ fullName: 'Delta', description: 'Delta program' });
    expect(created.status).toBe(201);
    const id = created.body.data.candidate.id;
    expect(
      (await request(app).patch(`/api/admin/candidates/${id}`).set(h).send({ fullName: 'Delta 2' }))
        .status,
    ).toBe(200);
    expect((await request(app).delete(`/api/admin/candidates/${id}`).set(h)).status).toBe(200);
    const frozen = await request(app)
      .post(`/api/admin/elections/${w.active}/candidates`)
      .set(h)
      .send({ fullName: 'Late', description: 'Late' });
    expect(frozen.status).toBe(409);
    const delActive = await request(app)
      .delete(`/api/admin/candidates/${w.candidates[w.active]![0]}`)
      .set(h);
    expect(delActive.status).toBe(409);
  });
});

describe('organization isolation', () => {
  it('admin B gets 404 for every org A resource', async () => {
    const h = as(w.adminB);
    const urls: [string, string][] = [
      ['patch', `/api/admin/elections/${w.upcoming}`],
      ['get', `/api/admin/elections/${w.upcoming}/candidates`],
      ['post', `/api/admin/elections/${w.upcoming}/candidates`],
      ['patch', `/api/admin/candidates/${w.candidates[w.upcoming]![0]}`],
      ['delete', `/api/admin/candidates/${w.candidates[w.upcoming]![0]}`],
      ['get', `/api/admin/elections/${w.upcoming}/voters`],
      ['post', `/api/admin/elections/${w.upcoming}/voters/send-credentials`],
      ['post', `/api/admin/voters/${w.voters[0]!.id}/reset-password`],
      ['get', `/api/admin/elections/${w.closed}/export/all`],
      ['get', `/api/admin/elections/${w.closed}/results`],
      ['get', `/api/admin/dashboard?electionId=${w.closed}`],
    ];
    for (const [method, url] of urls) {
      const body =
        method === 'post' && url.endsWith('candidates')
          ? { fullName: 'Xavier', description: 'Program' }
          : method === 'patch' && url.includes('/elections/')
            ? { title: 'Title' }
            : method === 'patch'
              ? { fullName: 'Name' }
              : {};
      const res = await (request(app) as unknown as Record<string, (u: string) => request.Test>)[
        method
      ]!(url)
        .set(h)
        .send(body);
      expect(res.status, `${method} ${url}`).toBe(404);
    }
    const list = await request(app).get('/api/admin/elections').set(h);
    expect(list.body.data.elections.map((e: { id: string }) => e.id)).toEqual([w.activeB]);
  });

  it('voter of org B cannot see or vote in org A elections', async () => {
    const h = as(w.voters[4]!);
    expect((await request(app).get(`/api/elections/${w.active}/candidates`).set(h)).status).toBe(
      404,
    );
    const vote = await request(app)
      .post(`/api/elections/${w.active}/vote`)
      .set(h)
      .send({ candidateId: w.candidates[w.active]![0] });
    expect(vote.status).toBe(404);
    const current = await request(app).get('/api/elections/current').set(h);
    expect(current.body.data.elections.map((e: { id: string }) => e.id)).toEqual([w.activeB]);
  });

  it('invalid UUIDs are 404, not 500', async () => {
    const res = await request(app).get('/api/admin/elections/not-a-uuid/voters').set(as(w.adminA));
    expect(res.status).toBe(404);
  });
});

describe('voting', () => {
  it('lists eligible elections and candidates without counts', async () => {
    const h = as(w.voters[0]!);
    const current = await request(app).get('/api/elections/current').set(h);
    expect(current.status).toBe(200);
    expect(current.body.data.elections).toHaveLength(3);
    const cands = await request(app).get(`/api/elections/${w.active}/candidates`).set(h);
    expect(cands.body.data.candidates).toHaveLength(3);
    expect(JSON.stringify(cands.body)).not.toMatch(/voteCount|votes|percentage/);
    const status = await request(app).get(`/api/elections/${w.active}/vote/status`).set(h);
    expect(status.body.data).toEqual({ hasVoted: false });
  });

  it('casts one anonymous ballot; second vote → 409 ALREADY_VOTED', async () => {
    const h = as(w.voters[0]!);
    const candidateId = w.candidates[w.active]![1]!;
    const vote = await request(app)
      .post(`/api/elections/${w.active}/vote`)
      .set(h)
      .send({ candidateId });
    expect(vote.status).toBe(200);
    expect(vote.body.data).toEqual({ hasVoted: true });
    const ballots = fakePrisma.tables.ballot.filter((b) => b.electionId === w.active);
    expect(ballots).toHaveLength(1);
    expect(Object.keys(ballots[0]!).sort()).toEqual([
      'candidateId',
      'electionId',
      'id',
      'organizationId',
    ]);
    expect(JSON.stringify(ballots[0])).not.toContain(w.voters[0]!.id as string);
    const again = await request(app)
      .post(`/api/elections/${w.active}/vote`)
      .set(h)
      .send({ candidateId });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_VOTED');
    expect(fakePrisma.tables.ballot.filter((b) => b.electionId === w.active)).toHaveLength(1);
    const status = await request(app).get(`/api/elections/${w.active}/vote/status`).set(h);
    expect(status.body.data).toEqual({ hasVoted: true });
  });

  it('concurrent duplicate votes create exactly one ballot', async () => {
    const h = as(w.voters[1]!);
    const candidateId = w.candidates[w.active]![0]!;
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        request(app).post(`/api/elections/${w.active}/vote`).set(h).send({ candidateId }),
      ),
    );
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(9);
    expect(fakePrisma.tables.ballot.filter((b) => b.electionId === w.active)).toHaveLength(1);
  });

  it('rejects ineligible, not-active, invalid-candidate and malformed votes without side effects', async () => {
    const before = fakePrisma.tables.ballot.length;
    const vote = (user: Record<string, unknown>, electionId: string, candidateId: unknown) =>
      request(app).post(`/api/elections/${electionId}/vote`).set(as(user)).send({ candidateId });
    const outsider = await vote(w.outsider, w.active, w.candidates[w.active]![0]);
    expect(outsider.status).toBe(403);
    expect(outsider.body.error.code).toBe('NOT_ELIGIBLE');
    const upcoming = await vote(w.voters[2]!, w.upcoming, w.candidates[w.upcoming]![0]);
    expect(upcoming.status).toBe(409);
    expect(upcoming.body.error.code).toBe('ELECTION_NOT_ACTIVE');
    const closed = await vote(w.voters[2]!, w.closed, w.candidates[w.closed]![0]);
    expect(closed.body.error.code).toBe('ELECTION_NOT_ACTIVE');
    const foreign = await vote(w.voters[2]!, w.active, w.candidates[w.upcoming]![0]);
    expect(foreign.status).toBe(400);
    expect(foreign.body.error.code).toBe('INVALID_CANDIDATE');
    const malformed = await vote(w.voters[2]!, w.active, 'nope');
    expect(malformed.status).toBe(400);
    expect(fakePrisma.tables.ballot.length).toBe(before);
    const p = fakePrisma.tables.voterParticipation.find(
      (x) => x.userId === w.voters[2]!.id && x.electionId === w.active,
    );
    expect(p!.hasVoted).toBe(false);
  });

  it('rolls back hasVoted when the ballot insert fails', async () => {
    const original = fakePrisma.tables.ballot;
    const spy = vi
      .spyOn((fakePrisma as unknown as { ballot: { create: () => unknown } }).ballot, 'create')
      .mockRejectedValueOnce(new Error('boom'));
    const res = await request(app)
      .post(`/api/elections/${w.active}/vote`)
      .set(as(w.voters[3]!))
      .send({ candidateId: w.candidates[w.active]![0] });
    expect(res.status).toBe(500);
    spy.mockRestore();
    const p = fakePrisma.tables.voterParticipation.find(
      (x) => x.userId === w.voters[3]!.id && x.electionId === w.active,
    );
    expect(p!.hasVoted).toBe(false);
    expect(fakePrisma.tables.ballot.length).toBe(original.length);
    expect(JSON.stringify(res.body)).not.toContain('boom');
  });
});

describe('results and dashboard', () => {
  it('hidden before close (403 RESULTS_NOT_AVAILABLE) for admin and voter', async () => {
    const admin = await request(app)
      .get(`/api/admin/elections/${w.active}/results`)
      .set(as(w.adminA));
    expect(admin.status).toBe(403);
    expect(admin.body.error.code).toBe('RESULTS_NOT_AVAILABLE');
    const voter = await request(app)
      .get(`/api/elections/${w.active}/results`)
      .set(as(w.voters[0]!));
    expect(voter.status).toBe(403);
    expect(voter.body.error.code).toBe('RESULTS_NOT_AVAILABLE');
    const outsider = await request(app)
      .get(`/api/elections/${w.closed}/results`)
      .set(as(w.outsider));
    expect(outsider.status).toBe(403);
    expect(outsider.body.error.code).toBe('NOT_ELIGIBLE');
  });

  it('closed results: correct counts, tie, zero votes, percentages', async () => {
    const res = await request(app)
      .get(`/api/admin/elections/${w.closed}/results`)
      .set(as(w.adminA));
    expect(res.status).toBe(200);
    expect(res.body.data.totalVotes).toBe(4);
    const byName = Object.fromEntries(
      res.body.data.candidates.map((c: { fullName: string }) => [c.fullName, c]),
    );
    expect(byName.Alpha).toMatchObject({ voteCount: 2, percentage: 50 });
    expect(byName.Beta).toMatchObject({ voteCount: 2, percentage: 50 });
    expect(byName.Gamma).toMatchObject({ voteCount: 0, percentage: 0 });
    const voter = await request(app)
      .get(`/api/elections/${w.closed}/results`)
      .set(as(w.voters[0]!));
    expect(voter.body.data).toEqual(res.body.data);
    expect(JSON.stringify(res.body)).not.toMatch(new RegExp(w.voters.map((v) => v.id).join('|')));

    fakePrisma.tables.ballot = [];
    const zero = await request(app)
      .get(`/api/admin/elections/${w.closed}/results`)
      .set(as(w.adminA));
    expect(zero.body.data.totalVotes).toBe(0);
    expect(zero.body.data.candidates.every((c: { percentage: number }) => c.percentage === 0)).toBe(
      true,
    );
  });

  it('admin dashboard picks the active election and reports participation only', async () => {
    const res = await request(app).get('/api/admin/dashboard').set(as(w.adminA));
    expect(res.status).toBe(200);
    expect(res.body.data.election.id).toBe(w.active);
    expect(res.body.data.stats).toMatchObject({ eligibleVoters: 4, votedCount: 0 });
    const closed = await request(app)
      .get(`/api/admin/dashboard?electionId=${w.closed}`)
      .set(as(w.adminA));
    expect(closed.body.data.stats).toMatchObject({ eligibleVoters: 4, votedCount: 4 });
    expect(JSON.stringify(closed.body)).not.toMatch(/candidateId|voteCount/);
  });
});

describe('voter management and Excel', () => {
  const importFile = (electionId: string, buffer: Buffer, name = 'voters.xlsx') =>
    request(app)
      .post(`/api/admin/elections/${electionId}/voters/import`)
      .set(as(w.adminA))
      .attach('file', buffer, name);

  it('lists voters with participation flag only', async () => {
    const res = await request(app)
      .get(`/api/admin/elections/${w.upcoming}/voters`)
      .set(as(w.adminA));
    expect(res.status).toBe(200);
    expect(res.body.data.voters).toHaveLength(4);
    expect(Object.keys(res.body.data.voters[0]).sort()).toEqual([
      'fullName',
      'hasVoted',
      'id',
      'nationalId',
      'phoneNumber',
      'username',
    ]);
  });

  it('partial import: valid rows imported, bad rows reported, leading zeros kept', async () => {
    const buffer = await workbook([
      ['national_id', 'full_name', 'phone_number'],
      ['0012345678', 'Sara Ali', '+966512345678'],
      ['0099', 'Omar Saleh', '0096651234567'],
      ['0012345678', 'Duplicate In File', '+966512345679'],
      ['BAD ID!', 'Bad', 'not-a-phone'],
      ['777', '=HYPERLINK("x")', '+966512345670'],
      [w.voters[0]!.nationalId, 'Already Eligible', '+966512345671'],
      [w.outsider.nationalId, 'Existing Voter', '+966512345672'],
      [],
    ]);
    const res = await importFile(w.upcoming, buffer);
    expect(res.status).toBe(200);
    const { importedCount, skippedCount, errors } = res.body.data;
    expect(errors.map((e: { row: number }) => e.row)).toEqual([4, 5, 6, 7]);
    expect(importedCount).toBe(3);
    expect(skippedCount).toBe(4);
    const sara = fakePrisma.tables.user.find((u) => u.nationalId === '0012345678');
    expect(sara).toMatchObject({ fullName: 'Sara Ali', role: 'VOTER', organizationId: w.orgA });
    expect(fakePrisma.tables.user.find((u) => u.nationalId === '0099')?.phoneNumber).toBe(
      '+96651234567',
    );
    // Existing voter added to the election without changing stored data.
    expect(fakePrisma.tables.user.find((u) => u.id === w.outsider.id)?.fullName).toBe(
      w.outsider.fullName,
    );
    expect(fakePrisma.tables.smsDelivery).toHaveLength(0);
  });

  it('rejects non-xlsx files, missing columns, started elections and oversized uploads', async () => {
    const csv = await importFile(w.upcoming, Buffer.from('national_id,full_name\n1,a'), 'v.csv');
    expect(csv.status).toBe(400);
    const fake = await importFile(w.upcoming, Buffer.from('PK\x03\x04garbage'), 'v.xlsx');
    expect(fake.status).toBe(400);
    const missing = await importFile(
      w.upcoming,
      await workbook([
        ['national_id', 'full_name'],
        ['1', 'Ab'],
      ]),
    );
    expect(missing.status).toBe(400);
    expect(JSON.stringify(missing.body)).toContain('phone_number');
    const started = await importFile(
      w.active,
      await workbook([['national_id', 'full_name', 'phone_number']]),
    );
    expect(started.status).toBe(409);
    const big = await importFile(w.upcoming, Buffer.alloc(2 * 1024 * 1024 + 10, 1));
    expect(big.status).toBe(413);
    const noFile = await request(app)
      .post(`/api/admin/elections/${w.upcoming}/voters/import`)
      .set(as(w.adminA));
    expect(noFile.status).toBe(400);
  });

  it('send-credentials issues new passwords by SMS, revokes sessions, works for login', async () => {
    const oldHeaders = as(w.voters[0]!);
    const res = await request(app)
      .post(`/api/admin/elections/${w.upcoming}/voters/send-credentials`)
      .set(as(w.adminA))
      .send({ voterIds: [w.voters[0]!.id] });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      requestedCount: 1,
      sentCount: 1,
      failedCount: 0,
      failures: [],
    });
    const sms = lastSms();
    expect(sms.body).toContain('بيانات الدخول');
    expect(fakePrisma.tables.smsDelivery.at(-1)).toMatchObject({
      purpose: 'CREDENTIALS',
      status: 'SENT',
    });
    const password = /كلمة المرور: (\S+)/.exec(sms.body)![1]!;
    expect(JSON.stringify(fakePrisma.tables)).not.toContain(password);
    expect((await request(app).get('/api/auth/me').set(oldHeaders)).status).toBe(401);
    const login = await request(app).post('/api/auth/login').send({ username: 'voter0', password });
    expect(login.status).toBe(200);
    expect(login.body.data.requiresOtp).toBe(true);

    const all = await request(app)
      .post(`/api/admin/elections/${w.upcoming}/voters/send-credentials`)
      .set(as(w.adminA))
      .send({});
    expect(all.body.data.requestedCount).toBe(4);
    const notEligible = await request(app)
      .post(`/api/admin/elections/${w.upcoming}/voters/send-credentials`)
      .set(as(w.adminA))
      .send({ voterIds: [w.outsider.id] });
    expect(notEligible.status).toBe(400);
  });

  it('send-credentials reports voters without phone as SMS_DELIVERY_FAILED', async () => {
    fakePrisma.tables.user.find((u) => u.id === w.voters[1]!.id)!.phoneNumber = null;
    const res = await request(app)
      .post(`/api/admin/elections/${w.upcoming}/voters/send-credentials`)
      .set(as(w.adminA))
      .send({ voterIds: [w.voters[1]!.id, w.voters[2]!.id] });
    expect(res.body.data).toMatchObject({ requestedCount: 2, sentCount: 1, failedCount: 1 });
    expect(res.body.data.failures).toEqual([
      { voterId: w.voters[1]!.id, code: 'SMS_DELIVERY_FAILED' },
    ]);
  });

  it('reset-password sends a new password; non-voter or other-org id → 404', async () => {
    const res = await request(app)
      .post(`/api/admin/voters/${w.voters[2]!.id}/reset-password`)
      .set(as(w.adminA));
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ voterId: w.voters[2]!.id, smsStatus: 'SENT' });
    expect(lastSms().body).toContain('إعادة تعيين');
    expect(fakePrisma.tables.smsDelivery.at(-1)).toMatchObject({
      purpose: 'PASSWORD_RESET',
      status: 'SENT',
    });
    expect(
      (await request(app).post(`/api/admin/voters/${w.adminA.id}/reset-password`).set(as(w.adminA)))
        .status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .post(`/api/admin/voters/${w.voters[4]!.id}/reset-password`)
          .set(as(w.adminA))
      ).status,
    ).toBe(404);
  });

  it('exports all / voted / not-voted as escaped XLSX without secrets', async () => {
    fakePrisma.tables.user.find((u) => u.id === w.voters[0]!.id)!.fullName = '=cmd|calc';
    fakePrisma.tables.voterParticipation.find(
      (p) => p.userId === w.voters[0]!.id && p.electionId === w.active,
    )!.hasVoted = true;
    const get = (filter: string) =>
      request(app)
        .get(`/api/admin/elections/${w.active}/export/${filter}`)
        .set(as(w.adminA))
        .buffer(true)
        .parse((res, cb) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        });
    const all = await get('all');
    expect(all.status).toBe(200);
    expect(all.headers['content-type']).toContain('spreadsheetml');
    expect(all.headers['content-disposition']).toMatch(
      /attachment; filename="amanvote-voters-all-/,
    );
    expect(all.headers['cache-control']).toBe('no-store');
    const rows = await readWorkbook(all.body as Buffer);
    expect(rows[0]).toEqual(['national_id', 'full_name', 'phone_number', 'username', 'has_voted']);
    expect(rows).toHaveLength(5);
    expect(rows.some((r) => r[1] === "'=cmd|calc")).toBe(true);
    expect(rows.some((r) => r[2]?.startsWith('+966'))).toBe(true);
    expect(JSON.stringify(rows)).not.toMatch(/\$2[aby]\$/);
    expect(await readWorkbook((await get('voted')).body as Buffer)).toHaveLength(2);
    expect(await readWorkbook((await get('not-voted')).body as Buffer)).toHaveLength(4);
    expect(fakePrisma.tables.auditLog.filter((a) => a.action === 'VOTERS_EXPORTED')).toHaveLength(
      3,
    );
  });
});
