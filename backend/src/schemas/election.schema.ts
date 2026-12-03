import { z } from 'zod';
import {
  atLeastOneField,
  isoDateTimeSchema,
  timezoneSchema,
  trimmedString,
} from './common.schema.js';

/**
 * docs/openapi.yaml CreateElectionRequest. endAt > startAt is checked here; "startAt in the future"
 * is checked in the service against server time.
 */
export const createElectionSchema = z
  .object({
    title: trimmedString(2, 200),
    startAt: isoDateTimeSchema,
    endAt: isoDateTimeSchema,
    timezone: timezoneSchema,
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.endAt <= value.startAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endAt'],
        message: 'endAt must be after startAt',
      });
    }
  });

/** docs/openapi.yaml UpdateElectionRequest (minProperties: 1). Merged schedule is checked in the service. */
export const updateElectionSchema = z
  .object({
    title: trimmedString(2, 200).optional(),
    startAt: isoDateTimeSchema.optional(),
    endAt: isoDateTimeSchema.optional(),
    timezone: timezoneSchema.optional(),
  })
  .strict()
  .refine(atLeastOneField, 'At least one field is required');

export type CreateElectionInput = z.infer<typeof createElectionSchema>;
export type UpdateElectionInput = z.infer<typeof updateElectionSchema>;
