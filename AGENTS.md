# AGENTS.md — rules for every AI agent (Claude Code, Codex, others)

1. **Read `docs/AMANVOTE_MASTER.md` first.** It is the single source of truth (product, contracts, pins,
   workflow, handoff). Machine-readable contracts: `docs/openapi.yaml`, `backend/prisma/schema.prisma`.
2. **Identify your role** from the branch you are on and follow only that section of the master file
   ("Team instructions"):
   | Branch | Role | Owned paths |
   |---|---|---|
   | `feature/frontend` | Frontend | `frontend/` |
   | `feature/backend` | Backend | `backend/src/`, `backend/tests/`, backend package/config files |
   | `feature/database` | Database | `backend/prisma/` |
   | `integration` / `setup/project-foundation` | Integration lead | `docs/`, root files, `scripts/`, `.github/`, `.vscode/` |
3. Before working: `git status`, `git branch --show-current`, `npm run doctor`.
4. Work only in owned paths. Ask the owner before changing contracts (OpenAPI, Prisma schema, env
   variables, error codes) or dependency versions. Exact pins only — no `^`, `~`, `latest`, no
   `npm audit fix --force`. npm only; separate `frontend/` and `backend/` lockfiles; `npm ci`.
5. Never: commit secrets or real `.env` files, use real voter data, send real SMS, disable security
   controls, overwrite others' work, force push, hard reset, delete branches, deploy, run migrations or
   resets against shared Neon branches, push to or merge `main`.
6. Security invariants: tenant derived from the authenticated user only; role + tenant enforced on the
   server; no API exposes individual voter choices; no candidate counts before close; no plaintext
   credentials or OTPs persisted or logged.
7. Before reporting done: run `npm run build`, `npm run typecheck`, `npm run lint`, `npm test`,
   `npm run check:contracts`; report changed files, real results and blockers. Never claim a check
   passed without running it. Conventional commits: `feat|fix|docs|chore|test|refactor|ci`.
8. Do not duplicate product specifications into new Markdown files; append decisions to the master file
   (integration lead) or propose them in your PR.
