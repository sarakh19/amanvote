import { AppError } from './AppError.js';

/** Factories for the contract's error responses (docs/openapi.yaml components.responses). */

export const unauthorized = (message = 'Authentication required'): AppError =>
  new AppError(401, 'UNAUTHORIZED', message);

export const forbidden = (message = 'You do not have access to this resource'): AppError =>
  new AppError(403, 'FORBIDDEN', message);

/** Also used for resources of other tenants, so their existence is not revealed. */
export const notFound = (message = 'Resource not found'): AppError =>
  new AppError(404, 'NOT_FOUND', message);

export const organizationSuspended = (): AppError =>
  new AppError(403, 'ORGANIZATION_SUSPENDED', 'Organization is suspended');

/** Same response for unknown user and wrong password (no user enumeration). */
export const invalidCredentials = (): AppError =>
  new AppError(401, 'INVALID_CREDENTIALS', 'Invalid username or password');

export function validationError(path: string, message: string): AppError {
  return new AppError(400, 'VALIDATION_ERROR', 'Request validation failed', {
    issues: [{ path, message }],
  });
}

/** PROPOSED contract (x-pending-approval): 409 VALIDATION_ERROR with details.reason=ELECTION_FROZEN. */
export const electionFrozen = (): AppError =>
  new AppError(
    409,
    'VALIDATION_ERROR',
    'Election has started; its schedule and candidates are frozen',
    { reason: 'ELECTION_FROZEN' },
  );

/** 429 with details.retryAfterSeconds; the error handler also sets the Retry-After header. */
export const otpRateLimited = (retryAfterSeconds: number): AppError =>
  new AppError(429, 'OTP_RATE_LIMITED', 'Too many requests, please try again later', {
    retryAfterSeconds: Math.max(1, Math.ceil(retryAfterSeconds)),
  });

/** PROPOSED (x-pending-approval): OTP failures use HTTP 401. */
export const otpInvalid = (attemptsRemaining: number): AppError =>
  new AppError(401, 'OTP_INVALID', 'Verification code is incorrect', { attemptsRemaining });

export const otpExpired = (): AppError =>
  new AppError(401, 'OTP_EXPIRED', 'Verification code has expired; please log in again', {
    attemptsRemaining: 0,
  });

export const otpAttemptsExceeded = (): AppError =>
  new AppError(401, 'OTP_ATTEMPTS_EXCEEDED', 'Too many incorrect attempts; please log in again', {
    attemptsRemaining: 0,
  });

/** Voter is not on the election's participation list. */
export const notEligible = (): AppError =>
  new AppError(403, 'NOT_ELIGIBLE', 'You are not eligible for this election');

/** Vote outside [startAt, endAt) by server time. */
export const electionNotActive = (): AppError =>
  new AppError(409, 'ELECTION_NOT_ACTIVE', 'Voting is not open for this election');

export const alreadyVoted = (): AppError =>
  new AppError(409, 'ALREADY_VOTED', 'You have already voted in this election');

export const invalidCandidate = (): AppError =>
  new AppError(400, 'INVALID_CANDIDATE', 'Candidate does not belong to this election');

/** Results exist only after the election closes. */
export const resultsNotAvailable = (): AppError =>
  new AppError(403, 'RESULTS_NOT_AVAILABLE', 'Results are available after the election closes');

/** Never reveals credentials, codes or provider details. */
export const smsDeliveryFailed = (): AppError =>
  new AppError(502, 'SMS_DELIVERY_FAILED', 'The SMS could not be delivered');
