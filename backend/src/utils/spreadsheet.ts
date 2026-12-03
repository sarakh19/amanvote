import type { Cell } from 'exceljs';

/** Characters that make spreadsheet software treat a cell as a formula (OWASP CSV/formula injection). */
const FORMULA_PREFIX = /^[=+\-@\t\r]/;
/** E.164 numbers start with "+" but cannot form a formula; keep them intact. */
const E164 = /^\+\d{8,15}$/;

/** Prefixes risky text with an apostrophe so it is always displayed as text. */
export function escapeFormula(value: string): string {
  return FORMULA_PREFIX.test(value) && !E164.test(value) ? `'${value}` : value;
}

export function startsLikeFormula(value: string): boolean {
  return FORMULA_PREFIX.test(value);
}

/**
 * Reads a cell as text without losing leading zeros:
 *  - text, rich text and hyperlink cells → their text;
 *  - number cells → the displayed text (honours "0000…" or text number formats);
 *  - formula, date, boolean and error cells → null (rejected by the caller).
 */
export function cellToText(cell: Cell): string | null {
  const value = cell.value;
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return cell.text;
  if (typeof value === 'object') {
    if ('formula' in value || 'sharedFormula' in value) return null;
    if ('richText' in value) return value.richText.map((part) => part.text).join('');
    if ('hyperlink' in value && 'text' in value && typeof value.text === 'string')
      return value.text;
  }
  return null;
}
