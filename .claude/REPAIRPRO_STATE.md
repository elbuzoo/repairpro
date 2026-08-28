# RepairPro SaaS — Persistent State

This file is the source of truth for development progress across sessions.
Read this file (and `CLAUDE.md`) at the start of every session before touching code.

## Current Phase

PHASE 4 — Vertical configuration architecture, first slice — **DONE and verified
against a real database.**

## Current Task

None. The first vertical-config slice (config-as-code registry, per-company
categories/statuses, onboarding seeding, related IDOR fixes) plus frontend
terminology wiring (nav/topbar → `<h2>` headings → button/modal labels →
form-field labels → `enabledModules` nav visibility, five incremental
follow-ups this session) are all implemented, applied to the real MySQL
database, and functionally verified where a live browser/second vertical isn't
required (see "Tests Run"). Terminology coverage is complete for every UI
element that maps to a vertical concept, and the nav now respects
`enabledModules` (though that specific piece only has logic-level verification
— see "Known Issues"). Next task should be picked fresh — see "Next
Recommended Action".

## Completed Work

- **PHASE 0 audit performed (read-only)**, findings below.
- `CLAUDE.md` already exists at repo root and is accurate — verified against actual
  code (server.js, middleware/auth.js, routes/auth.js, prisma/schema.prisma). No
  changes made to it. This effectively pre-satisfies most of PHASE 1.
- Prior to this session (per `CLAUDE.md` audit history), a **2026-08 tenant-isolation
  sweep** already fixed three recurring cross-tenant bug classes across all 9 route
  files (unscoped read-back after scoped write, trusting client-supplied FK ids,
  side-effect writes gated on the wrong check). This is real progress toward PHASE 2,
  already done before this master-prompt run started.

- **PHASE 4 first slice — vertical configuration architecture (code complete
  AND DB-verified — see below).** User confirmed (via AskUserQuestion) both key design
  decisions: config-as-code (not DB-driven) for the vertical registry, and
  migrating `ApplianceCategory`/`RepairStatus` from global to per-company tables.
  Files added/changed:
  - `backend/config/verticals/applianceRepair.js` (new) — the appliance_repair
    vertical's terminology map, enabled modules list, and `defaultSeed`
    (categories + statuses, copied verbatim from `prisma/seed.js`'s existing demo
    data so company 1's behavior is unchanged).
  - `backend/config/verticals/index.js` (new) — `VERTICALS` registry (currently
    just `appliance_repair`), `TARGET_BUSINESS_TYPES` (all 7 roadmap verticals, for
    signup input validation), `getVerticalConfig(businessType)` with graceful
    fallback to `appliance_repair` for verticals not yet built. Adding vertical #2
    later = one new config file + one registry line.
  - `backend/prisma/schema.prisma` — added `companyId` to `ApplianceCategory` and
    `RepairStatus` (with `Company` relation + `@@unique([companyId, name])`,
    replacing the old globally-unique `RepairStatus.name`), added the two reverse
    relation arrays on `Company`.
  - `backend/routes/auth.js` — signup now imports `TARGET_BUSINESS_TYPES` /
    `getVerticalConfig` from the new config module (removed the duplicate inline
    array) and, inside the existing signup transaction, seeds the new company's
    own `appliance_categories` and `repair_statuses` rows from the vertical's
    `defaultSeed`. This is what actually fulfills section 6's "seed the correct
    default configuration for that business" requirement — previously signup
    stored `business_type`/`language` but seeded nothing.
  - `backend/routes/appliances.js` — `GET /categories` now filters by
    `company_id` (was returning all companies' categories globally). `POST /`
    now validates `category_id` belongs to the caller's company before insert
    (previously trusted it straight from `req.body` — an IDOR once the table
    became per-company) and the post-insert read-back is now scoped by
    `company_id` too.
  - `backend/routes/workOrders.js` — added `GET /statuses` (company-scoped list,
    replaces a hardcoded frontend status array). `POST /` no longer hardcodes
    `status_id = 1` for new work orders (that literal ID is no longer
    company-portable once statuses are per-company) — it now looks up the
    caller's company's lowest-`sort_order` status. `PUT /:id` and
    `PATCH /:id/status` now validate `status_id` belongs to the caller's company
    before using it (new IDOR fix, same bug shape as the 2026-08 sweep). Also
    fixed `PUT /:id` trusting `technician_id` from the body with no ownership
    check (found incidentally while in this function — `POST /` already had this
    check, `PUT /:id` didn't).
  - `frontend/components/workorders.js` — removed the hardcoded `STATUSES` const
    (ids 1–7 assumed to be stable/global, which breaks once every company has its
    own auto-increment status rows); now fetches `/work-orders/statuses` once at
    render time into a closure-scoped `STATUSES` variable used by both the status
    filter dropdown and the status-edit dropdown. No other frontend file
    references status/category IDs (confirmed via grep).
  - `backend/scripts/migrate-vertical-tables.js` (new) — idempotent, re-runnable
    migration script (uses `pool`/`transaction` from `services/db.js`, no new
    dependencies). Adds nullable `company_id` to both tables → backfills existing
    (pre-migration, global) rows to the lowest-id company → clones the full
    category/status set for every *other* existing company → remaps any
    appliance/work-order that already pointed at another company's now-cloned row
    (matched by name) → sets `company_id` NOT NULL → adds `FOREIGN KEY ...
    ON DELETE CASCADE` on both tables → drops the old global
    `UNIQUE(repair_statuses.name)` index (found dynamically via
    `information_schema`, not hardcoded, since its real name wasn't known without
    DB access) → adds `UNIQUE(company_id, name)` on both tables matching the
    `schema.prisma` map names. **Not needed/run this session** — the DB turned
    out to be empty, so `prisma db push` created the correct schema directly;
    this script remains for migrating an already-populated database later.
  - All six touched/new backend `.js` files passed `node --check` (syntax only,
    not run) this session — later actually run live, see below.

- **DB access resolved.** User reset the local MySQL root password (`MySQL80`
  Windows service, standard MySQL Installer layout —
  `C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqld.exe`, config at
  `C:\ProgramData\MySQL\MySQL Server 8.0\my.ini`) via the documented init-file
  method. New password is in `backend/.env` (`DB_PASSWORD`) and the root `.env`
  (`DATABASE_URL`, `!` percent-encoded as `%21`) — **not** written here since this
  file is committed to the repo.

- **The `repairpro` database did not exist on this MySQL instance at all**
  (only stock `sakila`/`world` sample DBs were present) — this environment's DB
  had never actually been initialized. Also discovered: `database/schema.sql` is
  stale (missing `companies.business_type`/`companies.language`, which
  `schema.prisma` and `routes/auth.js` already depend on) — did **not** run it
  and did **not** touch the file, per `CLAUDE.md`'s "don't overwrite without
  explicit instruction." Instead built the DB from the real source of truth:
  - Fixed `backend/prisma/seed.js` to pass the now-required `companyId: 1` on
    every `appliance_categories`/`repair_statuses` seed row (schema.prisma made
    it required this session; seed.js hadn't been updated to match).
  - Ran `npx prisma db push` (created `repairpro` fresh, full current schema,
    zero data-loss prompts since DB was empty).
  - Ran `node prisma/seed.js` successfully — full demo dataset (company 1)
    seeded correctly with the new per-company category/status rows.
  - `backend/scripts/migrate-vertical-tables.js` (written earlier this session)
    was **not needed/run** — it exists for migrating an already-populated DB;
    this DB was empty so a straight `prisma db push` was sufficient. Keep the
    script for anyone whose DB already has real data before running this.

- **Two more real bugs found and fixed while live-testing** (both pre-existing,
  unrelated to the vertical-config work, both **blocking** — the app could not
  authenticate or create a second company's work order/invoice at all before
  these fixes):
  1. `req.user.permissions = JSON.parse(req.user.permissions)` in
     `middleware/auth.js`, plus the same pattern twice in `routes/auth.js`
     (signup + login responses) — `mysql2` auto-parses MySQL `JSON` columns into
     JS objects, so `JSON.parse()` on an already-parsed object threw
     `"[object Object]" is not valid JSON`. This broke **every** authenticated
     request and both signup and login. Fixed by removing the redundant
     `JSON.parse()` calls (3 call sites). This had apparently never been
     exercised against a real MySQL instance before this session (consistent
     with the DB-never-initialized finding above).
  2. `WorkOrder.orderNumber` and `Invoice.invoiceNumber` were `@unique`
     **globally** in `schema.prisma`, but the number-generation logic in
     `workOrders.js`/`invoices.js` (`WO-YYYY-NNNN` / `INV-YYYY-NNNN`) counts
     per-company. Two different companies' first work order of the year both
     produce `WO-2026-0001` → global unique constraint → second company's
     `POST /work-orders` (and, by the same logic, `POST /invoices`) fails with
     409 for every company except whichever claimed a given number first. Found
     by hitting exactly this while testing cross-company isolation. Fixed by
     changing both to `@@unique([companyId, orderNumber])` /
     `@@unique([companyId, invoiceNumber])` and applying via
     `prisma db push --accept-data-loss` (user confirmed — no rows were
     actually dropped, it only adds a composite unique index; confirmed
     immediately after that it applied cleanly with no constraint-violation
     errors).

- **Frontend terminology wiring (PHASE 4 follow-up, requested and done this
  session).** Added `backend/routes/verticals.js` (`GET /api/verticals/config`,
  authenticated, looks up the caller's company's `business_type` and returns
  `getVerticalConfig(businessType)`'s `terminology`/`enabledModules`), mounted at
  `/api/verticals` in `server.js`. Frontend (`frontend/app.js`) fetches it once
  in `showAppShell()` (fire-and-forget, not blocking dashboard render — module
  ships with English `appliance_repair` defaults baked in so the UI is correct
  even before the fetch resolves or if it fails) and applies labels to the 5 nav
  items that map 1:1 to a terminology concept (customers, work orders,
  technicians, invoices, payments — each nav `<span>` given a stable `id` in
  `index.html` for targeting) plus the topbar page title via `viewMeta[...].title`.
  Deliberately scoped to nav + topbar title only, not every in-page `<h2>` across
  6+ component files, and deliberately not the "Inventory" nav item (module name,
  not a 1:1 terminology concept). Pluralization is a naive `+s` (fine for the one
  vertical/language that exists today; real i18n/pluralization is PHASE 6, not
  this). Verified live: signed up a company, called `/verticals/config`,
  confirmed it returns the correct terminology/enabledModules JSON; test company
  cleaned up afterward via normal cascade delete (no RESTRICT conflicts this
  time — no work_orders/customers existed for it).

- **Cleaned up the 6 leftover test companies (ids 2–7), user-requested.** First
  attempt used `SET FOREIGN_KEY_CHECKS=0` around `DELETE FROM companies WHERE
  id != 1` — **this was wrong**: disabling FK checks skips MySQL's own cascade
  enforcement, so it deleted the company rows but left every child row
  (customers, work_orders, categories, statuses, users, appliances,
  repair_notes, ...) orphaned in place instead of cascading. Caught it via an
  explicit orphan-count check afterward. Fixed by deleting orphaned rows in
  every affected table (in two passes — the first pass missed `appliances` and
  `repair_notes` because it ran before their parent `customers`/`work_orders`
  rows had actually been deleted, another ordering mistake, corrected
  immediately). Final state fully verified: zero orphans across every FK
  relationship in the schema (explicit `LEFT JOIN ... WHERE parent.id IS NULL`
  checks per table, not just row counts), and company 1's row counts confirmed
  to exactly match the original `seed.js` output. Worth remembering: don't
  reach for `FOREIGN_KEY_CHECKS=0` as a shortcut for cascade deletes — it does
  the opposite of what you want.

- **In-page `<h2>` headings wired too (requested this session, follow-up to the
  nav/topbar work above).** Exported `terms` (live ES module binding — reads
  always see the latest fetched value, no getter needed) and a new
  `pluralTerm(key)` helper from `app.js` (naive `+s` pluralization, same
  reasoning as the nav labels). Updated the `<h2>` in `customers.js`,
  `workorders.js`, `technicians.js`, `invoices.js`, `payments.js` to
  `${pluralTerm('customer'|'workOrder'|'technician'|'invoice'|'payment')}`.
  Left `inventory.js`/`reports.js`/`settings.js` alone (not 1:1 terminology
  concepts, same call as the nav-item decision). Did **not** touch button
  labels or modal titles (e.g. "New Work Order") at this point — narrower ask,
  deferred (done in the next bullet). Verified: `node --check` on all 6
  touched files, then fetched the actual served bytes from the running server
  (`GET /app.js`, `GET /components/*.js`) and grepped them to confirm the real
  served content contains the new exports/usages (not just the source on
  disk). Could not do a visual browser check — the Claude-in-Chrome extension
  isn't connected in this environment; user should eyeball it in their own
  browser to confirm rendering, though the data path (`/api/verticals/config`)
  was already confirmed correct via live HTTP test in the previous bullet.

- **Button and modal labels wired too (requested this session, second
  follow-up).** Added `appliance: 'Appliance'` to `app.js`'s default `terms`
  fallback (needed because `customers.js`'s history-modal "Appliances" tab uses
  it, and `pluralTerm()` would throw on `undefined` before the async fetch
  resolves without a default). Exported `terms` from `app.js` for singular use
  (buttons/modal titles need singular — "Add Customer" not "Add Customers" —
  `pluralTerm()` is plural-only). Updated in each file: add/edit/create button
  text, "New X"/"Edit X" modal titles, and (in `customers.js`'s history modal)
  the "Work Orders (n)" / "Invoices (n)" / "Appliances (n)" tab labels; in
  `invoices.js`, also the "Record Payment" modal title →
  `` `Record ${terms.payment}` ``. Deliberately left individual form-field
  labels and empty-state copy untouched at this point — same "don't sweep
  every string, cover UI chrome" reasoning as the h2 work (form fields done in
  the next bullet). Verified: `node --check` on all touched files, then
  fetched actual served bytes from the running server and grepped for the
  specific new interpolations to confirm they're live (not just present in
  source on disk). No visual browser check possible in this environment
  (Claude-in-Chrome extension not connected) — same limitation as the h2 task.

- **Form field labels wired too (requested this session, third follow-up).**
  Added `category: 'Appliance Category'` to `app.js`'s default `terms`
  fallback (same undefined-before-fetch-resolves reasoning as `appliance`
  earlier). Scoped precisely to literal `<label class="form-label">` text
  naming a terminology concept — found via grep across every component file,
  not guessed: `workorders.js` ("Customer *", "Appliance Category",
  "Technician" ×2, "Customer Notes", "Appliance Brand", "Appliance Model"),
  `invoices.js` ("Customer *", "Work Order (optional)", the Record-Payment
  modal's "Invoice" field, "Payment Method *", "Payment Date"), and
  `settings.js` ("Default Payment Terms (days)", "Default Invoice Notes" —
  this file didn't import `terms` before, now does). Deliberately did **not**
  wire `settings.js`'s adjacent "Invoice Defaults" card title or "Save Invoice
  Settings" button (those are titles/buttons, a different, already-completed
  task) or dropdown placeholder text like "Select customer…" (copy, not a
  label) — kept to the literal ask. `customers.js`/`technicians.js` had no
  terminology-concept field labels left to wire (their form fields are all
  generic — "First Name", "Phone", etc. — already checked via the same grep
  pass). Verified: `node --check` on all 4 touched files, then fetched served
  bytes from the running server and grepped for each specific new
  interpolation to confirm live. No visual browser check possible in this
  environment — same limitation as the last two follow-ups.

- **`enabledModules` wired into the sidebar nav (requested this session, fourth
  follow-up — closes the gap flagged in the previous session's "Known
  Issues").** Added `MODULE_TO_VIEW` (a small map from vertical-config module
  keys to sidebar `data-view` values — casing differs, e.g. `workOrders` →
  `workorders`, and `appliances` has no standalone nav item since it's managed
  inline within customers/work orders, so it's intentionally left unmapped)
  and `applyEnabledModules(enabledModules)` in `app.js`, called from
  `loadVerticalConfig()` alongside the existing `applyTerminology()`. Hides
  any `.nav-item[data-view]` whose module isn't in the vertical's
  `enabledModules` (dashboard is always shown — not a togglable module); if
  the user is currently on a view that becomes hidden, redirects to
  dashboard. No-ops (leaves everything visible) if `enabledModules` isn't an
  array yet (fetch not resolved) or the fetch failed — same
  fail-open-to-current-behavior pattern as the terminology defaults.
  **Verification note:** since `appliance_repair` (the only real vertical
  right now) enables all 9 modules, there is currently nothing to visibly
  hide in the live app — confirmed via a pure-logic simulation (not the
  browser, which still isn't connected in this environment) using the actual
  `MODULE_TO_VIEW` map: replayed appliance_repair's real `enabledModules`
  (from the earlier live `/verticals/config` test) and got all 8 non-dashboard
  nav items visible with no regression; replayed a hypothetical restricted
  module list and confirmed it correctly hides exactly the right items while
  leaving the rest visible, and that the unmapped `appliances` module produces
  no phantom nav entry or error. Real end-to-end proof (an actual second
  vertical with a restricted module list, seen hiding real nav items in a
  live browser) isn't possible until a second vertical exists — noted as the
  honest limit of this verification, not glossed over.

## Tests Run

Live, against the real MySQL database, with the server actually running
(`npm run dev`, confirmed listening on `:3001`) — not just syntax checks:
- Signed up two brand-new companies (`appliance_repair` and `contractor` —
  the latter exercising `getVerticalConfig`'s fallback path since no contractor
  config exists yet) and confirmed each got its own 10 categories / 7 statuses
  with distinct auto-increment IDs (not the old hardcoded 1–10/1–7).
- Created a work order with no `status_id` supplied → confirmed it resolved to
  that company's own lowest-`sort_order` status (no more hardcoded literal `1`).
- Confirmed both companies could independently create `WO-2026-0001` (the
  per-company uniqueness fix).
- `PATCH /:id/status` with the caller's own company's `status_id` → 200 success.
- `PATCH /:id/status` with another company's `status_id` → 404 (IDOR fix works).
- `POST /appliances` with another company's `category_id` (own customer) → 404
  (IDOR fix works). Same call with own category → 201 success.
- `PUT /:id` on a work order with a `technician_id` that doesn't exist → 404
  (the incidental fix for the pre-existing unchecked-`technician_id` gap).
- `GET /work-orders` for company B returned only company B's 1 work order (no
  cross-tenant leakage).
- Re-verified company 1 (the original seeded demo company) after all of the
  above: its 10 categories (ids 1–10), 7 statuses (ids 1–7), and 4 work orders
  (`WO-2024-0001..0004` with original `status_id`/`category_id` values) are
  byte-for-byte unchanged — the migration path (fresh `prisma db push` + fixed
  `seed.js`) did not disturb existing demo data.
- 6 test companies (ids 2–7) from this verification were later deleted by user
  request — see the cleanup note under "Completed Work" below for how (first
  attempt used `SET FOREIGN_KEY_CHECKS=0` incorrectly and left orphaned rows;
  corrected and fully verified with zero-orphan checks across every table).
  Database is back to just company 1.

### Audit findings (PHASE 0)

**Architecture matches `CLAUDE.md` exactly** — confirmed by reading the actual files,
not just the doc:
- `backend/server.js`: Express app, mounts `backend/routes/*` only (auth, customers,
  technicians, appliances, workOrders, inventory, invoices, payments, reports,
  settings). Helmet, CORS, rate limiting (general + stricter auth limiter) already in
  place. Serves `frontend/` as static files, SPA fallback to `index.html`.
- `backend/middleware/auth.js`: JWT (`Bearer`) → looks up user+role+permissions fresh
  from MySQL on every request (`SELECT ... FROM users JOIN roles`), attaches
  `req.user`. `requireRole` / `requirePermission` middleware present; `admin` always
  bypasses. Matches documented authorization model.
- `backend/prisma/schema.prisma`: `provider = "mysql"`. Confirms DB is MySQL, not
  SQLite — `mysql2` is a real dependency in `backend/package.json`, no `sqlite3`
  package anywhere.
- Root-level duplicate files (`auth.js`, `invoices.js`, `customers.js`, `db.js`, etc.
  at repo root, plus `mnt/user-data/outputs/repairpro-backend/...`) confirmed present
  and **not imported by `backend/server.js`** — dead weight as `CLAUDE.md` says. Left
  untouched.

**Groundwork already in the schema/routes that is ahead of where a fresh PHASE 3/6
start would be:**
- `Company` model already has `businessType` (default `"appliance_repair"`) and
  `language` (default `"en"`) columns, plus `currency`/`timezone`.
- `backend/routes/auth.js` `POST /signup` already accepts and validates
  `business_type` (against all 7 target verticals: appliance_repair, freelancer,
  contractor, law_firm, gym, restaurant, medical) and `language` (`en`/`es`) at
  signup, and stores them on the new `Company` row inside a transaction alongside the
  admin user. This is real, working code — not a stub.

**Gaps found (i.e. what PHASE 3/4/6/10 actually still need to build):**
1. **No onboarding seeding of vertical defaults.** `backend/prisma/seed.js` only
   seeds one fixed demo company (id=1) + 5 global roles. A brand-new signup gets a
   `Company` row with the right `businessType`/`language` but **no default
   categories, statuses, or services get created for it** — because:
2. **`ApplianceCategory` and `RepairStatus` are global tables, not per-company**, and
   hardcoded to appliance-repair vocabulary ("Diagnostic", statuses like whatever's
   seeded). Every tenant currently shares the same category/status rows regardless of
   `businessType`. This will need to become per-company (or a global template ×
   company-selected-subset) before a second vertical can exist meaningfully.
3. **No vertical-configuration mechanism exists yet.** `ALLOWED_BUSINESS_TYPES` in
   `auth.js` is just a validation array — nothing anywhere (backend or frontend)
   reads `Company.businessType` to change terminology, navigation, enabled modules,
   or defaults. PHASE 4 has not started.
4. **No i18n system exists.** `Company.language` is captured and validated at signup
   but nothing consumes it. All frontend strings in `frontend/app.js` and
   `frontend/components/*.js` are hardcoded English. PHASE 6 has not started
   (matches `CLAUDE.md`'s own "Localization rules (in progress — not yet
   implemented)" section).
5. **`Role` is a global table** (not per-company), with role names/permission
   templates generically named but implicitly appliance-repair-shaped (e.g.
   `technician`). Fine as-is (roles are templates, not tenant data, so this isn't a
   tenant-isolation bug), but will need a decision once a second vertical needs
   different role vocabulary (e.g. "Attorney").
6. **No subscription/plan model** (PHASE 10 not started) — no tables, no capability
   checks anywhere.
7. No email verification, no password reset flow yet — expected at this stage, not a
   gap relative to current phase.
8. A `.env` exists at the **project root** (not just `backend/.env`) — not opened
   (may contain secrets), just noting its existence in case it's a leftover from an
   older layout worth confirming isn't accidentally used by anything.

## Remaining Work

Roughly in master-prompt phase order, adjusted for what's already done. PHASE 4's
first slice (schema migration, onboarding seeding, and terminology wiring across
nav/topbar/h2/buttons/modals/form-field-labels) is **done and DB-verified** —
see "Completed Work". What's left:
- PHASE 4 tail: what remains hardcoded (generic field labels with no
  terminology-concept mapping, empty-state/hint copy) is out of scope for the
  terminology system itself, not deferred work within it — see "Next
  Recommended Action" #2.
- Decide whether/how to reflect the schema changes in `database/schema.sql`
  (the DDL backup, now meaningfully stale) — `CLAUDE.md` says not to overwrite
  it without explicit instruction, so ask before touching it.
- PHASE 2: spot-verify the 2026-08 tenant-isolation sweep still holds as new
  routes are touched (don't re-audit wholesale — verify incrementally per
  `CLAUDE.md`).
- PHASE 5: Appliance Repair vertical cleanup (low priority until a second
  vertical actually exists to compare against).
- PHASE 6/7: i18n dictionary system + locale-aware formatting (the terminology
  system built this session is the foundation this would build on).
- PHASE 8/9: security hardening pass + high-value tests once the above stabilizes.
- PHASE 10+: subscription abstraction, production prep, Stripe, PWA, Capacitor,
  additional verticals — all later.

## Known Issues

- See "Gaps found" above (items 4–6). None are security bugs — they're missing
  functionality relative to the SaaS vision. Items 1, 2, and 3 (no onboarding
  seeding, global categories/statuses, no vertical-configuration mechanism) are
  now resolved and DB-verified — a real vertical-config registry exists,
  `businessType` drives both terminology and now nav module visibility (see
  "Completed Work"). Caveat: the `enabledModules` → nav-hiding logic is only
  proven correct via a pure-logic simulation, not a live browser with an
  actual second, restricted vertical (none exists yet) — see the verification
  note on that bullet in "Completed Work".
- `database/schema.sql` (the DDL backup) is now further out of date than before
  this session — it was already missing `companies.business_type`/`language`,
  and now also doesn't reflect the per-company `appliance_categories`/
  `repair_statuses`/`company_id` columns or the `orderNumber`/`invoiceNumber`
  uniqueness fix. `CLAUDE.md` says not to overwrite it without explicit
  instruction — ask the user before touching it.

## Important Architectural Decisions

- **DB platform conflict between this master prompt and the standing project
  decision — resolved in favor of the standing decision.** This master prompt's
  section 14 says "Current development database: SQLite + Prisma... continue using
  SQLite." That is **not what this repo does or has decided.** `CLAUDE.md` (which
  per system instructions overrides default behavior) states: "Database: MySQL,
  accessed via a raw `mysql2` connection pool... there is no SQLite in this project
  despite what older planning docs may say" and explicitly: "Do not introduce
  SQLite... without explicit user approval — this was already raised and decided
  (keep MySQL + raw SQL, see audit history)." Confirmed against real code
  (`mysql2` dependency, `prisma/schema.prisma` provider=mysql, hand-written SQL in
  every route). **Decision: keep MySQL + raw SQL. Do not introduce SQLite.** Flagged
  to user in-session; no action taken that would change the DB target.
- Prisma remains schema-only (`db push` + `seed.js`), never `@prisma/client` for
  route queries — confirmed still true, no route imports it.
- Vertical config and i18n both have real schema groundwork already
  (`businessType`, `language` columns) that predates this master prompt — build on
  it rather than redesigning `Company`'s shape.

## Files Recently Modified

- `.claude/REPAIRPRO_STATE.md` (this file)
- `backend/config/verticals/applianceRepair.js` (new)
- `backend/config/verticals/index.js` (new)
- `backend/scripts/migrate-vertical-tables.js` (new — written, not needed/run
  this session since the DB was empty; kept for future use on a populated DB)
- `backend/prisma/schema.prisma` (ApplianceCategory/RepairStatus company_id +
  unique constraints, Company relations, WorkOrder/Invoice per-company unique
  order/invoice numbers)
- `backend/prisma/seed.js` (added required `companyId: 1` to category/status seed rows)
- `backend/routes/auth.js` (signup seeding + import from config/verticals)
- `backend/routes/appliances.js` (company-scoped categories, category_id ownership check)
- `backend/routes/workOrders.js` (GET /statuses, status_id + technician_id ownership checks, dynamic initial status)
- `backend/middleware/auth.js` (removed broken `JSON.parse()` on already-parsed permissions)
- `frontend/components/workorders.js` (fetch statuses instead of hardcoded array)
- `backend/.env`, `.env` (root) — updated `DB_PASSWORD`/`DATABASE_URL` with the
  reset MySQL root password
- `backend/routes/verticals.js` (new — `GET /api/verticals/config`)
- `backend/server.js` (mount `/api/verticals`)
- `frontend/app.js` (terminology loading + nav/topbar label application)
- `frontend/index.html` (added stable `id`s to 5 nav label `<span>`s)
- `frontend/components/customers.js`, `workorders.js`, `technicians.js`,
  `invoices.js`, `payments.js` (h2 headings use `pluralTerm(...)`; buttons and
  modal titles in `customers.js`/`workorders.js`/`technicians.js`/`invoices.js`
  use `terms.*`/`pluralTerm(...)` — `payments.js` has no buttons/modals of its
  own, nothing to change there); `workorders.js`/`invoices.js` also had their
  terminology-concept `<label>`s wired
- `frontend/components/settings.js` (newly imports `terms`; two field labels wired)
- `frontend/app.js` (added `MODULE_TO_VIEW` + `applyEnabledModules()`, wired
  into `loadVerticalConfig()`)

## Database Changes

**Applied and verified live** against the local MySQL server (`localhost:4003`,
database `repairpro`):
- `repairpro` database created from scratch via `npx prisma db push` (it didn't
  exist before this session).
- Full current schema applied, including: `appliance_categories.company_id`,
  `repair_statuses.company_id` (both with FK → `companies.id` ON DELETE CASCADE
  and `UNIQUE(company_id, name)`), and `WorkOrder`/`Invoice` switched from a
  globally-unique order/invoice number to `UNIQUE(company_id, orderNumber)` /
  `UNIQUE(company_id, invoiceNumber)` (applied via
  `prisma db push --accept-data-loss`, user-confirmed; no rows lost).
- `node prisma/seed.js` run successfully — company 1's full demo dataset
  (roles, users, technicians, 10 categories, 5 customers, 5 appliances, 7
  statuses, inventory, 4 work orders, 4 invoices + items, 2 payments) is live
  and confirmed unchanged after all the above.
- Various test companies created during live testing throughout this session
  were all deleted afterward (last one, id 8, via clean cascade delete; the
  earlier batch ids 2–7 via the corrected cleanup — see "Completed Work"). As
  of now, `companies` contains only id 1 (the original seeded demo company).

## Tests Run

No automated test framework (per `CLAUDE.md`). Verification this session was:
`node --check` (syntax only) on all touched files, **plus live end-to-end HTTP
testing against the running server and real database** — see the detailed list
under "Completed Work" → "Tests Run" above (signup seeding, cross-company
isolation, IDOR checks, order-number collision fix, demo-data-unchanged check).

## Last Successful Build

`npm run dev` in `backend/` — started cleanly, listened on `:3001`, served real
traffic for all the tests above. Confirmed working this session.

## Next Recommended Action

1. Decide whether/when to update `database/schema.sql` to match current reality
   — it's now meaningfully stale (see "Known Issues"). Ask before touching it
   per `CLAUDE.md`.
2. PHASE 4 further continuation (nav/topbar/h2/buttons/modals/terminology-concept
   form labels all done): remaining hardcoded English is generic field labels
   with no terminology-concept mapping ("First Name", "City", etc.) and
   empty-state/hint copy ("No customers yet", "Applied to new invoices by
   default"). Not done — genuinely out of scope for the terminology system
   (there's no concept for these to map to), not just deferred.
3. `enabledModules` is now wired into the sidebar nav (`app.js`'s
   `applyEnabledModules`) — done, but only verified via logic simulation, not
   a live browser with an actual restricted vertical (none exists yet, since
   only `appliance_repair` is registered and it enables everything). Real
   end-to-end proof needs either a second vertical or a browser connection.
4. A visual browser check of the terminology wiring (nav, h2s, buttons, modals,
   form labels, and now module visibility) hasn't been possible in this
   environment — worth doing whenever Claude-in-Chrome is connected, or just
   have the user glance at it.
5. Otherwise, pick up wherever the user directs next.

## Resume Keyword

REPAIRPRO-CONTINUE

## Version Control

Repo was not under git at the start of this session (`git status` failed with
"not a git repository"). User asked to `git init` + commit. Added a
`.gitignore` first (`node_modules/`, `.env`, `.env.local`, `*.log`,
`.DS_Store`) — none existed before, and `backend/.env`/root `.env` contain real
secrets (DB password, JWT secret) that must never be committed. Verified via
`git diff --cached --name-only` that no `.env` or `node_modules` paths were
staged before committing. Root commit `111cced` — 62 files, everything through
the PHASE 4 vertical-config work (backend + frontend + this state file). Root-
level stale duplicate files and `mnt/user-data/outputs/...` (see "Audit
findings" above) were committed as-is, matching `CLAUDE.md`'s "leave them,
they're dead weight pending cleanup" guidance — not excluded, not cleaned up,
just present in history now like they were on disk.
