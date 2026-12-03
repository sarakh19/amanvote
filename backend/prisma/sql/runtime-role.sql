-- Restricted runtime role for DATABASE_URL (database owner). Migrations and seeding keep using the
-- owner role. Run as the owner of the tables, after the migrations, and again after any migration
-- that adds a table. Safe to re-run: it never changes the password or the login attribute.
--
--   cd backend && npx prisma db execute --file prisma/sql/runtime-role.sql --schema prisma/schema.prisma
--
-- The role is created unable to log in and without a password. Enable it separately, and never
-- commit the password:  ALTER ROLE amanvote_app LOGIN PASSWORD '<generated, 32+ characters>';
-- On Neon create it with this SQL, not in the console (console roles join neon_superuser).

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'amanvote_app') THEN
    CREATE ROLE amanvote_app NOLOGIN;
  END IF;
  -- Membership in any other role could silently grant more than the list below.
  IF EXISTS (
    SELECT 1 FROM pg_auth_members m JOIN pg_roles r ON r.oid = m.member
    WHERE r.rolname = 'amanvote_app'
  ) THEN
    RAISE EXCEPTION 'amanvote_app must not be a member of another role';
  END IF;
END;
$$;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM amanvote_app;
REVOKE CREATE ON SCHEMA public FROM amanvote_app;
GRANT USAGE ON SCHEMA public TO amanvote_app;

GRANT SELECT, INSERT, UPDATE
  ON "Organization", "User", "Election", "VoterParticipation", "OtpChallenge", "SmsDelivery"
  TO amanvote_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON "Candidate" TO amanvote_app;
-- Append-only.
GRANT SELECT, INSERT ON "Ballot", "AuditLog" TO amanvote_app;

COMMIT;
