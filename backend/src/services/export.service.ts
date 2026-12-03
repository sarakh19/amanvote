import ExcelJS from 'exceljs';
import { getPrisma } from '../config/prisma.js';
import { escapeFormula } from '../utils/spreadsheet.js';
import { recordAudit } from './audit.service.js';
import { findOwnedElection } from './election.service.js';

export type ExportFilter = 'all' | 'voted' | 'not-voted';

/** Same column names as the import file, plus the generated username and the participation flag. */
const COLUMNS = [
  { header: 'national_id', key: 'nationalId', width: 18 },
  { header: 'full_name', key: 'fullName', width: 32 },
  { header: 'phone_number', key: 'phoneNumber', width: 18 },
  { header: 'username', key: 'username', width: 16 },
  { header: 'has_voted', key: 'hasVoted', width: 10 },
] as const;
const TEXT_COLUMNS = ['nationalId', 'fullName', 'phoneNumber', 'username'] as const;

export const XLSX_CONTENT_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * Builds the voter export for one election of the admin's organization. Contains only the Voter
 * fields of the contract — never passwords, hashes, OTP codes, tokens or candidate choices.
 * Text cells are stored as text (leading zeros kept) and formula-injection-escaped.
 */
export async function exportVoters(
  actorId: string,
  organizationId: string,
  electionId: string,
  filter: ExportFilter,
): Promise<{ filename: string; content: Buffer }> {
  const prisma = getPrisma();
  await findOwnedElection(prisma, organizationId, electionId);

  const participations = await prisma.voterParticipation.findMany({
    where: {
      organizationId,
      electionId,
      ...(filter === 'all' ? {} : { hasVoted: filter === 'voted' }),
    },
    select: {
      hasVoted: true,
      user: { select: { fullName: true, username: true, nationalId: true, phoneNumber: true } },
    },
    orderBy: { user: { fullName: 'asc' } },
  });

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'AmanVote';
  const sheet = workbook.addWorksheet('voters', { views: [{ rightToLeft: true }] });
  sheet.columns = COLUMNS.map((column) => ({ ...column }));
  for (const key of TEXT_COLUMNS) sheet.getColumn(key).numFmt = '@';

  for (const { hasVoted, user } of participations) {
    sheet.addRow({
      nationalId: escapeFormula(user.nationalId ?? ''),
      fullName: escapeFormula(user.fullName),
      phoneNumber: escapeFormula(user.phoneNumber ?? ''),
      username: escapeFormula(user.username),
      hasVoted,
    });
  }

  const content = Buffer.from(await workbook.xlsx.writeBuffer());
  await recordAudit(prisma, { action: 'VOTERS_EXPORTED', actorId, organizationId });
  return { filename: `amanvote-voters-${filter}-${electionId}.xlsx`, content };
}
