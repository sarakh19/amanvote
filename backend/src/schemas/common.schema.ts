import { z } from 'zod';
import { normalizeE164 } from '../utils/phone.js';

export const idSchema = z.string().uuid();

export const trimmedString = (min: number, max: number) => z.string().trim().min(min).max(max);

/** Accepts common formats and outputs E.164. */
export const e164PhoneSchema = z
  .string()
  .max(32)
  .transform((value, ctx) => {
    const normalized = normalizeE164(value);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Must be an E.164 phone number, e.g. +9665XXXXXXXX',
      });
      return z.NEVER;
    }
    return normalized;
  });

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

export const timezoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine(isValidTimeZone, 'Must be an IANA timezone, e.g. Asia/Riyadh');

/** ISO 8601 with Z or an explicit offset; converted to a Date (stored as UTC). */
export const isoDateTimeSchema = z
  .string()
  .datetime({ offset: true })
  .transform((value) => new Date(value));

export const httpsUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .url()
  .refine((value) => new URL(value).protocol === 'https:', 'Must be an https URL');

export const atLeastOneField = (value: Record<string, unknown>) =>
  Object.values(value).some((field) => field !== undefined);
