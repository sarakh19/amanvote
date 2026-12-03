## Summary

<!-- What does this PR change and why? Link the acceptance test IDs it addresses. -->

## Branch / ownership

- [ ] Targets `integration` (never `main` directly from a feature branch)
- [ ] Only touches paths owned by my role (see docs/AMANVOTE_MASTER.md "Team instructions")
- [ ] Contract changes (docs/openapi.yaml, prisma/schema.prisma, env variables, dependency pins) were approved by the owner — link:

## Verification (paste real output; do not claim unrun checks)

- [ ] `npm run build`
- [ ] `npm run typecheck`
- [ ] `npm run lint`
- [ ] `npm test`
- [ ] `npm run check:contracts`

## Security & privacy

- [ ] No secrets, real env files, real voter data or credential exports committed
- [ ] Tenant derived from the authenticated user; role checks on the server
- [ ] No API exposes individual voter choices; no candidate counts before close
- [ ] No plaintext passwords/OTPs persisted or logged

## Acceptance test status updates

<!-- ID | status (NOT_RUN / PASS / FAIL) | evidence -->
