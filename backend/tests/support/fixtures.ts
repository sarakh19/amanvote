import { randomUUID } from 'node:crypto';
import ExcelJS from 'exceljs';
import { hashPassword } from '../../src/services/password.service.js';
import { signAccessToken } from '../../src/services/token.service.js';
import type { FakePrisma } from './fakePrisma.js';

export const PASSWORD = 'Correct-Horse-Battery-1';
const HOUR = 3600_000;

export interface World {
  orgA: string;
  orgB: string;
  superAdmin: Record<string, unknown>;
  adminA: Record<string, unknown>;
  adminB: Record<string, unknown>;
  voters: Record<string, unknown>[]; // org A voters 0..3, voter 4 belongs to org B
  outsider: Record<string, unknown>; // org A voter not eligible anywhere
  active: string;
  upcoming: string;
  closed: string;
  activeB: string;
  candidates: Record<string, string[]>; // electionId → candidate ids
}

let cachedHash: string | undefined;

export async function seed(db: FakePrisma): Promise<World> {
  db.reset();
  cachedHash ??= await hashPassword(PASSWORD);
  const passwordHash = cachedHash;
  const now = Date.now();
  const t = db.tables;

  const org = (name: string) => {
    const row = {
      id: randomUUID(),
      name,
      type: 'COMMUNITY',
      billingModel: 'FREE',
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    t.organization.push(row);
    return row.id;
  };
  const orgA = org('Org A');
  const orgB = org('Org B');

  let n = 0;
  const user = (
    role: string,
    organizationId: string | null,
    extra: Record<string, unknown> = {},
  ) => {
    n++;
    const row = {
      id: randomUUID(),
      organizationId,
      fullName: `User ${n}`,
      username: `user${n}`,
      nationalId: role === 'VOTER' ? `10000000${n}` : null,
      phoneNumber: `+96650000000${n % 10}`,
      passwordHash,
      role,
      isActive: true,
      tokenVersion: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...extra,
    };
    t.user.push(row);
    return row;
  };
  const superAdmin = user('SUPER_ADMIN', null, { username: 'root' });
  const adminA = user('ADMIN', orgA, { username: 'admin.a' });
  const adminB = user('ADMIN', orgB, { username: 'admin.b' });
  const voters = [0, 1, 2, 3].map((i) => user('VOTER', orgA, { username: `voter${i}` }));
  voters.push(user('VOTER', orgB, { username: 'voter.b' }));
  const outsider = user('VOTER', orgA, { username: 'outsider' });

  const election = (organizationId: string, startOffset: number, endOffset: number) => {
    const row = {
      id: randomUUID(),
      organizationId,
      title: `Election ${startOffset}`,
      startAt: new Date(now + startOffset),
      endAt: new Date(now + endOffset),
      timezone: 'Asia/Riyadh',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    t.election.push(row);
    return row.id;
  };
  const active = election(orgA, -HOUR, HOUR);
  const upcoming = election(orgA, 2 * HOUR, 4 * HOUR);
  const closed = election(orgA, -4 * HOUR, -2 * HOUR);
  const activeB = election(orgB, -HOUR, HOUR);

  const candidates: Record<string, string[]> = {};
  for (const [electionId, organizationId] of [
    [active, orgA],
    [upcoming, orgA],
    [closed, orgA],
    [activeB, orgB],
  ] as const) {
    candidates[electionId] = ['Alpha', 'Beta', 'Gamma'].map((name) => {
      const row = {
        id: randomUUID(),
        organizationId,
        electionId,
        fullName: `${name}`,
        description: `${name} program`,
        photoUrl: null,
      };
      t.candidate.push(row);
      return row.id;
    });
  }
  const participate = (
    electionId: string,
    organizationId: string,
    userId: string,
    hasVoted = false,
  ) =>
    t.voterParticipation.push({ id: randomUUID(), organizationId, electionId, userId, hasVoted });
  for (const v of voters.slice(0, 4)) {
    participate(active, orgA, v.id);
    participate(upcoming, orgA, v.id);
    participate(closed, orgA, v.id, true);
  }
  participate(activeB, orgB, voters[4]!.id);
  // Closed election: Alpha 2, Beta 2 (tie), Gamma 0.
  const [alpha, beta] = candidates[closed]!;
  for (const candidateId of [alpha, alpha, beta, beta]) {
    t.ballot.push({ id: randomUUID(), organizationId: orgA, electionId: closed, candidateId });
  }

  return {
    orgA,
    orgB,
    superAdmin,
    adminA,
    adminB,
    voters,
    outsider,
    active,
    upcoming,
    closed,
    activeB,
    candidates,
  };
}

export function tokenFor(user: Record<string, unknown>): string {
  return signAccessToken({
    userId: user.id as string,
    role: user.role as 'SUPER_ADMIN' | 'ADMIN' | 'VOTER',
    organizationId: user.organizationId as string | null,
    tokenVersion: user.tokenVersion as number,
  });
}

export async function workbook(rows: unknown[][]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('voters');
  for (const row of rows) sheet.addRow(row);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function readWorkbook(buffer: Buffer): Promise<string[][]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  const out: string[][] = [];
  wb.worksheets[0]!.eachRow((row) => {
    out.push((row.values as unknown[]).slice(1).map((v) => String(v ?? '')));
  });
  return out;
}
