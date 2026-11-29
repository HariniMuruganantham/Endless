# My Library

A reading app anyone can sign up for. Everyone gets their own private library. One account (the admin email set in `lib/admin.mjs`) is the admin.

- **To be read:** type part of a title and matches appear with author, pages and description. Mark a book finished with a rating, review, page count and your own custom fields. Remove books any time.
- **Bookshelf:** books stand as spines, lie flat in stacks or show their front cover. Change each book's colour, upload your own cover or spine picture, tap a book to read your review. Drag everything. Decorate with plush toys, candles, a lantern, fairy lights, flowers, a sunflower bouquet, photo frames and polaroids (upload your own photos), hanging plants, a miniature book nook, a vintage polaroid camera, a gramophone, cassette and reel tapes, and posters (choose one of five designs or use your own picture). A spine picture also shows when a book lies flat. The shelf grows downward as you add books.
- **Accounts:** anyone can sign up with an email and password, change the password, download all your data, delete your account.
- **Admin page:** see how the app is used, manage users.
- **Installable:** add it to your phone's home screen like an app.

No AI is used anywhere. Book lookup uses the free Google Books and Open Library web services, which need no keys.

## How it is built

| Part | Choice | Cost |
|---|---|---|
| Frontend and backend | Next.js 16 (React pages and API routes) on Vercel | Free Hobby plan |
| Database | Neon Postgres, region Singapore | Free plan |
| Pipeline | GitHub Actions | Free for normal use |

## Deploy it (about 5 minutes, one time)
You create three accounts and two tokens. Everything else is automated: the database, the secrets, the tables and later upgrades.

1. **Accounts (free):** [GitHub](https://github.com), [Vercel](https://vercel.com) (sign up with GitHub), [Neon](https://neon.tech) (sign up with GitHub).
2. **Repository:** GitHub > New repository (for example `endless-booksie`), keep it **Private**. The Vercel project, the database and your site address are all named after the repository. Upload the contents of this folder to the `main` branch, including the hidden `.github` folder.
3. **Vercel token:** Vercel > Account Settings > Tokens > Create. Copy it.
4. **Neon API key:** Neon console > your profile > API keys > Create. Copy it.
5. **Repository secrets:** GitHub repo > Settings > Secrets and variables > Actions > New repository secret: `VERCEL_TOKEN`, `NEON_API_KEY`, `NEON_ORG_ID`, `ADMIN_PASSWORD` (the password for the admin account, used once to create it), and only if your Vercel account is a Team, `VERCEL_TEAM_ID`.
6. **Run it:** Actions > CI/CD > Run workflow (or push any change to `main`).
7. **Open the site:** the run summary shows the live URL. Sign in with the admin email and `ADMIN_PASSWORD`. The deploy creates that account and imports the admin's reading list (once). Everyone else signs up on the same page.

Upgrading from the single user version: just push the new code. The pipeline migrates your existing library to your account.

## Sharing with friends
Just send them the site address. They press **Create an account**, choose an email and password (10+ characters) and land in their own empty library. If someone forgets their password, press **Reset password** next to them in Admin. You get a one time temporary password to send them, and they must choose a new one at sign in.

The admin email cannot be registered through sign up, and nobody else can ever become admin.

## DevOps and DevSecOps

The project includes a full delivery pipeline. In short: every change runs tests, a dependency audit, a secret scan and CodeQL;
actions are pinned to commit SHAs and checked by a test; deploys come only from `main` behind an approval gate; the deploy proves the
live site runs the exact commit and is scanned with OWASP ZAP; an uptime workflow opens an issue when the site is down; a rollback workflow
restores the previous deployment. Details, runbooks and the threat model:

- [`docs/DEVOPS.md`](docs/DEVOPS.md): pipeline, controls, runbooks, settings to switch on
- [`docs/THREAT-MODEL.md`](docs/THREAT-MODEL.md): risks, controls, known gaps
- [`SECURITY.md`](SECURITY.md): how to report a problem

## What the admin page shows
- Users, active today, last 7 and 30 days, new sign ups, people who came back.
- Books added and finished, reviews written, average rating, ratings given, popular decorations.
- Charts for the last 30 days: active users, visits, sign ups, books finished, failed sign ins.
- Database size, failed sign ins in 24 hours, locked out IPs.
- A user table with last seen, book counts and picture storage, with disable, enable, reset password and delete.

Privacy: the admin sees counts and storage sizes only. Books, reviews and photos of other people are never shown or returned by any admin screen. Users can download or delete their own data from **Account**. Activity is stored as simple event rows (sign up, sign in, one visit per 30 minutes, book added or finished) and deleted after 180 days. Vercel's own Analytics and Logs tabs add page level traffic if you want it.

## Pipeline
`.github/workflows/ci-cd.yml` runs on every push:
1. Unit tests, integration tests on a real in memory Postgres (open sign up, the single admin, reading list import, privacy between users, lockout, upgrade from the old database), dependency audit, production build, secret scan.
2. On `main` only: creates the Vercel project and the Neon database if missing, generates the session secret once, deploys, migrates the tables safely.
3. Smoke test of the live site: health, installable manifest, signed out calls are refused, security headers present.

## Security
- **Passwords:** scrypt with a unique salt, constant time checks, 10 character minimum. Unknown emails take as long as wrong passwords.
- **Sessions:** signed, HttpOnly, SameSite, Secure cookie, 7 days. Every request also checks the database, so disabling a user or changing a password signs the old devices out at once.
- **Sign up:** open to anyone (email and a 10+ character password). The admin email is reserved and cannot be registered.
- **Isolation:** every query is limited to the signed in user's own rows. Tested with two users trying to read, edit and delete each other's books.
- **Admin:** a role stored in the database, checked on every admin request. The last admin cannot be removed or disabled.
- **Lockout:** 5 failed sign ins per IP in 15 minutes blocks that IP for 15 minutes.
- **Limits per person** (protect the free database): 500 books, 300 decorations, 25 MB of pictures.
- **Input:** every field is validated. Queries are parameterised. Uploaded pictures are strict small JPEGs, and photo data is re-checked before drawing (script injection is covered by a test).
- **Headers:** Content Security Policy, frame blocking, no sniffing, strict referrer policy, HSTS.
- **Supply chain:** audit gate, gitleaks, CodeQL, Dependabot.
- **Not included:** two factor sign in, email based reset (the admin reset replaces it), and CSP nonces.

## Install on a phone
iPhone Safari: Share > Add to Home Screen. Android Chrome: Install app in the header or browser menu. Laptop Chrome or Edge: install icon in the address bar. The service worker never stores books or account data.

## If the admin forgets the password
No local setup needed. GitHub > Actions > **Reset password** > Run workflow > type the admin's email. The run summary shows a temporary password. Sign in with it and choose a new one. A second admin (a trusted friend) is a good backup too. The summary is visible to anyone with access to the repo, so keep the repo private.

## Operations
- **Rollback:** Vercel > Deployments > an older one > Promote to Production.
- **Monitoring:** point UptimeRobot (free) at `https://YOUR-URL/api/health`.
- **Backups:** Neon keeps a short restore history on the free plan. Export with `pg_dump` now and then using the connection string from Neon.
- **Rotate secrets:** replace a token in GitHub secrets and re run. Delete `AUTH_SECRET` in Vercel and re run to sign everyone out.
- **Storage watch:** the admin page shows database size. Picture storage per person is capped.

## Local development
```
npm install
cp .env.example .env.local     # fill in DATABASE_URL and AUTH_SECRET
npm run migrate
npm run dev
npm test && npm run test:e2e
```

## Troubleshooting
- **Provision step fails:** check both secrets, and `VERCEL_TEAM_ID` for team accounts. If your Neon account has several organizations, the first one is used. Add a `NEON_ORG_ID` secret to choose another.
- **Smoke test fails right after deploy:** re run once.
- **Lookup finds nothing:** Google Books may be rate limited for a moment, Open Library is tried automatically, or use Add a book manually.
- **Security scan complains about a license:** gitleaks is free for personal repos. For an organisation repo set `GITLEAKS_LICENSE` or remove that step.
