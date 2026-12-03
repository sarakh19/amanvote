import 'dotenv/config';
import { z } from 'zod';

const MIN_SECRET_LENGTH = 32;

const emptyToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const optionalString = z.preprocess(emptyToUndefined, z.string().optional());

const envSchema = z
  .object({
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    DATABASE_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
    DIRECT_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
    JWT_SECRET: z
      .string()
      .min(MIN_SECRET_LENGTH, `JWT_SECRET must be >= ${MIN_SECRET_LENGTH} chars`),
    OTP_SECRET: z
      .string()
      .min(MIN_SECRET_LENGTH, `OTP_SECRET must be >= ${MIN_SECRET_LENGTH} chars`),
    FRONTEND_URL: z.string().url(),
    SMS_PROVIDER: z.enum(['mock', 'twilio']),
    TWILIO_ACCOUNT_SID: optionalString,
    TWILIO_AUTH_TOKEN: optionalString,
    TWILIO_FROM_NUMBER: optionalString,
  })
  .superRefine((env, ctx) => {
    if (env.JWT_SECRET === env.OTP_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['OTP_SECRET'],
        message: 'OTP_SECRET must differ from JWT_SECRET',
      });
    }
    if (env.NODE_ENV === 'production') {
      if (!env.DATABASE_URL) {
        ctx.addIssue({ code: 'custom', path: ['DATABASE_URL'], message: 'required in production' });
      }
      // No silent production fallback to the mock provider. An explicit demo mode is a pending decision.
      if (env.SMS_PROVIDER === 'mock') {
        ctx.addIssue({
          code: 'custom',
          path: ['SMS_PROVIDER'],
          message: 'mock is not allowed in production',
        });
      }
    }
    if (env.SMS_PROVIDER === 'twilio') {
      for (const key of [
        'TWILIO_ACCOUNT_SID',
        'TWILIO_AUTH_TOKEN',
        'TWILIO_FROM_NUMBER',
      ] as const) {
        if (!env[key])
          ctx.addIssue({
            code: 'custom',
            path: [key],
            message: 'required when SMS_PROVIDER=twilio',
          });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | undefined;

/**
 * Validated process environment, loaded once on first use. Services read secrets through this at
 * request time so `createApp()` stays usable in tests without a full configuration.
 */
export function getEnv(): Env {
  cachedEnv ??= loadEnv();
  return cachedEnv;
}

/** Parses and validates environment variables. Error output lists variable names only, never values. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }
  return result.data;
}
