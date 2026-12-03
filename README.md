# AmanVote — أمان فوت

**صوتك أمانة، وخصوصيتك حق.** Arabic RTL multi-tenant election platform (foundation stage — features
are not implemented; not production-ready).

Everything you need — product rules, API/DB contracts, dependency pins, team roles, Git workflow,
deployment notes and current status — is in **[docs/AMANVOTE_MASTER.md](docs/AMANVOTE_MASTER.md)**.

## Onboarding

Requires Node **22.16.0** and npm **10.9.2** (see `.nvmrc`).

```bash
git clone https://github.com/sarakh19/amanvote.git
cd amanvote
git switch <your-assigned-branch>   # feature/frontend | feature/backend | feature/database
npm run setup                       # exact installs, creates missing .env files, generates Prisma client
npm run doctor                      # verifies toolchain, deps, env, ports, schema
npm run dev                         # backend :5000 + frontend :5173
```

AI agents: read [AGENTS.md](AGENTS.md).
