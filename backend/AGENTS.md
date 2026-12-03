# Scope: backend/ — Backend role (branch `feature/backend`)

Root rules apply: read `../AGENTS.md` and `../docs/AMANVOTE_MASTER.md` ("Backend" section).
You own `backend/src/`, `backend/tests/` and backend package/config files. `backend/prisma/` belongs to
the database role — coordinate schema changes there. Feature routers declare full paths relative to
`/api` (e.g. `router.post('/auth/login', …)`) so `npm run check:contracts` can measure coverage.
