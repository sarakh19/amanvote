/**
 * Contract types mirroring docs/openapi.yaml. Enum and error-code lists are verified by
 * `npm run check:contracts`. Do not change without contract-owner approval.
 */

export const ROLES = ['SUPER_ADMIN', 'ADMIN', 'VOTER'] as const;
export type Role = (typeof ROLES)[number];

export const ORGANIZATION_TYPES = ['COMPANY', 'COMMUNITY', 'ASSOCIATION'] as const;
export type OrganizationType = (typeof ORGANIZATION_TYPES)[number];

export const BILLING_MODELS = ['PAID', 'FREE'] as const;
export type BillingModel = (typeof BILLING_MODELS)[number];

export const ORGANIZATION_STATUSES = ['ACTIVE', 'SUSPENDED'] as const;
export type OrganizationStatus = (typeof ORGANIZATION_STATUSES)[number];

export const ELECTION_STATUSES = ['UPCOMING', 'ACTIVE', 'CLOSED'] as const;
export type ElectionStatus = (typeof ELECTION_STATUSES)[number];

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

/** UUID string. */
export type Id = string;
/** ISO 8601 UTC timestamp string. */
export type IsoDateTime = string;

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiErrorBody {
  success: false;
  error: { code: ErrorCode; message: string; details?: Record<string, unknown> };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiErrorBody;

export interface HealthData {
  status: 'ok';
  service: 'amanvote-backend';
}

export interface AuthUser {
  id: Id;
  fullName: string;
  role: Role;
  organizationId: Id | null;
}

export interface OtpChallengeData {
  requiresOtp: true;
  challengeId: Id;
  expiresIn: number;
  attemptsRemaining: number;
  maskedPhone: string;
}

export interface TokenLoginData {
  requiresOtp: false;
  token: string;
  user: AuthUser;
}

export type LoginData = OtpChallengeData | TokenLoginData;

export interface AuthTokenData {
  token: string;
  user: AuthUser;
}

export interface Organization {
  id: Id;
  name: string;
  type: OrganizationType;
  billingModel: BillingModel;
  status: OrganizationStatus;
  createdAt: IsoDateTime;
}

export interface Election {
  id: Id;
  title: string;
  startAt: IsoDateTime;
  endAt: IsoDateTime;
  timezone: string;
  status: ElectionStatus;
}

export interface Candidate {
  id: Id;
  fullName: string;
  description: string;
  photoUrl: string | null;
}

export interface Voter {
  id: Id;
  fullName: string;
  username: string;
  nationalId: string | null;
  phoneNumber: string | null;
  hasVoted: boolean;
}

export interface Dashboard {
  eligibleVoters: number;
  votedCount: number;
  notVotedCount: number;
  /** 0–100 */
  participationRate: number;
  candidateCount: number;
}

export interface ImportResult {
  importedCount: number;
  skippedCount: number;
  errors: Array<{ row: number; message: string }>;
}

export interface ElectionResults {
  electionId: Id;
  totalVotes: number;
  candidates: Array<{ id: Id; fullName: string; voteCount: number; percentage: number }>;
}

export interface VoteStatus {
  hasVoted: boolean;
}

/** PROPOSED (x-pending-approval in openapi.yaml). */
export interface AdminDashboard {
  election: Election | null;
  stats: Dashboard;
}

/** PROPOSED (x-pending-approval in openapi.yaml). Organization-level data only. */
export interface SuperAdminDashboard {
  organizationCount: number;
  activeOrganizationCount: number;
  suspendedOrganizationCount: number;
  adminCount: number;
  organizationsByType: Record<OrganizationType, number>;
}

export interface AdminAccount {
  id: Id;
  fullName: string;
  username: string;
  phoneNumber: string;
  role: 'ADMIN';
  organizationId: Id;
}

/** PROPOSED (x-pending-approval in openapi.yaml). */
export interface SendCredentialsResult {
  requestedCount: number;
  sentCount: number;
  failedCount: number;
  failures: Array<{ voterId: Id; code: 'SMS_DELIVERY_FAILED' }>;
}

/** PROPOSED (x-pending-approval in openapi.yaml). */
export interface ResetPasswordResult {
  voterId: Id;
  smsStatus: 'SENT';
}

/** error.details metadata (OTP and validation errors). */
export interface ApiErrorDetails {
  attemptsRemaining?: number;
  retryAfterSeconds?: number;
  reason?: string;
  issues?: Array<{ path: string; message: string }>;
}
