import { z } from 'zod';
import { idSchema } from './common.schema.js';

/**
 * docs/openapi.yaml SendCredentialsRequest (PROPOSED, x-pending-approval).
 * voterIds omitted → all eligible voters of the election.
 */
export const sendCredentialsSchema = z
  .object({
    voterIds: z.array(idSchema).min(1).max(5000).optional(),
  })
  .strict();

/** docs/openapi.yaml CastVoteRequest. */
export const castVoteSchema = z.object({ candidateId: idSchema }).strict();

/** GET /admin/dashboard query (PROPOSED). */
export const dashboardQuerySchema = z.object({ electionId: idSchema.optional() });

export type SendCredentialsInput = z.infer<typeof sendCredentialsSchema>;
