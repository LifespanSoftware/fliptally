# FlipTally changelog

All notable changes to FlipTally are documented here. FlipTally is designed and built by
[Lifespan Software](https://lifespansoftware.com).

Format loosely follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [0.1.0] — 2026-12-12

Accounts and the admin area: sign-in with your own account, two-step sign-in,
signed-in devices, and admin pages for status, users, errors, scheduled jobs and the
audit log. Also: a home page about FlipTally for visitors, receipt photos that save,
and a health check for uptime monitors.

### Added

- **Accounts** — FlipTally now has real accounts instead of one shared passcode. Each
  person sees only their own sales. The first visit to a new (or upgraded) FlipTally
  creates the admin account; sales from before accounts existed go to it.
- **Users page for admins** (Me → Admin → Users) — add, edit, block and delete users,
  make someone an admin, and reset a forgotten password. New and reset accounts get a
  temporary password that must be changed at the next sign-in. The last active admin
  can't be demoted, blocked or deleted.
- **Audit log for admins** (Me → Admin → Audit log) — who did what and when: sign-ins,
  failed sign-ins and paused sign-ins, user and password changes, sales added, edited,
  deleted, imported and exported (without item names or amounts), and the recovery
  command. Searchable, filterable, exportable as CSV, and old entries are removed daily
  after a year (`FLIPTALLY_AUDIT_DAYS` to change it).
- **Signed-in devices** (Me → Signed-in devices) — every device you're signed in on, with
  browser, IP address and when it was last used; sign out one device, or **sign out
  other devices** at once. Admins can also **sign a user out everywhere** from the Users
  page, which shows how many devices each person is signed in on. All of these are in the
  audit log.
- **Two-step sign-in** (Me → Two-step sign-in) — after your password, a 6-digit code from
  an authenticator app. Set up by scanning a QR code, tapping "Open in authenticator app"
  on the phone, or typing the key. You get 10 one-time recovery codes for a lost phone.
  Turning it off or making new codes asks for your password. Admins can reset it for a
  user from the Users page, and the recovery command turns it off too. Wrong codes are
  limited like passwords, a code can't be used twice, and all of it is in the audit log.
- **Change password and Sign out** on the Me page.
- **Locked-out recovery** — `node scripts/create-admin.mjs --email you@example.com` on
  the server makes or restores an admin with a temporary password.

- **A home page about FlipTally** — visitors who aren't signed in now see what FlipTally
  does, with screenshots, why HMRC reporting matters and how it works, instead of a
  sign-in form. Help, What's new and Terms can be read without signing in too, and the
  sign-in screen links to it ("What is FlipTally?").
- **Status page for admins** (Me → Admin) — what needs attention first (open errors,
  failed or late jobs, low disk, the old passcode still set), then tips (back up the
  encryption key, admins without two-step), then version, uptime, database size, disk
  space and counts.
- **Error log for admins** (Me → Admin → Errors) — errors on the server and in people's
  browsers, grouped so a repeat counts up instead of adding a line, with the stack and
  page. **Resolve** one once it's fixed; it reopens by itself if it happens again. A
  friendly "Something went wrong" screen with a Try again button replaces the blank page.
- **Scheduled jobs for admins** (Me → Admin → Jobs) — the background housekeeping
  (tidying the audit log, sign-ins and old errors, encrypting secrets) with when each last
  ran, how it went and when it runs next, and **Run now**.
- **Health check** — `/api/health` answers without signing in, with the version and
  whether the database is reachable, for uptime monitors and Docker.
- **Version in the app** — the Me page shows the version, and the in-app changelog is now
  read from this file, so they can't drift apart.
- **Installable app** — a web app manifest (`src/app/manifest.ts`) with generated brand
  icons, so FlipTally can be added to a phone or desktop home screen.
- **Offline app shell** — a lightweight service worker (`public/sw.js`) caches visited
  pages and static assets so the app still opens without a connection, falling back to a
  dedicated `/offline` screen. Sales data always requires a live connection; this isn't
  offline editing.
- **Me → Help** tab with a screenshot-led tour of every screen, and a README screenshots
  section.

### Fixed

- **Receipt photos now save.** They were silently dropped when a sale was saved. Photos
  are now shrunk on your phone (to 1600px, under 2MB) instead of being refused when they
  are over 1.5MB, show on the edit screen (tap for full size), and can be removed.

### Changed

- **Next.js 16.4.6** — patch update fixing the security advisories reported against
  16.4.4.
- **Safer sign-in** — the sign-in cookie is now a random, signed session token instead of
  the passcode itself, and repeated wrong passwords pause sign-in for 15 minutes.
  `FLIPTALLY_PASSCODE` is now only used once, to claim an upgraded deployment.
- **Secrets are encrypted** — two-step secrets and the generated session secret are now
  stored encrypted (AES-256-GCM). The key comes from `FLIPTALLY_ENCRYPTION_KEY`, or a key
  file FlipTally makes next to the database (`fliptally-encryption.key`): back it up
  with the database. Secrets saved earlier are encrypted at start-up.
- The Docker health check now uses `/api/health`.

### Try it

- On a FlipTally with no accounts, open any page: you land on Set up, and creating the admin there shows your existing sales on Home.
- Me → Admin → Users → Add a user: a temporary password appears once; signing in with it asks for a new password before anything else.
- Sign in as that user: their Sales list is empty and they can't see the admin's sales; Me has no Admin link.
- On the Users page, try to make yourself a User while you're the only admin: it refuses with "FlipTally needs at least one active admin".
- Block a user who is signed in elsewhere: their next page load sends them to sign in, and signing in says the account is blocked.
- Reset a user's password: their old password stops working and the new temporary one asks for a change.
- Enter a wrong password 10 times: the 11th try says "Too many sign-in attempts".
- Run `node scripts/create-admin.mjs --email you@example.com` on the server: it prints a temporary password that signs in as an admin.
- Enter a wrong password, then open Me → Admin → Audit log: "Failed sign-in" is at the top with the email tried and the IP.
- Block and then edit a user: the audit log shows "Blocked a user" and "Edited a user" with what changed, e.g. "role: User → Admin".
- Search the audit log for "failed" and choose "Users" under Show: each narrows the list; Clear filters brings everything back.
- Export CSV on the audit log: the file opens in a spreadsheet, and "Exported the audit log" appears in the log.
- Add a sale named "Test item": the audit log shows "Added a sale" but never the words "Test item".
- Sign in on your phone and a computer, then open Me → Signed-in devices on the phone: both are listed, the phone marked "This device".
- Tap "Sign out other devices": the computer's next page load goes to the sign-in screen, and the phone stays signed in.
- On the Users page, "Sign out everywhere" for a user who is signed in: their device count drops to 0 and they have to sign in again.
- Me → Two-step sign-in → Turn on: scan the QR code (or tap "Open in authenticator app" on the phone), enter the code, and 10 recovery codes appear.
- Sign out and back in: after the password, FlipTally asks for the 6-digit code, and the right code signs you in.
- On the code screen, tap "Lost your phone? Use a recovery code": one of the saved codes signs you in once; the same code a second time is refused.
- On the Users page, "Reset 2-step" for a user: they can then sign in with just their password.
- Add a sale with a photo taken on your phone: it saves, shows on the sale's edit screen, opens full size when tapped, and "Remove" takes it off.
- In a private window, open FlipTally's address: the page about FlipTally appears, with no tab bar, and "Sign in" leads to the sign-in screen.
- Signed in, open FlipTally's address: Home with your HMRC reporting check appears as before.
- Open Me → Admin: the Status page lists anything that needs you first, or says "All good".
- Open `/api/health` in a private window (not signed in): it shows `"ok":true` and the version.
- Me shows the version (v0.1.0), and Me → What's new shows this release marked "You're on this version".
- Open Me → Admin → Jobs and tap "Run now" on "Tidy sign-ins": it shows the result, and the audit log shows "Ran a scheduled job".
- Open Me → Admin → Errors: if there are none it says "No open errors"; Resolve one, and it moves to the Resolved tab.
- Restart FlipTally: Me → Admin → Jobs shows "Encrypt stored secrets" ran at start-up, and people with two-step can still sign in with their codes.

## [0.0.0-beta] — 2026-11-02

First beta build of FlipTally — a profit and HMRC-threshold tracker for people selling on
Vinted, eBay, Depop and similar platforms.

### Added

- **Home dashboard** — an HMRC reporting check for the current calendar year, tracking
  progress towards the 30-sale and £1,700 platform-reporting thresholds, plus profit for
  the current tax year and a by-platform breakdown.
- **Add a sale** — log an item in seconds: platform (Vinted, eBay, Depop, Other), whether
  it was a resale or a clear-out of your own things, sold price, cost, postage & fees, and
  date sold. Profit is calculated live as you type. Optional receipt photo attachment.
- **Sales list** — every sale in one place, searchable and filterable by resale/clear-out
  and by platform.
- **CSV import** — bring in sales from a spreadsheet or another platform's export.
  Recognises common column names (Item, Platform, Sold for, Paid, Date sold, etc.).
- **Tax year summary** — resale takings against the £1,000 trading allowance, cost of
  goods, postage & fees, and profit for the current UK tax year (6 April – 5 April).
  Clear-outs are shown separately as usually non-taxable. A note on Making Tax Digital for
  Income Tax (from April 2027, £30,000+ income).
- **Export summary** — download a tax year's sales as a PDF summary or a CSV file.
- **Me tab** — app info, links to HMRC guidance, changelog, and a full CSV export of all
  sales.

### Known limitations (beta)

- Single-user, self-hosted: no multi-account login yet. An optional shared passcode can
  gate access to a deployment (`FLIPTALLY_PASSCODE`).
- No live integrations with Vinted, eBay or Depop — sales are logged manually or imported
  via CSV.
- Receipt photos are stored inline in the database; very large images are rejected rather
  than resized. _(Fixed in 0.1.0: photos are now resized.)_
- FlipTally gives general guidance based on published HMRC thresholds, not tax advice.
  Always check current rules on [gov.uk](https://www.gov.uk) or with an accountant.

---

_FlipTally is not affiliated with Vinted, eBay, Depop or HMRC._
