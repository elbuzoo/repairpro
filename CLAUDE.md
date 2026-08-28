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

## Localization rules (in progress — not yet implemented)

- No i18n exists yet. When adding it: use a lightweight JSON-dictionary approach (no build step available on the frontend), not a heavy framework.
- No hardcoded user-facing strings once i18n lands — route through translation keys.
- `Company.currency`/`Company.timezone` already exist in the schema; `Company.language`/`User.preferredLanguage` do not yet — add only when actually implementing i18n, not preemptively.

## Coding conventions

- ESM everywhere (`import`/`export`), no CommonJS.
- Route handlers: `try { ... } catch (err) { next(err); }`, errors go through `backend/middleware/errorHandler.js`.
- SQL via parameterized queries only (`?` placeholders) — never string-interpolate user input into SQL.
- Keep new routes consistent with existing file style (see `backend/routes/customers.js` as the reference example).

## Testing

- No test framework is currently installed. Do not assume Jest/Mocha/etc. exist — check before writing tests, and ask before adding a new test runner dependency.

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
