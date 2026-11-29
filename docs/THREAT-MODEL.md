# Threat model

## What is protected
- Each user's private library: books, reviews, photos, shelf arrangement.
- Accounts: email, password hash, session.
- The admin area, which can see usage data and disable or delete users.
- The deployment pipeline and its tokens (Vercel, Neon, admin password).

## Who might attack
An anonymous visitor, a signed in normal user trying to reach other users' data or the admin area, someone guessing passwords,
and someone attacking the build and dependency supply chain.

## Trust boundaries
Browser, then Vercel (the app), then Neon (the database). GitHub Actions holds the deploy secrets and can reach Vercel and Neon.

## Threats and controls (STRIDE)

| Threat | Control | Test or evidence |
|---|---|---|
| **Spoofing**: someone pretends to be a user | Signed session cookie (`HttpOnly`, `SameSite=Lax`, `Secure` in production, 7 days); passwords hashed with scrypt; failed sign ins are locked out per IP; disabling an account ends its sessions | session round trip and tamper test; integration tests |
| **Spoofing**: someone takes the admin account through sign up | The admin email cannot be registered; the account is created only by the deploy from a secret; admin rights come from the email, not from a database flag | integration tests (email reserved, tampered database role gives nothing) |
| **Tampering**: crafted requests or cross-site writes | Whitelist validation on every input; parameterised SQL; `Origin` must match the host on writes | validation tests; integration tests |
| **Repudiation**: no record of what happened | Sign ups, sign ins, failed sign ins and book events are recorded and shown to the admin | admin statistics |
| **Information disclosure**: reading another user's data | Every query is scoped to the signed in user; admin API refuses normal users; the health endpoint only returns `ok` and a short commit id | privacy tests; authorization matrix test |
| **Information disclosure**: script injection steals data | Strict CSP (no inline event handlers from other sites, no external scripts, no framing); user text and photos are escaped before use in SVG | `tests/security-headers.test.mjs`, photo injection test |
| **Denial of service**: filling the database | Per user caps (500 books, 300 decorations, 25 MB of pictures) and size limits per picture; pictures are shrunk in the browser | validation and integration tests |
| **Elevation of privilege**: normal user reaches admin | Admin pages gated on the server; every admin route checks the admin; the test calls every API route without a session and as a normal user | authorization matrix test |
| **Supply chain**: a compromised dependency or Action | Pinned Actions, no install scripts in CI, Dependabot, audit gate, dependency review, SBOM, CodeQL, gitleaks | `tests/workflow-policy.test.mjs` and the pipeline itself |

## Known gaps (accepted for now)
- The CSP still allows inline scripts, because Next.js needs them without a nonce setup.
- No multi-factor sign in and no email verification at sign up.
- Pictures are stored inside the database as text, which is simple but not efficient.
- The failed sign in lockout is per IP, so many different IPs could still guess slowly.
- One admin account, so its password is a single point of failure (it can be reset from the pipeline).
