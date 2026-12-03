# AmanVote — Master project foundation instructions

## Mission
Act as lead architect and DevOps engineer. Prepare actual files, reproducible scaffolding, contracts and Git branches for three developers. Do not implement full business features yet. Repository: https://github.com/sarakh19/amanvote.git. Inspect origin, status, existing files and permissions first. Preserve existing work. Use setup/project-foundation; no force push, destructive commands, deployment or remote changes without approval.

## Product
Arabic RTL multi-tenant election platform. Tagline: صوتك أمانة، وخصوصيتك حق. COMPANY uses PAID service; COMMUNITY and ASSOCIATION use FREE service. Voting always free. Payment processing deferred. Use synthetic data only.

Roles: SUPER_ADMIN manages organizations, their type/status and admin accounts, but cannot access election details, candidates, voters, participation, ballots or results. ADMIN manages only own organization: schedule elections, add/edit/delete candidates (name, description, photo URL), import eligible voters, send/reset credentials, view participation, export Excel and view aggregate results after closing. VOTER logs in, verifies OTP, views eligible elections and countdown, selects one candidate, confirms once, sees success and aggregate results after closing. Freeze election schedule, eligibility and candidates at start. No public registration. No role may see individual voter choices through application APIs.

## Authentication and SMS
Excel headers: national_id, full_name, phone_number. Preserve strings, normalize E.164, validate rows and duplicates. Generate globally unique usernames and secure random passwords; bcrypt hash; deliver credentials by SMS. Never persist plaintext credentials. Failed delivery requires authorized regeneration. Voter login with password triggers six-digit cryptographically random SMS OTP; 120 seconds validity, two attempts per challenge, atomic enforcement, single use, resend invalidates prior challenge, 60-second cooldown, account/IP issuance limits. Store keyed hashes using OTP_SECRET. Issue JWT only after OTP success. Admin/Super Admin password login for MVP; stronger admin authentication future. Reset invalidates sessions without resetting participation. SMS_PROVIDER mock or twilio; explicit demo mode, no silent production fallback. No real SMS during initialization. SMS proves phone access, not identity; password and OTP sent to same phone are not independent factors.

## Stack (proposed pins, verify before approval)
Node 22.16.0; npm 10.9.2; TypeScript 5.8.3; React/react-dom 19.1.0; Vite 6.3.5; Tailwind 3.4.17; react-router-dom 7.6.2; Axios 1.9.0; lucide-react 0.511.0; Express 5.1.0; Prisma CLI/client 6.9.0; Zod 3.25.67; ExcelJS 4.4.0; bcrypt 6.0.0; jsonwebtoken 9.0.2. PostgreSQL on Neon; Vercel frontend; Render backend; GitHub Actions CI. Verify availability, peer dependencies and security using npm metadata and audit. Propose exact compatible pins for Helmet, cors, express-rate-limit, Multer, Twilio SDK, dotenv, tsx, ESLint, Prettier, type definitions, Vite React plugin, PostCSS, Autoprefixer, Vitest, Supertest, Playwright and any orchestration dependency. Ask approval for changes; no latest/caret/tilde, no audit fix --force. npm only, separate frontend/backend lockfiles, root orchestration without conflicting workspace strategy, strict TS, ESM, npm ci. Postman for API tests; Draw.io for diagrams; VS Code, Claude Code, Codex for development.

## Repository structure
Create frontend/{public,src/{assets,components/{common,forms,layout},layouts,features/{auth,voting,elections,candidates,voters,organizations,results},pages/{public,auth,voter,admin,super-admin},services,context,hooks,routes,types,utils},tests}; backend/{prisma/{migrations},src/{config,controllers,routes,services,middleware,schemas,utils,types},tests}; scripts/; .github/workflows/; .vscode/; docs/. Create frontend App.tsx, main.tsx, index.css, index.html, Vite/Tailwind/PostCSS/TS configs, package.json and lockfile. Backend app.ts/server.ts, TS config, package.json and lockfile, prisma/schema.prisma and seed scaffold. Root README.md, AGENTS.md, CLAUDE.md, package.json, .gitignore, .gitattributes, .editorconfig, .nvmrc, .node-version, .npmrc, .prettierrc.json. Add CI, PR template, CODEOWNERS (verified usernames only), VS Code settings/extensions. Use .gitkeep only where needed.

Keep this file as canonical specification at docs/AMANVOTE_MASTER.md. Do not duplicate product specifications into many Markdown files. Append verified dependency pins, decisions, role instructions, setup/deployment details and handoff status here. Machine-readable openapi.yaml, Prisma schema, scripts and configs remain separate functional files. README is a short onboarding pointer. AGENTS.md instructs agents to read this master file and follow their assigned role; CLAUDE.md imports @AGENTS.md. Scoped agent files may reference root rules and ownership only.

## Database contract
UUID identifiers, camelCase fields, UTC timestamps. Enums Role SUPER_ADMIN/ADMIN/VOTER; OrganizationType COMPANY/COMMUNITY/ASSOCIATION; BillingModel PAID/FREE; OrganizationStatus ACTIVE/SUSPENDED. Election status derived from server time UPCOMING/ACTIVE/CLOSED.

- Organization: id, name, type, billingModel, status, createdAt, updatedAt.
- User: id, organizationId nullable, fullName, username globally unique, nationalId nullable, phoneNumber nullable, passwordHash, role, isActive, tokenVersion, createdAt, updatedAt.
- Election: id, organizationId, title, startAt, endAt, timezone, createdAt, updatedAt.
- Candidate: id, organizationId, electionId, fullName, description, photoUrl nullable.
- VoterParticipation: id, organizationId, electionId, userId, hasVoted default false; unique electionId/userId.
- Ballot: random UUID id, organizationId, electionId, candidateId; no voter identifiers or precise vote timestamps.
- OtpChallenge: id, userId, codeHash, expiresAt, attempts default 0, consumedAt nullable, invalidatedAt nullable, createdAt.
- AuditLog: id, actorId nullable, organizationId nullable, action, createdAt; no choices.
- SmsDelivery: id, userId, purpose, status, providerMessageId nullable, createdAt; no message bodies.

Enforce tenant consistency with composite keys/FKs, unique nationalId per organization when present, role/organization checks (SUPER_ADMIN null, others required), endAt > startAt, attempts 0–2, appropriate indexes, safe deletion restrictions. Document Mermaid ERD here. Validate and generate Prisma client; no shared Neon migrations/reset during initialization. Database developer owns migration SQL and seed. Seed fictional organizations (one per type), one admin and election each, four candidates each, synthetic eligible voters, one super admin; mock SMS only.

Voting transaction: authenticate, check current account/org status, tenant, server time, eligibility and candidate membership; conditional update hasVoted=false to true requiring exactly one affected row; insert ballot; commit both or roll back. Test concurrent duplicate requests. No direct User–Ballot relationship. Separate tables do not guarantee anonymity against privileged DB operators or timing correlation.

## API contract
Base /api. JSON success {success:true,data:{...}}; error {success:false,error:{code,message}}. UUIDs, camelCase, ISO8601 UTC; default display Asia/Riyadh. XLSX downloads binary. Create OpenAPI 3.0.3 with full request/response schemas, roles and HTTP statuses; resolve ambiguities with owner before freezing.

GET /health -> data {status:"ok",service:"amanvote-backend"}; do not claim DB connectivity unless tested.
POST /auth/login {username,password}; voter data {requiresOtp:true,challengeId,expiresIn:120,attemptsRemaining:2,maskedPhone}; admin data {requiresOtp:false,token,user:{id,fullName,role,organizationId}}.
POST /auth/verify-otp {challengeId,code} -> {token,user}; POST /auth/resend-otp {challengeId} -> new challenge fields; GET /auth/me.

SUPER_ADMIN:
- GET /super-admin/dashboard; GET/POST /super-admin/organizations; PATCH /super-admin/organizations/:id; POST /super-admin/organizations/:id/admins.
- Organization create {name,type,billingModel}; admin create {fullName,username,phoneNumber,password}.

ADMIN:
- GET /admin/dashboard; GET/POST /admin/elections; PATCH /admin/elections/:id. Election create {title,startAt,endAt,timezone}.
- GET/POST /admin/elections/:id/candidates; PATCH/DELETE /admin/candidates/:id. Candidate create {fullName,description,photoUrl}.
- GET /admin/elections/:id/voters; POST /admin/elections/:id/voters/import (multipart field file); POST /admin/elections/:id/voters/send-credentials; POST /admin/voters/:id/reset-password.
- GET /admin/elections/:id/export/all; /export/voted; /export/not-voted; GET /admin/elections/:id/results.

VOTER:
- GET /elections/current (array of eligible elections); GET /elections/:id/candidates; GET /elections/:id/vote/status; POST /elections/:id/vote {candidateId} -> {hasVoted:true}; GET /elections/:id/results.

Common data: Organization {id,name,type,billingModel,status,createdAt}; Election {id,title,startAt,endAt,timezone,status}; Candidate {id,fullName,description,photoUrl}; Voter {id,fullName,username,nationalId,phoneNumber,hasVoted}; Dashboard {eligibleVoters,votedCount,notVotedCount,participationRate,candidateCount} (percentage 0–100); Import {importedCount,skippedCount,errors:[{row,message}]}; Results {electionId,totalVotes,candidates:[{id,fullName,voteCount,percentage}]}. Handle zero votes and ties. Define dashboard election selection, SMS send request/results, OTP error metadata and all remaining response shapes before parallel work.

Errors: INVALID_CREDENTIALS, OTP_INVALID, OTP_EXPIRED, OTP_ATTEMPTS_EXCEEDED, OTP_RATE_LIMITED, UNAUTHORIZED, FORBIDDEN, ORGANIZATION_SUSPENDED, VALIDATION_ERROR, NOT_FOUND, ELECTION_NOT_ACTIVE, RESULTS_NOT_AVAILABLE, ALREADY_VOTED, NOT_ELIGIBLE, INVALID_CANDIDATE, SMS_DELIVERY_FAILED, INTERNAL_ERROR.

## Design and scaffolding
Primary #163D33, gold #DDC48D, secondary #367A60, background #F7F6F0; Cairo Arabic, Inter English. Arabic RTL, mobile-first, high contrast, elderly accessibility, 18–20px voter text, 26–32px headings, 56–64px buttons. Shared components Button, Input, Card, Modal, Alert, Badge, Navbar, Sidebar, DataTable, CandidateCard, Countdown, OTPInput, loading/empty/error states. Initialize minimal working React/Vite/Tailwind page, router, Axios client, contract types. Backend minimal Express app/server, env validation, Helmet, restricted CORS, body limits, error handler, Prisma config and health endpoint only. No full features in foundation.

## Environment
Frontend port 5173, backend 5000. frontend/.env.example: VITE_API_URL=http://localhost:5000/api. backend/.env.example: PORT=5000, NODE_ENV=development, DATABASE_URL=, DIRECT_URL=, JWT_SECRET=, OTP_SECRET=, FRONTEND_URL=http://localhost:5173, SMS_PROVIDER=mock, TWILIO_ACCOUNT_SID=, TWILIO_AUTH_TOKEN=, TWILIO_FROM_NUMBER=. Never commit real env files or expose secrets in VITE_ variables. Ignore node_modules, builds, coverage, logs, test artifacts, private keys, real voter imports and credential exports; retain lockfiles and migrations. Separate runtime/migration DB credentials where possible.

## Security rules
Derive tenant from authenticated user, scope every query, enforce role and tenant on server, never trust client tenant ID. Verify JWT signature/expiry/tokenVersion and current account status. Rate limit login/OTP; validate input, upload size and format; prevent spreadsheet formula injection; HTTPS/TLS, least privilege, no sensitive logs, data minimization, backups and incident response. No candidate counts before close. No real election claims: independent security/privacy/accessibility/load review required.

## Team instructions (read assigned section)
All agents inspect branch/status, read this file and AGENTS.md, follow approved pins/contracts, work only owned paths, ask before changing contracts, never commit secrets, disable security, overwrite others, force push, deploy or merge main. Run build/typecheck/tests and report changed files, results and blockers.

### Frontend — feature/frontend
Own frontend/ only. Build public landing, login/OTP (server authoritative expiry/attempts), role guards, memory-only token for MVP, voter countdown/candidate selection/confirmation/success/results, admin election/candidate/voter/Excel/SMS/reset dashboards, super admin organization dashboard only. Central Axios client; explicit mock adapter during development, real API in production. Responsive RTL, accessible. Commit frontend only.

### Backend — feature/backend
Own backend/src/, backend/tests/, backend package/config files. Layered routes/controllers/services/middleware/schemas. Implement all API endpoints, SMS provider abstraction, auth/OTP, role/tenant checks, ExcelJS import/export, transactional voting, result aggregation, audit logs without choices, tests. Coordinate Prisma changes with DB owner. Commit owned files only.

### Database — feature/database
Own backend/prisma/ only. Validate baseline schema, implement reviewed migrations/constraints/indexes, synthetic seed, Neon development branch and DB tests. Share schema changes early; coordinate package changes with backend. Never reset shared DB. Commit owned files only.

### Integration — integration
Project lead owns shared docs/root/scripts/CI. Review PRs, synchronize approved schema changes, resolve conflicts with owners, run all tests and prepare release. Merge DB then backend then frontend into integration; merge integration to main only after approval and passing tests.

## Git workflow
Foundation branch first. Inspect and preserve existing branches. After local checks request approval to push and merge foundation into main. Then create integration and feature/frontend, feature/backend, feature/database from identical approved main commit; record SHA. Push only with authorization. Feature PRs target integration. No force push, hard reset, branch deletion or direct feature push to main. Document branch protection (PR, CI, review, block force push/deletion); do not claim enabled unless verified. Team onboarding: git clone repository; cd amanvote; git switch assigned branch; npm run setup; npm run doctor. Conventional commits feat/fix/docs/chore/test/refactor/ci.

## Scripts and CI
Create cross-platform scripts/setup.mjs, doctor.mjs, check-contracts.mjs. Root commands setup, doctor, dev:frontend, dev:backend, dev, build, build:frontend, build:backend, typecheck, lint, format:check, test, check:contracts, db:validate, db:generate. Setup checks versions, npm ci, creates missing env files without overwrite, generates Prisma client; no migrations automatically. Doctor checks Git/origin/branch, versions, dependencies, env presence, ports, schema without printing secrets. Contract checker validates machine-readable contracts and reports actual coverage. CI on PRs to integration/main: pinned Node/npm, npm ci, Prisma validate/generate, builds, typecheck, lint, tests. Dedicated test DB only, no production credentials. Document migration and seed commands separately.

## Deployment (documentation only)
Vercel repo sarakh19/amanvote root frontend, Vite, npm run build, dist, VITE_API_URL. SPA routing fallback. Render amanvote-backend root backend, Node, build npm ci && npx prisma generate && npm run build, start npm start, process.env.PORT, bind 0.0.0.0, health /api/health. Neon existing project, dedicated development branch, runtime and migration URLs, approved migration/recovery procedure. No deployment during setup.

## Acceptance tests
Track ID, preconditions, steps, expected result, owner, actual status. Initial NOT_IMPLEMENTED/NOT_RUN. Test organization/admin creation and suspension, cross-tenant denial, super admin election-data denial, election/candidate management, Excel invalid/duplicate rows, SMS delivery, valid/invalid login, OTP 120s expiry/two attempts/reuse/resend/rate limits, unauthorized/ineligible/invalid candidate votes, before/after time rejection, concurrent duplicate voting, transaction rollback, results hidden before close, correct aggregates/ties/zero votes, exports, mobile RTL/accessibility, deployment smoke tests. No false pass claims.

## Future roadmap
Payments/subscriptions, independent digital identity, face verification/liveness with privacy safeguards, voice assistance, anomaly detection, Redis/BullMQ, cryptographic voting, security audits, analytics, languages, monitoring, scalable infrastructure. Do not implement now.

## Execution and handoff
Inspect repo and environment; create foundation branch; verify pins and request approval for unresolved versions/contracts; create files and scaffolds; validate actual npm ci, builds, typechecks, Prisma validate/generate, frontend/backend startup and health, CI syntax, secret exclusion and references. Continue safe reversible local work while awaiting approvals where possible. Append handoff here: tree, changed files, exact pins and verification, audit findings, test/build results, Git status and SHA, blockers, pending approvals, team commands, decisions, unimplemented features. Request approval before remote push/merge and branch creation. Do not mark production-ready. Start now; perform actual work rather than only planning.

---

# Appendices — maintained by the integration lead

## A. Dependency pins (verified 2026-12-03 against the npm registry)

Toolchain: Node **22.16.0**, npm **10.9.2** (`.nvmrc`, `.node-version`, `engines`, `packageManager`,
`engine-strict=true`). Lockfiles were generated with exactly this toolchain. Root `package.json` has no
dependencies and no workspaces; `scripts/*.mjs` use Node built-ins only.

**Spec pins (all exist on npm; engines compatible with Node 22.16.0):** typescript 5.8.3, react /
react-dom 19.1.0, vite 6.3.5, tailwindcss 3.4.17, react-router-dom 7.6.2, axios 1.9.0, lucide-react
0.511.0, express 5.1.0, prisma / @prisma/client 6.9.0, zod 3.25.67, exceljs 4.4.0, bcrypt 6.0.0,
jsonwebtoken 9.0.2. **Status: in use, but see Appendix B — several have published vulnerabilities.**

**Proposed supplementary pins — PENDING APPROVAL** (rule: newest release in the major line that is
compatible with Vite 6 / TS 5.8 / Node 22.16):

| Package | Pin | Where | Why this line |
|---|---|---|---|
| helmet | 8.3.0 | backend | current major |
| cors | 2.8.6 | backend | only maintained line |
| express-rate-limit | 8.7.5 | backend | Express 5 peer OK, IPv6 subnet keying |
| multer | 2.5.0 | backend | 2.x fixes 1.x CVEs |
| twilio | 5.13.1 | backend | conservative (6.x needs Node ≥20 and is newer; either works) |
| dotenv | 16.6.1 | backend | 17.x logs to stdout by default |
| tsx | 4.23.15 | backend | dev runner |
| @apidevtools/swagger-parser | 10.1.1 | backend (dev) | OpenAPI validation in `check:contracts` |
| eslint / @eslint/js | 9.39.5 | both | ESLint 10 not yet supported by all plugins. **npm marks 9.x EOL → decide on 10.x** |
| typescript-eslint | 8.74.0 | both | supports TS 5.8 |
| eslint-plugin-react-hooks | 5.2.0 | frontend | flat-config compatible |
| eslint-plugin-react-refresh | 0.4.26 | frontend | |
| globals | 16.5.0 | both | |
| prettier | 3.10.2 | both | |
| @vitejs/plugin-react | 4.7.0 | frontend | 5.x+ needs Node ≥22.12/Vite 7-8 line; 4.x supports Vite 6 |
| postcss / autoprefixer | 8.5.34 / 10.7.1 | frontend | Tailwind 3 pipeline |
| vitest | 3.2.7 | both | Vite 6 compatible — **see Appendix B (critical advisory)** |
| supertest / @types/supertest | 7.3.2 / 6.0.3 | backend | |
| @playwright/test | 1.65.2 | frontend | browsers NOT installed by setup |
| jsdom | 26.1.0 | frontend | 27.x needs Node ≥22.12 (fine) but 26 is sufficient |
| @testing-library/react / dom | 16.3.3 / 10.4.2 | frontend | |
| @testing-library/jest-dom | 6.10.0 | frontend | **npm deprecates 6.10.0 → propose 6.9.1** |
| @types/node | 22.20.7 | both | matches Node 22 |
| @types/express / cors / multer / bcrypt / jsonwebtoken | 5.0.6 / 2.8.19 / 2.3.0 / 6.0.0 / 9.0.10 | backend | |
| @types/react / react-dom | 19.1.17 / 19.1.11 | frontend | match React 19.1 |

No orchestration dependency is used (`scripts/dev.mjs` replaces `concurrently`).

## B. `npm audit` findings (2026-12-03, from lockfiles) — upgrades PENDING APPROVAL

Nothing was changed; `npm audit fix --force` was not run.

| Package (pin) | Severity | Scope | Minimal compatible fix (proposed) |
|---|---|---|---|
| axios 1.9.0 | high (many: DoS, SSRF/NO_PROXY bypass, prototype-pollution gadgets, header injection) | frontend runtime | **1.22.0** (same major) |
| react-router-dom 7.6.2 | high (open redirect/XSS, ReDoS; several SSR-only) | frontend runtime | **7.18.7** (same major) |
| vite 6.3.5 | high (dev-server arbitrary file read, Windows `fs.deny` bypass) | dev server | **6.4.6** (same major) |
| zod 3.25.67 | high (memory exhaustion on oversized constrained collections, <4.6.6) | backend runtime | no patched 3.x → **zod 4.x (breaking)**; interim mitigation: body limit 100 kb (already set) + max array sizes in schemas |
| vitest 3.2.7 (tinypool, @vitest/mocker) | critical / moderate | dev only | **4.1.12** (peer vite ^6 OK) — verify config compatibility |
| exceljs 4.4.0 → uuid 8.3.2 | moderate (buffer bounds in v3/v5/v6 with `buf`) | backend runtime | no exceljs fix; exceljs uses v4 without `buf` → likely not reachable; consider `overrides` uuid ≥11.1.1 after review |

## C. Decisions and pending approvals

Decided in foundation (reversible):
- Branch `setup/project-foundation`; remote `origin` = github.com/sarakh19/amanvote (empty, private at inspection; nothing to preserve).
- OpenAPI lives at `docs/openapi.yaml` (3.0.3). Contract checker: `scripts/check-contracts.mjs`.
- List responses use named arrays inside `data` (e.g. `data.elections`), keeping `data` an object.
- `ElectionStatus` is never stored. `SmsPurpose` (CREDENTIALS, PASSWORD_RESET, OTP) and `SmsStatus` (QUEUED, SENT, FAILED) are Prisma enums.
- Backend feature routers declare full `/api`-relative paths so coverage can be measured.
- Frontend token is memory-only; mock adapter must be passed explicitly to `createApiClient` and is rejected in production builds.
- Backend refuses `SMS_PROVIDER=mock` when `NODE_ENV=production`; `setup` generates local random `JWT_SECRET`/`OTP_SECRET` only when creating a new `backend/.env`.

**Pending owner approval** (marked `x-pending-approval` in OpenAPI):
1. Admin dashboard election selection rule (`?electionId=` else ACTIVE → next UPCOMING → latest CLOSED) and shape `{election, stats}`.
2. Super-admin dashboard shape (organization counts only).
3. send-credentials request `{voterIds?}` / result `{requestedCount, sentCount, failedCount, failures[]}`; each send regenerates the password.
4. reset-password result `{voterId, smsStatus}`; SMS failure → 502 `SMS_DELIVERY_FAILED`.
5. OTP errors: `OTP_INVALID`/`OTP_EXPIRED`/`OTP_ATTEMPTS_EXCEEDED` → 401 with `details.attemptsRemaining`; `OTP_RATE_LIMITED` → 429 with `details.retryAfterSeconds` + `Retry-After`.
6. Frozen-election edits → 409 `VALIDATION_ERROR` with `details.reason="ELECTION_FROZEN"` (or add a new error code).
7. `/elections/current` returns `data.elections` (all statuses the voter is eligible for).
8. Explicit SMS demo-mode flag for a production-like demo (currently impossible by design).
9. All Appendix A supplementary pins and all Appendix B upgrades.
10. CODEOWNERS usernames for the three developers (only `@sarakh19` verified).

## D. Database

```mermaid
erDiagram
  Organization ||--o{ User : "has (null for SUPER_ADMIN)"
  Organization ||--o{ Election : owns
  Organization ||--o{ AuditLog : "scoped"
  Election ||--o{ Candidate : "(electionId, organizationId)"
  Election ||--o{ VoterParticipation : "(electionId, organizationId)"
  Election ||--o{ Ballot : "(electionId, organizationId)"
  User ||--o{ VoterParticipation : "(userId, organizationId)"
  Candidate ||--o{ Ballot : "(candidateId, electionId, organizationId)"
  User ||--o{ OtpChallenge : has
  User ||--o{ SmsDelivery : has
  User ||--o{ AuditLog : "actor (nullable)"
```

There is deliberately **no** User–Ballot relation. Composite foreign keys force candidate, participation
and ballot rows to share the election's organization. `prisma validate` passes (Prisma 6.9.0).

**Required SQL constraints for the first reviewed migration** (database owner; Prisma cannot express them):
- `User`: `CHECK ((role = 'SUPER_ADMIN' AND "organizationId" IS NULL) OR (role <> 'SUPER_ADMIN' AND "organizationId" IS NOT NULL))`
- `Election`: `CHECK ("endAt" > "startAt")`
- `OtpChallenge`: `CHECK (attempts BETWEEN 0 AND 2)`
- `Organization`: `CHECK ((type = 'COMPANY' AND "billingModel" = 'PAID') OR (type <> 'COMPANY' AND "billingModel" = 'FREE'))`
- Review: random UUIDs for `Ballot.id` (Prisma `uuid()` v4) — physical insertion order may still correlate with time; document residual risk.

Commands (database owner only; never against shared/production branches; not run during foundation):
- `npm --prefix backend run db:migrate:dev -- --name <name>` (dev branch, uses `DIRECT_URL`)
- `npm --prefix backend run db:migrate:deploy` (approved procedure only)
- `AMANVOTE_ALLOW_SEED=1 npm --prefix backend run db:seed` (scaffold — not implemented yet)

## E. Scripts and environment

Root: `setup`, `doctor`, `dev`, `dev:frontend`, `dev:backend`, `build`, `build:frontend`, `build:backend`,
`typecheck`, `lint`, `format:check`, `test`, `check:contracts`, `db:validate`, `db:generate`.
`setup` fails on toolchain mismatch (local-only override: `AMANVOTE_ALLOW_VERSION_MISMATCH=1`), runs
`npm ci` per package, creates missing `.env` files without overwriting, generates the Prisma client, never
migrates. `doctor` is read-only and prints variable names only, never values.

## F. Git workflow and branch protection

Planned (after approval): push `setup/project-foundation` → merge into `main` → create `integration`,
`feature/frontend`, `feature/backend`, `feature/database` from the same `main` SHA (record it here).
Recommended protection for `main` and `integration`: PR required, CI required (`Backend`, `Frontend`,
`No env files or secrets committed`), ≥1 review, CODEOWNERS review, block force push and deletion.
**Status: NOT enabled / NOT verified** (GitHub settings are a remote change requiring approval).

## G. Deployment (documentation only — nothing deployed)

- Vercel: root `frontend`, framework Vite, build `npm run build`, output `dist`, env `VITE_API_URL`; SPA fallback in `frontend/vercel.json`.
- Render `amanvote-backend`: root `backend`, build `npm ci && npx prisma generate && npm run build`, start `npm start`, binds `0.0.0.0:$PORT`, health `/api/health`; `engines.node` 22.16.0.
- Neon: existing project, dedicated development branch; pooled `DATABASE_URL` for runtime, direct `DIRECT_URL` for migrations; separate roles where possible.

## H. Acceptance tests

| ID | Area | Expected | Owner | Status |
|---|---|---|---|---|
| AT-01 | Org create/suspend; suspension blocks org logins | per spec | BE | NOT_IMPLEMENTED |
| AT-02 | Admin creation by super admin | per spec | BE | NOT_IMPLEMENTED |
| AT-03 | Cross-tenant access denied (404/403) | per spec | BE | NOT_IMPLEMENTED |
| AT-04 | Super admin denied election/voter/result data | per spec | BE | NOT_IMPLEMENTED |
| AT-05 | Election + candidate CRUD; frozen after start | per spec | BE/FE | NOT_IMPLEMENTED |
| AT-06 | Excel import: invalid rows, duplicates, E.164, formula injection | per spec | BE | NOT_IMPLEMENTED |
| AT-07 | Credential SMS delivery + failure → regeneration | per spec | BE | NOT_IMPLEMENTED |
| AT-08 | Valid/invalid login (no user enumeration) | per spec | BE/FE | NOT_IMPLEMENTED |
| AT-09 | OTP 120 s expiry, 2 attempts, single use, resend invalidates, 60 s cooldown, rate limits | per spec | BE | NOT_IMPLEMENTED |
| AT-10 | Unauthorized / ineligible / invalid-candidate votes rejected | per spec | BE | NOT_IMPLEMENTED |
| AT-11 | Votes before start / after end rejected (server time) | per spec | BE | NOT_IMPLEMENTED |
| AT-12 | Concurrent duplicate votes → exactly one ballot | per spec | BE/DB | NOT_IMPLEMENTED |
| AT-13 | Vote transaction rollback (no ballot without participation flag and vice versa) | per spec | BE/DB | NOT_IMPLEMENTED |
| AT-14 | Results hidden before close | per spec | BE | NOT_IMPLEMENTED |
| AT-15 | Correct aggregates, ties, zero votes | per spec | BE | NOT_IMPLEMENTED |
| AT-16 | Exports all/voted/not-voted | per spec | BE | NOT_IMPLEMENTED |
| AT-17 | Mobile RTL + accessibility (text sizes, contrast, keyboard) | per spec | FE | NOT_IMPLEMENTED |
| AT-18 | Deployment smoke tests | per spec | Lead | NOT_RUN |
| F-01 | Foundation: `GET /api/health` contract payload, security headers, CORS restriction, error envelope, env validation | 10 backend tests | Lead | PASS (2026-12-03, local, Node 22.16.0) |
| F-02 | Foundation: landing page RTL render, 404 route, API client token/adapter | 3 frontend tests | Lead | PASS (2026-12-03, local) |

## I. Handoff status — 2026-12-03 (foundation, NOT production-ready)

**Git:** local repo initialised on `setup/project-foundation`, `origin` set; one local commit (SHA via
`git log -1`). Nothing pushed; no `main`/`integration`/feature branches created yet (awaiting approval).

**Verified locally on Node 22.16.0 / npm 10.9.2** (portable, checksum-verified official build):
lockfiles generated (backend 541, frontend 408 packages); backend `npm ci` OK; `prisma validate` OK;
Prisma client types generated by postinstall; backend build, typecheck, lint, format:check, tests (10/10)
OK; backend started on 0.0.0.0:5000, `/api/health` → contract payload; production + mock SMS refused;
frontend `npm ci`, build, typecheck, lint, format:check, tests (3/3) OK; Vite dev server on 5173 OK;
`check:contracts` 0 failures (coverage 1/31 — only health); CI YAML parses; engine-strict rejects
Node 24 / npm 11; `doctor` runs.

**Not verified / blockers:**
- Machine disk C: is full (≈0–300 MB free). `prisma generate` engine copy failed (ENOSPC); `npm run setup` end-to-end NOT run; installed `node_modules` were removed afterwards to return space. Free ≥2 GB, install Node 22.16.0, then `npm run setup && npm run doctor`.
- CI not run on GitHub (nothing pushed). Branch protection not configured.
- Audit findings in Appendix B unresolved (approval needed).
- No Neon connection tested; no migrations; seed not implemented.

**Not implemented (by design):** all business endpoints, auth/OTP, SMS providers, Excel import/export,
voting transaction, results, all UI beyond landing/404, shared components other than `Button`,
migrations, seed data, Playwright browser install.

**Team commands:** `git clone https://github.com/sarakh19/amanvote.git && cd amanvote && git switch <branch> && npm run setup && npm run doctor`.
