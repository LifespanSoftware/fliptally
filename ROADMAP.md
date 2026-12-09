# FlipTally roadmap

A working list of where FlipTally could go after v0.0.0-beta. Nothing here is committed
or scheduled — it's a set of suggestions to prioritise against real usage.

See [`CHANGELOG.md`](./CHANGELOG.md) for what's shipped.

## Now — beta hardening

Things that matter before calling this a stable v1, mostly closing gaps the beta
knowingly shipped with:

- ~~**Security fix: don't keep the passcode in the cookie.**~~ Done: the cookie is a
  random session token, HMAC-signed with `FLIPTALLY_SECRET` (or a generated secret),
  stored hashed in a `Session` table with a 30-day expiry; sign-in is rate limited per IP
  and per email in the database (`src/lib/session.ts`, `src/lib/rateLimit.ts`).
- ~~**Multi-user accounts.**~~ Done: email/password accounts, each seeing only its own
  sales (`Sale.userId`). Passkeys are left for "Two-step sign-in" below.
- **Photo storage off the database.** Receipt photos are stored as inline base64 in
  SQLite (the phone shrinks them to about 1600px and under 2MB first). That's fine for a handful of sales but won't scale — move to
  disk or object storage (S3-compatible, e.g. via Dokploy/MinIO) with the DB just holding
  a reference.
- **Automated tests.** There's no test suite yet. Priority order: unit tests for
  `src/lib/money.ts` and `src/lib/csv.ts` (the HMRC threshold and trading allowance math
  is exactly the kind of logic that should never silently regress), then integration
  tests for the sale CRUD API routes.
- **Database backups.** No backup/restore story beyond "copy the SQLite file." A
  one-click export-everything (sales + settings) and import would double as a backup
  mechanism and a migration path between deployments. The admin standard asks for more:
  see "Backups" under "Admin standard" below.
- **Error states & empty states.** Network failures on the add/edit sale form just show
  a generic message; worth differentiating "you're offline" from "server rejected this."

## Admin standard

To match the other apps' admin areas. What good looks like, and which app to copy from: [ADMIN_STANDARD.md](https://github.com/LifespanSoftware/knowledge-bank/blob/main/ADMIN_STANDARD.md).

Accounts, roles, the Users page and locked-out recovery are in (see below); the rest builds
on them. The **Audit log**, **Sessions**, **Two-step sign-in**, **Encrypted secrets**,
**Health endpoint**, **Status page**, **Error log**, **Scheduled jobs** and **Version and
changelog from one source** are in too. Natural next steps: **Backups** (which would add
a job to the Jobs page), then the **Claude connector** (whose read tools can now be built
on the status, errors and jobs pages) and the **Daily checklist**.

### Core

- ~~**Real accounts with roles (core).**~~ Done: admin and user roles; the last active
  admin can't be demoted, blocked or deleted (`assertKeepsAnAdmin` in `src/lib/users.ts`).
- ~~**Users page (core).**~~ Done: `/admin/users` adds, edits, blocks and deletes users and
  resets passwords to a one-time temporary password with a forced change at next sign-in.
  Admins can't block or delete themselves.
- ~~**Locked-out recovery (core).**~~ Done: `scripts/create-admin.mjs` (`npm run
  create-admin -- --email ...`, or `docker exec` in the container).
- ~~**Two-step sign-in (core).**~~ Done: authenticator app (TOTP, `src/lib/twoStep.ts`)
  with 10 one-time recovery codes, set up at `/account/two-step`; the code step is
  `/login/verify`, rate limited, and codes can't be reused. Admins can reset it for a user,
  and `scripts/create-admin.mjs` turns it off. Optional per user for now. Still to do:
  **passkeys**, and possibly **requiring two-step for admins**.
- ~~**Encrypted secrets (core).**~~ Done for what exists today: `src/lib/secretBox.ts`
  (AES-256-GCM, `enc:v1:` values) encrypts the two-step secrets and the generated session
  secret. The key is `FLIPTALLY_ENCRYPTION_KEY` or a key file next to the database; older
  plain values are encrypted by a start-up job. Still to do when they exist: an admin
  settings page for keys and passwords (S3, email, Knowledge Bank) that are stored with
  it and never shown again.
- ~~**Audit log (core).**~~ Done: `AuditEvent` table and `src/lib/audit.ts`
  (`record()`), admin page `/admin/audit` with search, filter and CSV export, pruned daily
  after `FLIPTALLY_AUDIT_DAYS` (default 365) from `src/instrumentation.ts`. Sign-ins
  (including failed and rate-limited ones), account and password changes, sales activity
  and the recovery command are logged. `actorType: "claude"` is ready for the Claude
  connector to use once it exists. The daily prune is on the **Scheduled jobs** page.
- ~~**Health endpoint (core).**~~ Done: `/api/health` (no sign-in) returns `ok`, the
  version and a database check, 503 when the database fails; Docker's health check uses it.
- ~~**Status page (core).**~~ Done: `/admin` starts with "Needs attention" (open errors,
  failed or late jobs, low disk, leftover `FLIPTALLY_PASSCODE`), then tips, then version,
  uptime, disk, database size, encryption key and counts.
- ~~**Error log with Resolve (core).**~~ Done: `ErrorGroup` table and `src/lib/errors.ts`;
  server errors via `onRequestError` in `src/instrumentation.ts` and `logError()`, browser
  errors via `/api/errors` (rate limited). `/admin/errors` has Open and Resolved tabs,
  Resolve, Reopen and Resolve all; a resolved error reopens when it comes back.
- **Backups (core).** Back up now and on a daily schedule, keep the newest N, restore in
  the app after typing a confirmation and taking a safety backup, to a local folder, S3 or
  an SMB share, each with a Test button. This replaces "copy the SQLite file"; the
  export/import in "Database backups" above can stay as a migration path. Copy Knowledge
  Bank (`src/backup.ts`) and Mileage Tracker (`server/src/backup.js`) for restore.
- ~~**Scheduled jobs (core).**~~ Done: `src/lib/jobs.ts` (a minute scheduler, state in
  `JobState`) and `/admin/jobs` with last run, result, next run and Run now. Backups should
  be added here when they're built.
- **Claude connector (core).** A `/mcp` endpoint with OAuth sign-in (admins only), the
  standard read tools (`app_status`, `recent_errors`, `error_details`, `activity_log`,
  `backups`, `scheduled_jobs`), the "Let Claude suggest and request changes" switch (off by
  default), `request_*` tools that wait for an admin's approval, and `suggest_improvement`,
  `list_suggestions` and `mark_suggestion_added` for ideas that go into this roadmap. Copy
  Mileage Tracker (`server/src/connector.js`, `server/src/changes.js`) and DueBright
  (`server/utils/mcp.ts`).
- ~~**Version and changelog from one source (core).**~~ Done: `src/lib/version.ts` reads
  `package.json`; `/changelog` is built from `CHANGELOG.md` (`src/lib/changelog.ts`), and the
  Status page flags a mismatch between them.
- **Daily checklist (core).** Each day in `CHANGELOG.md` ends with `### Try it` lines; the
  app shows them with Pass/Fail, and the connector's `checklist` and `save_check` read and
  test them. Copy Knowledge Bank (`src/checklist.ts`) or Marquee (`src/checks.js`).
- **Knowledge Bank (core).** AI calls (if any are added) go through the hub key, and the
  app sends feedback and lasting facts to the bank (`KNOWLEDGE_BANK_URL`,
  `KNOWLEDGE_BANK_KEY`). Copy Marquee (`src/knowledgebank.js`) or LoopyKin
  (`server/utils/knowledge-bank.ts`).
- **App updates (core).** FlipTally has no updater: today it updates only by rebuilding the
  Docker image. Add an updater with: an update check on the admin page (running version,
  newest version and what changed); "Update now" on the admin page; automatic updates on
  by default at a quiet time (about 03:00–05:00); a database backup before every update,
  the last few kept; an automatic go-back when the new version fails its health check;
  "Go back to this version" for at least the last 3 versions; a view that shows the
  update working (each step with a progress bar, "Restarting… this page reconnects by
  itself", an automatic reload, and a clear success or failure message with the log); a
  switch for automatic updates and their time (and time zone) on the admin page, not only
  in a shell (standard); updates that wait for a safe moment: their window, any running
  backup or restore, and nobody busy (standard); and `app_status` showing the update state,
  with `request_update` / `request_rollback` waiting for an admin's approval (standard).
  Where it runs on Docker or Dokploy, the page says it updates by redeploying instead. Copy
  DueBright (`src/components/admin/AppUpdates.tsx`) for the check, the progress view and the
  switch and time, Pylon (`deploy/pylon-update.sh`, `deploy/pylon-update.timer`) for
  on-by-default and the automatic go-back, Mileage Tracker (`scripts/proxmox/mileage-update.sh`)
  for the backup first and (`server/src/connector.js`) for `request_update`, Marquee
  (`src/updates.js`) for waiting for a safe moment, and Knowledge Bank (`src/sysupdate.ts`)
  for "Go back to this version".

### Standard

- ~~**Sessions (standard).**~~ Done: `/account/sessions` lists your signed-in devices
  (browser and OS from the user agent, IP, last used) with per-device sign-out and "sign
  out other devices"; admins can sign a user out everywhere from `/admin/users`.
- **Alerts (standard).** A bell in the admin area, plus email or push, for new errors,
  failed backups and full disks. Copy Knowledge Bank (`src/notify.ts`).
- **Site settings (standard).** One admin page for the app's own settings. The Prisma
  `Settings` model already exists but is unused. Copy DueBright
  (`src/components/admin/SiteSettingsPanels.tsx`).
- **Email settings (standard).** SMTP or the mail provider's key set on the admin page,
  with a test email. Copy CMS (`src/pages/AdminMailSettings.tsx`).

### Optional

- **Invite by email (optional).** Send an invite link instead of setting a password. Copy
  Scanfly.
- **Feature flags (optional).** Switch features on or off without a release. Copy DueBright.
- **Maintenance mode (optional).** Admins still get in; everyone else sees a message. Copy
  DueBright.

## Next — v0.x

Features that build directly on what exists:

- **Edit flow polish.** Sale editing exists (`/sales/[id]`) but isn't linked from the
  mockup-driven UI as prominently as it could be — add swipe-to-edit/delete on the sales
  list, and undo-after-delete instead of a hard confirm dialog.
- **Bulk actions.** Multi-select on the Sales list to bulk re-tag platform/reason, or
  bulk-delete an incorrect CSV import.
- **Smarter CSV import.** Current import is column-name matching; add a preview-before-
  import step showing parsed rows and flagged errors, so a bad import doesn't require a
  bulk-delete afterwards. Pre-built mapping profiles for Vinted's and eBay's actual
  export formats (once we have real samples) would remove most manual mapping.
- **Previous tax years.** The Tax year screen only shows the current year — add a year
  switcher so people can review (and export) 2025/26, 2024/25, etc.
- **Previous calendar years on the HMRC check.** Same idea for the Home dashboard's
  reporting check, which is currently locked to the current calendar year.
- **Search/sort improvements.** Sales list search is item-name-only; extend to notes,
  and add sort by profit/date/price.
- **PWA basics.** Add a web app manifest + service worker so FlipTally can be "installed"
  to a phone home screen with an offline fallback page — cheap win given the design is
  already mobile-first.

## Later — v1+

Bigger, riskier bets:

- **Live platform integrations.** Vinted/eBay/Depop APIs (where available) to pull sales
  automatically instead of manual entry or CSV import. eBay has a public API; Vinted and
  Depop's are more limited — likely CSV/email-parsing bridges remain necessary for those.
- **Self Assessment export.** A guided flow that maps FlipTally's tax-year summary onto
  the actual HMRC Self Assessment "trading income" boxes, for people who do cross the
  trading allowance and need to file.
- **Multi-currency.** Currently GBP-only by design (it's a UK-HMRC-specific tool); if
  there's demand from sellers using non-UK platforms, this would need real thought about
  whether it dilutes the product's focus.
- **Accountant sharing.** A read-only, time-limited share link for a tax-year summary so
  sellers can hand it to an accountant without exporting/emailing files.
- **Insights/trends.** Profit-over-time charts, best/worst performing platform or
  category, average margin per item — useful once there's enough transaction history per
  user to make trends meaningful.
- **Native mobile wrapper.** The UI is already designed mobile-first; wrapping it with
  Capacitor/Expo for push notifications (e.g. "you're 80% to the HMRC threshold") would
  be more impactful than a from-scratch native rebuild.

## Someday / needs validation

Ideas worth revisiting once there's real user feedback, not committed to:

- VAT registration threshold (£90,000) tracking, for sellers who outgrow the trading
  allowance entirely and become VAT-relevant.
- Postage cost presets per platform/carrier to speed up data entry.
- Item categories/tags beyond platform and resale/clear-out, for people who want finer
  reporting (e.g. clothing vs electronics).
- Dark mode (the design system in `globals.css` already has CSS variables ready for it;
  it was left out of v0.0.0-beta to keep scope tight).
- Localisation for non-UK tax regimes — a much bigger undertaking, since the whole
  premise of the app is UK-specific thresholds.

---

Have a suggestion? Open an issue or PR against
[christopherdally/fliptally](https://github.com/christopherdally/fliptally).
