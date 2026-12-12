# FlipTally

Track your sales, costs and profit on Vinted, eBay, Depop and similar sites — and see
where you stand with HMRC's reporting thresholds before you reach them.

**v0.1.0** · designed by [Lifespan Software](https://lifespansoftware.com) · see
[`CHANGELOG.md`](./CHANGELOG.md) or `/changelog` in the app, and
[`ROADMAP.md`](./ROADMAP.md) for what's planned next.

FlipTally gives general guidance, not tax advice, and isn't affiliated with Vinted, eBay,
Depop or HMRC.

## Usage

FlipTally is a self-hosted app with accounts: run your own instance (see
[Local development](#local-development) or [Deploying](#deploying) below), add your sales as
you go, and use the home and tax-year screens to see where you stand against HMRC's
reporting thresholds. It's for your own record-keeping and general guidance — not tax
advice — and you're responsible for your own data and any tax filings. See the in-app
**Me → Terms of use & licence** page (or `/terms`) for the full terms.

## Licence

Copyright © Lifespan Software. All rights reserved — see [`LICENSE`](./LICENSE). FlipTally's
source code is proprietary; it isn't open source and may not be copied, modified or
redistributed without prior written permission.

## Screenshots

<table>
  <tr>
    <td align="center" width="25%">
      <img src="public/screenshots/home.png" width="100%" alt="Home screen with the HMRC reporting check, profit this tax year and recent sales" />
      <br /><sub>Home</sub>
    </td>
    <td align="center" width="25%">
      <img src="public/screenshots/add-sale.png" width="100%" alt="Add a sale form with live profit calculation" />
      <br /><sub>Add a sale</sub>
    </td>
    <td align="center" width="25%">
      <img src="public/screenshots/sales.png" width="100%" alt="Sales list with search and filters" />
      <br /><sub>Sales</sub>
    </td>
    <td align="center" width="25%">
      <img src="public/screenshots/tax-year.png" width="100%" alt="Tax year summary with the trading allowance" />
      <br /><sub>Tax year</sub>
    </td>
  </tr>
</table>

In-app, the **Me → Help** tab walks through every screen with the same screenshots — see
[`src/app/help/page.tsx`](./src/app/help/page.tsx) or visit `/help` once the app is
running.

## Stack

- [Next.js 16](https://nextjs.org) (App Router, TypeScript, Tailwind CSS v4)
- [Prisma](https://www.prisma.io) + SQLite — single-file database, no external DB needed
- `pdfkit` / `csv-parse` / `csv-stringify` for tax-year exports and CSV import

It's a self-hosted app with its own accounts (see [Accounts](#accounts)): your data lives in one SQLite file on disk (or on a
Docker volume), with no third-party accounts required.

## Installable / offline support

FlipTally is an installable Progressive Web App:

- **Favicon & app icons** — generated at build time (`src/app/icon.tsx`,
  `apple-icon.tsx`, `icon-192/route.tsx`, `icon-512/route.tsx`) from the same brand mark,
  so there's nothing to regenerate by hand when the design changes.
- **Add to Home Screen** — `src/app/manifest.ts` provides the web app manifest (name,
  theme colours, icons, shortcuts to "Add a sale" and "Sales"). Visiting the app in Chrome
  or Safari over HTTPS offers an install prompt; on iOS, use Share → Add to Home Screen.
- **Offline app shell** — `public/sw.js` is a small hand-rolled service worker (no extra
  build tooling): it network-first caches pages you've visited so they still open when
  you lose signal, cache-first-with-revalidate for static `_next` assets, and always goes
  to the network for `/api/*` so sales data is never served stale. If a page was never
  cached, it falls back to `/offline`.
- This **does not** include offline editing — adding or changing a sale still needs a
  connection (see `ROADMAP.md`). Offline support here means the app shell and
  previously-viewed pages keep working, not an offline-first data layer.
- The service worker only registers in production builds (`npm run start` / the Docker
  image), not `npm run dev`, to avoid caching interfering with hot reload.

## Local development

```bash
npm install
cp .env.example .env
npx prisma migrate dev
npm run dev
```

The app runs at `http://localhost:3000`.

### Environment variables

| Variable             | Required | Description                                                                 |
| --------------------- | -------- | ---------------------------------------------------------------------------- |
| `DATABASE_URL`        | yes      | SQLite connection string, e.g. `file:./dev.db` or `file:/data/fliptally.db` |
| `FLIPTALLY_SECRET`    | no       | Signs session cookies (16+ characters). If unset, one is generated and kept in the database. Changing it signs everyone out. |
| `FLIPTALLY_PASSCODE`  | no       | Upgrades from the passcode beta only: asked for on the first-run setup screen, so nobody else can claim the deployment. Remove it once your admin account exists. |
| `FLIPTALLY_AUDIT_DAYS` | no      | How many days audit log entries are kept (default 365, minimum 30). |
| `FLIPTALLY_ENCRYPTION_KEY` | no | Encrypts stored secrets (two-step secrets, the session secret). Any random string of 16+ characters, e.g. from `openssl rand -base64 32`. If unset, FlipTally makes a key file, `fliptally-encryption.key`, next to the database: back it up with the database. Don't change it once set, or everyone with two-step will need a recovery code. |
| `FLIPTALLY_INSECURE_COOKIES` | no | Set to `1` only if you serve FlipTally over plain `http://` (e.g. on a LAN); otherwise browsers won't keep the sign-in cookie. |

## Home page

Visitors who aren't signed in see a page about FlipTally at `/` (served from `/welcome`):
what it does, screenshots, why HMRC reporting matters and how it works, with a Sign in
button. Signed-in people get their Home screen as before. `/help`, `/changelog` and
`/terms` are also public; everything else needs an account.

## Accounts

FlipTally has real accounts, each with **its own sales**: nobody sees anyone else's.

- **First run:** open the app and you're taken to **Set up**, which creates the first
  **admin**. If you're upgrading from the beta, the sales already in the database go to
  this account, and if `FLIPTALLY_PASSCODE` is still set you'll be asked for it first.
- **Users page:** admins get **Me → Admin → Users** to add people (FlipTally makes a
  temporary password to pass on), edit them, make them admin, block or delete them, and
  reset a forgotten password. A temporary password must be changed at the next sign-in.
  FlipTally always keeps at least one active admin: the last one can't be demoted, blocked
  or deleted.
- **Two-step sign-in:** **Me → Two-step sign-in** adds a 6-digit code from an
  authenticator app after the password, with 10 one-time recovery codes. Admins can
  reset it for someone who lost their phone, and the recovery command below turns it
  off for the account it restores.
- **Signed-in devices:** **Me → Signed-in devices** lists everywhere you're signed in, to
  sign out one device or all the others. Admins can sign a user out everywhere from the
  Users page.
- **Sign-in:** sessions last 30 days. After 10 wrong passwords in 15 minutes from one
  address, or for one email, sign-in pauses for that address or email.
- **Audit log:** admins get **Me → Admin → Audit log**: sign-ins (failed ones too), user
  and password changes, sales activity (never item names or amounts) and the recovery
  command, with who, when and from which IP. Search it, filter it and export it as CSV.
  Entries older than `FLIPTALLY_AUDIT_DAYS` are removed once a day.
- **Admin area:** **Me → Admin** opens the **Status** page (anything that needs you
  first, then version, uptime, disk space and database size), with tabs for **Users**,
  **Errors** (server and browser errors, grouped, with Resolve; a resolved error reopens
  if it comes back), **Jobs** (the background housekeeping, when each last and next runs,
  and Run now) and the **Audit log**.
- **Health check:** `GET /api/health` needs no sign-in and returns `{"ok":true,
  "version":"0.1.0","database":"ok",…}`, or status 503 if the database isn't answering.
  Point an uptime monitor at it; the Docker image's health check uses it too.
- **Locked out?** Run the recovery command on the server. It makes the account an active
  admin with a new temporary password (creating it if needed) and prints the password:

  ```bash
  npm run create-admin -- --email you@example.com              # local
  docker exec -it fliptally node scripts/create-admin.mjs --email you@example.com
  ```

## Deploying

### Docker

```bash
docker build -t fliptally .
docker run -d \
  --name fliptally \
  -p 3000:3000 \
  -v fliptally_data:/data \
  fliptally
```

The container applies pending Prisma migrations on startup, then serves the app on port
`3000`. The SQLite database lives at `/data/fliptally.db` — mount a volume there so data
survives redeploys.

`docker-compose.yml` wraps the same thing for local testing:

```bash
docker compose up --build
```

### Dokploy

1. Push this repo to GitHub, then in Dokploy create a new **Application** pointing at it.
2. **Build type:** `Dockerfile` (the repo's `Dockerfile` handles build + runtime; no
   extra build command needed). Alternatively use the **Docker Compose** build type and
   point it at `docker-compose.yml`.
3. **Port:** container port `3000`.
4. **Volume / Mount:** add a persistent mount at `/data` (this is where the SQLite
   database file lives — without it, data is lost on every redeploy).
5. **Environment variables:**
   - `DATABASE_URL=file:/data/fliptally.db`
   - `FLIPTALLY_SECRET=<a long random string>` (optional; see above)
6. Deploy. On first boot the entrypoint runs `prisma migrate deploy` to create the
   database and tables automatically — no manual migration step needed.
7. Attach a domain in Dokploy and enable HTTPS as usual, then open it to create the
   admin account. Until you do, whoever opens the app first can create it, so do this
   straight after deploying (or keep `FLIPTALLY_PASSCODE` set until you have).

## Importing existing sales

The **Sales** tab has an **Import CSV** button. It accepts FlipTally's own export format
and best-effort-matches common column names (`Item`, `Platform`, `Sold for`, `Paid`,
`Postage & fees`, `Date sold`, …), so a spreadsheet of past sales can usually be dropped
in with only minor tidying.

## Project structure

```
src/app/            Pages (App Router) and API routes
src/components/      Shared UI (bottom nav, sale rows, badges, progress bars)
src/lib/             Business logic: HMRC thresholds, trading allowance, CSV, dates
prisma/schema.prisma Database schema (SQLite)
```
