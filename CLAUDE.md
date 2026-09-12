# CLAUDE.md — RepairPro

Source of truth for working in this repo. Read before making structural changes.

## Architecture

- Node.js/Express backend (`backend/server.js`), ESM (`type: module`).
- **Database: MySQL**, accessed via a raw `mysql2` connection pool (`backend/services/db.js`), with hand-written SQL in every route file. This is the real runtime data layer — there is no SQLite in this project despite what older planning docs may say.
- **Prisma** (`backend/prisma/schema.prisma`, provider `mysql`) is used only for schema definition (`prisma db push`) and `backend/prisma/seed.js`. No route imports `@prisma/client` for queries — do not introduce Prisma Client query calls into routes; keep the raw-SQL pattern consistent.
- Frontend: plain vanilla JS SPA, no framework, no bundler, no build step (`frontend/app.js`, `frontend/components/*.js`, `frontend/index.html`), served as static files directly by Express. Auth token kept in `localStorage`.
- Auth: JWT access token (8h) + refresh token (30d, bcrypt-hashed in DB) via `backend/middleware/auth.js` and `backend/routes/auth.js`.
- Authorization: role name + per-resource JSON permissions map (`{resource: 'r'|'rw'}` or `{all:true}`) via `requireRole`/`requirePermission` middleware. `admin` role always bypasses.
- Modular monolith. Single Express app, single MySQL database, tenant-partitioned by `company_id`. No microservices.

## Repo layout notes

- `backend/routes/*.js` and `backend/middleware/*.js` are the live code.
- The project root also contains a **stale, unused duplicate** of some routes/middleware (e.g. root `auth.js`, `invoices.js`) plus `mnt/user-data/outputs/...`. `backend/server.js` only imports from `backend/routes/*` — never edit the root-level duplicates, they are dead weight pending cleanup/removal.
- `schema.sql` / `database/schema.sql` are MySQL DDL backups — do not overwrite without explicit instruction.

## Multi-tenancy rules

- Every tenant-owned table has a `company_id` column. Every query on tenant data MUST filter by `company_id`.
- Always derive `company_id` from `req.user.company_id` (set by the `authenticate` middleware from the verified JWT + DB lookup). **Never** trust a `company_id` from `req.body`/`req.query`/`req.params`.
- For entities without their own `company_id` (e.g. `Appliance`, scoped only via `customer_id` → `Customer.company_id`), resolve and verify the parent's `company_id` server-side before any read or write.
- When adding a new tenant-owned table/route, follow the existing pattern in `customers.js`/`workOrders.js`/`invoices.js`: `WHERE id = ? AND company_id = ?` on every SELECT/UPDATE/DELETE, `company_id` from `req.user` on every INSERT.

**2026-08 tenant-isolation sweep** — audited all 9 route files; fixed three recurring bug shapes, all now resolved but worth guarding against in new code:
  1. *Unscoped read-back after a scoped write* — `UPDATE ... WHERE id=? AND company_id=?` followed by `SELECT * FROM x WHERE id=?` (missing `company_id`). The write was safe but the response leaked another company's row. Fixed in `appliances.js`, `technicians.js`, `inventory.js`, `customers.js`, `workOrders.js`. Rule: every read-back after a mutation must repeat the same `company_id` filter and return 404 if no row matches.
  2. *Trusting a foreign-key ID from the client without checking it belongs to the caller's company* — e.g. `workOrders.js POST /` used to insert `customer_id`/`appliance_id`/`technician_id` straight from `req.body`, letting a work order be linked to another company's customer (then exposed via joins). Rule: any FK ID coming from the request body must be verified against `company_id` (directly, or transitively through its owning entity) before use.
  3. *Side-effect writes gated on the wrong check* — `workOrders.js PATCH /:id/status` and `POST /:id/notes` inserted a `repair_notes` row without confirming the parent work order belonged to the caller's company (status update was scoped, but the note insert wasn't; the notes endpoint had no check at all). Rule: check `result.affectedRows` (or a prior existence query) before performing dependent writes, and verify parent-entity ownership before inserting any child record from a client-supplied ID.

**2026-09 addendum** — `invoices.js` was missed by the original sweep and had a live instance of bug shape #2 and #3, found by the automated tenant-isolation test suite (`backend/tests/tenant-isolation.test.js`, see "Testing" below): `POST /` inserted `customer_id`/`work_order_id` straight from `req.body` with no ownership check (a real cross-tenant PII leak — an attacker's own invoice, joined to a foreign customer, exposed that customer's name/email/phone/address via the attacker's own `GET /:id`/PDF), and `PATCH /:id/status` / `DELETE /:id` didn't check `affectedRows`, returning a false-positive 200 for another company's invoice ID (no actual cross-tenant mutation, just a misleading response). Both fixed the same way as the original three; all 18 tests in the suite pass. Lesson: a route-file-by-route-file manual audit can miss one file — an automated regression suite catches it going forward.

## Localization rules (PHASE 6 — implemented)

- i18n is a lightweight JSON-dictionary system, no framework, no build step: `frontend/i18n/en.json` and `frontend/i18n/es.json`, flat dot-path keys (e.g. `workOrders.emptyTitle`), resolved by `t(key, vars)` (exported from `frontend/app.js`) with `{{var}}` interpolation. `en.json` is fetched via a top-level `await` in `app.js` at module load and kept as the permanent fallback dictionary (a missing key in another locale falls back to English, then to the raw key string) — the same fail-open pattern the vertical-terminology system already uses.
- Static HTML (`frontend/index.html`'s login/signup screens and sidebar chrome not driven by vertical terminology) uses `data-i18n` / `data-i18n-placeholder` / `data-i18n-title` attributes, applied by `applyStaticI18n()`. Component views (`frontend/components/*.js`) rebuild their markup fresh on every render, so they call `t()` directly inline instead.
- **Language is a company-level setting** (`Company.language`, already existed pre-i18n from the PHASE 4 vertical-config work — set at signup, editable afterward via Settings' "Display Language" dropdown, `PUT /settings/company`). `GET /api/verticals/config` returns it alongside terminology; `app.js`'s `loadVerticalConfig()` calls `loadLocale(cfg.language)` right after resolving vertical terminology. Pre-auth screens (no company known yet) fall back to a saved `localStorage['rp_lang']` preference, then `navigator.language`, then English.
- **i18n (language) and vertical terminology (business-type vocabulary) are deliberately orthogonal axes** — `t()` translates UI chrome (buttons, labels, headers, empty states); `terms.*`/`pluralTerm()` swap vocabulary per vertical (Customer→Client→Patient, etc.). They compose in the same string (e.g. `${t('common.add')} ${terms.customer}` → "Agregar Client"), not one system doing both.
- **Scope boundary, not a gap**: seeded business *data* (vertical `defaultSeed` category/status names, technician specialization lists) stays in English regardless of `Company.language` — same category as customer names or product names, not UI chrome. Only application UI text is dictionary-driven.
- No hardcoded user-facing UI-chrome strings — route through `t()`/`data-i18n` going forward. New components should import `t` from `app.js` alongside `terms`/`pluralTerm`.
- **Gotcha discovered building this**: don't attach the app's bootstrap via a plain `document.addEventListener('DOMContentLoaded', ...)` in a module that has a top-level `await` before that line — by the time the await resolves, `DOMContentLoaded` may have already fired, so the listener never runs (silently breaks the entire app, login included). Use the `onDomReady()` helper in `app.js` (checks `document.readyState` first, runs immediately if already past `'loading'`).

## Coding conventions

- ESM everywhere (`import`/`export`), no CommonJS.
- Route handlers: `try { ... } catch (err) { next(err); }`, errors go through `backend/middleware/errorHandler.js`.
- SQL via parameterized queries only (`?` placeholders) — never string-interpolate user input into SQL.
- Keep new routes consistent with existing file style (see `backend/routes/customers.js` as the reference example).

## Testing

- Backend tests use Node's built-in `node:test` + `node:assert/strict` — zero new dependencies (ships with Node ≥18). Run with `npm test` in `backend/` (`node --test tests/*.test.js`; passing a bare directory to `--test` did not work in this environment — invoke specific test files, or a glob, not the directory alone).
- Tests run against a **dedicated `repairpro_test` MySQL database**, never the dev DB (`repairpro`) or the manual-QA pattern used for browser verification. One-time setup: create the DB, `DATABASE_URL=<...>/repairpro_test npx prisma db push` (schema only), then `DATABASE_URL=<...>/repairpro_test node prisma/seed.js` (needed for the global `roles` rows signup requires; the rest of the seed data is harmless baseline). `backend/tests/helpers/testApp.js` boots the real `server.js` against this DB, so tests exercise the actual route code over real HTTP, not a mocked app.
- **Port note:** `node --test` runs each test *file* in its own child process, so a single hardcoded port caused real EADDRINUSE/ECONNREFUSED collisions the first time two suites ran together. `testApp.js` derives a per-process port instead (`3900 + process.pid % 100`, overridable via `TEST_PORT` for a single manual run) — new test files should keep using `testApp.js`'s `getBaseUrl()`/`api()` rather than hardcoding a port.
- `backend/tests/tenant-isolation.test.js` (suite #1) is a cross-tenant regression suite: two companies signed up per run, asserting company B's token can never read/write company A's rows across every tenant-owned route. It caught a real bug on first run — see the "2026-08 tenant-isolation sweep" addendum above.
- `backend/tests/auth-permissions.test.js` (suite #2) covers login, the `authenticate` middleware (missing/malformed/invalid/expired/wrong-secret tokens, deactivated users), `GET /api/auth/me`, the refresh/logout flow (including refresh-token invalidation on logout), `requirePermission` enforcement across all five seeded roles (admin's role-based bypass plus manager/technician/receptionist/accounting's actual per-resource permissions), and a direct unit test of `requireRole` (exported by `middleware/auth.js` but not currently wired into any route). `createUserWithRole()` in `testApp.js` seeds a role-holding user by inserting directly into the test DB (there is no user-invite API yet), then logs in for real so the returned token is genuine.
- `backend/tests/work-order-lifecycle.test.js` (suite #3) covers creation validation (missing customer_id/problem_description), the initial seeded status + "Work order created." system note, sequential per-company `WO-<year>-NNNN` order numbering, status transitions via `PATCH .../status` (including rejecting a foreign/non-existent `status_id`), freeform notes via `POST .../notes` (ordering, `is_customer_visible`, rejecting an empty note), `PUT /:id`'s `total_cost = labor_cost + parts_cost` computation and technician (re)assignment/unassignment, and list filtering (`status`, `technician_id`, `search`). Includes a concurrency regression test for the historical "order-number collision" bug shape: N concurrent creates for the same company must never produce duplicate `order_number`s — the `work_orders.@@unique([companyId, orderNumber])` constraint (Prisma schema) plus `errorHandler.js`'s `ER_DUP_ENTRY → 409` mapping is what actually enforces this, not the `COUNT(*)`-based sequence alone, which is racy under real concurrency.
- `backend/tests/vertical-signup-seeding.test.js` (suite #4) signs up a real company for every entry in `TARGET_BUSINESS_TYPES` and asserts `GET /api/verticals/config` returns that vertical's real terminology/`enabledModules` (imported directly from `backend/config/verticals/index.js`, not hand-copied, so a future vertical or config edit is covered automatically), that the seeded `appliance_categories`/`repair_statuses` rows actually match `defaultSeed` (categories compared as a set — the API returns them alphabetically, not seed order; statuses compared in `sort_order`), that an unrecognized `business_type` is rejected at signup (400) rather than silently falling back, and that two different verticals' seed data never cross-contaminates.
- `backend/tests/i18n-key-parity.test.js` (suite #5) is pure static analysis — no HTTP, no DB. `t()`'s fallback (`frontend/app.js`) means a locale silently missing a key just renders English in one corner of that locale, never a visible error, so this suite makes that failure loud: every `frontend/i18n/*.json` must have exactly the same dot-path key set as `en.json` (missing *and* orphaned keys both fail). It also cross-checks that the independently-maintained "list of supported languages" — `app.js`'s `SUPPORTED_LOCALES`, both backend routes' `ALLOWED_LANGUAGES`, `index.html`'s signup dropdown, `components/settings.js`'s Display Language dropdown, and every dictionary's own `auth.languages` sub-object — all agree with each other and with the actual `.json` files present, since every one of those was hand-edited once per language across ~20 sessions.
- This completes the originally scoped test coverage (suites #1–5). 89/89 passing across all five suites. Further coverage (e.g. reports/dashboard aggregation correctness, settings routes) is not currently scoped — pick a new area if further test-hardening work is wanted.
- Ask before adding a new test-runner dependency (Jest/Mocha/Vitest/etc.) — `node:test` has been sufficient so far.

## Security rules

- Never trust client-supplied `company_id`, `role`, or `permissions`.
- Any new route touching tenant data needs a company-scope check reviewed against the multi-tenancy rules above before being considered done.
- Don't log secrets (JWT_SECRET, DB password) or full request bodies containing passwords.

## Development workflow / cost discipline

- Do not rewrite working files. Inspect only what's relevant to the current task.
- Prefer extending existing routes/middleware/components over creating new abstractions.
- Do not add new dependencies if the existing stack (Express, mysql2, Prisma-for-schema, pdfkit, jsonwebtoken, bcrypt) can do the job.
- Do not introduce SQLite, switch the query layer to Prisma Client, or change the production DB target without explicit user approval — this was already raised and decided (keep MySQL + raw SQL, see audit history).
- Work in small, incremental, explained changes. Do not implement multiple roadmap phases in one turn without checking in.
- No Stripe, no paid hosting/email/storage, no mobile build until explicitly requested.
