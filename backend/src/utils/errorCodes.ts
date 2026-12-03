/** Canonical error codes. Must stay in sync with docs/openapi.yaml (checked by npm run check:contracts). */
export const ERROR_CODES = [
  'INVALID_CREDENTIALS',
  'OTP_INVALID',
  'OTP_EXPIRED',
  'OTP_ATTEMPTS_EXCEEDED',
  'OTP_RATE_LIMITED',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'ORGANIZATION_SUSPENDED',
  'VALIDATION_ERROR',
  'NOT_FOUND',
  'ELECTION_NOT_ACTIVE',
  'RESULTS_NOT_AVAILABLE',
  'ALREADY_VOTED',
  'NOT_ELIGIBLE',
  'INVALID_CANDIDATE',
  'SMS_DELIVERY_FAILED',
  'INTERNAL_ERROR',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];
