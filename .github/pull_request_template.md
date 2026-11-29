## What changed and why

## Checklist
- [ ] Tests added or updated, and `npm test` and `npm run test:e2e` pass
- [ ] No secrets, passwords or tokens in the diff
- [ ] New API routes check the session (the authorization matrix test must pass)
- [ ] Anything that touches sign in, sessions, uploads or the security headers has been re-read for abuse cases
- [ ] New or changed GitHub Actions are pinned to a full commit SHA
- [ ] If the database schema changes: it is additive (a rollback does not undo the schema)
