import { z } from 'zod';
import { idSchema } from './common.schema.js';

/** docs/openapi.yaml LoginRequest. Usernames are matched case-insensitively (stored lowercase). */
export const loginSchema = z
  .object({
    username: z.string().trim().min(1).max(64),
    password: z.string().min(1).max(128),
  })
  .strict();

/** docs/openapi.yaml VerifyOtpRequest. */
export const verifyOtpSchema = z
  .object({
    challengeId: idSchema,
    code: z.string().regex(/^[0-9]{6}$/, 'Must be six digits'),
  })
  .strict();

/** docs/openapi.yaml ResendOtpRequest. */
export const resendOtpSchema = z.object({ challengeId: idSchema }).strict();
