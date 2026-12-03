import { z } from 'zod';
import { atLeastOneField, httpsUrlSchema, trimmedString } from './common.schema.js';

/** docs/openapi.yaml CreateCandidateRequest. photoUrl: https only. */
export const createCandidateSchema = z
  .object({
    fullName: trimmedString(2, 200),
    description: z.string().trim().max(2000),
    photoUrl: httpsUrlSchema.nullable().optional(),
  })
  .strict();

/** docs/openapi.yaml UpdateCandidateRequest (minProperties: 1). */
export const updateCandidateSchema = z
  .object({
    fullName: trimmedString(2, 200).optional(),
    description: z.string().trim().max(2000).optional(),
    photoUrl: httpsUrlSchema.nullable().optional(),
  })
  .strict()
  .refine(atLeastOneField, 'At least one field is required');

export type CreateCandidateInput = z.infer<typeof createCandidateSchema>;
export type UpdateCandidateInput = z.infer<typeof updateCandidateSchema>;
