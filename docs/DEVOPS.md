# DevOps and DevSecOps guide

My Library is a small multi-user web app (Next.js on Vercel, Postgres on Neon). This guide covers the delivery
pipeline around it: how a change reaches production, which checks can stop it, how it is watched afterwards, and
how to recover.

## Architecture

```mermaid
flowchart LR
  Dev[Developer] -->|push or pull request| GH[GitHub]
  GH --> VER[verify job<br/>tests, audit, build, SBOM, secret scan]
  GH --> CQ[CodeQL<br/>static analysis]
  GH --> DR[Dependency review<br/>pull requests]
  VER -->|main branch, approval gate| DEP[deploy job]
  DEP -->|API| VC[(Vercel project)]
  DEP -->|API| NE[(Neon Postgres)]
  DEP --> POST[seed admin, smoke test,<br/>version check, ZAP scan]
  VC --> NE
  UP[Uptime workflow<br/>every 30 minutes] -->|GET /api/health| VC
  UP -->|opens or closes issue| GH
  RB[Rollback workflow<br/>manual] --> VC
```

## The pipeline, stage by stage

| Stage | Tool | Stops the release? |
|---|---|---|
| Unit tests (validation, XSS, sessions, shelf layout, security headers, workflow policy) | `node --test` | Yes |
| Integration tests on a real Postgres engine (sign up, admin rules, uploads, authorization matrix) | PGlite | Yes |
| Dependency vulnerabilities, high and above | `npm audit` | Yes |
| Build | `next build` | Yes |
| SBOM (CycloneDX, production dependencies), kept 90 days | `npm sbom` | No (inventory) |
| Secret scan of the full git history | gitleaks | Yes |
| Static analysis, on every PR, push and weekly | CodeQL | Yes (as a required check) |
| New vulnerable dependencies in a PR (public repos) | dependency-review | Yes |
| Deploy only from `main`, behind the `production` environment | GitHub environments | Gate |
| Provision Vercel project, Neon database and secrets (idempotent script) | `scripts/bootstrap.mjs` | Yes |
| Create admin account and import the reading list (first run only) | `scripts/seed-admin.mjs` | Yes |
| Smoke test, including proof that the live site runs this exact commit | curl | Yes |
| Passive web scan of the live site | OWASP ZAP baseline | No (report) |

## DevSecOps controls

| Risk | Control | Where | How it is proven |
|---|---|---|---|
| Vulnerable dependencies | audit gate, Dependabot (npm and Actions), dependency review | `ci-cd.yml`, `dependabot.yml`, `dependency-review.yml` | CI fails on high severity |
| Leaked secrets | gitleaks on history; secrets only in GitHub secrets, never in files | `ci-cd.yml` | CI fails on a finding |
| Insecure code | CodeQL | `codeql.yml` | Code scanning alerts |
| Compromised GitHub Action | every action pinned to a commit SHA; `persist-credentials: false`; least-privilege `permissions`; job timeouts; no `@latest` tool installs; no expressions pasted into shell scripts | all workflows | `tests/workflow-policy.test.mjs` fails if any rule is broken |
| Malicious install scripts | `npm ci --ignore-scripts` in CI | workflows | build and tests still pass without scripts |
| Unknown software inventory | SBOM artifact on every run | `ci-cd.yml` | artifact `sbom-cyclonedx` |
| Broken access control | session check in `proxy.js` plus a check inside every route; admin is one fixed email | `proxy.js`, `lib/auth.js`, `lib/admin.mjs` | authorization matrix test calls every route without a session and as a normal user |
| XSS and injection | strict CSP, input whitelist validation, parameterised SQL, escaped SVG attributes | `next.config.mjs`, `lib/validate.js` | `tests/security-headers.test.mjs`, validation and injection tests |
| CSRF | Origin check on writes, `SameSite=Lax` cookie | `proxy.js`, `lib/session.js` | integration tests |
| Brute force | repeated failed sign ins are locked out per IP; passwords hashed with scrypt | `app/api/auth/route.js`, `lib/password.js` | integration tests |
| Wrong code in production | `APP_VERSION` is set to the commit at deploy time and `/api/health` reports it | deploy step, `app/api/health/route.js` | smoke test fails if the live version differs |
| Runtime weaknesses | ZAP baseline scan of the live site | `ci-cd.yml` | report artifact `zap-baseline-report` |

## Configuration

GitHub repository secrets:

| Name | Purpose |
|---|---|
| `VERCEL_TOKEN` | deploy and provision the Vercel project |
| `NEON_API_KEY`, `NEON_ORG_ID` | create the Neon project and read its connection string |
| `ADMIN_PASSWORD` | password of the admin account, used once when the account is created |
| `VERCEL_TEAM_ID` | only if the Vercel account is a team |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | optional, only if Vercel Authentication is switched on for deployments |

Optional repository variable: `SITE_URL` (the uptime check otherwise finds the production domain through the Vercel API).

## One-time repository settings (these are settings, not code)

Do these once. The pipeline is much weaker without them.

1. Settings, Code security: turn on secret scanning with push protection, Dependabot alerts and Dependabot security updates.
2. Settings, Environments, `production`: add yourself as a required reviewer, so every deploy needs an approval click.
3. Settings, Branches, protect `main`. With the GitHub CLI:

```bash
gh api -X PUT repos/OWNER/REPO/branches/main/protection --input - <<'JSON'
{
  "required_status_checks": { "strict": true, "contexts": ["verify", "analyze"] },
  "enforce_admins": false,
  "required_pull_request_reviews": { "required_approving_review_count": 0, "require_code_owner_reviews": false },
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false
}
JSON
```

   Replace `OWNER/REPO`. Check the job names in the Actions tab if the checks are named differently.
   Scheduled workflows (uptime, CodeQL) are paused by GitHub after 60 days without repository activity, so push something now and then.

## Runbooks

### Ship a change
Open a pull request. CI runs. Merge to `main`. Approve the `production` environment. The summary of the run shows the live URL.

### The site is down (an "uptime" issue was opened)
1. Open the run linked in the issue. It says what failed (HTTP status, timeout, or database not reachable).
2. Open `<site>/api/health`. `ok:false` means the app is up but the database is not reachable: check the Neon console (the free tier suspends idle databases and wakes them on the next request, so a single failure that clears itself is normal).
3. If the last deploy caused it: Actions, Rollback, Run workflow (leave the field empty to go back one deployment).
4. When the site is healthy, the next uptime run closes the issue by itself.

### Roll back
Actions, Rollback. The database schema is not rolled back, which is why schema changes must be additive (add columns and tables, do not drop or rename in the same release as the code that stops using them).

### Rotate a secret
Create the new token in Vercel or Neon, update the GitHub secret, re-run the deploy. Rotating `AUTH_SECRET` in the Vercel project signs every user out.

### Forgot the admin password
Actions, Reset password, enter the admin email. A temporary password appears in the run summary and must be changed at the next sign in.

### Re-run the account and reading list setup
Actions, Seed admin. The books are imported only once, even if you run it again.

## What is deliberately not here

- No containers, Kubernetes or Terraform. Hosting is managed (Vercel and Neon) and is provisioned by an idempotent script that calls their APIs.
- One environment (production). There is no staging or per-PR preview environment yet.
- The web scan is passive and unauthenticated. It reports, it does not block.
- Monitoring is a health check every 30 minutes. There are no metrics, tracing or on-call paging.
- The SBOM is generated and stored but not signed.

## Sensible next steps

1. Preview deployment per pull request with a Neon database branch that is deleted when the PR closes.
2. Describe the Vercel and Neon resources in Terraform, with remote state.
3. Sign the build with build provenance attestation and attach the SBOM to it.
4. Authenticated ZAP or API fuzz run against the preview environment.
5. Alerts to chat or email instead of only a GitHub issue.
