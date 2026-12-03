-- CreateEnum
CREATE TYPE "Role" AS ENUM ('SUPER_ADMIN', 'ADMIN', 'VOTER');

-- CreateEnum
CREATE TYPE "OrganizationType" AS ENUM ('COMPANY', 'COMMUNITY', 'ASSOCIATION');

-- CreateEnum
CREATE TYPE "BillingModel" AS ENUM ('PAID', 'FREE');

-- CreateEnum
CREATE TYPE "OrganizationStatus" AS ENUM ('ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "SmsPurpose" AS ENUM ('CREDENTIALS', 'PASSWORD_RESET', 'OTP');

-- CreateEnum
CREATE TYPE "SmsStatus" AS ENUM ('QUEUED', 'SENT', 'FAILED');

-- CreateTable
CREATE TABLE "Organization" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "type" "OrganizationType" NOT NULL,
    "billingModel" "BillingModel" NOT NULL,
    "status" "OrganizationStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "organizationId" UUID,
    "fullName" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "nationalId" TEXT,
    "phoneNumber" TEXT,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "tokenVersion" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Election" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "startAt" TIMESTAMPTZ(3) NOT NULL,
    "endAt" TIMESTAMPTZ(3) NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Riyadh',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Election_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Candidate" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "electionId" UUID NOT NULL,
    "fullName" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "photoUrl" TEXT,

    CONSTRAINT "Candidate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VoterParticipation" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "electionId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "hasVoted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "VoterParticipation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Ballot" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "electionId" UUID NOT NULL,
    "candidateId" UUID NOT NULL,

    CONSTRAINT "Ballot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OtpChallenge" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "consumedAt" TIMESTAMPTZ(3),
    "invalidatedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OtpChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" UUID NOT NULL,
    "actorId" UUID,
    "organizationId" UUID,
    "action" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SmsDelivery" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "purpose" "SmsPurpose" NOT NULL,
    "status" "SmsStatus" NOT NULL,
    "providerMessageId" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SmsDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Organization_status_idx" ON "Organization"("status");

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE INDEX "User_organizationId_role_idx" ON "User"("organizationId", "role");

-- CreateIndex
CREATE UNIQUE INDEX "User_id_organizationId_key" ON "User"("id", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "User_organizationId_nationalId_key" ON "User"("organizationId", "nationalId");

-- CreateIndex
CREATE INDEX "Election_organizationId_startAt_idx" ON "Election"("organizationId", "startAt");

-- CreateIndex
CREATE UNIQUE INDEX "Election_id_organizationId_key" ON "Election"("id", "organizationId");

-- CreateIndex
CREATE INDEX "Candidate_electionId_idx" ON "Candidate"("electionId");

-- CreateIndex
CREATE UNIQUE INDEX "Candidate_id_electionId_organizationId_key" ON "Candidate"("id", "electionId", "organizationId");

-- CreateIndex
CREATE INDEX "VoterParticipation_organizationId_electionId_hasVoted_idx" ON "VoterParticipation"("organizationId", "electionId", "hasVoted");

-- CreateIndex
CREATE INDEX "VoterParticipation_userId_idx" ON "VoterParticipation"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "VoterParticipation_electionId_userId_key" ON "VoterParticipation"("electionId", "userId");

-- CreateIndex
CREATE INDEX "Ballot_electionId_candidateId_idx" ON "Ballot"("electionId", "candidateId");

-- CreateIndex
CREATE INDEX "OtpChallenge_userId_createdAt_idx" ON "OtpChallenge"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_organizationId_createdAt_idx" ON "AuditLog"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_actorId_createdAt_idx" ON "AuditLog"("actorId", "createdAt");

-- CreateIndex
CREATE INDEX "SmsDelivery_userId_createdAt_idx" ON "SmsDelivery"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Election" ADD CONSTRAINT "Election_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Candidate" ADD CONSTRAINT "Candidate_electionId_organizationId_fkey" FOREIGN KEY ("electionId", "organizationId") REFERENCES "Election"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VoterParticipation" ADD CONSTRAINT "VoterParticipation_electionId_organizationId_fkey" FOREIGN KEY ("electionId", "organizationId") REFERENCES "Election"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VoterParticipation" ADD CONSTRAINT "VoterParticipation_userId_organizationId_fkey" FOREIGN KEY ("userId", "organizationId") REFERENCES "User"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ballot" ADD CONSTRAINT "Ballot_electionId_organizationId_fkey" FOREIGN KEY ("electionId", "organizationId") REFERENCES "Election"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ballot" ADD CONSTRAINT "Ballot_candidateId_electionId_organizationId_fkey" FOREIGN KEY ("candidateId", "electionId", "organizationId") REFERENCES "Candidate"("id", "electionId", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OtpChallenge" ADD CONSTRAINT "OtpChallenge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsDelivery" ADD CONSTRAINT "SmsDelivery_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------
-- Custom SQL (hand-written; Prisma cannot express these). Keep on regeneration.
-- ---------------------------------------------------------------------------

-- SUPER_ADMIN has no organization; ADMIN and VOTER must have one.
ALTER TABLE "User" ADD CONSTRAINT "User_role_organization_check"
  CHECK (("role" = 'SUPER_ADMIN' AND "organizationId" IS NULL)
      OR ("role" <> 'SUPER_ADMIN' AND "organizationId" IS NOT NULL));

ALTER TABLE "Election" ADD CONSTRAINT "Election_schedule_check"
  CHECK ("endAt" > "startAt");

ALTER TABLE "OtpChallenge" ADD CONSTRAINT "OtpChallenge_attempts_check"
  CHECK ("attempts" BETWEEN 0 AND 2);

-- COMPANY is PAID; COMMUNITY and ASSOCIATION are FREE.
ALTER TABLE "Organization" ADD CONSTRAINT "Organization_type_billing_check"
  CHECK (("type" = 'COMPANY' AND "billingModel" = 'PAID')
      OR ("type" <> 'COMPANY' AND "billingModel" = 'FREE'));

-- Recorded ballots are immutable. This does not stop the table owner or a
-- superuser, who can disable triggers.
CREATE FUNCTION "amanvote_reject_ballot_change"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Ballot rows are immutable' USING ERRCODE = 'restrict_violation';
END;
$$;

CREATE TRIGGER "Ballot_immutable_row"
  BEFORE UPDATE OR DELETE ON "Ballot"
  FOR EACH ROW EXECUTE FUNCTION "amanvote_reject_ballot_change"();

CREATE TRIGGER "Ballot_immutable_truncate"
  BEFORE TRUNCATE ON "Ballot"
  FOR EACH STATEMENT EXECUTE FUNCTION "amanvote_reject_ballot_change"();

-- Only VOTER accounts can be on an election's participation list.
CREATE FUNCTION "amanvote_require_voter_participant"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  participant_role "Role";
BEGIN
  -- FOR SHARE blocks a concurrent role change until this transaction ends.
  SELECT "role" INTO participant_role FROM "User" WHERE "id" = NEW."userId" FOR SHARE;
  IF participant_role <> 'VOTER' THEN
    RAISE EXCEPTION 'Only VOTER accounts can participate in elections'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "VoterParticipation_voter_only"
  BEFORE INSERT OR UPDATE OF "userId" ON "VoterParticipation"
  FOR EACH ROW EXECUTE FUNCTION "amanvote_require_voter_participant"();

CREATE FUNCTION "amanvote_keep_participant_role"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "VoterParticipation" WHERE "userId" = OLD."id") THEN
    RAISE EXCEPTION 'Cannot change the role of a user who is on a participation list'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "User_participant_role_locked"
  BEFORE UPDATE OF "role" ON "User"
  FOR EACH ROW WHEN (OLD."role" = 'VOTER' AND NEW."role" <> 'VOTER')
  EXECUTE FUNCTION "amanvote_keep_participant_role"();
