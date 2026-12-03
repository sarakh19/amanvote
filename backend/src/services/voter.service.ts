import { randomBytes, randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import ExcelJS from 'exceljs';
import { getPrisma } from '../config/prisma.js';
import { IMPORT_MAX_ROWS } from '../config/security.js';
import { generateVoterUsername } from '../utils/credentials.js';
import { computeElectionStatus } from '../utils/election.js';
import { electionFrozen, validationError } from '../utils/errors.js';
import { normalizeE164 } from '../utils/phone.js';
import { isUniqueViolation } from '../utils/prismaErrors.js';
import { cellToText, startsLikeFormula } from '../utils/spreadsheet.js';
import { inspectZip, looksLikeZip } from '../utils/zipGuard.js';
import { recordAudit } from './audit.service.js';
import { findOwnedElection } from './election.service.js';
import { hashPassword } from './password.service.js';

/** ADMIN voter management. Every query is scoped by the token's organization. */

export const REQUIRED_COLUMNS = ['national_id', 'full_name', 'phone_number'] as const;
type Column = (typeof REQUIRED_COLUMNS)[number];

const NATIONAL_ID = /^[0-9A-Za-z]{1,32}$/;

export interface ImportRowError {
  row: number;
  message: string;
}

/** docs/openapi.yaml ImportResult. */
export interface ImportResult {
  importedCount: number;
  skippedCount: number;
  errors: ImportRowError[];
}

interface ParsedRow {
  row: number;
  nationalId: string;
  fullName: string;
  phoneNumber: string;
}

/** docs/openapi.yaml Voter: participation flag only, never choices. */
export async function listVoters(organizationId: string, electionId: string) {
  const prisma = getPrisma();
  await findOwnedElection(prisma, organizationId, electionId);
  const participations = await prisma.voterParticipation.findMany({
    where: { organizationId, electionId },
    select: {
      hasVoted: true,
      user: {
        select: { id: true, fullName: true, username: true, nationalId: true, phoneNumber: true },
      },
    },
    orderBy: { user: { fullName: 'asc' } },
  });
  return participations.map(({ hasVoted, user }) => ({ ...user, hasVoted }));
}

/** Reads and validates the first worksheet. Row numbers are 1-based spreadsheet rows. */
async function parseVoterWorkbook(
  buffer: Buffer,
): Promise<{ rows: ParsedRow[]; errors: ImportRowError[] }> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    throw validationError('file', 'File is not a readable .xlsx workbook');
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) throw validationError('file', 'Workbook has no worksheet');
  if (sheet.actualRowCount - 1 > IMPORT_MAX_ROWS) {
    throw validationError('file', `At most ${IMPORT_MAX_ROWS} voter rows are allowed per file`);
  }

  const columns = new Map<Column, number>();
  sheet.getRow(1).eachCell((cell, columnNumber) => {
    const name = cellToText(cell)?.trim().toLowerCase();
    if (name && (REQUIRED_COLUMNS as readonly string[]).includes(name)) {
      if (columns.has(name as Column)) {
        throw validationError('file', `Duplicate column "${name}" in the header row`);
      }
      columns.set(name as Column, columnNumber);
    }
  });
  const missing = REQUIRED_COLUMNS.filter((name) => !columns.has(name));
  if (missing.length) {
    throw validationError('file', `Missing required column(s): ${missing.join(', ')}`);
  }

  const rows: ParsedRow[] = [];
  const errors: ImportRowError[] = [];
  const firstRowOfNationalId = new Map<string, number>();

  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber++) {
    const row = sheet.getRow(rowNumber);
    const read = (column: Column) => cellToText(row.getCell(columns.get(column) ?? 0));
    const rawId = read('national_id');
    const rawName = read('full_name');
    const rawPhone = read('phone_number');

    if (rawId === null || rawName === null || rawPhone === null) {
      errors.push({
        row: rowNumber,
        message: 'Unsupported cell content (formulas, dates and booleans are not allowed)',
      });
      continue;
    }
    const nationalId = rawId.trim();
    const fullName = rawName.trim().replace(/\s+/g, ' ');
    const phoneInput = rawPhone.trim();
    if (!nationalId && !fullName && !phoneInput) continue; // blank row

    const problems: string[] = [];
    if (!NATIONAL_ID.test(nationalId)) problems.push('national_id must be 1–32 letters or digits');
    if (fullName.length < 2 || fullName.length > 200) {
      problems.push('full_name must be 2–200 characters');
    } else if (startsLikeFormula(fullName)) {
      problems.push('full_name must not start with =, +, -, @ or a control character');
    }
    const phoneNumber = normalizeE164(phoneInput);
    if (!phoneNumber) problems.push('phone_number must be in E.164 format, e.g. +9665XXXXXXXX');
    if (problems.length) {
      errors.push({ row: rowNumber, message: problems.join('; ') });
      continue;
    }

    const firstRow = firstRowOfNationalId.get(nationalId);
    if (firstRow !== undefined) {
      errors.push({
        row: rowNumber,
        message: `Duplicate national_id (first seen in row ${firstRow})`,
      });
      continue;
    }
    firstRowOfNationalId.set(nationalId, rowNumber);
    rows.push({ row: rowNumber, nationalId, fullName, phoneNumber: phoneNumber as string });
  }
  return { rows, errors };
}

async function uniqueUsernames(tx: Prisma.TransactionClient, count: number): Promise<string[]> {
  const result = new Set<string>();
  while (result.size < count) {
    const batch = new Set<string>();
    while (batch.size < count - result.size) {
      const name = generateVoterUsername();
      if (!result.has(name)) batch.add(name);
    }
    const taken = await tx.user.findMany({
      where: { username: { in: [...batch] } },
      select: { username: true },
    });
    const takenSet = new Set(taken.map((user) => user.username));
    for (const name of batch) if (!takenSet.has(name)) result.add(name);
  }
  return [...result];
}

/**
 * Imports eligible voters from an .xlsx file (headers national_id, full_name, phone_number).
 * Partial import: valid rows are imported, invalid or duplicate rows are reported in `errors` and
 * counted in `skippedCount`. Only an UPCOMING election accepts imports (eligibility is frozen at
 * start). A voter already in the organization (same national_id) is added to the election without
 * changing their stored name or phone. No credentials are sent here; send-credentials issues them.
 */
export async function importVoters(
  actorId: string,
  organizationId: string,
  electionId: string,
  file: { buffer: Buffer; originalname: string },
): Promise<ImportResult> {
  const prisma = getPrisma();
  const election = await findOwnedElection(prisma, organizationId, electionId);
  if (computeElectionStatus(election) !== 'UPCOMING') throw electionFrozen();

  if (!file.originalname.toLowerCase().endsWith('.xlsx') || !looksLikeZip(file.buffer)) {
    throw validationError('file', 'Only .xlsx files are accepted');
  }
  const zipProblem = inspectZip(file.buffer);
  if (zipProblem) throw validationError('file', `Rejected file: ${zipProblem}`);

  const { rows, errors } = await parseVoterWorkbook(file.buffer);

  // New accounts get an unusable password: a hash of discarded random bytes. Real credentials are
  // generated and delivered only by send-credentials (plaintext is never stored).
  const unusablePasswordHash = rows.length
    ? await hashPassword(randomBytes(32).toString('hex'))
    : '';

  let importedCount = 0;
  try {
    await prisma.$transaction(
      async (tx) => {
        const current = await findOwnedElection(tx, organizationId, electionId);
        if (computeElectionStatus(current) !== 'UPCOMING') throw electionFrozen();

        const existingUsers = await tx.user.findMany({
          where: { organizationId, nationalId: { in: rows.map((row) => row.nationalId) } },
          select: { id: true, role: true, nationalId: true },
        });
        const byNationalId = new Map(existingUsers.map((user) => [user.nationalId, user]));
        const alreadyEligible = new Set(
          (
            await tx.voterParticipation.findMany({
              where: { organizationId, electionId, userId: { in: existingUsers.map((u) => u.id) } },
              select: { userId: true },
            })
          ).map((participation) => participation.userId),
        );

        const newRows: ParsedRow[] = [];
        const participantIds: string[] = [];
        for (const row of rows) {
          const existing = byNationalId.get(row.nationalId);
          if (!existing) {
            newRows.push(row);
          } else if (existing.role !== 'VOTER') {
            errors.push({ row: row.row, message: 'national_id belongs to a non-voter account' });
          } else if (alreadyEligible.has(existing.id)) {
            errors.push({ row: row.row, message: 'Voter is already eligible for this election' });
          } else {
            participantIds.push(existing.id);
          }
        }

        const usernames = await uniqueUsernames(tx, newRows.length);
        const newUsers = newRows.map((row, index) => ({
          id: randomUUID(),
          organizationId,
          fullName: row.fullName,
          username: usernames[index] as string,
          nationalId: row.nationalId,
          phoneNumber: row.phoneNumber,
          passwordHash: unusablePasswordHash,
          role: 'VOTER' as const,
        }));
        if (newUsers.length) await tx.user.createMany({ data: newUsers });
        participantIds.push(...newUsers.map((user) => user.id));

        if (participantIds.length) {
          await tx.voterParticipation.createMany({
            data: participantIds.map((userId) => ({ organizationId, electionId, userId })),
          });
        }
        importedCount = participantIds.length;
        await recordAudit(tx, { action: 'VOTERS_IMPORTED', actorId, organizationId });
      },
      { maxWait: 10_000, timeout: 60_000 },
    );
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw validationError('file', 'Voters changed during the import (concurrent import); retry');
    }
    throw error;
  }

  errors.sort((a, b) => a.row - b.row);
  return { importedCount, skippedCount: errors.length, errors };
}
