# RepairPro SaaS — Persistent State

This file is the source of truth for development progress across sessions.
Read this file (and `CLAUDE.md`) at the start of every session before touching code.

## Current Phase

PHASE 4 — Vertical configuration architecture — **DONE and proven with a real
second vertical (Contractor).** Entering PHASE 16 (additional verticals) territory
now that the mechanism is validated beyond appliance_repair alone.

## Current Task

**2026-10-11 — `REPAIRPRO-CONTINUE` session.** User picked "Deploy now" and
has since signed in to DigitalOcean in Chrome, but no domain name, database
or Brevo key has been given yet — deployment is still not started. The user
then asked for a full visual redesign (classic-Macintosh-inspired corporate
look, cross-platform). Done the same session, frontend only: new
`frontend/styles.css` design system, restructured shell in `index.html`,
shared helpers in `app.js`, all nine views converted, emoji removed from
markup and from all 21 dictionaries, new `nav.menu` key. Details in
CLAUDE.md "Frontend design system". 256/256, lint clean, live-verified in
Chrome on the demo company (only write: re-saving unchanged invoice
settings). **Not committed — ask before committing/pushing.** Open
follow-ups: test in Firefox/Safari/Edge and on a phone.

Same session, later: the user asked "what else can we add" and then "work on
all of them one by one". Built and verified: invoice emailing, restyled
invoice PDF + logo, customer tracking page, staff invitations, customer-notes
fix, dashboard "needs attention", CSV export, global search, printable
ticket, dark theme, draft terms/privacy pages. Also fixed a numbering bug
(backdated order/invoice blocked all later creates). Details in CLAUDE.md
"Launch features, round 2". Suite #21 added; 276/276, lint clean.
Committed as `bb18701` and pushed at the user's request.

Then the user chose $49 per shop per month, a 30-day trial, read-only on
lapse, and "commit and push now". Built subscriptions (two new DATE columns
on `companies`, enforcement in `authenticate()`, operator script, banner,
Settings card, pricing page; suite #22) and fixed a date-display bug (all
calendar dates showed one day early west of Greenwich). 290/290, lint clean,
live-verified. Details in CLAUDE.md. All twelve items from the list are done
except testing in other browsers, which this machine cannot do.
Then the user asked for a payment gateway. Their business is in the
Dominican Republic with no RNC yet: Stripe is not available there and Azul
needs a merchant affiliation, so Lemon Squeezy was built (hosted checkout,
signed webhook, customer portal; suite #23; 310/310). It has never run against the real service; the user must create the
Lemon Squeezy account, product and webhook (README "Card payments"), and the
app must be deployed first because the webhook needs a public address.

The user then chose a navy-and-slate palette (navy sidebar, slate neutrals)
over the first warm-gray version; applied to the app, dark theme and invoice
PDF, checked on every screen. Card payments and the palette were committed
and pushed together at the user's request (see `git log`).

Then ("proceed with the other ones"): deployment could not start because the
DigitalOcean account has no payment method. Built instead: customer emails
and invoice PDF labels in the company's language (see CLAUDE.md). 313/313.
Committed and pushed at the user's request (see `git log`).

Still open: deployment (domain, `repairpro-db`, Brevo key, plus
`SUPPORT_EMAIL` in `.do/app.yaml`); terms/privacy need the bracketed
placeholders filled and a legal review; invoice/tracking/invite emails are
English only; real email sending and other browsers are untested.

**2026-10-10, later session — direction change: the user's goal is now to
launch and earn from the product.** Asked "what's next to finish this
project and start making money"; agreed order is (1) staff user management
and password reset, (2) deploy, (3) get 2-3 real shops using it free, (4)
billing, plus invoice emailing. Deployment/Stripe/paid email remain
off-limits until the user explicitly asks (CLAUDE.md rule) — step 1 is the
only one requested so far.

Step 1 is built: `routes/users.js` + Settings "Team" card, forgot/reset
password endpoints + screens, `services/mailer.js`, 25 i18n keys in all 21
dictionaries, suites #18 and #19. Details are in CLAUDE.md's
"Launch-readiness features" section. Also fixed the test helper's port
selection (collisions on every full run — see CLAUDE.md "Port note
superseded"). 238/238 on repeated runs, lint clean, live-verified in Chrome.

Committed as `5d1a62d` and pushed at the user's request (state-file note in the follow-up
commit, see `git log`). The throwaway dev-DB company used for the browser
check (id 40, "QA Team Test") was deleted with the user's confirmation.
Next step in the launch order is deployment — not started, needs the user's
explicit go-ahead.

**Pre-deployment prep, same day (user said "go ahead with the prep
items"):** demo credentials removed from the login form and Settings;
`POST /api/auth/change-password` + sidebar-user form; `config/env.js`
(production settings check, `TRUST_PROXY` → `trust proxy`); suite #20.
251/251 twice, lint clean, live-verified in Chrome on the demo company
(password changed and restored). Details in CLAUDE.md "Launch-readiness
features". Committed as `97c8cd9` and pushed at the user's request.
**Deployment decisions made (user, 2026-10-10): DigitalOcean, Brevo, and a
domain still to buy.** Deployment config written the same session:
`.do/app.yaml`, `scripts/init-db.mjs` (`npm run db:init`), DB TLS,
`CLIENT_IP_HEADER`, `/api/health`, `config/roles.js`, README "Deploying to
DigitalOcean". 256/256 twice, lint clean, init-db verified on a scratch DB
(dropped afterwards). Nothing is deployed — the user has to create the
accounts and buy the domain; follow the README steps with them and do the
post-deploy checks (reset email arrives, rate-limit header assumption).
Committed as `37d38e6` and pushed at the user's request. Waiting on the
user for: the domain name (to set `EMAIL_FROM` in `.do/app.yaml`), the
DigitalOcean database `repairpro-db`, and a Brevo SMTP key.

Earlier the same day:

None in progress. `REPAIRPRO-CONTINUE` session of 2026-10-10: user picked
"scope a new hardening area" from the short list. **Scoping only — no app
code changed.** Investigated the auth layer (`routes/auth.js`,
`middleware/auth.js`, `server.js`) and confirmed the following empirically
with a scratch probe against `repairpro_test` (not the dev DB):

1. **Refresh token is accepted as an access token.** Both are signed with
   the same secret and `authenticate()` only needs a valid signature plus
   a `userId` claim, so the 30-day refresh token works as a `Bearer` token
   on `GET /api/auth/me` and `GET /api/customers` (both `200`) — and still
   does after `POST /logout`, since `authenticate()` never looks at
   `refresh_token_hash`. Effective access-token lifetime is 30 days, not 8h.
2. **A new login does not invalidate the previous refresh token.** Logged
   in again 2s later (different token string), the old refresh token still
   got a `200` from `/refresh`. Cause: `bcrypt` only hashes the first 72
   bytes, and a JWT's first 72 bytes are the fixed header plus the start
   of the payload, so tokens for the same user issued close together hash
   identically. Logout (hash set to `NULL`) does invalidate correctly (`401`).
3. **Non-string `email`/`password` in login/signup returns a raw `500`**
   (`email.toLowerCase is not a function`, bcrypt type error) instead of
   `400`, with a stack trace in the body outside production.
4. Code-read only, not exercised: `JWT_SECRET` falls back to a hardcoded
   string if the env var is missing (the real `.env` sets one, so not in
   use here), and it only loads at all because `services/db.js` happens to
   call `dotenv.config()` before `middleware/auth.js` is evaluated; no
   `trust proxy` setting, so rate limiting would see one IP behind a
   reverse proxy; login skips `bcrypt.compare` for unknown emails (timing
   difference). Access tokens staying valid for up to 8h after logout is
   normal for stateless JWTs, not counted as a finding.

**Implemented later the same day** (next `REPAIRPRO-CONTINUE` session, user
picked "full fix set"). Findings 1-3 and the `JWT_SECRET` half of 4 are
fixed; `trust proxy` and the login timing difference were not in the fix
set and remain open.

- `middleware/auth.js`: `authenticate()` rejects any token whose `type`
  claim is not `'access'`; module load throws if `JWT_SECRET` is unset and
  `NODE_ENV=production` (dev fallback kept otherwise).
- `routes/auth.js`: new `issueTokens(user)` helper shared by signup and
  login — access token carries `type:'access'`, refresh token carries
  `type:'refresh'` plus a random `jti`, and `refresh_token_hash` now stores
  a SHA-256 hex digest (`node:crypto`), compared with `timingSafeEqual`.
  `/refresh` rejects non-refresh tokens. Login requires string
  `email`/`password`; signup requires all five required fields be strings.
  No schema change (`refresh_token_hash` is `VARCHAR(255)`).
- New `tests/auth-token-hardening.test.js` (suite #17, 17 tests). One
  existing suite #2 test ("issues a new access token from a valid refresh
  token") had to change: it reused the signup-time refresh token after an
  earlier test had logged the same user in again, i.e. it only passed
  because of bug 2. It now logs in fresh first.
- 214/214 across all seventeen suites, `npm run lint` clean.
- Live-verified over HTTP against the dev server with the demo admin:
  refresh-as-Bearer `401`, access-as-refresh `401`, old refresh token `401`
  after a second login, current one `200`, non-string login/signup `400`.
  **Not browser-verified** — the Claude-in-Chrome extension was not
  connected this session. No frontend code changed; the expected effect is
  that any browser holding pre-fix tokens gets bounced to the login screen
  once (401 → refresh 401 → `logout()`).
- Committed as `2ff262e` and pushed to `origin/master` at the user's
  request.

Before that: user asked "what's next," then, from the
presented list, picked fixing the hardcoded `API_BASE` — the last
remaining flagged item after the PDF-link fix closed everything else out.

Changed `frontend/app.js`'s `API_BASE` from `'http://localhost:3001/api'`
to `'/api'` — a same-origin relative path. This is the objectively
correct fix given the actual architecture, not just a pragmatic
workaround: `server.js` serves the frontend and the API from the same
single Express app on the same origin, always, in every environment
(there's no separate frontend dev server or build step in this app), so
a relative path resolves correctly against whatever host/port/protocol
the app is actually deployed on, with zero configuration needed. Grepped
the rest of the frontend first and confirmed this was the only remaining
hardcoded `localhost:3001` reference — the two that used to live in
`invoices.js`'s PDF links were already removed by the earlier PDF-link
auth fix.

Ran `npm run lint` (clean) and the full backend suite (197/197,
regression insurance — frontend-only change). **Live-verified**, not just
reasoned about it: via Claude-in-Chrome against the real demo company,
loaded the dashboard and the customers list on a fresh page load, and
used `read_network_requests` to directly confirm every API call actually
resolved to `http://localhost:3001/api/...` and returned real `200`s —
proof the browser correctly resolved the relative path against the
page's own origin, not just that the page didn't visibly break. Zero
console errors throughout.

Documented the fix in `CLAUDE.md`'s "Security rules" section, right after
the PDF-link fix note. **No known bugs or flagged issues remain anywhere
in this backlog** — everything from the numeric-validation sweep through
the entire XSS/CSP/PDF-link/API_BASE line of work is now closed.

Before that: user asked to fix the invoice-PDF-link
auth bug found while live-verifying CSP.

Both PDF entry points in `invoices.js` (the list-row "PDF" button and the
detail modal's "Download PDF" button) were plain `<a href
target="_blank">` navigations to `http://localhost:3001/api/invoices/:id/pdf`
— a link click never carries a custom `Authorization` header, so these
always 401'd, on any CSP setting, since the feature was first built.

Deliberately ruled out the "put the token in the URL as a query param"
fix even though it's the more common quick fix for this exact problem —
that's a known anti-pattern (a bearer token in a URL leaks via browser
history, `Referer` headers on any outbound link from that page, and
server access logs). Chose the standard, secure pattern instead: fetch
the PDF as an authenticated blob via JS, then open that blob locally.

Refactored `app.js`'s `api()`: extracted the shared
fetch/auth-header/401-refresh-retry logic into a new internal
`authedFetch()` helper, kept `api()` as a thin wrapper that parses JSON
from it (identical behavior to before, including the error-throwing and
204 handling), and added a new exported sibling `apiBlob(path)` that
calls the same `authedFetch()` but returns `res.blob()` instead — so the
PDF endpoint gets the exact same auth/refresh handling as every other API
call, no duplicated logic.

In `invoices.js`: replaced both `<a href>` PDF links with `<button>`
elements, added a shared `openInvoicePdf(invId)` helper that calls
`apiBlob()`, creates an object URL via `URL.createObjectURL()`, opens it
with `window.open(url, '_blank')`, and revokes the object URL after 60
seconds (long enough for the new tab to actually load the PDF); wired
both buttons to it, with errors surfaced via the existing `toast()`
pattern.

Ran `npm run lint` (clean) and the full backend suite (197/197,
regression insurance — frontend-only change). **Live-verified both call
sites**, not just the code: via Claude-in-Chrome against the real demo
company, clicked both PDF buttons and confirmed each opened a new tab at
a `blob:http://localhost:3001/...` URL that Chrome's native PDF viewer
actually rendered — this is itself proof the fetch succeeded and
returned genuine `application/pdf` content (Chrome only auto-renders a
blob URL that way for a real PDF, not for a 401 JSON error), not just
that no console error appeared. Zero console errors on either click.

Documented the fix in `CLAUDE.md`'s "Security rules" section, right after
the CSP note where the bug was originally flagged.

Before that: user asked to implement the just-scoped CSP policy.

Fixed the one inline `onclick` (`invoices.js`'s modal-close button →
`addEventListener('click', closeModal)`), enabled the documented policy
in `helmet` with `useDefaults: false` (so the live policy is exactly what
was scoped, not merged with helmet's own defaults). `npm run lint` and
the full backend suite (197/197) stayed clean.

Live-verified thoroughly via Claude-in-Chrome against the real demo
company: confirmed the response header via `curl -I` matches the
documented policy string exactly; loaded every view (dashboard,
customers, work orders, technicians, inventory, invoices, payments,
reports, settings); opened a modal on each of the three heaviest
inline-style users (customers, work orders, invoices) and clicked the
just-fixed Close button on the invoices modal to confirm the
`addEventListener` rewiring genuinely works, not just that the page
didn't crash; checked the pre-auth login and signup screens too. Zero
CSP-violation console messages anywhere.

**Found a real, separate, pre-existing bug while doing this verification,
correctly left out of scope**: clicking an invoice's PDF link 401'd
(`{"error":"No token provided."}`). Confirmed it's unrelated to CSP — the
link is a plain `<a href target="_blank">` navigation that never carried
the app's Bearer token (only `api()`'s `fetch()` calls do), so it would
401 regardless of CSP, on any setting, past or present. No CSP violation
was reported for the request — it reached the server and failed auth
exactly as it always would have. Flagged in `CLAUDE.md`'s Security rules
section and here, not fixed — distinct issue from what this turn covered.

Updated `CLAUDE.md`'s "Security rules" section from "scoped, not yet
implemented" to "scoped and implemented," documenting the exact
verification performed and the newly-found PDF-link bug. **This closes
the entire XSS/CSP item completely** — nothing from the original
Phase 1/Phase 2/CSP scope remains open.

Before that: user asked to scope the CSP audit — the
one remaining piece of the XSS item, already flagged in `CLAUDE.md` as a
"materially separate effort" needing its own investigation.

Investigated the real surface area before deciding anything, same method
as every prior scoping pass (Arabic-RTL, XSS Phase 1): counted 170 inline
`style="..."` attributes across every component + `index.html` (the
dominant blocker — confirmed CSP's `style-src` genuinely can't permit
these except via `'unsafe-inline'`, since nonces/hashes only apply to
`<style>`/`<script>` *elements*, not the `style=` attribute on arbitrary
elements); grepped for inline event-handler attributes and found exactly
**1** in the whole codebase (`invoices.js`'s modal-close button); grepped
for `eval()`/`new Function()` and found none; checked `index.html` and
`styles.css` for external resources and found only Google Fonts; checked
both `<form>` elements and found neither has an `action` attribute (JS
handles submission). Also noted, without fixing, that `app.js`'s
`API_BASE` is hardcoded to `http://localhost:3001/api` — a related but
separate, pre-existing fragility.

Decided a concrete policy (documented in full in `CLAUDE.md`'s "Security
rules" section) and an implementation done-bar, explicitly keeping the
170-instance style refactor and the `API_BASE` fix out of scope rather
than silently expanding this into a bigger effort than asked for. **This
turn is scoping only — no app code changed**, per the user's phrasing
("scope the CSP audit," not "implement it"), matching the pattern
established for the original XSS scoping turn.

Before that: user asked "what's the next step?" — with
the numeric-validation sweep (suites #13–16) fully closed and nothing
queued up, presented the open-backlog list (Phase 2 XSS hardening, more
languages, a genuinely fresh test area, or something else) rather than
picking one unprompted. User picked Phase 2 XSS hardening, then — since
that item covers two pieces of very different size (a small, mechanical
`err.message`-escaping fix vs. a materially bigger CSP audit) — was asked
which one specifically; chose `err.message` first.

Grepped the whole frontend for `err.message`/`e.message` and found 25
occurrences: 13 were genuinely unescaped `innerHTML` interpolations
(`app.js` ×1, `customers.js` ×2, `dashboard.js` ×1, `invoices.js` ×3,
`reports.js` ×1, `settings.js` ×1, `workorders.js` ×4), and the other 12
(`toast(err.message, 'error')` calls, plus `app.js`'s login/signup inline
error spans) were already safe since both render via `.textContent`, not
`innerHTML` — confirmed this before touching anything, so the fix didn't
blanket-wrap every reference, only the ones that actually needed it.
`app.js`'s view-load-failure alert routes `err.message` through `t()`'s
`{{message}}` interpolation first — checked `t()`'s implementation and
confirmed it does a raw `replaceAll` with no escaping of its own, so the
fix escapes the value *before* passing it into `t()`'s `vars`.

Before fixing, checked whether this was actually exploitable today (not
just assumed low-risk, same rigor as every prior finding this session):
grepped the backend for any route that echoes raw user input back into a
thrown error message — found none. Every error string this app produces
is either static app-authored text or a generic MySQL error naming a
column, never the submitted value. Documented this honestly as hardening
against a currently-unreachable path, not an active exploit.

Applied `escapeHtml()` (same Phase 1 utility, no new code needed) at all
13 sites. Ran `npm run lint` (clean) and the full backend suite (197/197,
regression insurance only — frontend-only change).

**Live-verified via a realistic exercised path, not a synthetic check**:
logged into the real demo company via Claude-in-Chrome, monkey-patched
`window.fetch` in the live page to return a crafted payload
(`<img onerror>` + an attribute-breakout attempt + `<svg onload>`) for the
`/api/customers` list call, then triggered a real reload through the
actual UI (typed in the search box) rather than calling any function
directly. The payload rendered as literal, inert text; confirmed via the
page's own `window` flags that neither injected handler fired; zero
console errors. Restored `fetch` and confirmed the customer list and
dashboard both render normally afterward — zero regression. No real
backend calls were made with the payload, so no test data needed cleanup.

Updated `CLAUDE.md`'s "Security rules" section with a new "Phase 2
(`err.message`) fixed" note. This closes the XSS item down to CSP — the
only piece of the original scope still open.

Before that: user asked to pick a new area for suite
#16, then build it.

Checked the last remaining candidate from the numeric-validation sweep
(`workOrders.js`'s `labor_cost`/`parts_cost`) plus one more found while
looking: `invoices.js` had no ordering check between `issue_date` and
`due_date`. Verified both empirically against the dev server: a negative
`labor_cost` on `PUT /work-orders/:id` produced `total_cost: -500`; an
invoice with `due_date: 2020-01-01` and `issue_date: 2026-09-19` was
accepted outright. **Explicitly told the user upfront that both findings
were lower severity than suites #13/#14/#15** — cosmetic bad data, no
stuck state, no fraud vector — and offered a real choice: build it anyway
(closing out the sweep) or pick a different kind of area entirely. User
chose to build it anyway. Cleaned up the two test records created during
this verification pass (voided the test invoice, reset the test work
order's costs back to 0) before proposing anything.

Fixed both: `workOrders.js`'s `PUT /:id` now rejects a negative
`labor_cost` or `parts_cost`; `invoices.js`'s `POST /` now computes the
*effective* `issue_date`/`due_date` (applying the same `|| today` default
the insert itself uses) before comparing them, so the check covers the
case where either date is omitted from the request, not just when both
are explicitly provided.

Built `backend/tests/work-order-invoice-date-validation.test.js` — 6
tests: rejects a negative `labor_cost` or `parts_cost` individually,
accepts exactly `0` for both (boundary); rejects a `due_date` before an
explicit `issue_date`, rejects a `due_date` before today when
`issue_date` is left to default, accepts a `due_date` equal to
`issue_date` (boundary), and confirms a normal invoice with no dates
specified still works (both default to today, `today <= today` passes).
All 6 pass on first run.

Full suite: **197/197 across all sixteen suites**, no regressions in
suite #3's or suite #7's existing tests. Reran `npm run lint`: still
clean. Live-verified both fixes a second time directly against the dev
server (both attempts now cleanly rejected) — this time nothing needed
cleanup afterward, since both verification attempts were correctly
rejected rather than actually writing bad data. Documented suite #16 in
`CLAUDE.md`'s "Testing" section and updated the "further coverage not
currently scoped" line to "#1–16." This closes out the entire
numeric/business-rule validation sweep started by suite #13.

Before that: user asked to pick a new area for suite
#15, then build it.

Followed up on the exact candidate flagged at the end of suite #14:
`inventory.js`'s numeric fields had never been checked for the same
"unvalidated financial/numeric field" gap. Verified empirically against
the dev server before proposing anything: an `'out'` adjustment of 20
against an item with 5 in stock succeeded, producing
`quantity_on_hand: -15`; creating or updating an item with a negative
`quantity_on_hand`/`unit_cost`/`sell_price`/`reorder_level` was accepted
outright on both `POST` and `PUT`. Explicitly framed this as lower
severity than suites #13/#14's findings when presenting it — nothing gets
permanently stuck here, it's physically nonsensical data (negative stock,
negative prices), not a broken financial state — rather than overselling
it as equally serious. Presented the finding and proposed scope; user
confirmed.

Fixed `inventory.js`: `POST /` and `PUT /:id` now reject a negative
`unit_cost`/`sell_price`/`quantity_on_hand`/`reorder_level`; `POST
/:id/adjust` now rejects a negative `quantity` in the request body, and
rejects any adjustment (chiefly `'out'`) that would drive
`quantity_on_hand` below zero.

Built `backend/tests/inventory-quantity-validation.test.js`. First run
caught a **second, unrelated real bug** via one of my own boundary tests
(confirming exactly `0` is accepted, not just rejecting negatives):
`reorder_level || 5`'s falsy-zero fallback was silently overriding an
explicit `reorder_level: 0` back to `5` — the third occurrence of this
exact bug shape in this codebase (suite #6's `tax_rate`, suite #8's
`commission_rate`, now this). Fixed with the same `!== undefined` ternary
style suite #6 established, rather than introducing a new pattern.
Reran: 6/6 passing.

Full suite: **191/191 across all fifteen suites**, no regressions in
suite #8's existing inventory tests. Reran `npm run lint`: still clean.
Live-verified both fixes a second time directly against the dev server
(the over-withdrawal and negative-create attempts are now cleanly
rejected). Cleaned up the three test inventory rows created on the real
demo company during investigation (ids 11–13) — required deleting their
`inventory_movements` rows first due to the `ON DELETE RESTRICT` FK
(same dependency-order lesson as prior sessions' customer/company
cleanups) — user-confirmed before deleting. Documented suite #15 in
`CLAUDE.md`'s "Testing" section and updated the "further coverage not
currently scoped" line to "#1–15."

Before that: user asked to pick a new area for suite
#14, then build it.

Followed the same method that found suite #13's bug: swept other
already-covered routes for the same "unvalidated financial field with no
sign check" shape. `payments.js`'s `POST /` was the clear next candidate
— `!amount` only rejects `0`/missing (a negative number is truthy in JS),
and the overpayment check (`amount > amount_due`) never fires for a
negative amount against a positive balance. Verified empirically against
the dev server before proposing anything: created a $108 invoice, paid it
in full (`status: paid`, `amount_due: 0`), then recorded a payment of
`-50` — accepted, silently reverting the invoice to `status: partial`,
`amount_paid: 58`, `amount_due: 50`, with the fake negative "payment"
sitting in the history indistinguishable from a real one. Arguably more
serious than suite #13's finding, since it corrupts an already-settled
financial record rather than just blocking a new one. Cleaned up the test
invoice (voided) on the real demo company afterward. Presented the
finding and proposed scope; user confirmed.

Fixed `payments.js`'s `POST /`: added `if (Number(amount) <= 0) return
res.status(400)...` right after the existing required-field check, before
any DB work — same "validate before touching the DB" placement as suite
#13's fix.

Built `backend/tests/payment-amount-validation.test.js` — 4 tests: rejects
a negative amount, rejects exactly zero (confirming the pre-existing
falsy-check behavior is intentional, not accidental), accepts a normal
positive payment, and a direct regression test reproducing the exact
pay-in-full-then-un-pay scenario — pays an invoice to `status: paid`,
attempts the same `-50` "payment," confirms it's now rejected with `400`,
and confirms the invoice's `status`/`amount_paid`/`amount_due` and payment
history are completely untouched by the rejected attempt. All 4 pass on
first run.

Full suite hit a one-off flake on the first run afterward (`ECONNREFUSED`
on a per-process test port) — a known limitation already documented in
`CLAUDE.md` (two test-file child processes' PIDs can still collide under
the `3900 + pid % 100` port derivation); reran clean, **185/185 across all
fourteen suites**, confirming it wasn't a real regression. Reran `npm run
lint`: still clean. Live-verified the fix a second time directly against
the dev server (the negative payment is now rejected and the invoice
stays `paid`/`108`/`0`), not just via the test suite; cleaned up that
verification invoice too. Documented suite #14 in `CLAUDE.md`'s "Testing"
section and updated the "further coverage not currently scoped" line to
"#1–14."

Before that: user asked to pick a new area for suite
#13, then build it.

With every route file and every piece of shared middleware/infrastructure
now covered (predicted last turn that #13 would need to target something
more marginal within an already-covered file, not a whole subsystem) —
reviewed `invoices.js` again specifically because suite #7 only ever
exercised valid discount values, never bounds. Found `discount_value` had
zero validation. Verified empirically against the dev server before
proposing anything: a 150% `percent` discount on a $100 item produced
`total: -54`/`amount_due: -54`, and confirmed that invoice was then
**permanently stuck** — `payments.js`'s overpayment check rejects any
positive payment against a negative balance. Also confirmed a negative
`discount_value` (`-50` fixed) silently acted as a surcharge, producing
`total: 162` instead of being rejected. Cleaned up both test invoices
(voided via the app's own DELETE endpoint) on the real demo company
afterward. Presented both findings and the proposed scope; user confirmed.

Fixed `invoices.js`'s `POST /`: moved the `subtotal` computation earlier
(it's pure JS over the request body, no DB dependency, so it can run
before the customer/work-order existence checks) and added three
validations before any DB work or total computation — `discount_value`
must be non-negative, a `percent` discount can't exceed 100%, a `fixed`
discount can't exceed the subtotal — each returning a clean 400.

Built `backend/tests/invoice-discount-validation.test.js` — 6 tests:
rejects an over-100% percent discount, a fixed discount exceeding the
subtotal, and a negative `discount_value` for either type; accepts the
exact boundary values (100% percent, fixed equal to the subtotal) to
confirm the fix isn't overly strict; and a direct regression test
reproducing the original -$54 scenario, now rejected outright. All 6 pass
on first run. Full suite: **181/181 across all thirteen suites** — no
regressions in suite #7's own valid-discount test cases, confirming the
fix didn't tighten things too far. Reran `npm run lint`: still clean.
Live-verified the fix a second time directly against the dev server
(both bugs now return clean 400s, a normal invoice still creates
correctly with the expected total), not just via the test suite. Cleaned
up the verification invoice afterward. Documented suite #13 in
`CLAUDE.md`'s "Testing" section and updated the "further coverage not
currently scoped" line to "#1–13."

Before that: user asked to pick a new area for suite
#12, then build it.

With every route file and the errorHandler/404-routing middleware now
covered, looked for the next genuinely untested piece rather than casting
around aimlessly: `services/db.js`'s `transaction()` wrapper (begin →
callback → commit, or rollback + rethrow on error, always `release()`)
backs every multi-statement write in the app (invoice + line items,
payment + invoice balance update, signup's company/user/seed rows) but
had never been directly tested — every prior suite only exercised the
happy path where the transaction always commits.

Verified empirically before proposing it, not just reasoned about it:
started the dev server, logged in as the real demo admin, and POSTed an
invoice with two line items where the second had an `item_type` not in
the DB's `ENUM`. Confirmed via `curl` that the request failed (`Data
truncated for column 'item_type'`) and that the invoice count on the
company was unchanged afterward — rollback already works correctly. This
made the pick **regression-hardening, not a bug hunt with a known
target** — said so explicitly rather than implying a bug was expected,
same category as suites #4, #5, and #9's appliances half. Presented the
finding and proposed scope; user confirmed.

Built `backend/tests/db-transaction-atomicity.test.js` — 4 tests, using
`invoices.js`'s invoice-row-then-line-items-loop transaction as the
vehicle (the one transactional write where an ordinary request body can
make a *later* statement fail after an *earlier* one in the same
transaction already succeeded — exactly the shape that would leak a
partial row if rollback were broken): an invalid `item_type` rolls back
cleanly (checked via direct DB queries against `invoices`/`invoice_items`,
not the API, so the assertion doesn't depend on the API's own read path
also being correct); an over-length `description` (`VARCHAR(255)`)
triggers the same property through a different column, confirming it's
general and not a fluke of one failure mode; a rolled-back attempt doesn't
consume/skip an invoice number (the next successful create still gets the
correct sequential number); and the connection pool stays healthy
afterward (a subsequent request still succeeds, meaning `conn.release()`
in the `finally` block isn't leaking connections).

All 4 pass on first run, confirmed stable across 2 additional reruns — no
app bug found, as predicted from the manual check. Full suite:
**175/175 across all twelve suites**, no regressions. Reran `npm run
lint`: still clean. Documented suite #12 in `CLAUDE.md`'s "Testing"
section and updated the "further coverage not currently scoped" line to
"#1–12."

Before that: user asked to pick a new area for suite
#11, then build it.

With all 11 route files and the frontend XSS surface already covered,
looked at what cross-cutting pieces had never gotten dedicated coverage:
`middleware/errorHandler.js` and the 404-routing path in `server.js` — only
ever exercised incidentally (e.g. `ER_DUP_ENTRY → 409` via suites #3/#7's
concurrency tests). Before proposing it, empirically verified a suspicion
from reading `server.js`: the SPA fallback (`app.get('*', ...)`) is
registered *before* `app.use(notFound)`, and since it's GET-only and
Express matches in registration order, confirmed via `curl` that
`GET /api/totally-not-a-real-endpoint` returned `200` (the SPA shell)
while `POST` to the same path correctly 404'd. A real, live, previously
undiscovered bug — `middleware/notFound.js` was dead code for every GET
request. Presented this finding plus the proposed suite #11 scope before
building; user confirmed.

Fixed the bug: moved `app.use('/api', notFound)` to right after the API
route registrations, before the static/SPA-fallback section, so unmatched
`/api/*` paths 404 correctly while real frontend deep-links still fall
through to the SPA shell (verified both with `curl` against the running
dev server before and after committing to code, not just via the test
suite). Also removed a second, unrelated dead-code find while reading the
file: `errorHandler.js` exported its own unused `notFound` function (a
near-duplicate of the real one in `middleware/notFound.js`) that nothing
ever imported.

Built `backend/tests/error-handling.test.js` — 9 tests: `errorHandler`'s
mapping logic tested directly with fake `req`/`res` objects (no HTTP/DB) —
`ER_DUP_ENTRY → 409`, `err.status`/`err.statusCode` passthrough, the `500`
default with the error's own message, the generic fallback message when
the error has none, and stack-trace inclusion outside production vs.
omission in production (toggled `process.env.NODE_ENV` around two calls,
restored it in a `finally`) — same fake-req/res pattern suite #2 already
established for `requireRole`. The 404-routing fix and malformed-JSON-body
handling are tested via real HTTP instead, since those depend on Express's
own routing/body-parsing behavior: unmatched `/api/*` GET and DELETE both
404 correctly now; an unmatched non-API GET still falls through to the SPA
shell; a malformed JSON body to a real endpoint returns a clean `400` (via
`express.json()`'s own parse-error path, which already sets `err.status`),
not a raw `500`.

**Hit a real, Windows-specific test-infra flake while building this, not
an app bug**: the suite's `after` hook (the same `setImmediate(() =>
process.exit(0))` every prior suite uses, since `server.js` exports no
closeable handle) crashed the process with a libuv
`Assertion failed: !(handle->flags & UV_HANDLE_CLOSING)` immediately after
the malformed-JSON test's raw `fetch()` call — reproduced consistently
across two runs, always right after that specific test, always after the
test's own assertions had already passed. Root cause: `setImmediate()`
fired the exit before that fetch's socket had fully finished closing on
Windows. Fixed by swapping to `setTimeout(() => process.exit(0), 100)`
for this file only; confirmed stable across 4 consecutive runs afterward.
Documented as a file-level note in `CLAUDE.md`'s "Testing" section so a
future suite hitting the same crash shape knows the cause and fix rather
than treating it as a flaky test to retry.

All 9 pass; full suite: **171/171 across all eleven suites**, no
regressions. Reran `npm run lint`: still clean. Documented suite #11 in
`CLAUDE.md`'s "Testing" section and updated the "further coverage not
currently scoped" line to "#1–11."

Before that: user asked to implement the just-scoped XSS
fix.

Fixed both real bugs the earlier `customers.js`/`technicians.js`/etc. read
pass had found, plus two more found only by reading every component file
in full during implementation rather than trusting the scoping session's
regex-based grep: `dashboard.js`'s `wo.customer` (recent-orders table) and
`reports.js`'s `tc.technician` (technician-performance list) were both
raw, unescaped concatenated names the grep's field-name patterns didn't
match. Added `escapeHtml()` to `frontend/app.js`, applied it at every real
hit across all 9 component files, then live-verified with real injected
payloads via Claude-in-Chrome (customer name/notes, technician
`specializations[]` via direct API, inventory name/SKU) — all rendered
inert, zero console errors, zero regression on the real demo company.
Test company (id 39) deleted afterward, user-confirmed first. Full detail
in "Known Issues" below and `CLAUDE.md`'s "Security rules" section.

Before that: user asked to scope the XSS observation flagged at the end of
the suite #10 work.

Investigated the real surface area rather than assuming it was small (same
method as the Arabic-RTL scoping): grepped every `frontend/components/*.js`
file for every user-editable free-text field (customer/technician/
inventory/appliance/work-order/invoice/payment/company fields) interpolated
into a template literal. Confirmed real, pervasive hits across seven of
nine component files (`customers.js`, `technicians.js`, `inventory.js`,
`workorders.js`, `invoices.js`, `payments.js`, `settings.js`); confirmed
`dashboard.js`/`reports.js` are clean (computed numbers only); confirmed
seeded reference data (statuses/categories) has no write route so it's
correctly out of scope; found one attribute-context injection case
(`invoices.js`'s `value="${item.description}"`) in addition to the more
common text-node case; and noted `helmet`'s CSP is explicitly disabled
(`contentSecurityPolicy: false`), so there's no defense-in-depth backstop.

Decided the fix approach (escape on render via one small `escapeHtml()`
utility in `app.js`, not input sanitization) and the Phase 1 scope
(every real hit found, plus a live payload-through-the-UI check before
calling it done), documented in full in `CLAUDE.md`'s "Security rules"
section (new "Frontend stored-XSS — scoped 2026-09, not yet fixed" note,
same format as the Arabic-RTL scoping note) and in this file's "Known
Issues" entry. **Scoping only, per the user's explicit request — no app
code changed this turn.**

Before that: user asked to pick a new area for suite #10,
then build it, then also to note a separately-surfaced XSS observation in
this state file.

With all 11 backend route files now covered (suite #9 closed that out),
looked for the next real gap rather than assuming there wasn't one.
`auth.js`'s `POST /signup` had several validation branches never directly
tested: missing-field checks, the password-length boundary, `language`
rejection (only `business_type`'s equivalent was tested, by suite #4), and
— the most concrete gap — **duplicate-email rejection was never tested at
all**, nor was email normalization (case-insensitivity) actually confirmed
end-to-end (signup normalizes, but nothing proved a subsequent login with
different casing/whitespace on the same address actually works).

While scoping, also noticed (not part of suite #10's plan, flagged
separately per the user's explicit ask) that several frontend components
interpolate user-entered data into `innerHTML` without escaping — a
potential stored-XSS surface. Recorded as a new "Known Issues" entry
(found, not fixed, not yet scoped — needs browser/DOM test tooling this
project doesn't have, so it's a distinct decision from "pick a new
`node:test` suite").

Presented the suite #10 scope before building; user confirmed both (build
it, and log the XSS note).

Built `backend/tests/auth-signup-validation.test.js` — 11 tests: rejects
each of the five required fields individually when missing; rejects a
password under 8 characters and accepts exactly 8 (boundary); rejects an
unrecognized `language`; rejects a duplicate email, including a same-address
signup attempt with different casing; confirms email normalization actually
works end-to-end by logging in with different casing/whitespace on the
same address after signup (not just asserting the stored row looks
normalized); and confirms the successful-signup response shape (admin role
assigned with `{all:true}` permissions, both tokens present, `password_hash`
never appears anywhere in the response body, confirmed via a full
`JSON.stringify` substring check, not just checking the field directly).

All 11 pass on first run — **no new app bug found this time**; existing
signup validation/normalization was already correct (not every suite finds
a bug — #4, #5, and #9's appliances half didn't either). Full suite:
**162/162 across all ten suites**, no regressions. Reran `npm run lint`:
still clean. Documented suite #10 in `CLAUDE.md`'s "Testing" section and
updated the "further coverage not currently scoped" line to "#1–10."

Before that: user asked to pick a new area for suite #9, then build it.

The state file's own item 23 had already narrowed this down: `customers.js`
and `appliances.js` were the last two route files without a dedicated
correctness suite. Reviewed both again before building (not just trusting
the earlier note). Found a real, live bug in `customers.js` — notable
because `CLAUDE.md` names this exact file as the reference pattern other
routes are told to follow: `PUT /api/customers/:id` had zero validation and
no `|| null` fallback for `first_name`/`last_name` (both `NOT NULL VARCHAR(80)`
columns), unlike `POST /`, which does validate. A partial update omitting
either field passed `undefined` straight into mysql2's bind parameters,
which mysql2 rejects client-side before the query ever reaches the DB
("Bind parameters must not contain undefined") — surfacing as a raw 500
instead of a clean 400. Same failure family as suite #6's `settings.js`
`tax_rate` finding (a `PUT` route not handling a partial payload), different
trigger (undefined-bind crash vs. a `NOT NULL` DB constraint hit).

Checked `appliances.js` too before committing to scope: confirmed its
cross-tenant FK-ownership checks (`customer_id`/`category_id`) are already
covered by `tenant-isolation.test.js` (suite #1), and confirmed there is
genuinely no `PUT`/`DELETE` route for appliances at all (append-only by
design in this app, not an oversight worth flagging as a gap).

Presented the finding and proposed scope before building; user confirmed.
Fixed `customers.js`'s `PUT /:id` first — added the same
`if (!first_name || !last_name) return 400` guard `POST /` already has.

Built `backend/tests/customer-appliance-management.test.js` — 16 tests,
completing correctness coverage across all 11 backend route files:
- Customers: creation validation; optional fields defaulting to `null`;
  404 on a non-existent id; search filtering; pagination
  (`total`/`page`/`limit` alongside `data`); the list endpoint's
  `balance_due` aggregation (confirmed it sums only `sent`/`overdue`/
  `partial` invoices, excluding `draft`/`paid`/`void` — a real business
  rule, not just "any unpaid invoice"); a full `PUT` update; 404 on `PUT`
  for a non-existent id; a direct regression test for the `PUT` bug above
  (a partial update omitting name fields now 400s instead of 500ing, and
  doesn't corrupt the existing row); soft delete (`DELETE` hides a
  customer from the list but `GET /:id` can still fetch it directly —
  confirmed this is the actual, deliberate behavior, not assumed); and
  `GET /:id/history`'s work-order/invoice/appliance aggregation, both
  populated and empty.
- Appliances: creation validation (missing `customer_id`/`category_id`/
  `brand`); a successful create returning the joined `category_name`;
  listing by customer within the same company; and a test confirming
  `PUT`/`DELETE` against an appliance id both 404 (no such route exists),
  turning the "is this a gap?" question this session asked into a
  permanent regression check instead of leaving it as a one-time note.

All 16 pass on first run — no test-writing mistakes this time (unlike
suites #3, #7, and #8, each of which had at least one wrong assumption on
the first pass). Full suite: **151/151 across all nine suites**, no
regressions. Reran `npm run lint`: still clean. Documented suite #9 in
`CLAUDE.md`'s "Testing" section and updated the "further coverage not
currently scoped" line to "#1–9."

Before that: user asked to pick a new area for suite #8, then build it.

Surveyed the four remaining route files with no dedicated correctness suite
(`customers.js`, `technicians.js`, `appliances.js`, `inventory.js`) and
found two real, live bugs while scoping, not just after building:
1. `technicians.js`'s `POST /` and `PUT /:id` were gated with
   `requirePermission('technicians', 'r')` (read-only) instead of `'rw'` —
   the exact same bug shape suite #6 found in `settings.js`. Confirmed
   exploitable: the seeded `manager` role has exactly `technicians:'r'`, so
   a manager could actually create/edit technicians despite the permission
   model saying they shouldn't be able to (`requirePermission` only checks
   that *some* permission value exists for a `'r'`-gated route, not that
   it's specifically read-only).
2. `inventory.js`'s `POST /:id/adjust` never verified a client-supplied
   `work_order_id` belonged to the caller's company before storing it on
   `inventory_movements` — the same "unverified FK from the request body"
   shape CLAUDE.md's multi-tenancy rules already document for
   `workOrders.js`/`invoices.js`, just never ported to this route, and not
   caught by `tenant-isolation.test.js` (suite #1).

Picked **technician + inventory management** as suite #8 over `customers.js`
(the CLAUDE.md-designated reference-pattern file, lower risk) and
`appliances.js` (thin, gated via the `customers` resource, tightly coupled
to customer ownership already exercised elsewhere) — bundling the two
smaller files into one suite, same pattern as suite #6 bundling
`settings.js`/`reports.js`. Presented the two findings and the proposed
scope before building; user confirmed.

Fixed both bugs first: `technicians.js`'s `POST`/`PUT` gates changed to
`'rw'`; `inventory.js`'s `/:id/adjust` now runs a company-scoped
`work_orders` existence check (mirroring `workOrders.js`'s own
appliance/technician FK checks) before using `work_order_id`, 404 if not
owned.

Built `backend/tests/technician-inventory-management.test.js` — 16 tests:
creation/update validation for both resources; a direct regression test
for the `technicians:'r'` permission-gate bug (a `manager`-role token gets
`403` on `POST`/`PUT` now, not `200`/`201`); job-count aggregation
(`total_jobs`/`completed_jobs`/`active_jobs`); inventory `search`/`low_stock`
filtering and creation defaults; `/:id/adjust`'s `in`/`out`/`adjustment`
math and `movement_type`/quantity validation; and a direct regression test
for the `work_order_id` FK bug (a cross-company work order id is now
rejected with `404` and doesn't mutate the item, while the caller's own
company's work order id is accepted).

First run: 2 failures — both turned out to be my own test's wrong
assumptions, not new app bugs (same lesson as suites #3 and #7): (a)
`specializations` is a native MySQL `JSON` column, and mysql2 auto-parses
it back into a real array before the route even touches it — the test's
extra `JSON.parse()` on an already-parsed array is what threw, not the
app; fixed by asserting the array directly. (b) `commission_rate` is
stored as a *fraction* (`0.15` for 15%, matching the frontend's `/100`
conversion before it POSTs), not a raw percentage — the test's `15` blew
past the column's `Decimal(5,4)` range; fixed by using `0.15`. After
fixing the test, both regression tests for the real app bugs (the
permission gate and the FK check) passed cleanly against the now-fixed
route code. All 16 pass. Full suite: **135/135 across all eight suites**,
no regressions. Reran `npm run lint`: still clean. Documented suite #8 in
`CLAUDE.md`'s "Testing" section (same format as prior suites) and updated
the "further coverage not currently scoped" line to "#1–8."

Before that: after fixing lint (below), the state file's
own "Next Recommended Action" item 21 flagged "picking a new area for suite
#7 if more test-hardening is wanted." User asked to pick one, then build it.

Surveyed the route files against suites #1–6's actual coverage:
`invoices.js`/`payments.js` — the only routes in the app that touch money —
had never gotten their own correctness suite, only the cross-company checks
in `tenant-isolation.test.js` (suite #1). That file also has the strongest
track record for hiding real bugs (the 2026-09 addendum's cross-tenant PII
leak was found there). Picked **invoice + payment lifecycle** as suite #7
over the alternatives (customers/technicians/appliances/inventory CRUD —
lower risk, simpler logic, already indirectly exercised by other suites'
fixture setup). Presented the pick with reasoning and a concrete scope
before building; user confirmed.

Built `backend/tests/invoice-payment-lifecycle.test.js` — 19 tests:
- Creation validation: missing `customer_id`, empty `items` array (400); GET
  of a non-existent invoice id (404).
- Totals math: subtotal/tax/total with the default 8% tax and no discount;
  a `fixed` discount applied before tax; a `percent` discount applied before
  tax; a custom (including zero) `tax_rate` override.
- Invoice numbering: sequential per-company `INV-<year>-NNNN`, plus the same
  concurrency-regression shape as suite #3's work-order test (8 concurrent
  creates for one company must never produce duplicate `invoice_number`s).
  First run reproduced the exact same benign race as the work-order test —
  a `COUNT(*)`-based race hits `invoices.@@unique([companyId,
  invoiceNumber])` and gets mapped to `409` by `errorHandler.js`, not a
  silent duplicate — confirmed this is the same already-understood pattern,
  not a new bug.
- Status transitions: `PATCH .../status`; `DELETE` (confirmed it voids
  rather than removing the row); and a direct regression test for the
  2026-09 `affectedRows` fix — `PATCH`/`DELETE` on a non-existent invoice id
  must 404, not silently return 200.
- Payments: rejects a payload missing `invoice_id`/`payment_method`/`amount`;
  404 against a non-existent (but same-company) `invoice_id` (a gap
  tenant-isolation's cross-company check didn't cover); a partial payment
  sets `status: 'partial'` and reduces `amount_due`; paying the remaining
  balance sets `status: 'paid'` and `amount_due: 0`; a payment exceeding the
  remaining balance is rejected (400) and leaves the invoice untouched.
- `GET /:id`/`GET /:id/pdf` smoke tests: items returned in `sort_order`,
  customer name joined correctly; PDF endpoint returns `200`,
  `content-type: application/pdf`, and a real `%PDF`-prefixed non-empty
  body, both with and without a payment recorded (exercises the "PAYMENTS"
  section of the PDF template, not just the empty-payments path).

All 19 pass on first run (after fixing my own test's initial assumption
about the concurrency shape, not an app bug — same lesson as suite #3).
Full suite: **119/119 across all seven suites**, no regressions. Reran
`npm run lint`: still clean (0 errors/0 warnings) with the new test file
included. Documented suite #7 in `CLAUDE.md`'s "Testing" section (same
format as suites #1–6) and updated the "further coverage not currently
scoped" closing line to "#1–7."

Before that: this session (direct request, not triggered via
`REPAIRPRO-CONTINUE`): user asked to fix lint errors.

No linter was configured anywhere in the repo — no `.eslintrc`/
`eslint.config.js`, no `lint` script in either `package.json`, `eslint` not
present in `node_modules` (backend or root) and not available globally.
Asked the user how to proceed (set up ESLint / just run `node --check` for
syntax-only / something else); user chose **set up ESLint now**.

Installed `eslint`, `@eslint/js`, and `globals` as **root** devDependencies
(not `backend/`'s own `package.json`) — ESLint needs to cover both
`backend/` (an npm workspace) and `frontend/` (a plain directory, not a
workspace at all), so one root-level installation covers both rather than
needing two separate setups. Added a flat-config `eslint.config.js` at the
repo root:
- `backend/**/*.js` and `backend/**/*.mjs` get Node globals.
- `frontend/**/*.js` gets browser globals (confirmed frontend is ESM-only
  first — `index.html` loads `app.js` via `<script type="module">`).
- The stale root-level duplicate route/middleware files (`auth.js`,
  `invoices.js`, `server.js`, etc. — see `CLAUDE.md`'s "Repo layout notes")
  plus `mnt/` and `database/` are excluded via `ignores`, consistent with
  the existing "never edit the root duplicates, they're dead weight
  pending cleanup" convention, rather than spending effort cleaning lint
  noise in code nothing imports.

Added `"lint": "eslint backend frontend eslint.config.js"` to the root
`package.json`.

First run: **8 errors, 13 warnings.** Fixed all of them:
- **Errors**: `backend/scripts/dump-schema.mjs` failed `no-undef` on
  `process`/`console` — the config's Node-globals glob only matched
  `backend/**/*.js`, not `.mjs`; widened the glob rather than touching the
  script. `frontend/components/reports.js` had a `no-useless-assignment`:
  `let [salesData, techData] = [null, null]` was always overwritten inside
  the very next `try` block before ever being read — simplified to a plain
  `let salesData, techData;` declaration (behavior-preserving, confirmed by
  rerunning the test suite afterward).
- **Warnings** (all `no-unused-vars`): renamed genuinely-required-but-unused
  params to `_name` (`errorHandler.js`'s `next` — kept positionally since
  Express detects error-handling middleware by function arity, not by
  name, so it can't just be dropped) or dropped the binding entirely where
  possible (a few frontend `catch (e)` blocks that never read `e`); dropped
  unused destructured upsert results in `backend/prisma/seed.js` (`company`,
  `adminUser` — only the side effect of the upsert was ever needed); removed
  genuinely-unused imports (`transaction` from `workOrders.js`, `pool` from
  `server.js`, and a few frontend components importing `formatCurrency`/
  `toast`/`openModal`/`closeModal` from `app.js` without ever calling them).
  One actual dead-code find, not just a cosmetic unused-var: the new-invoice
  modal in `frontend/components/invoices.js` fetched `/inventory` into a
  destructured `inventory` variable that was never referenced anywhere else
  in the file — invoice line items are freeform text/number inputs, not
  populated from a parts catalog. Removed the unused fetch entirely (not
  just the destructuring) rather than keeping a network call whose result
  is discarded just to silence the warning.

Reran `npm run lint`: clean, 0 errors/0 warnings. Reran the backend test
suite afterward as regression insurance (unrelated to this change, but
cheap): **100/100 still passing**, confirming none of the renames/removals
changed behavior. Committed (`df9da96`) and pushed at the user's request —
see "Version Control". The untracked `.claude/settings.json` was left out
of the commit again, same as the prior session's choice.

Before that: `REPAIRPRO-CONTINUE` #6 session: started by finding **uncommitted,
undocumented work already sitting in the working tree** — `git status`
showed `backend/routes/settings.js` modified and a new untracked
`backend/tests/settings-reports.test.js`, neither mentioned anywhere in
this state file (last recorded task was the root-`schema.sql` deletion,
commit `1047351`/`b529c6d`). Some prior session had clearly started
**suite #6** (settings + reports tests, the exact gap `CLAUDE.md`'s
Testing section named as "not currently scoped") and a real bug fix
alongside it, but never finished, ran the suite, updated this file, or
committed.

Read the in-progress work rather than discarding it. The test suite
(`backend/tests/settings-reports.test.js`) was substantially complete:
settings read/write permission enforcement across roles, language
validation, arbitrary-key storage, and reports.js dashboard KPI/monthly-
sales/technician-performance aggregation correctness — all against real
fixture data via real HTTP/DB, same pattern as suites #1–5. The
in-progress `settings.js` diff had already found and fixed a real,
live authorization bug: `PUT /settings/company` and `PUT /settings/:key`
were gated with `requirePermission('settings', 'r')` (read-only) instead
of `'rw'` like every other write route in the codebase, so the seeded
`manager` role (`settings:'r'` only) could actually write company
settings.

Ran the suite as found: **9/10 passing, 1 failing** — `PUT
/settings/company` 500'd when the request omitted `tax_rate`. Root
cause: the in-progress fix had changed the old `undefined`-bind-param
crash (mysql2 throws on `undefined` params) into `field || null` for
every optional column, but `companies.tax_rate` is `NOT NULL` (no
default `NULL` allowed) — a `null` bind hit the DB constraint instead of
mysql2's own crash, same underlying gap, different failure mode. The
real frontend (`settings.js` component) always sends `tax_rate` as a
number so this never surfaced in manual/live use — only exposed by a
test sending a genuinely partial payload.

**Fixed**: `PUT /company` now does a fetch-then-merge — reads the
existing company row first, then for `address`/`city`/`state`/`zip`/
`phone`/`email`/`website`/`tax_rate` uses the request-body value if
present (`!== undefined`) or falls back to the existing column value
otherwise, instead of nulling out anything not sent. A partial payload
no longer clobbers unspecified columns. Reran: **10/10 passing.** Full
suite: **100/100 across all six suites**, no regressions.

Documented suite #6 in `CLAUDE.md`'s "Testing" section (same format as
suites #1–5), including the bug-fix explanation, and updated the
"further coverage not currently scoped" closing line. Did not touch the
also-untracked `.claude/settings.json` (Claude Code plugin config,
unrelated to the app) — user chose to leave it alone rather than
`.gitignore` it.

No live-browser verification for this one: unlike the i18n/vertical
work, this is a pure backend permission-gate + null-handling fix fully
exercised by integration tests hitting the real HTTP server and real
`repairpro_test` DB (the same bar `CLAUDE.md`'s Testing section itself
sets), and the real frontend form was never actually broken by the
tax_rate bug (it always sends a value) — nothing additional to observe
in a browser that the test suite doesn't already assert. Committed and
pushed at user's request — see "Version Control".

Before that: same `REPAIRPRO-CONTINUE` #5 session, continued yet again:
user asked to delete the root `schema.sql` — the item this session flagged
rather than silently deleting during the `database/schema.sql` fix.

Re-confirmed via a fresh repo-wide grep (excluding `database/schema.sql`
and the state file's own history) that root `schema.sql` is genuinely
unreferenced anywhere — the one README hit is the tree-diagram line for
`database/schema.sql`, a different path. Deleted it (`git rm schema.sql`).
Updated `CLAUDE.md`'s `database/schema.sql` note to record the deletion
instead of "flagged, not touched." Reran the full test suite as cheap
insurance (unrelated to this change): 90/90 still passing. Committed
(`1047351`) and pushed — see "Version Control". This closes out the
entire session's open backlog except more languages (Greek/Filipino/
etc.).

Before that: user asked to fix the `database/schema.sql` staleness — the
last item on the open backlog, deferred/flagged across many sessions
since it was first discovered stale (missing
`companies.business_type`/`language`, per the
earlier note in "Version Control"/"Database Changes").

Found **two** schema.sql files: root `schema.sql` (495 lines) and
`database/schema.sql` (437 lines) — genuinely different hand-written
files, not copies of each other. Confirmed via repo-wide grep that only
`database/schema.sql` is referenced anywhere real (`README.md`'s setup
instructions); root `schema.sql` is unreferenced, matching the same
"stale root-level duplicate, dead weight" pattern `CLAUDE.md` already
documents for root `auth.js`/`invoices.js` — just not previously named as
one. **Left root `schema.sql` untouched and flagged for the user to
decide on separately** (deleting it wasn't asked for, and CLAUDE.md's
existing convention is to leave root-level duplicates alone until
explicitly told to clean them up).

`database/schema.sql` itself was badly stale: missing the entire PHASE 4
vertical-config schema, per-company `appliance_categories`/
`repair_statuses` (its seed `INSERT`s used the old pre-multi-tenancy
shape without `company_id` on those tables at all), the i18n `language`
column, and more — a straight import of the old file would have produced
a schema several major features behind reality.

**Fix**: rather than hand-editing stale DDL (error-prone, and it would
just drift again), wrote `backend/scripts/dump-schema.mjs` — a small,
permanent, reusable utility (added `"db:dump-schema": "node
scripts/dump-schema.mjs"` to `backend/package.json`) that connects to the
real dev database and dumps a fresh `SHOW CREATE TABLE` for every table,
stripping the live DB's incidentally-accumulated `AUTO_INCREMENT=N`
counters (a fresh install shouldn't start IDs wherever this specific dev
database happens to have left off) and adding a header explaining the
file is DDL-only now (seed data lives in `backend/prisma/seed.js`, not
duplicated here) and how to regenerate it after a future schema change.
Ran it once against the real `repairpro` database — 16 tables, 379
lines.

**Verified the regenerated file is actually correct**, not just
plausible: imported it into a scratch `repairpro_schema_verify` database
(via a throwaway Node/mysql2 script, `multipleStatements: true`),
confirmed all 16 tables created with zero import errors, then diffed
every table's `SHOW CREATE TABLE` output against the real database's —
**zero structural differences** (the only textual difference was MySQL
redundantly printing an explicit `CHARACTER SET utf8mb4` on some columns
in the freshly-imported copy, a cosmetic artifact of session-level
charset defaults at CREATE-TABLE time, not a real schema difference).
Dropped the scratch database afterward.

Updated `README.md` (the schema.sql tree comment, and split the "Database"
setup step into "create schema" + "seed demo data via `npm run
prisma:seed`" now that they're no longer one step) and `CLAUDE.md`'s
repo-layout note to describe the fix, the new `dump-schema.mjs` script,
and the root-`schema.sql` flag. Reran the full test suite afterward
(unrelated to this change, but cheap insurance): 90/90 still passing.

Before that: user asked to decide the Arabic-RTL scoping — flagged as "a
bigger task" five
separate times across sessions (German/eleventh, Turkish/nineteenth,
Thai/twentieth, Hindi/twenty-first additions all passed it over) without
ever actually being scoped.

Investigated the real RTL surface area instead of assuming it was large:
`.app-shell` is a plain `display:flex` row with no explicit direction, so
flexbox's main axis already reverses under `dir="rtl"` (sidebar flips to
the right for free, zero layout code needed); zero directional icons
anywhere in the UI (grepped for chevron/arrow SVGs and unicode arrows —
none found); `frontend/styles.css` (1001 lines) has only **6** hardcoded
directional CSS declarations total (`.nav-badge`'s `margin-left`, `thead
th`'s `text-align:left`, `.toast-container`'s `right`,
`.search-input-wrap`'s `left`/`padding-left`, `.status-dot`'s
`margin-right`), all trivially convertible to CSS logical properties
(`margin-inline-start`, `text-align:start`, `inset-inline-end`,
`padding-inline-start`) that auto-flip with `dir` — no `[dir="rtl"]`
override block needed at all. The task is genuinely small, not the
open-ended redesign five sessions' worth of deferral implied.

**Decided and documented in `CLAUDE.md`** (new "Arabic RTL — scoped
2026-09" note under "Localization rules"): Phase 1 / "done" bar is
`frontend/i18n/ar.json` (same mechanical pattern as the last 20
languages) + one line in `loadLocale()` setting `dir` on
`document.documentElement` + converting the 6 CSS declarations to
logical properties + the usual `SUPPORTED_LOCALES`/`ALLOWED_LANGUAGES`/
dropdown wiring (now also guarded by the i18n-key-parity suite) + live
verification that the shell actually mirrors, not just that the
dictionary loads. Explicitly out of scope: pixel-level icon-direction
polish (cosmetic), and PDF invoice generation staying LTR for Arabic
companies (`pdfkit` has no complex-script/bidi shaping — a materially
separate, bigger effort, flagged rather than silently limited).

User then asked to implement Phase 1 now, same turn. **Implemented and
live-verified**:
- `frontend/i18n/ar.json` (21st language, 21st distinct language) — full
  translation mirroring `en.json`'s exact key structure, right-to-left
  script. Used a real singular vs. the standard plural form for one/other
  pairs (e.g. `workOrders.foundOne`/`foundOther`) — Arabic's dual+plural
  grammar has more categories than this system's two variants, same
  documented trade-off as Russian/Polish, not a missed translation.
- Added `"ar": "العربية"` to all 20 existing dictionaries' `auth.languages`
  via a one-off Node patch script (same established pattern as prior
  language additions) — verified zero key-parity mismatches afterward via
  a standalone flatten-and-diff check before even running the test suite.
- `frontend/app.js`: `SUPPORTED_LOCALES` extended with `'ar'`; `loadLocale()`
  now also sets `document.documentElement`'s `dir` attribute via a new
  `RTL_LOCALES = ['ar']` list (`'rtl'` for Arabic, `'ltr'` otherwise) —
  covers both the pre-auth screen and the post-login vertical-config path,
  since both route through `loadLocale()`.
- `frontend/styles.css`: converted the 6 hardcoded directional
  declarations identified during scoping to CSS logical properties
  (`.nav-badge` → `margin-inline-start`, `thead th` → `text-align:start`,
  `.toast-container` → `inset-inline-end`, `.search-input-wrap` →
  `inset-inline-start`/`padding-inline-start`, `.status-dot` →
  `margin-inline-end`). Confirmed zero directional declarations remain.
- `frontend/index.html` / `frontend/components/settings.js`: added the
  Arabic `<option>` to both language dropdowns.
- `backend/routes/auth.js` / `backend/routes/settings.js`: added `'ar'` to
  both `ALLOWED_LANGUAGES` arrays.
- Reran `backend/tests/i18n-key-parity.test.js`: 27/27 passing (up from
  26) — confirms all the wiring above is consistent, not just visually
  correct. Full suite: 90/90.
- **Live-verified** against a real Arabic test company (id 38, "Test AR
  QA", business_type=appliance_repair, language=ar) via Claude-in-Chrome:
  dashboard/sidebar/nav mirror correctly (sidebar flips to the right with
  zero layout code, exactly as scoped), table headers and KPI cards
  right-aligned in correct RTL reading order, the New Work Order modal's
  two-column grid visually flips, the search input's icon correctly moves
  to the right side of the field, numbers/currency/dates
  (`$0.00`, `2026`, `09/12/2026`) stay correctly LTR-embedded via the
  browser's own bidi algorithm with no extra code, the pre-auth login
  screen renders in Arabic and mirrored, the signup dropdown lists all 21
  languages with Arabic last, and the Settings page's Display Language
  dropdown correctly shows "العربية" selected. Zero console errors
  throughout. **Re-verified the English demo company immediately
  afterward** to confirm zero regression — sidebar back on the left,
  `dir` correctly reverts to `ltr`, dashboard renders identically to
  before, zero console errors. Test company 38 deleted afterward via the
  same explicit dependency-order script pattern (user-confirmed first).

This is the first language addition where the "bigger task" flag turned
out to be substantially oversized relative to the actual work — the
CLAUDE.md scoping note explains why (flexbox's automatic direction
reversal did almost all the layout work for free).

Before that: user asked to build the i18n key-parity check (suite #5,
the last item on the originally scoped test plan) next.

Added `backend/tests/i18n-key-parity.test.js` — 26 tests, pure static
analysis (no HTTP, no DB, doesn't use `testApp.js` at all). Core check:
every `frontend/i18n/*.json` file (20 total: `en.json` + 19 others) has
**exactly** the same flattened dot-path key set as `en.json` — both
missing keys and orphaned/stale ones fail the test. This matters because
`t()`'s fallback behavior (`frontend/app.js`'s `resolveKey`/`t()`) means a
locale silently missing a key never shows up as a visible bug — it just
quietly renders English in that one spot — so this had no way to be
caught by all the manual live-browser verification every prior language
session did.

Also added a second check group: the "list of supported languages" is
independently maintained in five places (`app.js`'s `SUPPORTED_LOCALES`,
`auth.js`'s and `settings.js`'s `ALLOWED_LANGUAGES`, `index.html`'s signup
dropdown, `components/settings.js`'s Display Language dropdown) plus each
dictionary's own `auth.languages` sub-object — every one of those was
hand-edited once per language across ~20 sessions, a real drift risk.
Extracted each list via regex from the actual source files (not
hand-copied expected values) and asserted they all agree with each other
and with the real set of `.json` files present.

All 26 pass on first run, no bugs found — confirms 20 sessions of manual
"add a language" work never actually drifted. **89/89 across all five
suites together, repeated `npm test` runs clean.** This completes suites
#1–5, the entirety of the originally scoped test-hardening plan (see
`CLAUDE.md`'s "Testing" section for the full index). Further test
coverage (reports/dashboard aggregation, settings routes, etc.) is not
currently scoped. Committed (`e7e5d1d`) and pushed at user's request —
see "Version Control".

Before that: user asked to build the per-vertical signup-seeding test
suite (suite #4 from the scoped plan) next.

Added `backend/tests/vertical-signup-seeding.test.js` — 9 tests: one
parametrized test looping over every entry in `TARGET_BUSINESS_TYPES`
(imported directly from `backend/config/verticals/index.js`, not
hand-copied — so this test covers a future 8th vertical automatically),
signing up a real company for each and asserting `GET
/api/verticals/config` returns that vertical's real `terminology`/
`enabledModules` (not the `appliance_repair` fallback), that the actually-
seeded `appliance_categories` rows match `defaultSeed.categories` (compared
as a **set** of names, since the categories API returns them alphabetically
— `ORDER BY name` — not in seed order), and that the actually-seeded
`repair_statuses` rows match `defaultSeed.statuses` **in order** (the
statuses API returns `ORDER BY sort_order`, so order is meaningful there,
unlike categories). Plus: an unrecognized `business_type` is rejected at
signup with 400, not silently mapped to a fallback; and a same-session
cross-contamination check (contractor vs. appliance_repair) confirming
each company only gets its own vertical's seed rows — deliberately
excluded the shared "Other" category both verticals seed from that
disjointness check (a real generic catch-all in both, not leakage).

All 9 pass on first run, no app bugs found — the PHASE 4 vertical-config
mechanism (already proven live/manually for all 7 verticals across prior
sessions) now has automated regression coverage. 63/63 across all four
suites together, repeated runs clean. Documented in `CLAUDE.md`'s
"Testing" section. Committed (`4d53260`) and pushed at user's request —
see "Version Control".

Before that: user asked to build the work-order lifecycle test suite
(suite #3 from the scoped plan) next.

Added `backend/tests/work-order-lifecycle.test.js` — 14 tests covering:
creation validation (missing `customer_id`/`problem_description` → 400,
GET of a non-existent id → 404); the initial state a new work order gets
(first status by `sort_order`, a seeded "Work order created." system
note); sequential per-company `WO-<year>-NNNN` order numbering (two
sequential creates get `-0001`/`-0002`); status transitions via `PATCH
.../status` (moves status, can attach a note, rejects a `status_id` not
belonging to the company); notes (multiple notes preserved in order
alongside the system note, `is_customer_visible` stored correctly,
empty note rejected); `PUT /:id`'s `total_cost = labor_cost + parts_cost`
computation and technician assignment/unassignment (`PUT` is a full
replace, not a partial patch — confirmed, not a bug); an invalid
`status_id` on `PUT` rejected; and list filtering by `status`,
`technician_id`, and `search` (order number or customer name).

**Regression-tested the historical "order-number collision" bug shape**:
fired 8 concurrent `POST /work-orders` for one company and asserted no
two ever got the same `order_number`. First run caught a mismatch
between my own test's assumption and actual (correct) behavior, not an
app bug: a `COUNT(*)`-based race did produce a same-`order_number` INSERT
attempt, but `work_orders`'s `@@unique([companyId, orderNumber])`
constraint (already in `prisma/schema.prisma`) rejected it at the DB
level, and `middleware/errorHandler.js` already maps `ER_DUP_ENTRY` to a
friendly `409` (not a raw 500) — confirmed this is deliberate, existing
code (`errorHandler.js:9-10`), not something this session added. Fixed
the test's expectation (409 alongside 201, not 500) rather than touching
app code. All 14 pass; 54/54 across all three suites together, repeated
runs clean.

Documented the new suite in `CLAUDE.md`'s "Testing" section. Committed
(`76c7348`) and pushed at user's request — see "Version Control".

Before that: user asked to build the auth/permissions test suite (suite
#2 from the scoped plan) next.

Added `backend/tests/auth-permissions.test.js` — 22 tests covering login
(success, wrong password, unknown email, missing fields), the
`authenticate` middleware (no header, malformed header, garbage token,
expired token, wrong-secret-signed token, deactivated user), `GET
/api/auth/me`, the refresh/logout flow (valid refresh issues a working
new access token, missing/garbage refresh token rejected, logout
invalidates the stored refresh token hash so a stale refresh token stops
working), `requirePermission` enforcement across all 5 seeded roles
(admin's `{all:true}`/role-based bypass, then manager/technician/
receptionist/accounting's actual per-resource `r`/`rw` permissions —
e.g. technician can read but not write customers and has no invoices/
technicians access at all), and a direct unit test (fake req/res, no
HTTP) of `requireRole` — exported by `middleware/auth.js` but not
currently wired into any route, cheap to verify directly so it doesn't
silently rot. All 22 pass; no bugs found in this suite (unlike suite #1).

Extended `backend/tests/helpers/testApp.js`: `signupCompany()` now also
returns `userId`/`refreshToken`/`email`/`password`; added
`createUserWithRole(company, roleName)` (there's no user-invite API in
this app at all, so it inserts a user directly into the test DB under a
seeded role, then logs in for real so the returned token is a genuine
JWT exercising the actual login path) and `setUserActive(userId, bool)`;
exported `JWT_SECRET`/`jwt` for forging expired/wrong-secret tokens in
tests.

**Found and fixed a real cross-suite bug in the test infrastructure
itself, not the app**: running both test files together via `npm test`
(`node --test tests/*.test.js`) intermittently failed with
EADDRINUSE/ECONNREFUSED/ECONNRESET — `node --test` runs each test file in
its own child process, and both files were hardcoding the same port
(3910) for their own copy of the real `server.js`, so two processes
raced to bind it. Fixed by deriving a per-process port in `testApp.js`
(`3900 + process.pid % 100`) instead of a fixed one. Verified with three
consecutive `npm test` runs, all 40/40 passing with no flakiness.
Documented in `CLAUDE.md`'s "Testing" section (port note) so a third
test file doesn't reintroduce the same collision. Committed (`999ec6a`)
and pushed at user's request — see "Version Control".

Before that: after the technician-gating fix, user asked what's next to
"finish the project."
Recommended PHASE 8/9 security/test hardening over more languages/Arabic/
schema.sql (no automated tests existed at all — every regression check
across ~30 sessions relied on manual live-browser verification). User
agreed, asked to scope it, then said to start with suite #1 (cross-tenant
isolation) only.

**Built the test infrastructure from scratch** (none existed):
- Framework: Node's built-in `node:test` + `node:assert/strict` — zero new
  dependencies, matching the project's dependency discipline. Added
  `"test": "node --test tests/<file>.test.js"`-style invocation; note
  passing a bare directory to `--test` did not work in this environment
  (`Cannot find module '...\\tests'`), so `backend/package.json`'s `test`
  script and future test files should be invoked explicitly, not via
  directory auto-discovery. This is now documented in `CLAUDE.md`.
- Dedicated `repairpro_test` MySQL database (user's explicit choice over
  reusing the dev DB) — created it, pushed the Prisma schema
  (`DATABASE_URL=.../repairpro_test npx prisma db push`), then ran
  `backend/prisma/seed.js` against it (needed for the global `roles` rows
  signup requires; rest of the seed data is harmless baseline, unused by
  the tests).
- `backend/tests/helpers/testApp.js` — forces `DB_NAME=repairpro_test` and
  a dedicated `PORT` before dynamically importing the real `server.js`
  (so tests exercise actual route code over real HTTP, not a mock), polls
  until the server responds instead of assuming `app.listen`'s callback
  has fired, and exposes a small `api(method, path, {token, body})` fetch
  helper plus `signupCompany()` for fixture setup.
- `backend/tests/tenant-isolation.test.js` (suite #1) — two companies
  (A/B) signed up once in a shared `before`; per-resource tests assert B's
  token can never read/write/list A's rows across customers, technicians,
  appliances, work orders, inventory, invoices, and payments, including
  the specific FK-ownership and side-effect-write checks the CLAUDE.md
  2026-08 audit had already fixed elsewhere (proving they haven't
  regressed). A trailing `after` hook force-exits the process
  (`server.js` has no exported handle to its HTTP listener or DB pool to
  close cleanly, so the test runner would otherwise hang forever after the
  suite finishes).

**First run: 18 tests, 15 passed, 3 failed — and the failures were a
real, currently-exploitable bug, not a test bug.** `backend/routes/
invoices.js`'s `POST /` never verified `customer_id`/`work_order_id`
belonged to the caller's company before using them (the one route file
the 2026-08 audit missed) — a real cross-tenant PII leak: an attacker
could create an invoice under their own company referencing another
company's `customer_id`, then read that victim customer's name/email/
phone/address through their own `GET /api/invoices/:id` or the PDF
endpoint (the join has no company check on the customer row itself).
Also found, same file: `PATCH /:id/status` and `DELETE /:id` didn't check
`result.affectedRows`, returning a false-positive 200 for another
company's invoice id (no actual cross-tenant mutation since the `UPDATE`
itself was correctly scoped — a misleading response, not a leak).

User asked to fix it immediately rather than commit red tests. Fixed
`invoices.js` the same way `workOrders.js` already handles this: `POST /`
now verifies `customer_id` and (if present) `work_order_id` against
`req.user.company_id` before use (404 if not owned); `PATCH /:id/status`
and `DELETE /:id` now check `affectedRows` and 404 if nothing matched.
Reran the suite: **18/18 passing.** Documented both the addendum finding
and the new testing setup in `CLAUDE.md` (see "2026-09 addendum" under
the tenant-isolation section, and the rewritten "Testing" section).

Committed (`214b190`) and pushed at user's request — see "Version Control".

Before that: presented the open backlog
(Arabic-RTL, technician-field module gating, `schema.sql` staleness,
another language) and user picked **technician-field module gating** —
the item flagged since the Freelancer vertical was added.

Fixed `frontend/components/workorders.js`: the Technician dropdown (New
Work Order/Project modal and the Work Order detail modal) and the list
table's Technician column/header are now gated behind
`(!enabledModules || enabledModules.includes('technicians'))`, matching
the existing `appliances` gating pattern. The list table's empty-state
`colspan` is now computed (`8` vs `9`) instead of hardcoded so it still
spans correctly with the column hidden. Both save handlers
(`#nw-tech`/`#wo-tech` reads) now use `?.value || null` instead of
`.value || null` so they don't throw when the field isn't rendered.
Backend (`backend/routes/workOrders.js`) already verified `technician_id`
against `company_id` before use (from the 2026-08 tenant-isolation sweep),
so no backend change was needed — this was purely a frontend gating gap.

**Live-verified**: since every registered vertical currently keeps
`technicians` enabled, temporarily removed it from
`backend/config/verticals/contractor.js`'s `enabledModules` for this
session only (reverted immediately after, confirmed via `git diff` showing
no pending change), signed up a real test company (id 37, "Test Solo QA",
business_type=contractor) via direct API, then via Claude-in-Chrome:
confirmed the Projects list has no Technician column (8 columns, correct
empty/populated colspan), the New Project modal has no Subcontractor
field, created a real project through the actual UI (customer created via
API first) with no save-handler crash, opened the detail modal (also no
Subcontractor field) and saved changes successfully. Zero console errors.
Then logged into the real demo company (id 1, appliance_repair, which
keeps `technicians` enabled) and confirmed zero regression — Technician
column and New Work Order modal's Technician field both render exactly as
before. Test company 37 (plus its one customer and one work order) was
deleted afterward via an explicit dependency-order script
(`repair_notes` → `work_orders` → `customers` → `companies`, since
`work_orders.customer_id` is `ON DELETE RESTRICT` not `CASCADE` — the
direct `companies` delete used for prior test companies failed with an
FK error until notes/work orders/customers were removed first). User
confirmed the deletion first. Verified `companies` contains only id 1
again afterward.

**Session note**: the dev server background task was killed mid-session
by the harness (system-reported low memory) after live verification was
already complete; DB cleanup afterward was done via a direct Node/mysql2
script reading `backend/.env`, not through the running app.

Committed (`046b110`) and pushed at user's request — see "Version Control".

Before that: same `REPAIRPRO-CONTINUE` #4 session, continued a fifth
time: user asked to "add another language" yet again. Added a
**twenty-fifth
language, Romanian** (`frontend/i18n/ro.json`, locale code `ro`) — the
20th distinct language, a second round-number milestone. Picked from a
fresh short list presented (Romanian/Greek/Filipino/Arabic-RTL — Romanian
and Greek and Filipino were all left over from the prior round; Arabic
was flagged a fourth time as the bigger RTL-layout task, still not
picked). Same wiring pattern as every language since Portuguese — Latin
script (with diacritics), straightforward one/other pluralization, same
shape as French/Italian/Portuguese. Live-verified against a real Romanian
test company (id 36, "Test RO QA") via Claude-in-Chrome: dashboard/nav/
Settings render in Romanian, Settings dropdown resolves to `ro`, the
pre-auth login screen renders in Romanian after clearing tokens, the
signup dropdown lists all 20 languages with Romanian last, zero console
errors. Test company cleaned up via `DELETE FROM companies WHERE id =
36` (user-confirmed first). Committed (`8c41c2b`) and pushed at
user's request — see "Version Control".

Before that: added a **twenty-fourth language, Swedish**
(`frontend/i18n/sv.json`, locale code `sv`) — the 19th distinct language.
Picked from a fresh short list presented (Swedish/Romanian/Greek/Filipino
— Swedish was the one language left over from the last three rounds'
short lists). Same wiring pattern as every language since Portuguese —
Latin script, straightforward one/other pluralization, no special
caveats. Live-verified against a real Swedish test company (id 35, "Test
SV QA") via Claude-in-Chrome: dashboard/nav/Settings render in Swedish,
Settings dropdown resolves to `sv`, the pre-auth login screen renders in
Swedish after clearing tokens, the signup dropdown lists all 19
languages with Swedish last, zero console errors. Test company cleaned
up via `DELETE FROM companies WHERE id = 35` (user-confirmed first).
Committed (`a6a79ab`) and pushed at user's request — see
"Version Control".

Before that: added a **twenty-third language, Ukrainian**
(`frontend/i18n/uk.json`, locale code `uk`) — the 18th distinct language.
Picked from the last two options left over (Ukrainian/Swedish —
Indonesian was chosen in the prior round). Same wiring pattern as every
language since Portuguese — Cyrillic script, same three-form
Slavic-plural approximation already documented for Russian/Polish (uses
the "many"/other form for all non-1 counts, which reads slightly off for
counts of 2–4 specifically — a known, accepted trade-off, not a bug).
Live-verified against a real Ukrainian test company (id 34, "Test UK QA")
via Claude-in-Chrome: dashboard/nav/Settings render in Ukrainian,
Settings dropdown resolves to `uk`, the pre-auth login screen renders in
Ukrainian after clearing tokens, the signup dropdown lists all 18
languages with Ukrainian last, zero console errors. Test company cleaned
up via `DELETE FROM companies WHERE id = 34` (user-confirmed first).
Committed (`38aa18f`) and pushed at user's request — see
"Version Control".

Before that: added a **twenty-second language, Indonesian**
(`frontend/i18n/id.json`, locale code `id`) — the 17th distinct
language. Picked from a short list of options presented (Indonesian/
Ukrainian/Swedish — the same three left over from the prior round after
Hindi was chosen). Same wiring pattern as every language since
Portuguese — Latin script, no plural inflection needed (Indonesian
doesn't inflect nouns for number), same precedent as Chinese/Japanese/
Korean/Vietnamese/Thai. Live-verified against a real Indonesian test
company (id 33, "Test ID QA") via Claude-in-Chrome: dashboard/nav/
Settings render in Indonesian, Settings dropdown resolves to `id`, the
pre-auth login screen renders in Indonesian after clearing tokens, the
signup dropdown lists all 17 languages with Indonesian last, zero
console errors. Test company cleaned up via `DELETE FROM companies WHERE
id = 33` (user-confirmed first). Committed (`b020608`) and pushed at
user's request — see "Version Control".

Before that: added a **twenty-first language, Hindi**
(`frontend/i18n/hi.json`, locale code `hi`) — the 16th distinct language.
User picked "add another language" over the other open roadmap items
presented (Arabic-RTL, technician-field module gating, `schema.sql`
staleness), then picked Hindi from a short list (Hindi/Indonesian/
Ukrainian/Swedish). Same wiring pattern as the last thirteen languages —
Devanagari script, no complex plural-count system needed beyond the
existing one/other scheme (used identical text for `*One`/`*Other`
variants where the noun wouldn't normally inflect in this context, same
precedent as Chinese/Japanese/Korean/Vietnamese/Thai). Live-verified
against a real Hindi test company via Claude-in-Chrome (not Puppeteer
this time — no `puppeteer` package was actually present in the repo
despite earlier sessions' notes referencing it; Claude-in-Chrome was
connected and used instead, same depth of verification). Committed
(`dcacebc`) and pushed at user's request — see "Version Control".

This session started (`REPAIRPRO-CONTINUE` #4, new session — the prior
session's note below that Thai was "not yet committed" was stale; it was
in fact already committed (`e73a0de`) and pushed by the time this session
started, confirmed via `git status`/`git log` before doing anything else).

Before that: added a **nineteenth language, Turkish** (`frontend/i18n/tr.json`, locale
code `tr`), user's choice from a short list of options presented (Turkish/
Thai/Indonesian/Arabic — Arabic was flagged again as a bigger, RTL-layout
task; user picked Turkish instead). Same wiring pattern as the last eleven
languages — straightforward one/other pluralization. Live-verified with a
temporary Turkish test company via Puppeteer. Not yet committed — see
"Version Control".

Before that: added an **eighteenth language, Vietnamese** (`frontend/i18n/vi.json`, locale
code `vi`), user's choice from a short list of options presented
(Vietnamese/Turkish/Thai/Indonesian). Same wiring pattern as the last ten
languages — no plural distinction needed (Vietnamese doesn't inflect for
number, same as Chinese/Japanese/Korean). Live-verified with a temporary
Vietnamese test company via Puppeteer. Not yet committed — see
"Version Control".

Before that: added a **seventeenth language, Dutch** (`frontend/i18n/nl.json`, locale
code `nl`), user's choice from a short list of options presented (Dutch/
Vietnamese/Turkish/Thai). Same wiring pattern as the last nine languages —
straightforward one/other pluralization, no special caveats like the
Slavic languages needed. Live-verified with a temporary Dutch test company
via Puppeteer. Not yet committed — see "Version Control".

Before that: added a **sixteenth language, Polish** (`frontend/i18n/pl.json`), user's
choice from a short list of options presented (Dutch/Polish/Vietnamese/
Turkish). Same wiring pattern as the last eight languages, including the
same "many"-form plural approximation noted for Russian (Polish also has
three grammatical plural forms). Live-verified with a temporary Polish
test company via Puppeteer. Not yet committed — see "Version Control".

Before that: added a **fifteenth language, Russian**
(`frontend/i18n/ru.json`), user's choice from a short list of options
presented (Russian/Dutch/Polish/Vietnamese). Same wiring pattern as the
last seven languages. Live-verified with a temporary Russian test company
via Puppeteer. Not yet committed — see "Version Control". **Noted
limitation:** Russian has real grammatical plural forms (one/few/many)
that this system's two-variant `foundOne`/`foundOther` scheme can't fully
express — used the "many/other" form for all non-1 counts, which is
imperfect for counts like 2–4 but consistent with the project's
deliberately lightweight (no ICU MessageFormat) i18n design.

Before that: added a **fourteenth language, Korean** (`frontend/i18n/ko.json`), user's
choice from a short list of options presented (Korean/Russian/Dutch/
Polish). Same wiring pattern as the last six languages. Live-verified with
a temporary Korean test company via Puppeteer. Not yet committed — see
"Version Control".

Before that: added a **thirteenth language, Japanese** (`frontend/i18n/ja.json`),
user's choice from a short list of options presented (Japanese/Korean/
Russian/Dutch). Same wiring pattern as the last five languages.
Live-verified with a temporary Japanese test company via Puppeteer. Not
yet committed — see "Version Control".

Before that: added a **twelfth language, Italian** (`frontend/i18n/it.json`), user's choice
from a short list of options presented (Italian/Japanese/Korean/Russian).
Same wiring pattern as the last four languages. Live-verified with a
temporary Italian test company via Puppeteer. Not yet committed — see
"Version Control".

Before that: added an **eleventh language, German** (`frontend/i18n/de.json`), user's
choice from a short list of options presented (German/Italian/Japanese/
Arabic — Arabic was flagged as a materially bigger task since it's RTL and
would need real layout/CSS direction-flipping, not just translation; user
picked German instead). Same wiring pattern as the last three languages.
Live-verified with a temporary German test company via Puppeteer. Not yet
committed — see "Version Control".

Before that: added a **tenth language, Chinese (Simplified)** (`frontend/i18n/zh.json`,
locale code `zh`), user's choice from a short list of options presented
(German/Chinese/Italian/Japanese). Same wiring pattern as Portuguese/French.
Live-verified with a temporary Chinese test company via Puppeteer,
including confirming the language+terminology composition still reads
correctly with CJK text ("+ 添加 Part"). Not yet committed — see
"Version Control".

Before that: added a **ninth language, French** (`frontend/i18n/fr.json`), user's choice
from a short list of options presented (French/German/Chinese/Italian).
Same wiring pattern as Portuguese: `SUPPORTED_LOCALES`, signup dropdown,
Settings dropdown, both backends' `ALLOWED_LANGUAGES`, and `"fr":
"Français"` added to `auth.languages` in all three other dictionaries.
Live-verified with a temporary French test company via Puppeteer. Not yet
committed — see "Version Control".

Before that: added an **eighth language, Portuguese** (`frontend/i18n/pt.json`), user's
choice from a short list of options presented (Portuguese/French/German/
Chinese). Registered in the `SUPPORTED_LOCALES` array (`app.js`'s
`detectPreAuthLocale`), the signup form's language dropdown, Settings'
Display Language dropdown, and both backends' `ALLOWED_LANGUAGES`
(`auth.js`/`settings.js`). Live-verified the same way as Spanish (a
temporary Portuguese test company, Puppeteer). Not yet committed — see
"Version Control".

Before that: implemented **PHASE 6 i18n**
end to end — a lightweight JSON-dictionary language system (English + Spanish),
wired into the backend (`Company.language` exposed via `/api/verticals/config`,
editable via a new Settings "Display Language" dropdown) and swept across
every frontend file (`index.html` + all 9 `frontend/components/*.js` files +
`app.js` itself) so no hardcoded UI-chrome string remains. Found and fixed a
real, serious bug during live verification: the app's bootstrap could
silently never run in production browsers (see "Completed Work" for the
full story) — this was caught specifically *because* live Puppeteer testing
was used instead of just `node --check` + API checks. Not yet committed as
of the end of this session — see "Version Control".

Previous session (`REPAIRPRO-CONTINUE` #1): registered a real
**Contractor** vertical (`backend/config/verticals/contractor.js`) — the first
vertical besides `appliance_repair` — and used it to prove the PHASE 4
mechanism end-to-end: terminology, per-company seeding, and `enabledModules`
nav-hiding all verified live against a real signup (not just logic simulation
anymore). Also wired the previously-unused `inventoryItem` terminology key
into `inventory.js`, generalized the customer-history modal's "Appliances" tab
to respect `enabledModules`, and fixed a real bug that was actively blocking
hands-on browser testing (the seeded demo login never actually worked — see
"Completed Work").

This session (`REPAIRPRO-CONTINUE` #3): pushed the previously-uncommitted
`2ba6321` commit to `origin/master` (user-requested), then registered a
**third vertical, Law Firm** (`backend/config/verticals/lawFirm.js`), the
first vertical to disable **two** modules at once (`appliances` and
`inventory`, not just `appliances`) — see "Completed Work" for full detail
and live verification. Committed (`5f90dd1`) and pushed at user's request.

Same `REPAIRPRO-CONTINUE` #3 session, continued: registered a **fourth
vertical, Gym** (`backend/config/verticals/gym.js`) — Member/Session/Trainer
terminology, `inventory` module back on (retail products) with only
`appliances` disabled (same shape as Contractor), 10 class-type categories,
7-status session workflow. Live-verified the same way as Law Firm (signup →
config/categories/statuses fetch → real member + session creation → cleanup).
Committed (`c7b27f8`) and pushed at user's request.

Same `REPAIRPRO-CONTINUE` #3 session, continued further: registered a
**fifth vertical, Restaurant** (`backend/config/verticals/restaurant.js`) —
Guest/Order/Server terminology, `inventory` on (ingredients) with only
`appliances` disabled (same shape as Contractor/Gym), 10 menu categories,
6-status order workflow. Live-verified the same way as the prior verticals
(signup → config/categories/statuses fetch → real guest + order creation →
cleanup). Committed (`a2417b1`) and pushed.

Same `REPAIRPRO-CONTINUE` #3 session, continued yet again (spanning a
mid-session interrupt where the user rejected the "which vertical?"
AskUserQuestion and resent the `REPAIRPRO-CONTINUE` keyword — read as "stop
asking per-vertical, just proceed" for the remaining two, not as a correction
to any completed work): registered a **sixth vertical, Medical**
(`backend/config/verticals/medical.js`) — Patient/Visit/Provider terminology,
`inventory` on (medical supplies) with only `appliances` disabled (same
shape as Contractor/Gym/Restaurant), 10 visit-type categories, 6-status
visit workflow. Live-verified the same way as the prior verticals. Committed
(`f15525c`) and pushed at user's request.

Same `REPAIRPRO-CONTINUE` #3 session, final leg: user directly named the
vertical this time ("add the seventh vertical, Freelancer") — registered
**Freelancer**, the **seventh and last roadmap vertical**
(`backend/config/verticals/freelancer.js`). All 7 entries in
`TARGET_BUSINESS_TYPES` now have a real config; `getVerticalConfig`'s
appliance_repair fallback is now purely defensive. Deliberately kept
`technicians` **enabled** despite freelancing usually being solo work — see
"Completed Work" for why (the workorders.js Technician field isn't
module-gated at all, so disabling it would create a new, worse gap rather
than simplify anything; flagged, not silently worked around). Live-verified
the same way as every prior vertical. Not yet committed as of the end of
this session — see "Version Control".

This session (`REPAIRPRO-CONTINUE` #2): did the **visual browser check** that
every prior session's "Known Issues" flagged as not-yet-possible
(Claude-in-Chrome wasn't connected before). It's connected now — see
"Completed Work" for the full walkthrough. Result: everything wired since
PHASE 4 renders correctly for both `appliance_repair` (demo admin login) and
`contractor` (fresh signup) — nav labels, h2 headings, buttons, modal titles,
form labels, and the `enabledModules`-gated Appliances/Assets tab all confirmed
visually, not just via API.

Same session, continued: also created a GitHub remote (`gh repo create`,
private repo `elbuzoo/repairpro`) and pushed all commits — repo now has a
remote for the first time. Then **fixed the one known gap from the visual
check** — the New Work Order/Project modal's non-gated
Category/Brand/Model fields — by wrapping them in
`enabledModules.includes('appliances')` in `workorders.js`. Verified live for
both verticals (see "Completed Work"). Also found (not yet fixed, pending
user decision) a real, pre-existing, unrelated bug in
`frontend/components/technicians.js:22` — see "Known Issues".

## Completed Work

- **PHASE 6 i18n implemented (`REPAIRPRO-CONTINUE` #3 session, final leg,
  user-directed — "start PHASE 6 i18n", scope confirmed as full app
  conversion rather than a pilot slice when asked).**
  - `frontend/i18n/en.json` / `frontend/i18n/es.json` (new) — flat dot-path
    dictionaries (`common.*`, `auth.*`, `nav.*`, `dashboard.*`, `customers.*`,
    `workOrders.*`, `technicians.*`, `inventory.*`, `invoices.*`,
    `payments.*`, `reports.*`, `settings.*`, `status.*`), covering every
    button, label, header, placeholder, empty state, and toast across the
    app. English values are exact matches of the pre-existing hardcoded
    strings (a no-op baseline); Spanish values are real translations.
  - `frontend/app.js` — added the i18n runtime: `t(key, vars)` (dot-path
    lookup with `{{var}}` interpolation, falls back to the English
    dictionary then to the raw key if a key is missing anywhere),
    `loadLocale(lang)` (fetches `./i18n/${lang}.json`, fails open to English
    on any error — same pattern as the vertical-terminology fetch),
    `applyStaticI18n()` (walks `data-i18n`/`data-i18n-placeholder`/
    `data-i18n-title` attributes for the static HTML that components don't
    rebuild), and `detectPreAuthLocale()` (pre-login: saved
    `localStorage['rp_lang']` → `navigator.language` → English). Exported
    `t`, `locale`, and `loadVerticalConfig` (previously private) for
    component use. `loadVerticalConfig()` now calls
    `loadLocale(cfg.language)` right after resolving vertical terminology.
  - `frontend/index.html` — `data-i18n` attributes on every static string in
    the login/signup screens and the sidebar's non-terminology nav items
    (Dashboard/Inventory/Reports/Settings, logout button title, `<title>`
    tag). Left the 5 terminology-driven nav spans
    (Customers/WorkOrders/Technicians/Invoices/Payments) untouched — those
    are vertical-driven, not language-driven, and already handled by
    `applyTerminology()`.
  - All 9 `frontend/components/*.js` files — every literal English UI string
    routed through `t('key')`, `t('key', {vars})`, or (for terminology
    concepts) the existing `terms.*`/`pluralTerm()` mechanism, composed
    together where both apply (e.g. `${t('common.add')} ${terms.customer}`
    → "Agregar Client" for a Spanish company on the Contractor vertical —
    confirmed this composition works live, not just in theory). Renamed a
    few `map(t => ...)` callback parameters that shadowed the imported `t()`
    translation function (`technicians.js`, `workorders.js`, `invoices.js`)
    to avoid a real, easy-to-introduce bug class this refactor could have
    silently caused elsewhere.
  - **Deliberate scope boundary (not a gap):** seeded business *data*
    (vertical `defaultSeed` category/status names, the technician
    specialization checkbox list) stays in English regardless of
    `Company.language` — same category as customer names or product names
    (user/seed content), not UI chrome. Only application UI text
    (buttons/labels/headers/toasts/empty-states) is dictionary-driven.
    Documented explicitly in `CLAUDE.md`'s localization section so this
    isn't mistaken for unfinished work later.
  - **Backend wiring:** `backend/routes/verticals.js`'s
    `GET /api/verticals/config` now also returns `language` (reusing the
    existing per-company query, one added column). `backend/routes/settings.js`'s
    `PUT /settings/company` now optionally accepts and persists `language`
    (validated against `['en','es']`), closing the pre-existing gap where
    `Company.language` was set at signup but never editable afterward —
    necessary to make the feature actually usable/testable for existing
    companies, not scope creep (the column and signup-time value already
    existed from the PHASE 4 work).
  - **Frontend UI addition:** Settings page gained a "Display Language"
    dropdown (`frontend/components/settings.js`) wired to the above; saving
    a language change calls the now-exported `loadVerticalConfig()` and
    `navigateTo('settings')` to re-render immediately in the new language
    rather than requiring a manual page reload.
  - **A real, serious bug found and fixed during live verification (not a
    cosmetic i18n issue — this affects every user, every vertical, every
    language):** the app's bootstrap was wired as
    `document.addEventListener('DOMContentLoaded', async () => {...})`.
    Adding the i18n system introduced a top-level `await` in `app.js` (the
    English dictionary fetch, needed synchronously as the permanent
    fallback). Because module scripts with a top-level `await` can finish
    evaluating *after* `DOMContentLoaded` has already fired, the listener
    sometimes registers too late and — per the DOM spec — never fires for
    an event that already happened. The practical effect: the entire
    bootstrap (login form wiring, signup form wiring, logout, sidebar nav
    clicks, session-restore) would silently never run, breaking the app
    completely with zero console errors. Confirmed this actually happens
    (not theoretical) via a real headless-Chrome/Puppeteer session — login
    submission produced no network request at all. Fixed with an
    `onDomReady(cb)` helper: runs `cb` immediately if
    `document.readyState !== 'loading'`, otherwise still waits for the
    event. Re-verified after the fix: full login → dashboard → nav → modal
    flow works correctly in both languages with zero console errors.
    Documented in `CLAUDE.md` as a gotcha for future top-level-await usage
    in this file.
  - **Verified live** (Puppeteer + the system's installed Chrome, since no
    interactive Claude-in-Chrome connection was available this session —
    see "Known Issues" for how this was set up): a temporary Spanish test
    company (id 18, "Test i18n QA", `appliance_repair` + `language: es`)
    confirmed — pre-auth login screen renders in Spanish when
    `navigator.language` is Spanish (`htmlLang="es"`,
    "Inicia sesión en tu cuenta"); post-login dashboard KPI labels,
    sidebar Dashboard/Inventory/Reports/Settings, page titles, and Settings
    page (including the new language dropdown showing "Español" selected)
    all render in Spanish; Customers/WorkOrders/etc. correctly **stayed**
    in English (terminology, not language, for this appliance_repair
    company) proving the two axes don't cross-contaminate; the mixed
    `"Agregar Customer"` button text confirmed language+terminology compose
    correctly. Also verified the Settings language-switch-and-save round
    trip live (es→en→es), each time re-rendering correctly with zero
    console errors. Also re-verified the **English demo company** (admin
    login) end-to-end afterward to confirm zero regression — dashboard,
    work orders list, and the New Work Order modal (including the
    appliance-gated Category/Brand/Model fields) all render identically to
    before this session. Test company 18 cleaned up afterward via the same
    explicit dependency-order script pattern as every prior test company
    this project.

- **Eighth language added: Portuguese (`REPAIRPRO-CONTINUE` #3 session,
  continued after PHASE 6, user-directed — "add an eighth language",
  Portuguese chosen from a short list of options presented).**
  - `frontend/i18n/pt.json` (new) — full translation mirroring `en.json`'s
    exact key structure (Brazilian Portuguese conventions, e.g. "CNPJ / ID
    Fiscal" for Tax ID).
  - Added `"pt": "Português"` to the `auth.languages` sub-object in both
    `en.json` and `es.json` so the language picker shows the Portuguese
    option correctly regardless of which language is currently active.
  - `frontend/app.js` — generalized the old `nav.startsWith('es') ? 'es' :
    'en'` two-way check in `detectPreAuthLocale()` into a
    `SUPPORTED_LOCALES = ['en', 'es', 'pt']` array + `.find()`, so adding a
    ninth language later is a one-line array change, not new branching
    logic.
  - `frontend/index.html` — added the Portuguese `<option>` to the signup
    form's language dropdown (`data-i18n="auth.languages.pt"`).
  - `frontend/components/settings.js` — added the Portuguese `<option>` to
    the Display Language dropdown.
  - `backend/routes/auth.js` / `backend/routes/settings.js` — added `'pt'`
    to both `ALLOWED_LANGUAGES` arrays (signup validation and the
    Settings-page language-change validation added in the PHASE 6 work).
    No schema change needed — `Company.language` is already `CHAR(2)`.
  - **Verified live**: signed up a real company ("Test PT QA", id 19,
    `language: pt`) via direct API call, confirmed `/verticals/config`
    returns `language: "pt"`, then via Puppeteer (pt-BR browser locale)
    confirmed the pre-auth login screen renders in Portuguese
    ("Entre na sua conta"), the signup form's language dropdown lists all
    3 languages, and post-login the dashboard/nav/KPI labels/Settings page
    (including the language dropdown showing "Português" selected) all
    render correctly in Portuguese — with the same terminology/language
    separation already proven for Spanish (Customers/WorkOrders stayed
    English, since those are vertical-terminology, not language). Zero
    console errors. Test company cleaned up afterward via the same
    explicit dependency-order script pattern.

- **Ninth language added: French (`REPAIRPRO-CONTINUE` #3 session, continued
  after Portuguese, user-directed — "add a ninth language", French chosen
  from a short list of options presented).**
  - `frontend/i18n/fr.json` (new) — full translation mirroring `en.json`'s
    exact key structure.
  - Added `"fr": "Français"` to the `auth.languages` sub-object in `en.json`,
    `es.json`, and `pt.json` (now all four dictionaries agree on the same
    4-entry language picker).
  - `frontend/app.js` — `SUPPORTED_LOCALES` extended to
    `['en', 'es', 'pt', 'fr']` (the array-based design from the Portuguese
    addition meant this was a one-line change, no new branching logic).
  - `frontend/index.html` / `frontend/components/settings.js` — added the
    French `<option>` to the signup form's language dropdown and Settings'
    Display Language dropdown.
  - `backend/routes/auth.js` / `backend/routes/settings.js` — added `'fr'`
    to both `ALLOWED_LANGUAGES` arrays.
  - **Verified live**: signed up a real company ("Test FR QA", id 20,
    `language: fr`), confirmed `/verticals/config` returns `language: "fr"`,
    then via Puppeteer (fr-FR browser locale) confirmed the pre-auth login
    screen renders in French ("Connectez-vous à votre compte"), the signup
    dropdown lists all 4 languages, and post-login the dashboard/nav/KPI
    labels/Settings page (language dropdown correctly showing "Français"
    selected) all render in French — including correct plural handling
    ("0 commandes trouvées"). Terminology/language separation held (Customers/
    WorkOrders stayed English). Zero console errors. Test company cleaned
    up afterward via the same explicit dependency-order script pattern.

- **Tenth language added: Chinese (Simplified) (`REPAIRPRO-CONTINUE` #3
  session, continued after French, user-directed — "add a tenth language",
  Chinese chosen from a short list of options presented).**
  - `frontend/i18n/zh.json` (new, locale code `zh`) — full translation
    mirroring `en.json`'s exact key structure. No plural distinction needed
    (Chinese doesn't inflect for number) — `foundOne`/`foundOther` etc. use
    the same string, which is correct Chinese, not a shortcut.
  - Added `"zh": "中文"` to the `auth.languages` sub-object in all four
    other dictionaries.
  - `frontend/app.js` — `SUPPORTED_LOCALES` extended to
    `['en', 'es', 'pt', 'fr', 'zh']`. `nav.startsWith('zh')` in
    `detectPreAuthLocale()` correctly matches every real-world
    `navigator.language` variant (`zh-CN`, `zh-TW`, `zh-HK`, `zh-Hans`, …)
    without special-casing — all map to this one Simplified translation,
    a deliberate scope choice (Traditional Chinese would be a separate
    future dictionary, not attempted here).
  - `frontend/index.html` / `frontend/components/settings.js` — added the
    `中文` `<option>` to both language dropdowns.
  - `backend/routes/auth.js` / `backend/routes/settings.js` — added `'zh'`
    to both `ALLOWED_LANGUAGES` arrays. `Company.language` is `CHAR(2)`,
    unaffected.
  - **Verified live**: signed up a real company ("Test ZH QA", id 21,
    `language: zh`), confirmed `/verticals/config` returns `language: "zh"`,
    then via Puppeteer (zh-CN browser locale) confirmed the pre-auth login
    screen renders in Chinese ("登录您的账户"), the signup dropdown lists
    all 5 languages, and post-login the dashboard/nav/KPI labels/Settings
    page (dropdown correctly showing "中文" selected) render in Chinese.
    Also specifically checked the language+terminology composition case
    with CJK text — Inventory's "+ 添加 Part" button (Chinese "add" +
    English vertical term "Part") renders correctly with no spacing/
    encoding issues. Zero console errors. Test company cleaned up
    afterward via the same explicit dependency-order script pattern.

- **Eleventh language added: German (`REPAIRPRO-CONTINUE` #3 session,
  continued after Chinese, user-directed — "add an eleventh language",
  German chosen after Arabic was flagged as a bigger, RTL-layout task
  rather than a same-shape translation addition).**
  - `frontend/i18n/de.json` (new) — full translation mirroring `en.json`'s
    exact key structure.
  - Added `"de": "Deutsch"` to the `auth.languages` sub-object in all five
    other dictionaries (via a small one-off Node script reading/patching/
    rewriting each JSON file, rather than five manual edits — the files are
    now canonically pretty-printed by `JSON.stringify(j, null, 2)`, a
    harmless formatting normalization, not a content change).
  - `frontend/app.js` — `SUPPORTED_LOCALES` extended to
    `['en', 'es', 'pt', 'fr', 'zh', 'de']`.
  - `frontend/index.html` / `frontend/components/settings.js` — added the
    German `<option>` to both language dropdowns.
  - `backend/routes/auth.js` / `backend/routes/settings.js` — added `'de'`
    to both `ALLOWED_LANGUAGES` arrays.
  - **Verified live**: signed up a real company ("Test DE QA", id 22,
    `language: de`), confirmed `/verticals/config` returns `language: "de"`,
    then via Puppeteer (de-DE browser locale) confirmed the pre-auth login
    screen renders in German ("Bei Ihrem Konto anmelden"), the signup
    dropdown lists all 6 languages, and post-login the dashboard/nav/KPI
    labels/Settings page (dropdown correctly showing "Deutsch" selected)
    all render in German. Zero console errors. Test company cleaned up
    afterward via the same explicit dependency-order script pattern.

- **Twelfth language added: Italian (`REPAIRPRO-CONTINUE` #3 session,
  continued after German, user-directed — "add a twelfth language",
  Italian chosen from a short list of options presented).**
  - `frontend/i18n/it.json` (new) — full translation mirroring `en.json`'s
    exact key structure.
  - Added `"it": "Italiano"` to the `auth.languages` sub-object in all six
    other dictionaries (same one-off Node-script patch-and-rewrite
    approach used for the German addition).
  - `frontend/app.js` — `SUPPORTED_LOCALES` extended to
    `['en', 'es', 'pt', 'fr', 'zh', 'de', 'it']`.
  - `frontend/index.html` / `frontend/components/settings.js` — added the
    Italian `<option>` to both language dropdowns.
  - `backend/routes/auth.js` / `backend/routes/settings.js` — added `'it'`
    to both `ALLOWED_LANGUAGES` arrays.
  - **Verified live**: signed up a real company ("Test IT QA", id 23,
    `language: it`), confirmed `/verticals/config` returns `language: "it"`,
    then via Puppeteer (it-IT browser locale) confirmed the pre-auth login
    screen renders in Italian ("Accedi al tuo account"), the signup
    dropdown lists all 7 languages, and post-login the dashboard/nav/KPI
    labels/Settings page (dropdown correctly showing "Italiano" selected)
    all render in Italian. Zero console errors. Test company cleaned up
    afterward via the same explicit dependency-order script pattern.

- **Thirteenth language added: Japanese (`REPAIRPRO-CONTINUE` #3 session,
  continued after Italian, user-directed — "add a thirteenth language",
  Japanese chosen from a short list of options presented).**
  - `frontend/i18n/ja.json` (new) — full translation mirroring `en.json`'s
    exact key structure. Like Chinese, no plural distinction needed
    (Japanese doesn't inflect for number) — `foundOne`/`foundOther` use
    the same correct string.
  - Added `"ja": "日本語"` to the `auth.languages` sub-object in all seven
    other dictionaries (same one-off Node-script patch-and-rewrite
    approach used for German/Italian).
  - `frontend/app.js` — `SUPPORTED_LOCALES` extended to
    `['en', 'es', 'pt', 'fr', 'zh', 'de', 'it', 'ja']`.
  - `frontend/index.html` / `frontend/components/settings.js` — added the
    Japanese `<option>` to both language dropdowns.
  - `backend/routes/auth.js` / `backend/routes/settings.js` — added `'ja'`
    to both `ALLOWED_LANGUAGES` arrays.
  - **Verified live**: signed up a real company ("Test JA QA", id 24,
    `language: ja`), confirmed `/verticals/config` returns `language: "ja"`,
    then via Puppeteer (ja-JP browser locale) confirmed the pre-auth login
    screen renders in Japanese ("アカウントにログイン"), the signup
    dropdown lists all 8 languages, and post-login the dashboard/nav/KPI
    labels/Settings page (dropdown correctly showing "日本語" selected) all
    render in Japanese. Zero console errors. Test company cleaned up
    afterward via the same explicit dependency-order script pattern.

- **Fourteenth language added: Korean (`REPAIRPRO-CONTINUE` #3 session,
  continued after Japanese, user-directed — "add a fourteenth language",
  Korean chosen from a short list of options presented).**
  - `frontend/i18n/ko.json` (new) — full translation mirroring `en.json`'s
    exact key structure. Like Chinese/Japanese, no plural distinction
    needed (Korean doesn't inflect for number) — `foundOne`/`foundOther`
    use the same correct string.
  - Added `"ko": "한국어"` to the `auth.languages` sub-object in all eight
    other dictionaries (same one-off Node-script patch-and-rewrite
    approach used for the last few languages).
  - `frontend/app.js` — `SUPPORTED_LOCALES` extended to
    `['en', 'es', 'pt', 'fr', 'zh', 'de', 'it', 'ja', 'ko']`.
  - `frontend/index.html` / `frontend/components/settings.js` — added the
    Korean `<option>` to both language dropdowns.
  - `backend/routes/auth.js` / `backend/routes/settings.js` — added `'ko'`
    to both `ALLOWED_LANGUAGES` arrays.
  - **Verified live**: signed up a real company ("Test KO QA", id 25,
    `language: ko`), confirmed `/verticals/config` returns `language: "ko"`,
    then via Puppeteer (ko-KR browser locale) confirmed the pre-auth login
    screen renders in Korean ("계정에 로그인하세요"), the signup dropdown
    lists all 9 languages, and post-login the dashboard/nav/KPI labels/
    Settings page (dropdown correctly showing "한국어" selected) all
    render in Korean. Zero console errors. Test company cleaned up
    afterward via the same explicit dependency-order script pattern.

- **Fifteenth language added: Russian (`REPAIRPRO-CONTINUE` #3 session,
  continued after Korean, user-directed — "add a fifteenth language",
  Russian chosen from a short list of options presented).**
  - `frontend/i18n/ru.json` (new) — full translation mirroring `en.json`'s
    exact key structure.
  - Added `"ru": "Русский"` to the `auth.languages` sub-object in all nine
    other dictionaries (same one-off Node-script patch-and-rewrite
    approach used for the last several languages).
  - `frontend/app.js` — `SUPPORTED_LOCALES` extended to
    `['en', 'es', 'pt', 'fr', 'zh', 'de', 'it', 'ja', 'ko', 'ru']`.
  - `frontend/index.html` / `frontend/components/settings.js` — added the
    Russian `<option>` to both language dropdowns.
  - `backend/routes/auth.js` / `backend/routes/settings.js` — added `'ru'`
    to both `ALLOWED_LANGUAGES` arrays.
  - **Known, deliberate limitation surfaced by this language specifically:**
    Russian (like other Slavic languages) has three grammatical plural
    forms depending on the count (e.g. "1 заказ" / "2 заказа" / "5
    заказов"), not just singular/plural. This system's dictionary only
    supports two variants per pluralizable string (`fooOne`/`fooOther`,
    picked by `count === 1`). Used the "many" form (correct for 0, 5+, and
    the common case) for `foundOther` etc., which reads slightly off for
    counts of 2–4 specifically. Not fixed — matches the project's
    deliberate "lightweight JSON dictionary, no ICU MessageFormat" design
    choice from `CLAUDE.md`; flagged here rather than silently shipped as
    if it were perfect Russian grammar.
  - **Verified live**: signed up a real company ("Test RU QA", id 26,
    `language: ru`), confirmed `/verticals/config` returns `language: "ru"`,
    then via Puppeteer (ru-RU browser locale) confirmed the pre-auth login
    screen renders in Russian ("Войдите в свою учётную запись"), the
    signup dropdown lists all 10 languages, and post-login the dashboard/
    nav/KPI labels/Settings page (dropdown correctly showing "Русский"
    selected) all render in Russian. Zero console errors. Test company
    cleaned up afterward via the same explicit dependency-order script
    pattern.

- **Sixteenth language added: Polish (`REPAIRPRO-CONTINUE` #3 session,
  continued after Russian, user-directed — "add a sixteenth language",
  Polish chosen from a short list of options presented).**
  - `frontend/i18n/pl.json` (new) — full translation mirroring `en.json`'s
    exact key structure.
  - Added `"pl": "Polski"` to the `auth.languages` sub-object in all ten
    other dictionaries (same one-off Node-script patch-and-rewrite
    approach used for the last several languages).
  - `frontend/app.js` — `SUPPORTED_LOCALES` extended to
    `['en', 'es', 'pt', 'fr', 'zh', 'de', 'it', 'ja', 'ko', 'ru', 'pl']`.
  - `frontend/index.html` / `frontend/components/settings.js` — added the
    Polish `<option>` to both language dropdowns.
  - `backend/routes/auth.js` / `backend/routes/settings.js` — added `'pl'`
    to both `ALLOWED_LANGUAGES` arrays.
  - **Same known limitation as Russian**: Polish also has three
    grammatical plural forms (e.g. "1 zlecenie" / "2 zlecenia" / "5
    zleceń"); used the "many" form for all non-1 counts, same documented
    trade-off as Russian, not re-explained in full here.
  - **Verified live**: signed up a real company ("Test PL QA", id 27,
    `language: pl`), confirmed `/verticals/config` returns `language: "pl"`,
    then via Puppeteer (pl-PL browser locale) confirmed the pre-auth login
    screen renders in Polish ("Zaloguj się do swojego konta"), the signup
    dropdown lists all 11 languages, and post-login the dashboard/nav/KPI
    labels/Settings page (dropdown correctly showing "Polski" selected)
    all render in Polish. Zero console errors. Test company cleaned up
    afterward via the same explicit dependency-order script pattern.

- **Seventeenth language added: Dutch (`REPAIRPRO-CONTINUE` #3 session,
  continued after Polish, user-directed — "add a seventeenth language",
  Dutch chosen from a short list of options presented).**
  - `frontend/i18n/nl.json` (new, locale code `nl`) — full translation
    mirroring `en.json`'s exact key structure. Deliberately kept
    `nav.dashboard` as "Dashboard" (not translated) since that's the
    commonly used loanword in Dutch business software, not a missed key —
    confirmed correct during live verification, not assumed.
  - Added `"nl": "Nederlands"` to the `auth.languages` sub-object in all
    eleven other dictionaries (same one-off Node-script patch-and-rewrite
    approach used for the last several languages).
  - `frontend/app.js` — `SUPPORTED_LOCALES` extended to
    `['en', 'es', 'pt', 'fr', 'zh', 'de', 'it', 'ja', 'ko', 'ru', 'pl', 'nl']`.
  - `frontend/index.html` / `frontend/components/settings.js` — added the
    Dutch `<option>` to both language dropdowns.
  - `backend/routes/auth.js` / `backend/routes/settings.js` — added `'nl'`
    to both `ALLOWED_LANGUAGES` arrays.
  - **Verified live**: signed up a real company ("Test NL QA", id 28,
    `language: nl`), confirmed `/verticals/config` returns `language: "nl"`,
    then via Puppeteer (nl-NL browser locale) confirmed the pre-auth login
    screen renders in Dutch ("Log in op uw account"), the signup dropdown
    lists all 12 languages, and post-login the dashboard/nav/KPI labels/
    Settings page (dropdown correctly showing "Nederlands" selected) all
    render in Dutch. Zero console errors. Test company cleaned up
    afterward via the same explicit dependency-order script pattern.

- **Eighteenth language added: Vietnamese (`REPAIRPRO-CONTINUE` #3
  session, continued after Dutch, user-directed — "add an eighteenth
  language", Vietnamese chosen from a short list of options presented).**
  - `frontend/i18n/vi.json` (new, locale code `vi`) — full translation
    mirroring `en.json`'s exact key structure. No plural distinction
    needed (Vietnamese doesn't inflect for number) — `foundOne`/
    `foundOther` use the same correct string, same as Chinese/Japanese/
    Korean.
  - Added `"vi": "Tiếng Việt"` to the `auth.languages` sub-object in all
    twelve other dictionaries (same one-off Node-script patch-and-rewrite
    approach used for the last several languages).
  - `frontend/app.js` — `SUPPORTED_LOCALES` extended to
    `['en', 'es', 'pt', 'fr', 'zh', 'de', 'it', 'ja', 'ko', 'ru', 'pl',
    'nl', 'vi']`.
  - `frontend/index.html` / `frontend/components/settings.js` — added the
    Vietnamese `<option>` to both language dropdowns.
  - `backend/routes/auth.js` / `backend/routes/settings.js` — added `'vi'`
    to both `ALLOWED_LANGUAGES` arrays.
  - **Verified live**: signed up a real company ("Test VI QA", id 29,
    `language: vi`), confirmed `/verticals/config` returns `language: "vi"`,
    then via Puppeteer (vi-VN browser locale) confirmed the pre-auth login
    screen renders in Vietnamese ("Đăng nhập vào tài khoản của bạn"), the
    signup dropdown lists all 13 languages, and post-login the dashboard/
    nav/KPI labels/Settings page (dropdown correctly showing "Tiếng Việt"
    selected) all render in Vietnamese. Zero console errors. Test company
    cleaned up afterward via the same explicit dependency-order script
    pattern.

- **Nineteenth language added: Turkish (`REPAIRPRO-CONTINUE` #3 session,
  continued after Vietnamese, user-directed — "add a nineteenth language",
  Turkish chosen from a short list of options presented after Arabic was
  flagged as a bigger RTL-layout task, not a same-shape translation
  addition).**
  - `frontend/i18n/tr.json` (new, locale code `tr`) — full translation
    mirroring `en.json`'s exact key structure.
  - Added `"tr": "Türkçe"` to the `auth.languages` sub-object in all
    thirteen other dictionaries (same one-off Node-script
    patch-and-rewrite approach used for the last several languages).
  - `frontend/app.js` — `SUPPORTED_LOCALES` extended to
    `['en', 'es', 'pt', 'fr', 'zh', 'de', 'it', 'ja', 'ko', 'ru', 'pl',
    'nl', 'vi', 'tr']`.
  - `frontend/index.html` / `frontend/components/settings.js` — added the
    Turkish `<option>` to both language dropdowns.
  - `backend/routes/auth.js` / `backend/routes/settings.js` — added `'tr'`
    to both `ALLOWED_LANGUAGES` arrays.
  - **Verified live**: signed up a real company ("Test TR QA", id 30,
    `language: tr`), confirmed `/verticals/config` returns `language: "tr"`,
    then via Puppeteer (tr-TR browser locale) confirmed the pre-auth login
    screen renders in Turkish ("Hesabınıza giriş yapın"), the signup
    dropdown lists all 14 languages, and post-login the dashboard/nav/KPI
    labels/Settings page (dropdown correctly showing "Türkçe" selected)
    all render in Turkish. Zero console errors. Test company cleaned up
    afterward via the same explicit dependency-order script pattern.

- **Twentieth language added: Thai — round-number milestone
  (`REPAIRPRO-CONTINUE` #3 session, continued after Turkish,
  user-directed — "add a twentieth language", Thai chosen from a short
  list of options presented, Arabic again flagged as a bigger RTL-layout
  task rather than folded into the usual pattern).**
  - `frontend/i18n/th.json` (new, locale code `th`) — full translation
    mirroring `en.json`'s exact key structure. No plural distinction
    needed (Thai doesn't inflect for number) — `foundOne`/`foundOther`
    use the same correct string, same as Chinese/Japanese/Korean/
    Vietnamese.
  - Added `"th": "ไทย"` to the `auth.languages` sub-object in all fourteen
    other dictionaries (same one-off Node-script patch-and-rewrite
    approach used for the last several languages).
  - `frontend/app.js` — `SUPPORTED_LOCALES` extended to
    `['en', 'es', 'pt', 'fr', 'zh', 'de', 'it', 'ja', 'ko', 'ru', 'pl',
    'nl', 'vi', 'tr', 'th']`.
  - `frontend/index.html` / `frontend/components/settings.js` — added the
    Thai `<option>` to both language dropdowns.
  - `backend/routes/auth.js` / `backend/routes/settings.js` — added `'th'`
    to both `ALLOWED_LANGUAGES` arrays.
  - **Verified live**: signed up a real company ("Test TH QA", id 31,
    `language: th`), confirmed `/verticals/config` returns `language: "th"`,
    then via Puppeteer (th-TH browser locale) confirmed the pre-auth login
    screen renders in Thai, the signup dropdown lists all 15 languages,
    and post-login the dashboard/nav/KPI labels/Settings page (dropdown
    correctly showing "ไทย" selected) all render in Thai. Zero console
    errors. Test company cleaned up afterward via the same explicit
    dependency-order script pattern.
  - **Milestone note**: with Thai, the i18n system now supports 15
    languages across 3 major script families (Latin, CJK, and Thai's
    Brahmic-derived script), plus Cyrillic (Russian) — all using the exact
    same lightweight dictionary mechanism with zero framework code changes
    since the original PHASE 6 implementation. The only real
    per-language work has been translation content and the two documented
    Slavic-plural approximations (Russian, Polish); the architecture
    itself has needed no changes since language #2 (Portuguese).

- **Twenty-first language addition / 16th distinct language: Hindi
  (`REPAIRPRO-CONTINUE` #4 session, a new session — confirmed via `git
  status`/`git log` at session start that the prior session's Thai work
  was already committed (`e73a0de`) and pushed, correcting a stale note).
  User chose "add another language" from a set of open roadmap items
  presented (Arabic-RTL, technician-field module gating, `schema.sql`
  staleness), then Hindi from a short list (Hindi/Indonesian/Ukrainian/
  Swedish).**
  - `frontend/i18n/hi.json` (new, locale code `hi`) — full translation
    mirroring `en.json`'s exact key structure, Devanagari script. Used
    identical text for `activeCountOne`/`activeCountOther` (technicians)
    since the count wouldn't normally require a distinct plural form in
    this UI context — same precedent as Chinese/Japanese/Korean/
    Vietnamese/Thai; not a missed translation.
  - Added `"hi": "हिन्दी"` to the `auth.languages` sub-object in all
    fifteen other dictionaries via a one-off Node script
    (`patch_hi.mjs` in the OS temp dir, deleted after use) — same
    patch-and-rewrite approach used for the last several languages.
  - `frontend/app.js` — `SUPPORTED_LOCALES` extended to
    `['en', 'es', 'pt', 'fr', 'zh', 'de', 'it', 'ja', 'ko', 'ru', 'pl',
    'nl', 'vi', 'tr', 'th', 'hi']`.
  - `frontend/index.html` / `frontend/components/settings.js` — added the
    Hindi `<option>` to both language dropdowns.
  - `backend/routes/auth.js` / `backend/routes/settings.js` — added `'hi'`
    to both `ALLOWED_LANGUAGES` arrays.
  - **Tooling note**: no `puppeteer` package was actually present in the
    repo (`node_modules` search came up empty), despite every prior
    language session's notes describing Puppeteer verification — likely
    an ephemeral/global install that didn't persist, or the notes were
    imprecise. Used the now-connected Claude-in-Chrome browser tools
    instead for this session's live verification, at the same depth
    (pre-auth + post-login + Settings-dropdown + console-error checks).
  - **Verified live**: signed up a real company ("Test HI QA", id 32,
    `language: hi`) via direct API call, confirmed `/verticals/config`
    returns `language: "hi"`, then via Claude-in-Chrome confirmed the
    dashboard/nav/KPI labels render in Hindi immediately after login
    (tokens set directly in `localStorage`), the Settings page's Display
    Language dropdown correctly resolves to `hi`/हिन्दी, and — after
    clearing the auth tokens and reloading — the pre-auth login screen
    renders in Hindi too (`localStorage['rp_lang']` was already `hi` from
    the earlier `loadLocale` call, so no browser-locale override was
    needed to exercise that path). The signup form's language dropdown
    lists all 16 languages with Hindi last. Zero console errors
    throughout. Test company cleaned up afterward via a direct
    `DELETE FROM companies WHERE id = 32` (MySQL `ON DELETE CASCADE` on
    every child table's `company_id` FK handles the rest — simpler than
    the explicit dependency-order scripts earlier sessions wrote by hand,
    and confirmed to work correctly here). Verified `companies` contains
    only id 1 afterward. User explicitly confirmed before the delete ran,
    per the standing destructive-action rule.

- **Twenty-second language addition / 17th distinct language: Indonesian
  (same `REPAIRPRO-CONTINUE` #4 session, continued right after Hindi —
  user asked to "add another language" again). Picked from the same short
  list left over after Hindi was chosen (Indonesian/Ukrainian/Swedish).**
  - `frontend/i18n/id.json` (new, locale code `id`) — full translation
    mirroring `en.json`'s exact key structure. No plural distinction
    needed (Indonesian doesn't inflect nouns for number) — `foundOne`/
    `foundOther` etc. use the same correct string, same precedent as
    Chinese/Japanese/Korean/Vietnamese/Thai.
  - Added `"id": "Bahasa Indonesia"` to the `auth.languages` sub-object in
    all sixteen other dictionaries via a one-off Node script
    (`patch_id.mjs` in the OS temp dir, deleted after use).
  - `frontend/app.js` — `SUPPORTED_LOCALES` extended to
    `['en', 'es', 'pt', 'fr', 'zh', 'de', 'it', 'ja', 'ko', 'ru', 'pl',
    'nl', 'vi', 'tr', 'th', 'hi', 'id']`.
  - `frontend/index.html` / `frontend/components/settings.js` — added the
    Indonesian `<option>` to both language dropdowns.
  - `backend/routes/auth.js` / `backend/routes/settings.js` — added
    `'id'` to both `ALLOWED_LANGUAGES` arrays.
  - **Verified live**: signed up a real company ("Test ID QA", id 33,
    `language: id`) via direct API call, confirmed `/verticals/config`
    returns `language: "id"`, then via Claude-in-Chrome confirmed the
    dashboard/nav/KPI labels render in Indonesian, the Settings page's
    Display Language dropdown correctly resolves to `id`/Bahasa
    Indonesia, and — after clearing the auth tokens and reloading — the
    pre-auth login screen renders in Indonesian too ("Masuk", "Buat akun
    perusahaan"). The signup form's language dropdown lists all 17
    languages with Indonesian last. Zero console errors throughout. Test
    company cleaned up afterward via a direct `DELETE FROM companies
    WHERE id = 33` (`ON DELETE CASCADE` handles the rest), user-confirmed
    before the delete ran. Verified `companies` contains only id 1
    afterward. Dev server (started fresh for this session) stopped
    afterward.

- **Twenty-third language addition / 18th distinct language: Ukrainian
  (same `REPAIRPRO-CONTINUE` #4 session, continued a third time — user
  asked to "add another language" again). Picked from the last two
  options left over (Ukrainian/Swedish).**
  - `frontend/i18n/uk.json` (new, locale code `uk`) — full translation
    mirroring `en.json`'s exact key structure, Cyrillic script. Same
    documented three-form Slavic-plural approximation as Russian/Polish
    — used the "many"/other form for all non-1 counts (e.g.
    `technicians.activeCountOther`, `workOrders.foundOther`), which reads
    slightly off for counts of 2–4 specifically but matches the project's
    deliberately lightweight two-variant plural scheme.
  - Added `"uk": "Українська"` to the `auth.languages` sub-object in all
    seventeen other dictionaries via a one-off Node script
    (`patch_uk.mjs` in the OS temp dir, deleted after use).
  - `frontend/app.js` — `SUPPORTED_LOCALES` extended to
    `['en', 'es', 'pt', 'fr', 'zh', 'de', 'it', 'ja', 'ko', 'ru', 'pl',
    'nl', 'vi', 'tr', 'th', 'hi', 'id', 'uk']`.
  - `frontend/index.html` / `frontend/components/settings.js` — added the
    Ukrainian `<option>` to both language dropdowns.
  - `backend/routes/auth.js` / `backend/routes/settings.js` — added
    `'uk'` to both `ALLOWED_LANGUAGES` arrays.
  - **Verified live**: signed up a real company ("Test UK QA", id 34,
    `language: uk`) via direct API call, confirmed `/verticals/config`
    returns `language: "uk"`, then via Claude-in-Chrome confirmed the
    dashboard/nav/KPI labels render in Ukrainian, the Settings page's
    Display Language dropdown correctly resolves to `uk`/Українська, and
    — after clearing the auth tokens and reloading — the pre-auth login
    screen renders in Ukrainian too ("Увійти", "Створити обліковий запис
    компанії"). The signup form's language dropdown lists all 18
    languages with Ukrainian last. Zero console errors throughout. Test
    company cleaned up afterward via a direct `DELETE FROM companies
    WHERE id = 34` (`ON DELETE CASCADE` handles the rest), user-confirmed
    before the delete ran. Verified `companies` contains only id 1
    afterward. Dev server (started fresh for this session) stopped
    afterward.

- **Twenty-fourth language addition / 19th distinct language: Swedish
  (same `REPAIRPRO-CONTINUE` #4 session, continued a fourth time — user
  asked to "add another language" again). Picked from a fresh short list
  (Swedish/Romanian/Greek/Filipino) since only Swedish remained from the
  earlier rounds' leftovers.**
  - `frontend/i18n/sv.json` (new, locale code `sv`) — full translation
    mirroring `en.json`'s exact key structure. Latin script,
    straightforward one/other pluralization, no special caveats — same
    shape as Dutch/German.
  - Added `"sv": "Svenska"` to the `auth.languages` sub-object in all
    eighteen other dictionaries via a one-off Node script
    (`patch_sv.mjs` in the OS temp dir, deleted after use).
  - `frontend/app.js` — `SUPPORTED_LOCALES` extended to
    `['en', 'es', 'pt', 'fr', 'zh', 'de', 'it', 'ja', 'ko', 'ru', 'pl',
    'nl', 'vi', 'tr', 'th', 'hi', 'id', 'uk', 'sv']`.
  - `frontend/index.html` / `frontend/components/settings.js` — added the
    Swedish `<option>` to both language dropdowns.
  - `backend/routes/auth.js` / `backend/routes/settings.js` — added
    `'sv'` to both `ALLOWED_LANGUAGES` arrays.
  - **Verified live**: signed up a real company ("Test SV QA", id 35,
    `language: sv`) via direct API call, confirmed `/verticals/config`
    returns `language: "sv"`, then via Claude-in-Chrome confirmed the
    dashboard/nav/KPI labels render in Swedish, the Settings page's
    Display Language dropdown correctly resolves to `sv`/Svenska, and —
    after clearing the auth tokens and reloading — the pre-auth login
    screen renders in Swedish too ("Logga in", "Skapa ett
    företagskonto"). The signup form's language dropdown lists all 19
    languages with Swedish last. Zero console errors throughout. Test
    company cleaned up afterward via a direct `DELETE FROM companies
    WHERE id = 35` (`ON DELETE CASCADE` handles the rest), user-confirmed
    before the delete ran. Verified `companies` contains only id 1
    afterward. Dev server (started fresh for this session) stopped
    afterward.

- **Twenty-fifth language addition / 20th distinct language: Romanian —
  second round-number milestone (same `REPAIRPRO-CONTINUE` #4 session,
  continued a fifth time — user asked to "add another language" again).
  Picked from a fresh short list (Romanian/Greek/Filipino/Arabic-RTL —
  Arabic flagged a fourth time as the bigger RTL task, still deferred).**
  - `frontend/i18n/ro.json` (new, locale code `ro`) — full translation
    mirroring `en.json`'s exact key structure. Latin script with
    diacritics, straightforward one/other pluralization, same shape as
    French/Italian/Portuguese — no special plural-approximation caveats
    like the Slavic languages needed.
  - Added `"ro": "Română"` to the `auth.languages` sub-object in all
    nineteen other dictionaries via a one-off Node script (`patch_ro.mjs`
    in the OS temp dir, deleted after use).
  - `frontend/app.js` — `SUPPORTED_LOCALES` extended to
    `['en', 'es', 'pt', 'fr', 'zh', 'de', 'it', 'ja', 'ko', 'ru', 'pl',
    'nl', 'vi', 'tr', 'th', 'hi', 'id', 'uk', 'sv', 'ro']`.
  - `frontend/index.html` / `frontend/components/settings.js` — added the
    Romanian `<option>` to both language dropdowns.
  - `backend/routes/auth.js` / `backend/routes/settings.js` — added
    `'ro'` to both `ALLOWED_LANGUAGES` arrays.
  - **Verified live**: signed up a real company ("Test RO QA", id 36,
    `language: ro`) via direct API call, confirmed `/verticals/config`
    returns `language: "ro"`, then via Claude-in-Chrome confirmed the
    dashboard/nav/KPI labels render in Romanian, the Settings page's
    Display Language dropdown correctly resolves to `ro`/Română, and —
    after clearing the auth tokens and reloading — the pre-auth login
    screen renders in Romanian too ("Conectare", "Creează un cont de
    companie"). The signup form's language dropdown lists all 20
    languages with Romanian last. Zero console errors throughout. Test
    company cleaned up afterward via a direct `DELETE FROM companies
    WHERE id = 36` (`ON DELETE CASCADE` handles the rest), user-confirmed
    before the delete ran. Verified `companies` contains only id 1
    afterward. Dev server (started fresh for this session) stopped
    afterward.
  - **Milestone note**: 20 distinct languages now supported across 4
    major script families (Latin, CJK, Devanagari, Thai's
    Brahmic-derived script) plus Cyrillic, with zero framework code
    changes since PHASE 6's original implementation — the architecture
    has needed no changes since language #2 (Portuguese), only
    translation content and the two documented Slavic-plural
    approximations (Russian, Polish, and now Ukrainian follows the same
    pattern).

- **Third vertical registered: Law Firm (`REPAIRPRO-CONTINUE` #3 session,
  user-directed — "add a third vertical", Law Firm chosen from a set of
  options presented).**
  - `backend/config/verticals/lawFirm.js` (new) — terminology
    (customer→Client, workOrder→Case, technician→Attorney, appliance→Exhibit,
    category→Practice Area, inventoryItem→Supply), `defaultSeed` with 10
    practice-area categories (Family Law, Criminal Defense, Personal Injury,
    Corporate Law, Real Estate, Estate Planning, Immigration, Bankruptcy,
    Employment Law, Other) and 8 case statuses (Intake → Under Review →
    Discovery → Negotiation → In Litigation → Settled → Closed → Cancelled).
  - `enabledModules` omits **both** `appliances` and `inventory` — the first
    vertical to disable inventory too (Contractor only disabled `appliances`).
    Reasoning: a law practice has no parts/materials list worth a dedicated
    module. No frontend code changes were needed to support this — confirmed
    by reading `frontend/app.js`'s `MODULE_TO_VIEW`/`applyEnabledModules`,
    which already generically hides any nav item whose module isn't in the
    vertical's `enabledModules` list. This is exactly the "one new config file
    + one registry line" payoff the PHASE 4 architecture was designed for.
  - Registered in `backend/config/verticals/index.js`'s `VERTICALS` map
    (already listed in `TARGET_BUSINESS_TYPES`, so no `auth.js` signup
    validation change was needed).
  - **Verified live**, not just logic-simulated: signed up a real company
    ("Test Law Firm QA", id 13) via direct `POST /api/auth/signup`, confirmed
    `GET /api/verticals/config` returns the correct terminology and
    `enabledModules` (no `appliances`/`inventory`), confirmed
    `/appliances/categories` and `/work-orders/statuses` return the law firm's
    own 10/8 seeded rows (not appliance_repair's or contractor's), created a
    real client + case and confirmed the case's initial `status_id` resolves
    to the firm's own "Intake" status (id 85, sort_order 1) — same dynamic
    lowest-sort_order lookup proven for the two earlier verticals.
  - **Test-company cleanup done via the established explicit dependency-order
    script pattern** (FK checks left on throughout). One real bug hit and
    fixed in the disposable cleanup script itself (not the app): the first
    version's `inventory_movements WHERE company_id = ?` failed with
    `Unknown column 'company_id'` — that table has no own `company_id`
    column, it's scoped via `inventory_id` → `inventory.company_id` or
    `work_order_id` → `work_orders.company_id`. Fixed the query to check both
    paths via subqueries; reran cleanly. Verified `companies` contains only
    id 1 afterward. The temp script (`backend/_tmp_cleanup13.mjs`) was deleted
    after use, never committed.
  - **Note on tooling this session:** the harness's auto-mode classifier
    blocked the cleanup script's `node` invocation as a destructive action
    (real `DELETE` statements against the dev DB, even though scoped to the
    disposable test company). Asked the user for explicit confirmation before
    proceeding, per the standing "confirm before destructive/hard-to-reverse
    actions" rule — same caution prior sessions' cleanup work already
    followed manually, now enforced by the harness itself too.

- **Fourth vertical registered: Gym (same `REPAIRPRO-CONTINUE` #3 session,
  user-directed — "add a fourth vertical", Gym chosen from a set of options
  presented).**
  - `backend/config/verticals/gym.js` (new) — terminology (customer→Member,
    workOrder→Session, technician→Trainer, appliance→Equipment Item,
    category→Class Type, inventoryItem→Product), `defaultSeed` with 10
    class-type categories (Personal Training, Group Fitness, Yoga, CrossFit,
    Spin/Cycling, Swimming, Nutrition Coaching, Membership, Equipment Rental,
    Other) and a 7-status session workflow (Scheduled → Checked In →
    In Progress → Completed → No Show → Rescheduled → Cancelled).
  - `enabledModules` disables only `appliances` (same shape as Contractor,
    unlike Law Firm) — kept `inventory` on since gyms sell retail products
    (supplements, gear) worth a dedicated stock list, seeded here as
    `inventoryItem: 'Product'`.
  - Registered in `backend/config/verticals/index.js`'s `VERTICALS` map
    (already listed in `TARGET_BUSINESS_TYPES`, no `auth.js` change needed).
  - **Verified live**: signed up a real company ("Test Gym QA", id 14),
    confirmed `GET /api/verticals/config` returns the correct
    terminology/`enabledModules` (no `appliances`, `inventory` present),
    confirmed `/appliances/categories` and `/work-orders/statuses` return the
    gym's own 10/7 seeded rows, created a real member + session and confirmed
    the session's initial `status_id` resolves to "Scheduled" (id 93,
    sort_order 1). Cleaned up via the same explicit dependency-order script
    (reused the `inventory_movements` join-through-subquery fix learned from
    the Law Firm cleanup, no bug this time). Verified `companies` contains
    only id 1 afterward.

- **Fifth vertical registered: Restaurant (same `REPAIRPRO-CONTINUE` #3
  session, user-directed — "add a fifth vertical", Restaurant chosen from a
  set of options presented).**
  - `backend/config/verticals/restaurant.js` (new) — terminology
    (customer→Guest, workOrder→Order, technician→Server, appliance→Menu Item,
    category→Menu Category, inventoryItem→Ingredient), `defaultSeed` with 10
    menu categories (Appetizers, Entrees, Sides, Salads, Desserts, Beverages,
    Specials, Kids Menu, Catering, Other) and a 6-status order workflow
    (Placed → In Kitchen → Ready to Serve → Served → Paid → Cancelled).
  - `enabledModules` disables only `appliances` (same shape as
    Contractor/Gym) — kept `inventory` on for ingredient stock, seeded as
    `inventoryItem: 'Ingredient'`.
  - Registered in `backend/config/verticals/index.js`'s `VERTICALS` map
    (already listed in `TARGET_BUSINESS_TYPES`, no `auth.js` change needed).
  - **Verified live**: signed up a real company ("Test Restaurant QA", id
    15), confirmed `GET /api/verticals/config` returns the correct
    terminology/`enabledModules`, confirmed `/appliances/categories` and
    `/work-orders/statuses` return the restaurant's own 10/6 seeded rows,
    created a real guest + order and confirmed the order's initial
    `status_id` resolves to "Placed" (id 100, sort_order 1). Cleaned up via
    the same explicit dependency-order script (no bugs this time — the
    `inventory_movements` fix from Law Firm carried over cleanly). Verified
    `companies` contains only id 1 afterward.

- **Sixth vertical registered: Medical (same `REPAIRPRO-CONTINUE` #3 session,
  user-directed — "add a sixth vertical"; picked directly without a
  vertical-choice prompt this time, since the user's interrupt + re-sent
  `REPAIRPRO-CONTINUE` keyword on the prior "which vertical?" question read as
  a preference to stop asking for the two remaining, obvious choices).**
  - `backend/config/verticals/medical.js` (new) — terminology
    (customer→Patient, workOrder→Visit, technician→Provider,
    appliance→Chart Item, category→Visit Type, inventoryItem→Medical Supply),
    `defaultSeed` with 10 visit-type categories (Annual Checkup, Follow-up,
    Urgent Care, Vaccination, Lab Work, Physical Therapy, Consultation,
    Telehealth, Procedure, Other) and a 6-status visit workflow (Scheduled →
    Checked In → With Provider → Completed → No Show → Cancelled).
  - `enabledModules` disables only `appliances` (same shape as
    Contractor/Gym/Restaurant) — kept `inventory` on for medical-supply
    stock, seeded as `inventoryItem: 'Medical Supply'`.
  - Registered in `backend/config/verticals/index.js`'s `VERTICALS` map
    (already listed in `TARGET_BUSINESS_TYPES`, no `auth.js` change needed).
  - **Verified live**: signed up a real company ("Test Medical QA", id 16),
    confirmed `GET /api/verticals/config` returns the correct
    terminology/`enabledModules`, confirmed `/appliances/categories` and
    `/work-orders/statuses` return the practice's own 10/6 seeded rows,
    created a real patient + visit and confirmed the visit's initial
    `status_id` resolves to "Scheduled" (id 106, sort_order 1). Cleaned up
    via the same explicit dependency-order script, no bugs. Verified
    `companies` contains only id 1 afterward.

- **Seventh (and last roadmap) vertical registered: Freelancer (same
  `REPAIRPRO-CONTINUE` #3 session, user-directed — named directly this time:
  "add the seventh vertical, Freelancer").**
  - `backend/config/verticals/freelancer.js` (new) — terminology
    (customer→Client, workOrder→Project, technician→Collaborator,
    appliance→Deliverable, category→Project Category, inventoryItem→Supply),
    `defaultSeed` with 10 project categories (Web Design, Graphic Design,
    Copywriting, Web Development, Consulting, Photography, Video Editing,
    Social Media Management, Translation, Other) and a 7-status project
    workflow (Proposal Sent → Accepted → In Progress → In Review → Delivered
    → Paid → Cancelled).
  - `enabledModules` disables only `appliances`. **Deliberately kept
    `technicians` enabled**, even though freelancing is typically solo work —
    investigated first, not just guessed: `frontend/components/workorders.js`'s
    Technician dropdown (New Project modal) and table column are not gated
    behind `enabledModules` at all (unlike the appliance sub-flow, which was
    fixed earlier this multi-session arc). Disabling the `technicians` module
    for this vertical would leave that field permanently visible and always
    empty with no nav item to populate it from — a new, worse gap, not a
    simplification. A real "solo mode" would mean generalizing that gate the
    same way the appliance one already was — a separate, larger change than
    registering this vertical, so it's flagged here rather than silently
    worked around or silently left for someone to rediscover.
  - Registered in `backend/config/verticals/index.js`'s `VERTICALS` map. With
    all 7 `TARGET_BUSINESS_TYPES` entries now real, updated the file's own
    comment to note `getVerticalConfig`'s `appliance_repair` fallback is now
    purely defensive (should never be hit by a valid signup in practice).
  - **Verified live**: signed up a real company ("Test Freelancer QA", id
    17), confirmed `GET /api/verticals/config` returns the correct
    terminology/`enabledModules`, confirmed `/appliances/categories` and
    `/work-orders/statuses` return the company's own 10/7 seeded rows,
    created a real client + project and confirmed the project's initial
    `status_id` resolves to "Proposal Sent" (id 112, sort_order 1). Cleaned
    up via the same explicit dependency-order script, no bugs. Verified
    `companies` contains only id 1 afterward.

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

- **Second vertical registered: Contractor (`REPAIRPRO-CONTINUE` session,
  user-directed — "build a second vertical").** This is what actually closes
  the verification gap noted in the previous bullet.
  - `backend/config/verticals/contractor.js` (new) — terminology
    (customer→Client, workOrder→Project, technician→Subcontractor,
    appliance→Asset, category→Project Category, inventoryItem→Material),
    `enabledModules` (all of appliance_repair's **except** `appliances` —
    contractors don't track individual appliance records), and a
    `defaultSeed` with 10 contractor-appropriate project categories (Kitchen
    Remodel, Roofing, Electrical, ...) and 7 project statuses (Estimate Sent →
    Approved → In Progress → Awaiting Materials → Completed → Invoiced →
    Cancelled), reusing the exact same `appliance_categories`/`repair_statuses`
    tables and seeding mechanism built earlier this session — no schema
    changes needed, which is the whole point of the config-as-code design.
  - Registered in `backend/config/verticals/index.js`'s `VERTICALS` map.
  - Wired the previously-dormant `inventoryItem` terminology key (added to
    `app.js`'s default `terms` fallback, was missing) into `inventory.js`:
    h2 heading, "+ Add Part"/"Edit Part"/"Add Part" button and modal title,
    "Part Name" column header and field label. First real payoff of this key
    — before a second vertical existed there was no way to tell if it was
    wired correctly (appliance_repair's "Part" and the old hardcoded "Part"
    text were identical, so a wiring bug would've been invisible).
  - Generalized `customers.js`'s client/customer-history modal: the
    "Appliances (n)" tab is now conditionally rendered based on `enabledModules`
    (exported `enabledModules` as a live binding from `app.js`, same pattern
    as `terms`) instead of always showing regardless of vertical — a contractor
    company's customer-history modal now correctly omits the tab instead of
    showing an always-empty, conceptually-meaningless "Assets (0)" tab. This
    is the first generalization beyond pure terminology-swapping; found and
    fixed specifically because building a second vertical is what surfaced it.
  - **Known, deliberately-not-fixed limitation surfaced by this work:** the
    New Work Order/Project modal (`workorders.js`) still has an embedded
    "create an Appliance" sub-flow (Category/Brand/Model fields that silently
    POST to `/appliances` if filled in) — this is structurally
    appliance-repair-shaped, not vertical-gated. For Contractor it just shows
    "Asset"-labeled fields that a contractor can leave blank; it isn't broken,
    but it isn't properly generalized either. Fixing this properly (making
    WorkOrder creation vertical-aware, or splitting the appliance-linking
    step out as an appliance_repair-only conditional block) is PHASE 5
    territory, explicitly out of scope for this task — flagged here rather
    than silently left for someone to discover later.
  - **Verified live**, not just logic-simulated this time: signed up a real
    Contractor company, confirmed `/verticals/config` returns the correct
    terminology and `enabledModules` (no `appliances`), confirmed
    `/appliances/categories` and `/work-orders/statuses` return the
    contractor-specific seeded data (not appliance_repair's), created a real
    client + project and confirmed the project's initial `status_id` resolves
    to the contractor's own "Estimate Sent" status (not company 1's
    "Received"), and confirmed the served frontend bytes contain the new
    `enabledModules` export, the gated-tab logic, and the inventory
    terminology wiring. Company 1's data re-verified unchanged (exact seed
    counts) after the test companies were cleaned up.
  - **Test-company cleanup done correctly this time** (contrast with the
    earlier `FOREIGN_KEY_CHECKS=0` mistake): deleted child rows in explicit
    dependency order (repair_notes → invoice_items → payments → invoices →
    inventory_movements → work_orders → appliances → inventory/settings →
    customers/technicians/categories/statuses/users → companies) with FK
    checks left **on** throughout, rather than disabling them. MySQL's own
    cascade still can't be trusted here even for a single company's own
    self-contained data — `work_orders.customer_id` is `ON DELETE RESTRICT`,
    so a bare `DELETE FROM companies` fails with a FK error even though every
    referencing row would itself also be deleted by the same cascade; MySQL
    doesn't sequence cascades by dependency order, it just cascades per-FK
    and hits the RESTRICT before the work_orders rows are gone. Worth
    remembering for any future cleanup in this schema.

- **Fixed a bug actively blocking the user's own hands-on testing:** the
  seeded demo admin password hash in `prisma/seed.js` never actually matched
  `Admin123!` (noted in passing earlier this session, not fixed at the time
  since it wasn't blocking anything I needed). This session, server logs
  showed real `POST /api/auth/login` 401s from the browser tab opened earlier
  — the user trying the documented demo credentials and failing. Generated a
  correct bcrypt hash, updated `seed.js` (for future reseeds) **and** directly
  `UPDATE`d the live `users` row (since `seed.js`'s upsert uses `update: {}`
  for existing rows, so re-running it wouldn't have fixed an already-seeded
  database). Verified: `POST /api/auth/login` with `admin@repairpro.com` /
  `Admin123!` now returns 200 with a valid token.

- **Recurring environment issue, same root cause as earlier in this
  session:** background dev-server tasks reported as "killed" by the harness
  repeatedly turned out to still be alive (or, worse, `nodemon`'s own restart
  got stuck mid-restart after a file change, leaving the *old* process
  serving *stale* code with no error logged — this is what caused an initial
  Contractor-signup test to wrongly report `businessType: appliance_repair`).
  Each time, resolved the same way: check `Get-Process node` /
  `netstat -ano` directly rather than trusting task-status notifications,
  `Stop-Process -Force` anything stale, confirm the port is actually free,
  then start one clean instance and verify via an actual request (not just
  "the log printed the startup banner") before trusting it.

- **Visual browser verification done (`REPAIRPRO-CONTINUE` #2 session,
  requested this session) — closes the "no live browser check" gap every
  prior session's "Known Issues" section flagged.** Claude-in-Chrome was not
  connected at the start of this session (same blocker as before); the user
  installed/enabled/connected it mid-session and it worked from then on.
  Walkthrough performed, screenshots inspected at each step:
  - Demo admin login (`admin@repairpro.com` / `Admin123!`) → dashboard loads
    cleanly, appliance_repair nav renders correctly (Customers, Work Orders,
    Technicians, Inventory, Invoices, Payments, Reports, Settings).
  - Work Orders page: dynamic status dropdown populated from `/work-orders/statuses`
    (Ready, In Repair, Diagnosed, Waiting Parts — not a hardcoded list).
    "New Work Order" modal: all labels correct (Customer, Appliance Category,
    Technician, Priority, Problem Description, Customer Notes).
  - Inventory page: "Parts" h2, "+ Add Part" button, "PART NAME" column header
    — appliance_repair's inventoryItem wiring confirmed.
  - Customers page → clicked "View" on a customer with real history → modal
    correctly shows "Work Orders (1)", "Invoices (1)", "Appliances (1)" tabs
    (all present, since appliance_repair enables the appliances module).
  - Logged out, signed up a **fresh Contractor company** ("BuildRight
    Contractors", business type = Contractor) through the real signup form
    (not the API directly this time) — first submit attempt actually
    succeeded silently (browser tool trackers weren't attached yet to catch
    it), second submit correctly 409'd as a duplicate email, confirming the
    first one really did create the account.
  - Contractor dashboard: nav correctly shows **Clients, Projects,
    Subcontractors** (not Customers/Work Orders/Technicians), company name
    "BuildRight Contractors" in the topbar. Dashboard stat-card labels
    ("Open Work Orders", "Total Customers") remain generic English — confirmed
    this is the documented scope boundary (dashboard cards were never wired),
    not a regression.
  - Projects page: "Projects" h2, "+ New Project" button correct; table column
    headers (ORDER #, CUSTOMER, APPLIANCE, TECHNICIAN...) and empty-state copy
    ("No work orders", search placeholder) remain generic English — also the
    documented scope boundary, not new.
  - "New Project" modal: Client/Project Category/Subcontractor labels correct;
    scrolled down and confirmed the known, previously-flagged gap still exists
    exactly as documented — "Asset Brand"/"Asset Model" fields render
    (correctly labeled) but are not gated behind `enabledModules`, so a
    Contractor still sees them even though appliances aren't tracked for that
    vertical. Not fixed this session (still PHASE 5 territory, still harmless
    since the fields are optional) — just visually reconfirmed.
  - Clients page: "Clients" h2, "+ Add Client" button, "New Client" modal title
    all correct. Created a real client ("Jane Doe") specifically to test the
    history modal with actual data (it was empty before, so the gated-tab
    logic couldn't be exercised visually) — **confirmed the "Appliances" tab
    is genuinely absent** for a Contractor company (modal shows only
    "Projects (0)" / "Invoices (0)"), not just hidden via CSS. This is the
    strongest confirmation yet of the `enabledModules`-gated tab logic added
    last session, since it was only ever logic-simulated or API-checked
    before.
  - Inventory page: "Materials" h2, "+ Add Material" button, "MATERIAL NAME"
    column header — confirms `inventoryItem` → "Material" terminology renders
    correctly, the first vertical where this differs visibly from
    appliance_repair's "Part".
  - Subcontractors page: "Subcontractors" h2, "+ Add Subcontractor" button correct.
  - **No console errors observed at any point** (checked via
    `read_console_messages` with a broad pattern after page loads).
  - Test company cleaned up afterward (see "Database Changes" below) —
    company id 11, deleted via a one-off Node script using the same explicit
    dependency-order pattern as prior sessions (FK checks left on throughout,
    not `FOREIGN_KEY_CHECKS=0`). The script itself had a self-contained bug
    (destructured `[rows, fields]` incorrectly, so a truthiness check on the
    post-delete verification query always read as "still exists") — caught by
    re-querying properly afterward (`rows.length === 0`, and a full
    `SELECT id, name FROM companies` showing only company 1). The bug was in
    the disposable verification script, not the app; noting it so a stray
    "Company still exists? true" console line from this session's raw output
    isn't mistaken for a real finding.
  - Also had to work around two environment quirks this session, consistent
    with prior sessions' notes: (1) the Bash tool's cwd was already
    `backend/`, so an initial `cd backend &&` failed — not a real error, just
    a stale assumption from copy-pasting a prior session's command shape; (2)
    `$TMPDIR` was unset in this shell, causing a log-redirect path to resolve
    to `/repairpro-dev.log` (permission denied) until corrected to the actual
    scratchpad path.

- **GitHub remote added, same session.** Repo had no remote before (git-only,
  local). Installed GitHub CLI (`winget install --id GitHub.cli`), user
  authenticated it (`gh auth login`, account `elbuzoo`), then created a
  **private** repo (`gh repo create repairpro --private --source=. --remote=origin --push`)
  — user explicitly chose the name and private visibility when asked. Pushed
  all commits; `master` now tracks `origin/master` at
  `https://github.com/elbuzoo/repairpro`. Confirmed working by loading the
  repo in a logged-in browser session (an earlier attempt while logged out
  correctly 404'd, since GitHub returns 404 rather than 403 for private repos
  you can't access — not a bug, just an access-state check worth remembering
  if this comes up again).

- **Fixed the non-gated appliance sub-flow (the one concrete gap the visual
  check surfaced), same session, user-approved before starting.** In
  `frontend/components/workorders.js`'s "New Work Order"/"New Project" modal:
  - Imported `enabledModules` from `app.js` (same live-binding pattern already
    used in `customers.js`).
  - Wrapped the `${terms.category}` dropdown (`#nw-category`) in
    `(!enabledModules || enabledModules.includes('appliances'))`.
  - Wrapped the `${terms.appliance} Brand`/`Model` inputs (`#nw-brand`,
    `#nw-model`) in the same gate.
  - Guarded the save handler's `body.querySelector('#nw-brand')`/`#nw-category`
    reads with `?.` so they don't throw when the fields are absent from the DOM
    (Contractor's case) — `#nw-model` didn't need the same guard since it's
    only read inside the `if (brand && categoryId)` block, which can only be
    true if those elements exist.
  - **Investigated before fixing, not just guessed from the UI labels:**
    checked `backend/routes/workOrders.js` and confirmed `work_orders` has no
    own `category_id` column — the "Category"/"Project Category" dropdown only
    ever mattered as an input to the same `POST /appliances` call the
    Brand/Model fields feed (`work_orders.appliance_id` → `appliances.category_id`).
    So gating all three fields together (not just Brand/Model) is correct, not
    over-broad — the category dropdown has zero effect on its own once
    disconnected from appliance creation. This resolves the "(a)" option the
    prior session's "Known Issues" write-up proposed.
  - Verified live for both verticals: `curl`'d the served `/components/workorders.js`
    bytes first to confirm the gate logic was actually live (not just on disk),
    then in-browser — appliance_repair (demo admin) still shows all three
    fields, no regression. A **fresh** Contractor signup ("Vertical Fix Check",
    company id 12, created via direct API call since the signup UI form is
    slower to drive than the API) shows the New Project modal ending cleanly
    after "Client Notes" with no Category/Brand/Model fields at all. Created a
    client and a real Project through that gated UI end-to-end (no client-side
    JS errors from the `?.`-guarded code, `POST /work-orders` succeeded,
    status resolved to the Contractor's own first status) to prove the guard
    doesn't just hide the fields but also doesn't break submission. Company 12
    cleaned up afterward via the same explicit dependency-order script pattern
    (fixed the `[rows, fields]` destructuring bug from the previous cleanup
    script this time) — verified `companies` contains only id 1 again.

- **Found, not yet fixed: a real pre-existing bug in `technicians.js`, same
  session, surfaced incidentally while navigating (not part of the appliance-gating
  fix).** See "Known Issues" for the full write-up and root cause. Flagged to
  the user; a decision on whether/when to fix it is pending as of the end of
  this session.

- **ESLint set up and all lint errors/warnings fixed (this session, direct
  request).** No linter existed in the repo at all before this. Added a
  root-level flat `eslint.config.js` (Node globals for `backend/**/*.{js,mjs}`,
  browser globals for `frontend/**/*.js`, root-level stale duplicate route
  files excluded per `CLAUDE.md`'s existing convention) plus `eslint`/
  `@eslint/js`/`globals` as root devDependencies and a root `npm run lint`
  script. Fixed all 8 errors (a missing-globals gap for `.mjs` files, and a
  real `no-useless-assignment` in `reports.js`) and all 13 warnings
  (`no-unused-vars` — unused imports/params/destructured results, plus one
  actual dead-code fetch in `invoices.js`'s new-invoice modal that fetched
  `/inventory` and never used the result). `npm run lint` is now clean; full
  backend test suite still 100/100 after the fixes. See "Current Task" for
  the full breakdown. Committed (`df9da96`) and pushed at the user's
  request.

- **Suite #7 built: `backend/tests/invoice-payment-lifecycle.test.js`, same
  session, user-directed pick + build.** Covers `invoices.js`/`payments.js`
  correctness (previously only cross-tenant-checked, not logic-checked):
  creation validation, subtotal/discount/tax/total math for both discount
  types, sequential `INV-<year>-NNNN` numbering with a concurrency
  regression test (same benign DB-constraint-plus-409 pattern as suite #3,
  no new bug), status transitions including a direct regression test for
  the 2026-09 `affectedRows` fix, payment recording's balance/status
  computation and overpayment rejection, and a PDF-generation smoke test.
  19/19 passing, no app bugs found. Full suite: 119/119 across all seven
  suites. `npm run lint` still clean with the new file. Documented in
  `CLAUDE.md`'s "Testing" section. See "Current Task" for the full
  breakdown.

- **Suite #8 built: `backend/tests/technician-inventory-management.test.js`,
  same session, user-directed pick + build.** Bundles `technicians.js` and
  `inventory.js` (the two remaining small route files with no dedicated
  suite). Found and fixed two real, live bugs while scoping: (1)
  `technicians.js`'s `POST`/`PUT` gated with `'r'` instead of `'rw'` — same
  shape as suite #6's settings.js finding, exploitable by the seeded
  `manager` role; (2) `inventory.js`'s `/:id/adjust` never verified a
  client-supplied `work_order_id` belonged to the caller's company — same
  "unverified FK" shape as `workOrders.js`/`invoices.js`. 16/16 passing
  (after fixing two of my own test's wrong assumptions about
  `specializations`/`commission_rate` on the first run, not app bugs — see
  "Current Task"). Full suite: 135/135 across all eight suites. `npm run
  lint` still clean. Documented in `CLAUDE.md`'s "Testing" section.

- **Suite #9 built: `backend/tests/customer-appliance-management.test.js`,
  same session, user-directed pick + build. Completes correctness coverage
  across all 11 backend route files.** Bundles `customers.js` and
  `appliances.js` (the last two files without a dedicated suite). Found and
  fixed a real, live bug in `customers.js` — notable since `CLAUDE.md` names
  it as the reference pattern other routes follow: `PUT /:id` had no
  validation/`|| null` fallback for `first_name`/`last_name` (`NOT NULL`
  columns), so a partial update omitting either field 500'd on an
  undefined-bind-parameter crash instead of cleanly 400ing. Fixed the same
  way `POST /` already validates. Confirmed `appliances.js`'s cross-tenant
  checks were already covered by suite #1 and that its lack of `PUT`/`DELETE`
  is deliberate (append-only), not a gap — turned that into a permanent
  regression test rather than just a one-time note. 16/16 passing on first
  run. Full suite: 151/151 across all nine suites. `npm run lint` still
  clean. Documented in `CLAUDE.md`'s "Testing" section.

- **Suite #10 built: `backend/tests/auth-signup-validation.test.js`, same
  session, user-directed pick + build.** Covers `POST /api/auth/signup`'s
  own input validation, never directly tested before: missing-field checks,
  password-length boundary, `language` rejection, duplicate-email rejection
  (including case-insensitivity), end-to-end email-normalization
  confirmation via a post-signup login, and the successful-response shape
  (admin role/`{all:true}` permissions, tokens present, no `password_hash`
  leak). 11/11 passing, no new app bug found this time — confirms existing
  behavior is correct. Full suite: 162/162 across all ten suites. `npm run
  lint` still clean. Documented in `CLAUDE.md`'s "Testing" section. Also
  flagged (not fixed) a separate stored-XSS observation in the frontend's
  `innerHTML` usage — see "Known Issues", logged at the user's explicit
  request as a distinct, not-yet-scoped item.

- **Frontend stored-XSS scoped, then fixed, same session (Phase 1
  complete).** Investigated the real surface area (pervasive across 9 of 9
  component files once `dashboard.js`/`reports.js` were re-checked by
  reading them in full rather than trusting the scoping grep), decided the
  fix approach (`escapeHtml()` on render), documented the scope in
  `CLAUDE.md`, then implemented and live-verified it the same session:
  added `escapeHtml()` to `app.js`, applied it at every real hit, and
  confirmed via Claude-in-Chrome with real injected payloads (customer
  name/notes, technician `specializations[]` via direct API, inventory
  name/SKU) that everything renders inert with zero console errors and
  zero regression on the real demo company. See "Known Issues" for the
  full write-up.

- **Suite #11 built: `backend/tests/error-handling.test.js`, same session,
  user-directed pick + build.** Covers `middleware/errorHandler.js` and the
  404-routing path in `server.js`. Found and fixed a real, live bug while
  scoping: the SPA fallback in `server.js` was registered before
  `app.use(notFound)`, so every unmatched GET under `/api/*` silently got
  the SPA shell back with a `200` instead of a JSON `404` — confirmed with
  `curl` before and after the fix. Also removed an unused duplicate
  `notFound` export from `errorHandler.js`. `errorHandler`'s mapping logic
  is tested directly with fake `req`/`res` (no HTTP/DB, same pattern as
  suite #2's `requireRole` test); the 404 fix and malformed-JSON-body
  handling are tested via real HTTP. Hit and fixed a Windows-specific
  `after`-hook crash (libuv `UV_HANDLE_CLOSING`) along the way — see
  "Current Task" for the full diagnosis. 9/9 passing, full suite 171/171
  across all eleven suites. `npm run lint` still clean. Documented in
  `CLAUDE.md`'s "Testing" section.

- **Suite #12 built: `backend/tests/db-transaction-atomicity.test.js`, same
  session, user-directed pick + build.** Directly tests `services/db.js`'s
  `transaction()` wrapper — backs every multi-statement write in the app,
  never directly tested before. Empirically verified via a manual request
  against the dev server first that rollback already works correctly, so
  this suite is regression-hardening, not a bug hunt (said so explicitly).
  Uses `invoices.js`'s invoice-then-items transaction as the vehicle: an
  invalid `item_type` and an over-length `description` each roll back
  cleanly (checked via direct DB queries), a rolled-back attempt doesn't
  consume an invoice number, and the connection pool stays healthy
  afterward. 4/4 passing, stable across reruns, no app bug found. Full
  suite: 175/175 across all twelve suites. `npm run lint` still clean.
  Documented in `CLAUDE.md`'s "Testing" section.

- **Suite #13 built: `backend/tests/invoice-discount-validation.test.js`,
  same session, user-directed pick + build.** Found and fixed two real,
  live bugs in `invoices.js`'s discount handling (an already-covered file
  — suite #7 only tested valid discount values): an oversized discount
  (over 100% percent, or fixed exceeding the subtotal) produced a
  negative total that then permanently bricked the invoice (no payment
  could ever be recorded against a negative balance), and a negative
  `discount_value` silently acted as a hidden surcharge. Both confirmed
  empirically against the dev server before and after fixing. Fixed with
  three validations before any DB work. 6/6 passing, full suite 181/181
  across all thirteen suites, no regressions in suite #7's own valid-case
  tests. `npm run lint` still clean. Documented in `CLAUDE.md`'s "Testing"
  section.

- **Suite #14 built: `backend/tests/payment-amount-validation.test.js`,
  same session, user-directed pick + build.** Same bug shape as suite #13,
  found by sweeping other routes for it: `payments.js`'s `POST /` had no
  positivity check on `amount`. A negative "payment" (`-50`) against a
  fully-paid invoice was accepted, silently un-paying it
  (`status: paid` → `partial`, `amount_due: 0` → `50`) with a fake payment
  row in the history. Confirmed empirically against the dev server before
  and after fixing. Fixed by validating `amount > 0` before any DB work.
  4/4 passing, including a direct regression test of the exact
  pay-in-full-then-un-pay scenario. Full suite 185/185 across all fourteen
  suites (one-off port-collision flake on first run, documented, reran
  clean). `npm run lint` still clean. Documented in `CLAUDE.md`'s "Testing"
  section.

- **Suite #15 built: `backend/tests/inventory-quantity-validation.test.js`,
  same session, user-directed pick + build.** Last flagged candidate in
  the numeric-validation sweep: `inventory.js` had no floor check
  anywhere — an `'out'` adjustment could drive `quantity_on_hand` negative,
  and negative `unit_cost`/`sell_price`/`quantity_on_hand`/`reorder_level`
  were all accepted on create/update. Confirmed and fixed, explicitly
  framed as lower severity than #13/#14 (data-integrity, not a stuck
  financial state). While writing the boundary tests, also found and
  fixed a second, unrelated bug: `reorder_level || 5`'s falsy-zero
  fallback silently overrode an explicit `0` back to `5` — the third
  occurrence of this exact shape in this codebase (suite #6's `tax_rate`,
  suite #8's `commission_rate`). 6/6 passing, full suite 191/191 across
  all fifteen suites. `npm run lint` still clean. Live-verified both
  fixes against the dev server. Cleaned up 3 test inventory rows from the
  demo company afterward (user-confirmed). Documented in `CLAUDE.md`'s
  "Testing" section.

- **Suite #16 built: `backend/tests/work-order-invoice-date-validation.test.js`,
  same session, user-directed pick + build. Closes out the entire
  numeric/business-rule validation sweep started by suite #13.** Covers
  `workOrders.js`'s negative `labor_cost`/`parts_cost` and `invoices.js`'s
  missing `due_date`-before-`issue_date` check. Explicitly told the user
  both findings were lower severity than #13/#14/#15 (cosmetic bad data,
  no stuck state) before building — user chose to build it anyway. Fixed
  both, including comparing the *effective* (default-applied) invoice
  dates, not just the raw request fields. 6/6 passing, full suite 197/197
  across all sixteen suites, no regressions. `npm run lint` still clean.
  Live-verified both fixes against the dev server. Documented in
  `CLAUDE.md`'s "Testing" section.

- **XSS Phase 2 (`err.message` escaping) fixed, separate later session.**
  User picked this off the open-backlog list, then chose it over the
  bigger CSP-audit alternative when offered the choice explicitly. Found
  13 genuinely unescaped `innerHTML` interpolations of `err.message`
  across `app.js` and 6 components (confirmed the ~12 `toast()`/inline
  `.textContent` uses were already safe, so didn't touch those). Checked
  the backend first and confirmed no route echoes raw user input into an
  error message today — documented as hardening a currently-unreachable
  path, not an active exploit. Fixed all 13 sites with the existing
  `escapeHtml()`. Live-verified by monkey-patching `window.fetch` in the
  real demo company via Claude-in-Chrome to inject a payload through a
  real UI-triggered reload — rendered inert, zero execution, zero
  regression. See "Known Issues" for the full write-up. This closes the
  XSS item down to CSP, the only piece still open.

- **CSP scoped, then implemented, both separate later sessions (same
  session for the implementation turn).** Investigated the real surface
  area (170 inline styles needing `'unsafe-inline'`, exactly 1 inline
  event handler, no eval, Google Fonts as the only external dependency),
  decided and documented a concrete policy. Then, when asked to implement:
  fixed the one inline `onclick`, enabled the policy in `helmet` with
  `useDefaults: false`, and live-verified thoroughly via Claude-in-Chrome
  — every view, modals on the three heaviest inline-style users, the
  fixed Close button actually working, both pre-auth screens, zero CSP
  violations anywhere. Found and flagged (not fixed) a separate,
  pre-existing bug along the way: the invoice PDF link 401s because it
  never carried an auth token, unrelated to CSP. 197/197 backend tests and
  `npm run lint` stayed clean throughout. See "Known Issues" for the full
  write-up. **This closes the entire XSS/CSP item completely.**

- **Invoice PDF link auth bug fixed, separate follow-up turn.** Both PDF
  entry points were plain `<a href target="_blank">` navigations that
  never carried the app's auth token, always 401ing. Deliberately avoided
  the "token in a query string" anti-pattern; instead refactored `app.js`
  to expose `apiBlob()` (sharing `api()`'s auth/refresh logic via a new
  `authedFetch()` helper) and rewired both PDF buttons in `invoices.js` to
  fetch an authenticated blob and open it via `URL.createObjectURL()`.
  Live-verified both call sites via Claude-in-Chrome — each click opened a
  `blob:` URL that Chrome's native PDF viewer actually rendered, proof the
  authenticated fetch succeeded. 197/197 backend tests and `npm run lint`
  stayed clean. Documented in `CLAUDE.md`'s "Security rules" section.

- **Hardcoded `API_BASE` fixed, separate follow-up turn.** Changed
  `app.js`'s `API_BASE` from `'http://localhost:3001/api'` to a
  same-origin relative path, `'/api'` — correct in every environment
  since the frontend and API are always served from the same Express
  app/origin, not just a local-dev workaround. Confirmed via grep it was
  the last hardcoded `localhost:3001` reference left. Live-verified via
  Claude-in-Chrome, directly confirming via `read_network_requests` that
  API calls resolve correctly and return real `200`s. 197/197 backend
  tests and `npm run lint` stayed clean. **This closes out every known
  bug or flagged issue in the backlog.**

## Tests Run

Live, against the real MySQL database, with the server actually running
(`npm run dev`, confirmed listening on `:3001`) — not just syntax checks:
- Signed up two brand-new companies (`appliance_repair` and `contractor` — at
  the time, `contractor` had no real config yet and was exercising
  `getVerticalConfig`'s fallback path; a real Contractor config was registered
  later this session, see the dedicated bullet above) and confirmed each got
  its own 10 categories / 7 statuses with distinct auto-increment IDs (not the
  old hardcoded 1–10/1–7).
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

Roughly in master-prompt phase order, adjusted for what's already done. PHASE 4
(schema migration, onboarding seeding, and terminology wiring across
nav/topbar/h2/buttons/modals/form-field-labels/enabledModules) is **done,
DB-verified, and proven against a real second vertical (Contractor)** — see
"Completed Work". What's left:
- PHASE 5 (Appliance Repair vertical cleanup) now has a concrete, real reason
  to exist: the New Work Order/Project modal's embedded appliance-creation
  sub-flow isn't vertical-gated (see "Known Issues"). Options when this gets
  picked up: (a) make the Category/Brand/Model fields conditional on
  `enabledModules.includes('appliances')`, hiding them entirely for verticals
  like Contractor, or (b) generalize the concept further. Not urgent —
  currently harmless, just imperfect.
- **PHASE 16 (additional verticals): DONE.** All 7 roadmap business types
  (appliance_repair, contractor, law_firm, gym, restaurant, medical,
  freelancer) now have a real, live-verified config — see "Completed Work"
  for each. None of `defaultSeed`'s category/status choices have been used by
  a real business in any of the 6 newer verticals — worth sanity-checking
  against real usage if any of them gets real customers, but that's product
  validation, not a code gap. The Freelancer vertical has one deliberately
  unresolved rough edge (kept `technicians` enabled despite being solo-work
  by nature) — see its "Completed Work" entry and "Known Issues" for why and
  what a real fix would involve.
- PHASE 4 tail: what remains hardcoded (generic field labels with no
  terminology-concept mapping, empty-state/hint copy) is out of scope for the
  terminology system itself, not deferred work within it — see "Next
  Recommended Action".
- Decide whether/how to reflect the schema changes in `database/schema.sql`
  (the DDL backup, now meaningfully stale) — `CLAUDE.md` says not to overwrite
  it without explicit instruction, so ask before touching it.
- PHASE 2: spot-verify the 2026-08 tenant-isolation sweep still holds as new
  routes are touched (don't re-audit wholesale — verify incrementally per
  `CLAUDE.md`).
- PHASE 6/7: i18n dictionary system + locale-aware formatting (the terminology
  system built this session is the foundation this would build on).
- PHASE 8/9: security hardening pass + high-value tests once the above stabilizes.
- PHASE 10+: subscription abstraction, production prep, Stripe, PWA, Capacitor,
  remaining verticals — all later.

## Known Issues

- **RESOLVED (`REPAIRPRO-CONTINUE` #5 session, found and fixed same session
  via the new tenant-isolation test suite):** `invoices.js POST /` didn't
  verify `customer_id`/`work_order_id` against the caller's company before
  use — a real cross-tenant PII leak (missed by the original 2026-08 audit).
  `PATCH /:id/status` and `DELETE /:id` also didn't check `affectedRows`
  (false-positive 200 for a foreign invoice id, no actual leak). Both fixed;
  see "Current Task" and `CLAUDE.md`'s 2026-09 addendum for full detail. All
  18 tests in `backend/tests/tenant-isolation.test.js` pass.
- See "Gaps found" above (items 4–6). None are security bugs — they're missing
  functionality relative to the SaaS vision. Items 1, 2, and 3 (no onboarding
  seeding, global categories/statuses, no vertical-configuration mechanism) are
  now resolved and DB-verified — a real vertical-config registry exists,
  `businessType` drives both terminology and nav module visibility, and this
  is now proven with a real second vertical (Contractor), not just
  appliance_repair + logic simulation (see "Completed Work"). **Live browser
  verification is now done too** (`REPAIRPRO-CONTINUE` #2 session,
  Claude-in-Chrome connected successfully) — nav/h2/buttons/modals/labels and
  the `enabledModules`-gated Appliances/Assets tab all visually confirmed for
  both appliance_repair and a fresh Contractor signup. Both API-level and
  visual proof are now solid.
- **RESOLVED, same session:** the New Work Order/Project creation modal's
  non-gated appliance sub-flow (Category/Brand/Model fields showing for
  Contractor even though `enabledModules` excludes `appliances`) is now fixed
  — see "Completed Work" for the full fix and live verification on both
  verticals. PHASE 5's one concrete item is closed.
- **RESOLVED, same session, user-approved:** `frontend/components/technicians.js`
  had **two** occurrences of `JSON.parse(...specializations...)` (line 22, the
  card render, and line 66, the edit-form pre-fill) — `technicians.specializations`
  is a MySQL `JSON` column, which `mysql2` already auto-parses into a JS
  array/object before the app ever sees it. Calling `JSON.parse()` on an
  already-parsed array coerces it to a string first (e.g.
  `["Refrigerator","Washer"].toString()` → `"Refrigerator,Washer"`, no
  brackets/quotes), which then fails to parse — threw a `SyntaxError` that
  crashed the entire Technicians view (`View load error: Unexpected token
  'R', "Refrigerat"... is not valid JSON`, first seen via
  `read_console_messages` while browser-testing the appliance-gating fix
  above). **Same bug class the 2026-08 tenant-isolation sweep already fixed in
  `middleware/auth.js` and `routes/auth.js`'s `permissions` handling — just a
  different column/file, evidently missed by that sweep.** Fixed both call
  sites (`const specs = t.specializations || [];` and
  `const specs = isEdit ? (tech.specializations || []) : [];`) — removed the
  redundant `JSON.parse()`, kept the same fallback-to-empty-array behavior.
  Checked the write path (`backend/routes/technicians.js` POST/PUT) before
  touching anything: it does `JSON.stringify(specializations || [])` on a
  plain array from `req.body`, and the frontend's save handler
  (`technicians.js:107`) already sends a plain array, not a JSON string — so
  only the two read paths were broken, the write path was always correct.
  Grepped the whole frontend for the same `JSON.parse(` pattern afterward —
  these were the only two occurrences, so this bug class is now fully closed,
  not just patched in one spot. Verified live: `node --check` passed, the
  served `/components/technicians.js` bytes were confirmed to contain the fix
  via `curl`, and a real browser reload of the Technicians page (company 1,
  which has 3 technicians with real `specializations` data — Carlos
  Rivera/James Thompson/Maria Santos) now renders all three cards with their
  specialization badges correctly, with zero console errors (previously this
  page could not load at all).
- **RESOLVED (`REPAIRPRO-CONTINUE` #5 session):** the gap surfaced while
  building the Freelancer vertical (`frontend/components/workorders.js`'s
  Technician dropdown/table column not gated behind
  `enabledModules.includes('technicians')`) is now fixed the same way the
  appliance sub-flow gap was — see "Current Task" for the full fix and live
  verification (temporarily disabling `technicians` on a test vertical,
  confirming the column/field hide with zero console errors, confirming
  zero regression on the real demo company where it stays enabled). Every
  registered vertical still keeps `technicians` enabled, so this fix has no
  effect on current behavior — it only removes the trap for a future
  solo/no-staff vertical.
- **Tooling note for future sessions:** Claude-in-Chrome wasn't connected
  this session (it was in an earlier one, per that session's notes, but
  connection state doesn't persist across sessions). Since PHASE 6 i18n
  needed real browser JS execution to verify (not just API/`node --check`),
  used `puppeteer-core` (installed via `npm install --no-save` into a
  scratch temp directory, never touching this project's `package.json`)
  pointed at the machine's already-installed Chrome
  (`C:\Program Files\Google\Chrome\Application\chrome.exe`) via
  `executablePath`. This is what actually caught the `DOMContentLoaded`
  bug above — a plain `node --check` or API-level test would have missed
  it entirely, since the bug is purely about browser event-timing
  semantics. Worth reaching for this same approach again for any future
  frontend change with actual runtime-behavior risk (not just template
  syntax) when Claude-in-Chrome isn't connected.
- `database/schema.sql` (the DDL backup) is now further out of date than before
  this session — it was already missing `companies.business_type`/`language`,
  and now also doesn't reflect the per-company `appliance_categories`/
  `repair_statuses`/`company_id` columns or the `orderNumber`/`invoiceNumber`
  uniqueness fix. `CLAUDE.md` says not to overwrite it without explicit
  instruction — ask the user before touching it.
- **RESOLVED (Phase 1), same session it was scoped:** stored-XSS surface
  across the vanilla-JS frontend, first flagged (not investigated) while
  scoping suite #10, then scoped in depth, then implemented and
  live-verified all in this same session. Investigation confirmed real and
  pervasive, not theoretical — no `escapeHtml()`/sanitizer existed anywhere
  in the frontend, no backend output sanitization either, and every
  free-text field a user can set via the API was rendered raw across
  `customers.js`, `technicians.js` (including `specializations[]` —
  exploitable via a direct API call even though the UI's checkbox list
  can't normally produce arbitrary values), `inventory.js`, `workorders.js`,
  `invoices.js` (including one attribute-context case,
  `value="${item.description}"`), `payments.js`, and `settings.js`.
  Seeded `repair_statuses`/`appliance_categories` names have no write route
  at all — correctly out of scope, not attacker-reachable. Also noted
  `helmet` is mounted with `contentSecurityPolicy: false`
  (`backend/server.js`), so there's no CSP backstop either.

  **Correction during implementation, not just scoping:** the initial
  scoping pass had called `dashboard.js`/`reports.js` clean based on a
  regex grep for known field-name shapes (`first_name`, `.notes`, etc.).
  Reading both files in full during implementation (not trusting the
  earlier grep) found two real hits the regex missed entirely — `wo.customer`
  in `dashboard.js`'s recent-orders table and `tc.technician` in
  `reports.js`'s technician-performance list — because the backend aliases
  a concatenated name to a generic single-word field that doesn't match a
  `first_name`/`last_name`-shaped pattern. Both fixed. Lesson recorded here
  because it's a real gap in the scoping method, not just this one fix: a
  targeted grep is a fast first pass, not a substitute for reading every
  file before calling a security surface fully mapped.

  **Fix implemented**: one small `escapeHtml()` utility added to
  `frontend/app.js` (escapes `&<>"'`, safe for both text-node and
  double-quoted-attribute contexts), applied at every real interpolation
  site across all 9 `frontend/components/*.js` files (7 originally scoped
  + the 2 found during implementation).

  **Live-verified, not just code-reviewed** (the actual Phase 1 done-bar
  from the scoping decision): signed up a real test company (id 39, "XSS
  Verify Co"), injected `<img onerror>`/`<script>`/attribute-breakout
  payloads via direct API calls into a customer (name + notes), a
  technician (last name + a `specializations[]` array entry — the
  API-only vector the UI can't normally reach), and an inventory item
  (name + SKU with a `<b>` tag), then viewed each through the real UI via
  Claude-in-Chrome. Every payload rendered as literal, inert text; the
  `window` flags each payload tried to set were confirmed never set
  (`undefined`/`null`); zero console errors; the customer Edit-form
  pre-fill round-trip (escaped `data-*` attribute → re-escaped
  `value="..."` attribute) rendered safely with no double-escaping
  artifacts. Re-verified the real demo company (id 1) immediately after —
  customer names render normally, zero double-escaping, zero console
  errors, zero regression. Test company deleted afterward (cascaded
  cleanly via `onDelete: Cascade` on `company_id`), user-confirmed first.
  Full backend suite stayed at 162/162 and `npm run lint` stayed clean
  throughout (regression insurance only — this is a frontend rendering fix
  with no automated test coverage in this project, since suites #1–10 are
  all backend-HTTP-only).

  Documented the fix (and the dashboard/reports correction) in `CLAUDE.md`'s
  "Security rules" section, updating the "scoped 2026-09, not yet fixed"
  note to "scoped and Phase 1 fixed, 2026-09." Explicitly still out of
  scope: enabling CSP (separate audit-sized effort), escaping `err.message`
  (lower risk, worth a Phase 2 pass), and backend-side input sanitization
  (deliberately not the chosen approach — escape on render is the single
  enforcement point).

- **RESOLVED (Phase 2 — `err.message`), separate later session.** User
  picked "Phase 2 XSS hardening" off the open-items list, then was asked
  to choose between the two Phase 2 pieces specifically (they're very
  different sizes) — chose escaping `err.message` over the much bigger CSP
  audit. Found `err.message` interpolated unescaped into `innerHTML` at 13
  sites across `app.js` and 6 component files (`customers.js`,
  `dashboard.js`, `invoices.js` ×3, `reports.js`, `settings.js`,
  `workorders.js` ×4). `app.js`'s view-load-failure alert routes
  `err.message` through `t()`'s `{{message}}` interpolation first —
  confirmed `t()` does a raw `replaceAll` with no escaping of its own, so
  the fix had to escape the value *before* passing it into `t()`'s `vars`,
  not after. Also confirmed the ~11 `toast(err.message, 'error')` calls
  and `app.js`'s login/signup inline error spans were **already safe**
  (both use `.textContent`), so only the 13 direct-interpolation sites
  actually needed fixing — not a blanket find-and-wrap of every
  `err.message` reference.

  **Checked whether this was actually exploitable before fixing, not just
  assumed low-risk**: grepped the backend for any route that echoes raw
  user input back into a thrown error message (`new Error(\`...\`)` with
  interpolation) — found none. Every error string this app produces today
  is either a static app-authored message or a generic MySQL error naming
  a column, never the offending value. So this was confirmed hardening
  against a currently-unreachable path, described that way rather than
  oversold as an active exploit (same honesty standard as suite #16's
  "explicitly lower severity" framing).

  Fixed all 13 sites with the same `escapeHtml()` from Phase 1 (no new
  utility needed). **Live-verified via a realistic exercised path**: in
  the real demo company via Claude-in-Chrome, monkey-patched
  `window.fetch` on the live page to return a crafted
  `{error: "<img src=x onerror=...>\"><svg onload=...>"}` payload for the
  `/api/customers` list endpoint, then triggered a real reload through the
  actual UI (typing in the search box) rather than calling any function
  directly from the console. The payload rendered as literal, inert text
  in the alert; confirmed via the page's own `window` flags that neither
  the `onerror` nor the `onload` handler fired; zero console errors.
  Restored `fetch` and confirmed the customer list and dashboard both
  render normally afterward — zero regression. No test data touched the
  real backend this time (the patched fetch intercepted the call before
  it reached the server), so there was nothing to clean up.

  Full backend suite (197/197) and `npm run lint` stayed clean throughout
  (regression insurance only, same caveat as Phase 1). Updated `CLAUDE.md`'s
  "Security rules" section with a new "Phase 2 (`err.message`) fixed"
  note. **This closes the XSS item down to CSP** — the only piece of the
  original scope still open, and still a materially bigger, separate
  effort if ever picked up.

- **RESOLVED (separate later session, same session it was scoped):** CSP
  enablement (`helmet`'s `contentSecurityPolicy: false` → a real policy),
  the last remaining piece of the XSS work — now fully closed. Investigated the real surface area
  before deciding anything — same method as the Arabic-RTL and XSS
  scoping passes (actual counts, not assumption). Findings: **170 inline
  `style="..."` attributes** across every component + `index.html` — CSP's
  `style-src` can only permit these via `'unsafe-inline'` (nonces/hashes
  don't apply to the `style=` attribute on arbitrary elements, only to
  `<style>`/`<script>` *elements* — a real spec constraint, confirmed
  before relying on it, not assumed); **exactly 1 inline event-handler
  attribute in the whole codebase** (`invoices.js`'s modal-close button's
  `onclick=`) — everything else already uses `.addEventListener`,
  confirmed by grep, so fixing this one spot means `script-src` needs
  neither `'unsafe-inline'` nor a nonce; **no `eval()`/`new Function()`**
  anywhere, so no `'unsafe-eval'` needed; external resources are limited
  to Google Fonts (`fonts.googleapis.com` CSS + `fonts.gstatic.com`
  files) — no external images, no `data:` URIs, no `javascript:` URLs;
  both `<form>` elements have no `action` attribute (JS-handled
  submission), so `form-action` isn't a live concern. Also noted, not
  fixed, a related complication: `app.js`'s `API_BASE` is hardcoded to
  `http://localhost:3001/api` — happens to be same-origin today so
  `connect-src 'self'` works in dev, but this is a pre-existing,
  unrelated fragility, explicitly kept out of scope.

  **Decided policy** (documented in full, including the exact directive
  string, in `CLAUDE.md`'s "Security rules" section): `default-src 'self'`,
  `script-src 'self'`, `style-src 'self' 'unsafe-inline'
  https://fonts.googleapis.com`, `font-src https://fonts.gstatic.com`,
  `img-src 'self' data:`, `connect-src 'self'`, `object-src 'none'`,
  `base-uri 'self'`, `form-action 'self'`. `style-src 'unsafe-inline'` is
  a deliberate, documented trade-off (the only practical option short of
  refactoring all 170 style attributes to CSS classes), not an oversight —
  narrows the residual risk to CSS-only injection (can't execute JS
  directly in modern browsers) rather than eliminating it entirely.

  **Implemented, same turn the user said "implement it"**: converted the
  one inline `onclick` in `invoices.js`'s modal-close button to
  `addEventListener('click', closeModal)` (matching every other Cancel/
  Close button's existing pattern); enabled the policy above in
  `backend/server.js` with `useDefaults: false` so the deployed policy is
  exactly what was documented, not helmet's defaults merged with it.
  `npm run lint` and the full backend suite (197/197) stayed clean
  (regression insurance only, not direct coverage — CSP is a
  browser-enforced header, not something backend HTTP tests exercise).

  **Live-verified thoroughly, not just enabled and assumed correct**:
  confirmed via `curl -I` that the response header matches the documented
  policy string exactly, then loaded every view (dashboard, customers,
  work orders, technicians, inventory, invoices, payments, reports,
  settings) through Claude-in-Chrome against the real demo company,
  opening a modal on each of the three heaviest inline-style users
  (customers' New Customer form, work orders' detail modal, invoices'
  detail modal) and clicking the just-fixed Close button on the invoices
  modal to confirm the `addEventListener` rewiring actually works, not
  just that nothing crashed. Also checked the pre-auth login and signup
  screens. Zero CSP-violation console messages anywhere, on any page.

  **Found a real, separate, pre-existing bug while verifying, not fixed
  (correctly out of scope)**: clicking an invoice's PDF link 401'd with
  `{"error":"No token provided."}`. Confirmed this is unrelated to CSP —
  the link has always been a plain `<a href target="_blank">` navigation,
  which never carried the app's Bearer token (only `fetch()` calls via
  `api()` do), so this would 401 on any CSP setting, past or present. No
  CSP violation was reported for it — the request was made and reached
  the server, it just failed auth as it always would have. Flagged, not
  fixed, since it's a distinct issue from what this turn was scoped to do.

  **Explicitly out of scope**: the 170-instance inline-style refactor
  (separate, large effort, would allow dropping `style-src
  'unsafe-inline'`); fixing the hardcoded `API_BASE`; CSP
  violation-reporting infrastructure (no error-tracking service exists in
  this project to receive reports). **This closes the entire XSS/CSP item
  completely.**

- **RESOLVED (separate follow-up turn):** the invoice-PDF-link auth bug
  found while live-verifying CSP (above). Both PDF entry points
  (`invoices.js`'s list-row button and the detail modal's "Download PDF"
  button) were plain `<a href target="_blank">` navigations, which never
  carry the app's Bearer token — always 401'd, on any CSP setting, since
  day one. Deliberately did **not** fix this by putting the token in a
  query string (a known anti-pattern — leaks via browser history/Referer/
  server logs). Instead factored `app.js`'s `api()` into a shared
  `authedFetch()` helper plus a new sibling `apiBlob()` (same auth/
  token-refresh logic, returns `res.blob()` instead of parsing JSON), and
  replaced both anchors in `invoices.js` with buttons wired to a new
  `openInvoicePdf(invId)` helper: fetches the PDF as an authenticated
  blob, opens it via `URL.createObjectURL()` + `window.open()`, revokes
  the object URL after 60s. Live-verified both call sites via
  Claude-in-Chrome against the real demo company — each click opened a
  `blob:` URL that Chrome's native PDF viewer actually rendered (proof
  the authenticated fetch succeeded, since Chrome only does this for
  genuine `application/pdf` content), zero console errors. 197/197
  backend tests and `npm run lint` stayed clean (regression insurance
  only — frontend-only fix). Documented in `CLAUDE.md`'s "Security rules"
  section, right after the CSP note it was found alongside.

- **RESOLVED (separate follow-up turn):** the hardcoded `API_BASE` in
  `frontend/app.js` — `'http://localhost:3001/api'`, a literal host:port
  that would break in any deployment other than local dev on that exact
  port. Fixed to a same-origin relative path, `'/api'`. This is correct
  in every environment, not just a workaround: `server.js` always serves
  the frontend and the API from the same Express app/origin (no separate
  frontend dev server exists in this no-build-step app), so a relative
  path resolves correctly against whatever host/port/protocol the app
  actually runs on with zero environment-specific configuration needed.
  Grepped the rest of the frontend first and confirmed this was the only
  remaining hardcoded `localhost:3001` reference (the two in
  `invoices.js`'s PDF links were already eliminated by the PDF-link-auth
  fix above). Live-verified via Claude-in-Chrome: loaded the dashboard
  and customers list on a fresh page load, confirmed via
  `read_network_requests` that every API call resolved to
  `http://localhost:3001/api/...` and returned real `200`s (the browser
  correctly resolving the relative path against the page's own origin),
  zero console errors. 197/197 backend tests and `npm run lint` stayed
  clean (regression insurance only — frontend-only change). Documented in
  `CLAUDE.md`'s "Security rules" section, right after the PDF-link fix.
  **No known bugs or flagged issues remain anywhere in this backlog.**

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
- `backend/config/verticals/contractor.js` (new — second vertical)
- `backend/config/verticals/index.js` (registered `contractor` in `VERTICALS`)
- `frontend/app.js` (added `inventoryItem` default, exported `enabledModules`
  as a live binding)
- `frontend/components/inventory.js` (newly imports `terms`/`pluralTerm`; h2,
  add/edit button, modal title, and "Part Name" label wired to `inventoryItem`)
- `frontend/components/customers.js` (history modal's "Appliances" tab now
  gated on `enabledModules`)
- `backend/prisma/seed.js` (fixed the demo admin's bcrypt hash — it never
  actually matched `Admin123!`)
- `frontend/components/workorders.js` (`REPAIRPRO-CONTINUE` #2, same session
  as the visual check: imported `enabledModules`; gated the New Work
  Order/Project modal's Category/Brand/Model fields behind
  `enabledModules.includes('appliances')`; guarded the save handler's reads of
  those now-conditional fields with `?.`)
- `frontend/components/technicians.js` (same session: removed two redundant
  `JSON.parse()` calls on the already-parsed `specializations` JSON column —
  lines 22 and 66)
- GitHub remote setup involved no file edits (repo/GitHub config only).
- `backend/config/verticals/lawFirm.js` (new — third vertical, `REPAIRPRO-CONTINUE` #3)
- `backend/config/verticals/index.js` (registered `law_firm` in `VERTICALS`)
- `backend/config/verticals/gym.js` (new — fourth vertical, `REPAIRPRO-CONTINUE` #3)
- `backend/config/verticals/index.js` (registered `gym` in `VERTICALS`)
- `backend/config/verticals/restaurant.js` (new — fifth vertical, `REPAIRPRO-CONTINUE` #3)
- `backend/config/verticals/index.js` (registered `restaurant` in `VERTICALS`)
- `backend/config/verticals/medical.js` (new — sixth vertical, `REPAIRPRO-CONTINUE` #3)
- `backend/config/verticals/index.js` (registered `medical` in `VERTICALS`)
- `backend/config/verticals/freelancer.js` (new — seventh/last vertical, `REPAIRPRO-CONTINUE` #3)
- `backend/config/verticals/index.js` (registered `freelancer` in `VERTICALS`; updated the fallback comment now that all 7 are real)
- `frontend/i18n/en.json`, `frontend/i18n/es.json` (new — PHASE 6 i18n dictionaries)
- `frontend/app.js` (i18n runtime: `t()`, `loadLocale()`, `applyStaticI18n()`,
  `detectPreAuthLocale()`, `onDomReady()`; exported `t`/`locale`/
  `loadVerticalConfig`; fixed the `DOMContentLoaded`-timing bug)
- `frontend/index.html` (`data-i18n` attributes on all static pre-auth and
  non-terminology sidebar strings)
- `frontend/components/dashboard.js`, `customers.js`, `workorders.js`,
  `technicians.js`, `inventory.js`, `invoices.js`, `payments.js`,
  `reports.js`, `settings.js` (every literal UI string routed through
  `t()`; `settings.js` also gained the Display Language dropdown)
- `backend/routes/verticals.js` (`GET /api/verticals/config` now also
  returns `language`)
- `backend/routes/settings.js` (`PUT /settings/company` now optionally
  accepts and persists `language`)
- `CLAUDE.md` (rewrote the "Localization rules" section to reflect the now-
  implemented i18n system, including the `DOMContentLoaded` gotcha)
- `frontend/i18n/pt.json` (new — eighth language, `REPAIRPRO-CONTINUE` #3)
- `frontend/i18n/en.json`, `es.json` (added `pt` to `auth.languages`)
- `frontend/app.js` (`detectPreAuthLocale` generalized to a `SUPPORTED_LOCALES` array)
- `frontend/index.html`, `frontend/components/settings.js` (added Portuguese `<option>`)
- `backend/routes/auth.js`, `backend/routes/settings.js` (added `'pt'` to `ALLOWED_LANGUAGES`)
- `frontend/i18n/fr.json` (new — ninth language, `REPAIRPRO-CONTINUE` #3)
- `frontend/i18n/en.json`, `es.json`, `pt.json` (added `fr` to `auth.languages`)
- `frontend/app.js` (`SUPPORTED_LOCALES` extended with `'fr'`)
- `frontend/index.html`, `frontend/components/settings.js` (added French `<option>`)
- `backend/routes/auth.js`, `backend/routes/settings.js` (added `'fr'` to `ALLOWED_LANGUAGES`)
- `frontend/i18n/zh.json` (new — tenth language, `REPAIRPRO-CONTINUE` #3)
- `frontend/i18n/en.json`, `es.json`, `pt.json`, `fr.json` (added `zh` to `auth.languages`)
- `frontend/app.js` (`SUPPORTED_LOCALES` extended with `'zh'`)
- `frontend/index.html`, `frontend/components/settings.js` (added Chinese `<option>`)
- `backend/routes/auth.js`, `backend/routes/settings.js` (added `'zh'` to `ALLOWED_LANGUAGES`)
- `frontend/i18n/de.json` (new — eleventh language, `REPAIRPRO-CONTINUE` #3)
- `frontend/i18n/en.json`, `es.json`, `pt.json`, `fr.json`, `zh.json` (added `de` to `auth.languages`)
- `frontend/app.js` (`SUPPORTED_LOCALES` extended with `'de'`)
- `frontend/index.html`, `frontend/components/settings.js` (added German `<option>`)
- `backend/routes/auth.js`, `backend/routes/settings.js` (added `'de'` to `ALLOWED_LANGUAGES`)
- `frontend/i18n/it.json` (new — twelfth language, `REPAIRPRO-CONTINUE` #3)
- `frontend/i18n/en.json`, `es.json`, `pt.json`, `fr.json`, `zh.json`, `de.json` (added `it` to `auth.languages`)
- `frontend/app.js` (`SUPPORTED_LOCALES` extended with `'it'`)
- `frontend/index.html`, `frontend/components/settings.js` (added Italian `<option>`)
- `backend/routes/auth.js`, `backend/routes/settings.js` (added `'it'` to `ALLOWED_LANGUAGES`)
- `frontend/i18n/ja.json` (new — thirteenth language, `REPAIRPRO-CONTINUE` #3)
- `frontend/i18n/en.json`, `es.json`, `pt.json`, `fr.json`, `zh.json`, `de.json`, `it.json` (added `ja` to `auth.languages`)
- `frontend/app.js` (`SUPPORTED_LOCALES` extended with `'ja'`)
- `frontend/index.html`, `frontend/components/settings.js` (added Japanese `<option>`)
- `backend/routes/auth.js`, `backend/routes/settings.js` (added `'ja'` to `ALLOWED_LANGUAGES`)
- `frontend/i18n/ko.json` (new — fourteenth language, `REPAIRPRO-CONTINUE` #3)
- `frontend/i18n/en.json`, `es.json`, `pt.json`, `fr.json`, `zh.json`, `de.json`, `it.json`, `ja.json` (added `ko` to `auth.languages`)
- `frontend/app.js` (`SUPPORTED_LOCALES` extended with `'ko'`)
- `frontend/index.html`, `frontend/components/settings.js` (added Korean `<option>`)
- `backend/routes/auth.js`, `backend/routes/settings.js` (added `'ko'` to `ALLOWED_LANGUAGES`)
- `frontend/i18n/ru.json` (new — fifteenth language, `REPAIRPRO-CONTINUE` #3)
- `frontend/i18n/en.json`, `es.json`, `pt.json`, `fr.json`, `zh.json`, `de.json`, `it.json`, `ja.json`, `ko.json` (added `ru` to `auth.languages`)
- `frontend/app.js` (`SUPPORTED_LOCALES` extended with `'ru'`)
- `frontend/index.html`, `frontend/components/settings.js` (added Russian `<option>`)
- `backend/routes/auth.js`, `backend/routes/settings.js` (added `'ru'` to `ALLOWED_LANGUAGES`)
- `frontend/i18n/pl.json` (new — sixteenth language, `REPAIRPRO-CONTINUE` #3)
- `frontend/i18n/en.json`, `es.json`, `pt.json`, `fr.json`, `zh.json`, `de.json`, `it.json`, `ja.json`, `ko.json`, `ru.json` (added `pl` to `auth.languages`)
- `frontend/app.js` (`SUPPORTED_LOCALES` extended with `'pl'`)
- `frontend/index.html`, `frontend/components/settings.js` (added Polish `<option>`)
- `backend/routes/auth.js`, `backend/routes/settings.js` (added `'pl'` to `ALLOWED_LANGUAGES`)
- `frontend/i18n/nl.json` (new — seventeenth language, `REPAIRPRO-CONTINUE` #3)
- `frontend/i18n/en.json`, `es.json`, `pt.json`, `fr.json`, `zh.json`, `de.json`, `it.json`, `ja.json`, `ko.json`, `ru.json`, `pl.json` (added `nl` to `auth.languages`)
- `frontend/app.js` (`SUPPORTED_LOCALES` extended with `'nl'`)
- `frontend/index.html`, `frontend/components/settings.js` (added Dutch `<option>`)
- `backend/routes/auth.js`, `backend/routes/settings.js` (added `'nl'` to `ALLOWED_LANGUAGES`)
- `frontend/i18n/vi.json` (new — eighteenth language, `REPAIRPRO-CONTINUE` #3)
- `frontend/i18n/en.json`, `es.json`, `pt.json`, `fr.json`, `zh.json`, `de.json`, `it.json`, `ja.json`, `ko.json`, `ru.json`, `pl.json`, `nl.json` (added `vi` to `auth.languages`)
- `frontend/app.js` (`SUPPORTED_LOCALES` extended with `'vi'`)
- `frontend/index.html`, `frontend/components/settings.js` (added Vietnamese `<option>`)
- `backend/routes/auth.js`, `backend/routes/settings.js` (added `'vi'` to `ALLOWED_LANGUAGES`)
- `frontend/i18n/tr.json` (new — nineteenth language, `REPAIRPRO-CONTINUE` #3)
- `frontend/i18n/en.json`, `es.json`, `pt.json`, `fr.json`, `zh.json`, `de.json`, `it.json`, `ja.json`, `ko.json`, `ru.json`, `pl.json`, `nl.json`, `vi.json` (added `tr` to `auth.languages`)
- `frontend/app.js` (`SUPPORTED_LOCALES` extended with `'tr'`)
- `frontend/index.html`, `frontend/components/settings.js` (added Turkish `<option>`)
- `backend/routes/auth.js`, `backend/routes/settings.js` (added `'tr'` to `ALLOWED_LANGUAGES`)
- `frontend/i18n/th.json` (new — twentieth language addition / 15th distinct language, `REPAIRPRO-CONTINUE` #3)
- `frontend/i18n/en.json`, `es.json`, `pt.json`, `fr.json`, `zh.json`, `de.json`, `it.json`, `ja.json`, `ko.json`, `ru.json`, `pl.json`, `nl.json`, `vi.json`, `tr.json` (added `th` to `auth.languages`)
- `frontend/app.js` (`SUPPORTED_LOCALES` extended with `'th'`)
- `frontend/index.html`, `frontend/components/settings.js` (added Thai `<option>`)
- `backend/routes/auth.js`, `backend/routes/settings.js` (added `'th'` to `ALLOWED_LANGUAGES`)
- `frontend/i18n/hi.json` (new — twenty-first language addition / 16th distinct language, `REPAIRPRO-CONTINUE` #4)
- `frontend/i18n/en.json`, `es.json`, `pt.json`, `fr.json`, `zh.json`, `de.json`, `it.json`, `ja.json`, `ko.json`, `ru.json`, `pl.json`, `nl.json`, `vi.json`, `tr.json`, `th.json` (added `hi` to `auth.languages`)
- `frontend/app.js` (`SUPPORTED_LOCALES` extended with `'hi'`)
- `frontend/index.html`, `frontend/components/settings.js` (added Hindi `<option>`)
- `backend/routes/auth.js`, `backend/routes/settings.js` (added `'hi'` to `ALLOWED_LANGUAGES`)
- `frontend/i18n/id.json` (new — twenty-second language addition / 17th distinct language, `REPAIRPRO-CONTINUE` #4)
- `frontend/i18n/en.json`, `es.json`, `pt.json`, `fr.json`, `zh.json`, `de.json`, `it.json`, `ja.json`, `ko.json`, `ru.json`, `pl.json`, `nl.json`, `vi.json`, `tr.json`, `th.json`, `hi.json` (added `id` to `auth.languages`)
- `frontend/app.js` (`SUPPORTED_LOCALES` extended with `'id'`)
- `frontend/index.html`, `frontend/components/settings.js` (added Indonesian `<option>`)
- `backend/routes/auth.js`, `backend/routes/settings.js` (added `'id'` to `ALLOWED_LANGUAGES`)
- `frontend/i18n/uk.json` (new — twenty-third language addition / 18th distinct language, `REPAIRPRO-CONTINUE` #4)
- `frontend/i18n/en.json`, `es.json`, `pt.json`, `fr.json`, `zh.json`, `de.json`, `it.json`, `ja.json`, `ko.json`, `ru.json`, `pl.json`, `nl.json`, `vi.json`, `tr.json`, `th.json`, `hi.json`, `id.json` (added `uk` to `auth.languages`)
- `frontend/app.js` (`SUPPORTED_LOCALES` extended with `'uk'`)
- `frontend/index.html`, `frontend/components/settings.js` (added Ukrainian `<option>`)
- `backend/routes/auth.js`, `backend/routes/settings.js` (added `'uk'` to `ALLOWED_LANGUAGES`)
- `frontend/i18n/sv.json` (new — twenty-fourth language addition / 19th distinct language, `REPAIRPRO-CONTINUE` #4)
- `frontend/i18n/en.json`, `es.json`, `pt.json`, `fr.json`, `zh.json`, `de.json`, `it.json`, `ja.json`, `ko.json`, `ru.json`, `pl.json`, `nl.json`, `vi.json`, `tr.json`, `th.json`, `hi.json`, `id.json`, `uk.json` (added `sv` to `auth.languages`)
- `frontend/app.js` (`SUPPORTED_LOCALES` extended with `'sv'`)
- `frontend/index.html`, `frontend/components/settings.js` (added Swedish `<option>`)
- `backend/routes/auth.js`, `backend/routes/settings.js` (added `'sv'` to `ALLOWED_LANGUAGES`)
- `frontend/i18n/ro.json` (new — twenty-fifth language addition / 20th distinct language, `REPAIRPRO-CONTINUE` #4)
- `frontend/i18n/en.json`, `es.json`, `pt.json`, `fr.json`, `zh.json`, `de.json`, `it.json`, `ja.json`, `ko.json`, `ru.json`, `pl.json`, `nl.json`, `vi.json`, `tr.json`, `th.json`, `hi.json`, `id.json`, `uk.json`, `sv.json` (added `ro` to `auth.languages`)
- `frontend/app.js` (`SUPPORTED_LOCALES` extended with `'ro'`)
- `frontend/index.html`, `frontend/components/settings.js` (added Romanian `<option>`)
- `backend/routes/auth.js`, `backend/routes/settings.js` (added `'ro'` to `ALLOWED_LANGUAGES`)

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
  were all deleted afterward (last one, id 8, via clean cascade delete; ids
  2–7 and later ids 9–10 (the Contractor test) via explicit dependency-order
  deletes — see "Completed Work"). As of now, `companies` contains only id 1
  (the original seeded demo company), verified with exact seed-matching row
  counts after every cleanup.
- Fixed the live `users` row for `admin@repairpro.com`: its `password_hash`
  never matched the documented demo password `Admin123!`. Directly `UPDATE`d
  it (not just `seed.js`, which wouldn't re-touch an existing row) — verified
  via a real login returning 200 with a valid token.
- **`REPAIRPRO-CONTINUE` #2 session:** created company id 11 ("BuildRight
  Contractors", business_type=contractor) via the real signup form for the
  visual browser check, plus one client ("Jane Doe") under it to test the
  history modal. Both deleted afterward via a one-off script (explicit
  dependency-order deletes, FK checks left on — same pattern as prior
  sessions). Verified via a direct query that `companies` contains only id 1
  again after cleanup.
- **Same session, continued (appliance-field-gating fix verification):**
  created company id 12 ("Vertical Fix Check", business_type=contractor, via
  direct `POST /api/auth/signup` call rather than the UI form) plus one client
  ("Sam Builder") and one real Project (`WO-2026-0001`) created through the
  now-gated New Project modal, to prove the fix doesn't break submission.
  Both deleted afterward via the same explicit dependency-order pattern.
  Verified `companies` contains only id 1 again.
- **`REPAIRPRO-CONTINUE` #3 session:** created company id 13 ("Test Law Firm
  QA", business_type=law_firm) via direct `POST /api/auth/signup`, plus one
  client ("Jane Doe") and one real case (`WO-2026-0001`) to verify the new
  vertical end-to-end. Deleted afterward via the explicit dependency-order
  pattern (fixed an `inventory_movements` query bug in the disposable cleanup
  script along the way — see "Completed Work"). Verified `companies` contains
  only id 1 again.
- **Same `REPAIRPRO-CONTINUE` #3 session, continued:** created company id 14
  ("Test Gym QA", business_type=gym), plus one member ("Mia Strong") and one
  real session (`WO-2026-0001`) to verify the Gym vertical end-to-end.
  Deleted afterward via the explicit dependency-order pattern. Verified
  `companies` contains only id 1 again.
- **`REPAIRPRO-CONTINUE` #3 session, final leg (PHASE 6 i18n):** created
  company id 18 ("Test i18n QA", business_type=appliance_repair,
  language=es) to verify the language system end-to-end via Puppeteer
  (dashboard/settings/nav rendering in Spanish, terminology staying
  English, the Settings language-switch round trip). No customers/work
  orders/etc. were created under it (verification was UI-rendering-focused,
  not data-flow-focused, since that was already proven for every vertical
  in earlier sessions). Deleted afterward via the same explicit
  dependency-order pattern. Verified `companies` contains only id 1 again.
- **`REPAIRPRO-CONTINUE` #3 session, continued after PHASE 6 (eighth
  language, Portuguese):** created company id 19 ("Test PT QA",
  business_type=appliance_repair, language=pt) via direct API signup to
  verify Portuguese end-to-end via Puppeteer (same UI-rendering-focused
  scope as the Spanish check above). Deleted afterward via the same
  explicit dependency-order pattern. Verified `companies` contains only
  id 1 again.
- **`REPAIRPRO-CONTINUE` #3 session, continued after Portuguese (ninth
  language, French):** created company id 20 ("Test FR QA",
  business_type=appliance_repair, language=fr) via direct API signup to
  verify French end-to-end via Puppeteer. Deleted afterward via the same
  explicit dependency-order pattern. Verified `companies` contains only
  id 1 again.
- **`REPAIRPRO-CONTINUE` #3 session, continued after French (tenth
  language, Chinese):** created company id 21 ("Test ZH QA",
  business_type=appliance_repair, language=zh) via direct API signup to
  verify Chinese end-to-end via Puppeteer. Deleted afterward via the same
  explicit dependency-order pattern. Verified `companies` contains only
  id 1 again.
- **`REPAIRPRO-CONTINUE` #3 session, continued after Chinese (eleventh
  language, German):** created company id 22 ("Test DE QA",
  business_type=appliance_repair, language=de) via direct API signup to
  verify German end-to-end via Puppeteer. Deleted afterward via the same
  explicit dependency-order pattern. Verified `companies` contains only
  id 1 again.
- **`REPAIRPRO-CONTINUE` #3 session, continued after German (twelfth
  language, Italian):** created company id 23 ("Test IT QA",
  business_type=appliance_repair, language=it) via direct API signup to
  verify Italian end-to-end via Puppeteer. Deleted afterward via the same
  explicit dependency-order pattern. Verified `companies` contains only
  id 1 again.
- **`REPAIRPRO-CONTINUE` #3 session, continued after Italian (thirteenth
  language, Japanese):** created company id 24 ("Test JA QA",
  business_type=appliance_repair, language=ja) via direct API signup to
  verify Japanese end-to-end via Puppeteer. Deleted afterward via the same
  explicit dependency-order pattern. Verified `companies` contains only
  id 1 again.
- **`REPAIRPRO-CONTINUE` #3 session, continued after Japanese (fourteenth
  language, Korean):** created company id 25 ("Test KO QA",
  business_type=appliance_repair, language=ko) via direct API signup to
  verify Korean end-to-end via Puppeteer. Deleted afterward via the same
  explicit dependency-order pattern. Verified `companies` contains only
  id 1 again.
- **`REPAIRPRO-CONTINUE` #3 session, continued after Korean (fifteenth
  language, Russian):** created company id 26 ("Test RU QA",
  business_type=appliance_repair, language=ru) via direct API signup to
  verify Russian end-to-end via Puppeteer. Deleted afterward via the same
  explicit dependency-order pattern. Verified `companies` contains only
  id 1 again.
- **`REPAIRPRO-CONTINUE` #3 session, continued after Russian (sixteenth
  language, Polish):** created company id 27 ("Test PL QA",
  business_type=appliance_repair, language=pl) via direct API signup to
  verify Polish end-to-end via Puppeteer. Deleted afterward via the same
  explicit dependency-order pattern. Verified `companies` contains only
  id 1 again.
- **`REPAIRPRO-CONTINUE` #3 session, continued after Polish (seventeenth
  language, Dutch):** created company id 28 ("Test NL QA",
  business_type=appliance_repair, language=nl) via direct API signup to
  verify Dutch end-to-end via Puppeteer. Deleted afterward via the same
  explicit dependency-order pattern. Verified `companies` contains only
  id 1 again.
- **`REPAIRPRO-CONTINUE` #3 session, continued after Dutch (eighteenth
  language, Vietnamese):** created company id 29 ("Test VI QA",
  business_type=appliance_repair, language=vi) via direct API signup to
  verify Vietnamese end-to-end via Puppeteer. Deleted afterward via the
  same explicit dependency-order pattern. Verified `companies` contains
  only id 1 again.
- **`REPAIRPRO-CONTINUE` #3 session, continued after Vietnamese
  (nineteenth language, Turkish):** created company id 30 ("Test TR QA",
  business_type=appliance_repair, language=tr) via direct API signup to
  verify Turkish end-to-end via Puppeteer. Deleted afterward via the same
  explicit dependency-order pattern. Verified `companies` contains only
  id 1 again.
- **`REPAIRPRO-CONTINUE` #3 session, continued after Turkish (twentieth
  language, Thai):** created company id 31 ("Test TH QA",
  business_type=appliance_repair, language=th) via direct API signup to
  verify Thai end-to-end via Puppeteer. Deleted afterward via the same
  explicit dependency-order pattern. Verified `companies` contains only
  id 1 again.
- **Same `REPAIRPRO-CONTINUE` #3 session, continued further:** created
  company id 15 ("Test Restaurant QA", business_type=restaurant), plus one
  guest ("Gordon Diner") and one real order (`WO-2026-0001`) to verify the
  Restaurant vertical end-to-end. Deleted afterward via the explicit
  dependency-order pattern. Verified `companies` contains only id 1 again.
- **Same `REPAIRPRO-CONTINUE` #3 session, continued yet again:** created
  company id 16 ("Test Medical QA", business_type=medical), plus one patient
  ("Izzie Stevens") and one real visit (`WO-2026-0001`) to verify the Medical
  vertical end-to-end. Deleted afterward via the explicit dependency-order
  pattern. Verified `companies` contains only id 1 again.
- **Same `REPAIRPRO-CONTINUE` #3 session, final leg:** created company id 17
  ("Test Freelancer QA", business_type=freelancer), plus one client ("Priya
  Client") and one real project (`WO-2026-0001`) to verify the Freelancer
  vertical end-to-end. Deleted afterward via the explicit dependency-order
  pattern. Verified `companies` contains only id 1 again.
- **`REPAIRPRO-CONTINUE` #4 session (twenty-first language, Hindi):**
  started `npm run dev` fresh (server wasn't running at session start),
  created company id 32 ("Test HI QA", business_type=appliance_repair,
  language=hi) via direct API signup to verify Hindi end-to-end via
  Claude-in-Chrome (no Puppeteer package present in the repo — see
  "Completed Work" for the tooling note). Deleted afterward via a direct
  `DELETE FROM companies WHERE id = 32` relying on `ON DELETE CASCADE`
  (user-confirmed before running, per the destructive-action rule).
  Verified `companies` contains only id 1 again. Dev server stopped
  afterward (it wasn't running before this session started it).
- **Same `REPAIRPRO-CONTINUE` #4 session, continued (twenty-second
  language, Indonesian):** started `npm run dev` fresh again (stopped
  after the Hindi verification), created company id 33 ("Test ID QA",
  business_type=appliance_repair, language=id) via direct API signup to
  verify Indonesian end-to-end via Claude-in-Chrome. Deleted afterward
  via a direct `DELETE FROM companies WHERE id = 33` relying on `ON
  DELETE CASCADE` (user-confirmed before running). Verified `companies`
  contains only id 1 again. Dev server stopped afterward.
- **Same `REPAIRPRO-CONTINUE` #4 session, continued a third time
  (twenty-third language, Ukrainian):** started `npm run dev` fresh again
  (stopped after the Indonesian verification), created company id 34
  ("Test UK QA", business_type=appliance_repair, language=uk) via direct
  API signup to verify Ukrainian end-to-end via Claude-in-Chrome. Deleted
  afterward via a direct `DELETE FROM companies WHERE id = 34` relying on
  `ON DELETE CASCADE` (user-confirmed before running). Verified
  `companies` contains only id 1 again. Dev server stopped afterward.
- **Same `REPAIRPRO-CONTINUE` #4 session, continued a fourth time
  (twenty-fourth language, Swedish):** started `npm run dev` fresh again
  (stopped after the Ukrainian verification), created company id 35
  ("Test SV QA", business_type=appliance_repair, language=sv) via direct
  API signup to verify Swedish end-to-end via Claude-in-Chrome. Deleted
  afterward via a direct `DELETE FROM companies WHERE id = 35` relying on
  `ON DELETE CASCADE` (user-confirmed before running). Verified
  `companies` contains only id 1 again. Dev server stopped afterward.
- **Same `REPAIRPRO-CONTINUE` #4 session, continued a fifth time
  (twenty-fifth language, Romanian):** started `npm run dev` fresh again
  (stopped after the Swedish verification), created company id 36
  ("Test RO QA", business_type=appliance_repair, language=ro) via direct
  API signup to verify Romanian end-to-end via Claude-in-Chrome. Deleted
  afterward via a direct `DELETE FROM companies WHERE id = 36` relying on
  `ON DELETE CASCADE` (user-confirmed before running). Verified
  `companies` contains only id 1 again. Dev server stopped afterward.
- **`REPAIRPRO-CONTINUE` #5 session (twenty-sixth language, Arabic — 21st
  distinct language, and the first with RTL layout):** dev server was
  already running (not started/stopped by this step). Created company id
  38 ("Test AR QA", business_type=appliance_repair, language=ar) via
  direct API signup to verify Arabic + RTL mirroring end-to-end via
  Claude-in-Chrome (see "Current Task" for the full verification list).
  Deleted afterward via the explicit dependency-order script
  (`repair_notes` → `work_orders` → `customers` → `companies`, same
  pattern used since the `work_orders.customer_id` `ON DELETE RESTRICT`
  discovery) — user-confirmed before running. Verified `companies`
  contains only id 1 again.

## Tests Run

No automated test framework (per `CLAUDE.md`). Verification this session was:
`node --check` (syntax only) on all touched files, **plus live end-to-end HTTP
testing against the running server and real database** — see the detailed list
under "Completed Work" → "Tests Run" above (signup seeding, cross-company
isolation, IDOR checks, order-number collision fix, demo-data-unchanged check,
and — from the `REPAIRPRO-CONTINUE` session — a full Contractor-vertical
signup proving terminology/seeding/enabledModules work for a real second
vertical, not just appliance_repair).

## Last Successful Build

`npm run dev` in `backend/` — started cleanly, listened on `:3001`, served real
traffic for all the tests above. Confirmed working this session. Note: this
environment has repeatedly shown `nodemon`/background-task state that doesn't
match reality (processes reported "killed" that are still running, or restarts
that get stuck serving stale code) — always verify with a real request against
the port, not the task status or log banner alone.

## Next Recommended Action

1. ~~Decide whether to fix the newly-found `technicians.js:22` JSON.parse
   bug~~ **Done this session** — both occurrences fixed, verified live
   (Technicians page renders correctly with real specialization data, zero
   console errors). See "Completed Work"/"Known Issues".
2. ~~Decide what to do about the New Work Order/Project modal's
   non-vertical-gated appliance-creation sub-flow~~ **Done this session** —
   fixed and verified live for both verticals. See "Completed Work".
3. Decide whether/when to update `database/schema.sql` to match current reality
   — it's now meaningfully stale (see "Known Issues"). Ask before touching it
   per `CLAUDE.md`.
4. ~~A visual browser check...~~ **Done** (`REPAIRPRO-CONTINUE` #2) —
   Claude-in-Chrome connected successfully and a full walkthrough (demo admin
   + fresh Contractor signup) confirmed everything renders correctly. See
   "Completed Work" for the detailed list. No further visual check is
   outstanding unless new terminology-wiring work gets added later.
5. Remaining hardcoded English with no terminology-concept mapping (generic
   field labels, empty-state/hint copy) is genuinely out of scope for the
   terminology system itself — not something to "finish," just a boundary.
6. ~~Otherwise, pick up wherever the user directs next — e.g. a third
   vertical...~~ **Done, and then some** (`REPAIRPRO-CONTINUE` #3): all 7
   roadmap verticals (contractor, law_firm, gym, restaurant, medical,
   freelancer, plus the original appliance_repair) are now real and
   live-verified — PHASE 16 is complete. See "Completed Work" for each.
7. Newly surfaced this session, not yet fixed: `workorders.js`'s Technician
   field/column isn't `enabledModules`-gated (see "Known Issues") — only
   matters if a future vertical wants a genuinely solo/no-staff mode.
8. ~~With all 7 verticals real, natural next directions: PHASE 6 i18n...~~
   **Done this session** — full English + Spanish i18n system built and
   live-verified across every frontend file; also found and fixed a real
   `DOMContentLoaded`-timing bug along the way (see "Completed Work"). Not
   yet committed — ask before committing/pushing.
9. Remaining directions: the `database/schema.sql` staleness decision (item
   3 above), generalizing the technician-field gate (item 7), adding more
   languages beyond en/es (the dictionary structure supports it — one new
   JSON file + a `businessTypes`/`languages` option in `index.html`'s
   signup form + `ALLOWED_LANGUAGES` in `backend/routes/auth.js`/`settings.js`),
   or PHASE 8/9 security hardening + tests. Otherwise, pick up wherever the
   user directs next.
10. `REPAIRPRO-CONTINUE` #4: 20 distinct languages now supported (Hindi,
    Indonesian, Ukrainian, and Swedish committed/pushed; Romanian added
    this same session, not yet committed — ask before
    committing/pushing). Remaining open items are unchanged from #9:
    `schema.sql` staleness, the technician-field module gate, Arabic
    (flagged four times now as a materially bigger RTL-layout task rather
    than a same-shape translation addition — worth deciding explicitly
    rather than deferring again if another language session comes up),
    Greek/Filipino (presented but not picked this round), or
    security/tests hardening.
11. ~~Generalize the technician-field module gate (item 7)~~ **Done this
    session** (`REPAIRPRO-CONTINUE` #5) — `workorders.js`'s Technician
    column/field now gated behind `enabledModules.includes('technicians')`,
    live-verified with zero regression. Committed (`046b110`) and pushed.
    See "Current Task"/"Known Issues"/"Version Control". Remaining open
    items: `schema.sql` staleness, Arabic-RTL (flagged four times now),
    Greek/Filipino/other languages, or security/tests hardening.
12. ~~Start PHASE 8/9 security/test hardening~~ **Started this session**
    (`REPAIRPRO-CONTINUE` #5, same continuation): built the first automated
    test suite this project has ever had (`node:test`, dedicated
    `repairpro_test` DB) — cross-tenant isolation (suite #1), 18/18 passing.
    Found and fixed a real cross-tenant PII leak in `invoices.js` along the
    way (see "Known Issues"). Committed (`214b190`) and pushed. Scoped-but-
    not-built: auth/permissions tests, work-order
    lifecycle tests, per-vertical signup-seeding tests, i18n key-parity
    check (see `CLAUDE.md`'s "Testing" section for the full scope). Other
    remaining open items unchanged: `schema.sql` staleness, Arabic-RTL,
    Greek/Filipino/other languages.
13. ~~Build the auth/permissions test suite (part of item 12's scoped-but-
    not-built list)~~ **Done this session**, same continuation —
    `backend/tests/auth-permissions.test.js`, 22/22 passing, no bugs found.
    Also fixed a real cross-process port collision in the test
    infrastructure itself (see "Current Task"). Committed (`999ec6a`) and
    pushed. Remaining scoped-but-not-built: work-order
    lifecycle tests, per-vertical signup-seeding tests, i18n key-parity
    check. Other remaining open items unchanged: `schema.sql` staleness,
    Arabic-RTL, Greek/Filipino/other languages.
14. ~~Build the work-order lifecycle test suite (part of item 13's
    scoped-but-not-built list)~~ **Done this session**, same continuation —
    `backend/tests/work-order-lifecycle.test.js`, 14/14 passing, including
    a concurrency regression test for the historical order-number
    collision bug (no app bug found — confirmed the DB unique constraint
    + errorHandler's 409 mapping already handle it correctly). Committed
    (`76c7348`) and pushed. Remaining scoped-but-not-
    built: per-vertical signup-seeding tests, i18n key-parity check. Other
    remaining open items unchanged: `schema.sql` staleness, Arabic-RTL,
    Greek/Filipino/other languages.
15. ~~Build the per-vertical signup-seeding test suite (part of item 14's
    scoped-but-not-built list)~~ **Done this session**, same continuation —
    `backend/tests/vertical-signup-seeding.test.js`, 9/9 passing (one test
    parametrized over all 7 registered verticals), no bugs found — the
    PHASE 4 vertical-config mechanism now has automated regression
    coverage. Committed (`4d53260`) and pushed. Remaining
    scoped-but-not-built: i18n key-parity check. Other remaining open items
    unchanged: `schema.sql` staleness, Arabic-RTL, Greek/Filipino/other
    languages.
16. ~~Build the i18n key-parity check (item 15's last scoped-but-not-built
    item)~~ **Done this session**, same continuation —
    `backend/tests/i18n-key-parity.test.js`, 26/26 passing, no bugs found.
    **This completes the entire originally-scoped test plan (suites
    #1–5)** — 89/89 passing across all five suites. Committed (`e7e5d1d`)
    and pushed. No further testing work is scoped;
    remaining open items are the pre-existing backlog: `schema.sql`
    staleness, Arabic-RTL (flagged five times now), Greek/Filipino/other
    languages, or picking a new area of the app to test if more
    test-hardening is wanted.
17. ~~Decide the Arabic-RTL scoping (flagged five times, never scoped)~~
    **Done this session** — investigated the real RTL surface area (much
    smaller than assumed: flexbox auto-reverses under `dir="rtl"`, zero
    directional icons, only 6 hardcoded directional CSS declarations in
    the whole stylesheet), recorded a concrete Phase 1 scope in
    `CLAUDE.md`'s "Arabic RTL — scoped and implemented 2026-09" note, then
    **implemented and live-verified it the same turn** — Arabic is now the
    21st language (21st distinct language), the sidebar/tables/forms/
    modals/login screen all mirror correctly under `dir="rtl"`, zero
    regression on the English demo company. See "Current Task" for the
    full implementation list. All 90 tests pass (i18n-key-parity grew to
    27). Committed as `a17ac6d` (scoping decision) and `366eebb`
    (implementation), both pushed. Remaining open items: `schema.sql`
    staleness, Greek/Filipino/other languages.
18. ~~Fix the `database/schema.sql` staleness~~ **Done this session** —
    regenerated it from a live `SHOW CREATE TABLE` dump via a new
    `backend/scripts/dump-schema.mjs` (`npm run db:dump-schema`),
    round-trip verified against a scratch DB (zero structural
    differences). Updated `README.md`/`CLAUDE.md` accordingly. Root-level
    `schema.sql` (unreferenced, separately stale) was deliberately left
    untouched and flagged for the user to decide on. Committed
    (`50f2320`) and pushed.
19. ~~Delete the stale root `schema.sql`~~ **Done this session** —
    re-confirmed unreferenced, deleted (`git rm`), `CLAUDE.md` updated to
    match. Committed (`1047351`) and pushed. Remaining open items:
    Greek/Filipino/other languages — the backlog is otherwise empty.
20. ~~Finish/land the settings+reports test suite (suite #6) found
    uncommitted in the working tree~~ **Done this session**
    (`REPAIRPRO-CONTINUE` #6) — fixed the one failing test (a `NOT NULL`
    `tax_rate` column getting nulled by an incomplete prior fix; replaced
    with a fetch-then-merge pattern in `PUT /settings/company`), confirmed
    the already-present `settings:'r'`-vs-`'rw'` write-permission bug fix
    is correct, documented the suite in `CLAUDE.md`. 100/100 across all
    six suites. Committed and pushed — see "Version Control". Remaining
    open items: Greek/Filipino/other languages, or picking a new area for
    suite #7 if more test-hardening is wanted.
21. ~~Fix lint errors~~ **Done this session** (direct request, no linter
    existed before) — set up ESLint (root-level flat config + `npm run
    lint`) and fixed all 8 errors and 13 warnings it found on first run,
    including one real dead-code fetch in `invoices.js`. 100/100 tests
    still passing. Committed (`df9da96`) and pushed. Remaining open items
    unchanged: Greek/Filipino/other languages, or picking a new area for
    suite #7 if more test-hardening is wanted. `npm run lint` should be
    kept clean going forward — run it after future changes.
22. ~~Pick a new area for suite #7~~ **Done this session** — picked and
    built invoice + payment lifecycle tests (`invoices.js`/`payments.js`
    were the only routes touching money with no dedicated correctness
    suite). 119/119 across all seven suites. Remaining open items:
    Greek/Filipino/other languages, or picking a new area for suite #8 if
    more test-hardening is wanted (customers/technicians/appliances/
    inventory CRUD are the remaining untested-in-depth route files).
23. ~~Pick a new area for suite #8~~ **Done this session** — picked and
    built technician + inventory management tests, finding and fixing two
    real live bugs along the way (a `technicians.js` `'r'`/`'rw'`
    permission-gate bug and an unverified `work_order_id` FK in
    `inventory.js`'s stock-adjustment route). 135/135 across all eight
    suites. Remaining open items: Greek/Filipino/other languages, or
    picking a new area for suite #9 if more test-hardening is wanted
    (`customers.js` and `appliances.js` are the last two route files
    without a dedicated correctness suite).
24. ~~Pick a new area for suite #9~~ **Done this session** — picked and
    built customer + appliance management tests, fixing a real live bug
    along the way (`customers.js`'s `PUT /:id` crashed 500 on a partial
    update missing name fields, instead of 400ing). This completes
    correctness coverage across all 11 backend route files — no more
    obvious "untested route file" gaps remain. 151/151 across all nine
    suites. Remaining open items: Greek/Filipino/other languages, or a
    fresh area if more test-hardening is wanted (e.g. auth.js's
    signup/password-reset edge cases not already covered by
    auth-permissions.test.js, or frontend component-level testing, which
    would be new scope/tooling, not a gap in the existing backend-route
    plan).
25. ~~Pick a new area for suite #10~~ **Done this session** — picked and
    built `auth.js` signup-validation tests. No new bug found (confirms
    existing signup validation/normalization was already correct). 162/162
    across all ten suites. Also flagged, not fixed: a stored-XSS
    observation in the frontend's unescaped `innerHTML` usage — see "Known
    Issues" for the full write-up; needs its own scoping decision (fix
    approach + browser/DOM test tooling this project doesn't have yet)
    before being picked up as a session, not just another `node:test`
    suite. Remaining open items: Greek/Filipino/other languages, the XSS
    fix (needs scoping first), or a fresh backend test area if more
    `node:test`-style hardening is wanted (no obvious route-file gaps
    remain after suites #1–10).
26. ~~Scope the XSS fix~~ **Done this session** — investigated the real
    surface area (pervasive, seven of nine component files, one
    attribute-context case, CSP disabled), decided the fix approach
    (`escapeHtml()` on render) and Phase 1 done-bar, documented in
    `CLAUDE.md`'s "Security rules" section.
27. ~~Implement the now-scoped XSS fix~~ **Done this session, same
    continuation** — `escapeHtml()` added to `app.js` and applied across
    all 9 component files (found 2 more real hits in `dashboard.js`/
    `reports.js` during implementation that the scoping grep had missed —
    see "Known Issues"). Live-verified with real injected payloads via
    Claude-in-Chrome: all rendered inert, zero console errors, zero
    regression on the real demo company. This closes out the XSS item
    completely (Phase 1 scope). Remaining open items: enabling CSP or
    escaping `err.message` (both explicitly deferred, Phase 2 candidates
    if ever wanted), Greek/Filipino/other languages, or a fresh backend
    test area if more hardening is wanted.
28. ~~Pick a new area for suite #11~~ **Done this session** — picked and
    built error-handling/middleware tests (`errorHandler.js` +
    `server.js`'s 404 routing), finding and fixing a real live bug along
    the way (unmatched `/api/*` GETs were silently served the SPA shell
    with a `200` instead of a JSON `404`, because the SPA fallback was
    registered before the `notFound` middleware). Also fixed a
    Windows-specific test-runner crash in the new suite's own `after`
    hook. 171/171 across all eleven suites. Remaining open items:
    enabling CSP or escaping `err.message` (Phase 2 XSS candidates),
    Greek/Filipino/other languages, or a fresh backend test area if more
    hardening is wanted — no obvious untested route files or
    cross-cutting middleware remain after suites #1–11.
29. ~~Pick a new area for suite #12~~ **Done this session** — picked and
    built `services/db.js`'s `transaction()` wrapper (atomicity/rollback),
    the last genuinely untested piece of shared infrastructure. Verified
    empirically first that rollback already worked, so this was
    regression-hardening, not a bug hunt — none found, as expected. 175/175
    across all twelve suites. Remaining open items: enabling CSP or
    escaping `err.message` (Phase 2 XSS candidates), Greek/Filipino/other
    languages, or a fresh area if more hardening is wanted — coverage is
    now genuinely comprehensive across every route file and every piece of
    shared middleware/infrastructure; a future suite #13 would likely need
    to look at something more marginal (e.g. specific edge cases within an
    already-covered file) rather than a whole untested subsystem.
30. ~~Pick a new area for suite #13~~ **Done this session** — exactly the
    "marginal, within an already-covered file" shape predicted above:
    reviewed `invoices.js`'s discount handling and found two real, live
    bugs (an oversized discount produces a negative, permanently-stuck
    invoice; a negative discount_value acts as a hidden surcharge), fixed
    with bounds validation, both live-verified. 181/181 across all
    thirteen suites. Remaining open items: enabling CSP or escaping
    `err.message` (Phase 2 XSS candidates), Greek/Filipino/other
    languages, or another marginal edge-case sweep of an already-covered
    file if more hardening is wanted.
31. ~~Pick a new area for suite #14~~ **Done this session** — swept other
    routes for the same "unvalidated financial field with no sign check"
    shape and found it again in `payments.js`: a negative payment amount
    could silently un-pay a fully-paid invoice. Fixed and live-verified.
    185/185 across all fourteen suites. Remaining open items: enabling CSP
    or escaping `err.message` (Phase 2 XSS candidates), Greek/Filipino/
    other languages, or another sweep of the remaining numeric fields
    without sign/bounds checks if more hardening is wanted (e.g.
    `workOrders.js`'s `labor_cost`/`parts_cost`, `inventory.js`'s
    `unit_cost`/`sell_price` — lower-severity than the two found so far
    since nothing derived from them can get "stuck" the way invoices/
    payments could, but not yet checked).
32. ~~Pick a new area for suite #15~~ **Done this session** — covered
    `inventory.js`'s numeric fields (the last flagged candidate), finding
    the same negative-value gap plus an unrelated falsy-zero
    `reorder_level` bug (third occurrence of that shape in this codebase).
    Fixed, live-verified, test data cleaned up. 191/191 across all fifteen
    suites. Remaining open items: `workOrders.js`'s `labor_cost`/
    `parts_cost` are the last unchecked numeric fields from the original
    sweep (lower severity, cosmetic negative totals only, not a stuck
    state) if more of this specific hardening is wanted; otherwise
    enabling CSP or escaping `err.message` (Phase 2 XSS candidates), or
    Greek/Filipino/other languages.
33. ~~Pick a new area for suite #16~~ **Done this session** — closed out
    the numeric/business-rule validation sweep entirely: fixed
    `workOrders.js`'s negative `labor_cost`/`parts_cost` and
    `invoices.js`'s missing date-ordering check. Explicitly flagged both
    as lower severity before building; user chose to proceed anyway.
    197/197 across all sixteen suites. **The numeric-validation sweep
    (suites #13–16) is now fully closed** — no more flagged candidates
    remain in that vein. Remaining open items: enabling CSP or escaping
    `err.message` (Phase 2 XSS candidates), Greek/Filipino/other
    languages, or a genuinely new area if more hardening is wanted (no
    obvious candidate is queued up right now — the next suite would need
    fresh investigation, not a follow-up on an already-flagged item).
34. ~~Escape `err.message` (Phase 2 XSS)~~ **Done, separate later session**
    — presented the open-backlog list when asked "what's next," user
    picked Phase 2 XSS, then picked `err.message` over the bigger CSP
    audit when offered the explicit choice. Fixed all 13 unescaped
    interpolation sites, live-verified via a monkey-patched-fetch
    injection through the real UI. Remaining open items: enabling CSP
    (the only piece of the XSS item still open, a materially bigger,
    separate audit effort), Greek/Filipino/other languages, or a
    genuinely new area if more hardening is wanted.
35. ~~Scope the CSP audit~~ **Done, separate later session** — investigated
    the real surface area (170 inline style attributes needing
    `'unsafe-inline'` in `style-src`, exactly 1 inline event handler to
    fix, no eval, Google Fonts as the only external dependency), decided
    a concrete policy and implementation done-bar, documented in
    `CLAUDE.md`'s "Security rules" section. **Not yet implemented** —
    scoping only, per the user's explicit phrasing. Remaining open items:
    implement the now-scoped CSP policy (fix the one `onclick`, enable
    `helmet`'s `contentSecurityPolicy`, live-verify every view), or
    Greek/Filipino/other languages, or a genuinely new area if more
    hardening is wanted instead.
36. ~~Implement the now-scoped CSP policy~~ **Done, separate later
    session** — fixed the one inline `onclick`, enabled the policy in
    `helmet`, live-verified thoroughly across every view/modal/pre-auth
    screen via Claude-in-Chrome, zero CSP violations anywhere. Found and
    flagged (not fixed) a separate, pre-existing, unrelated bug along the
    way: the invoice PDF link 401s since it never carried an auth token.
    **This closes the entire XSS/CSP item completely** — Phase 1, Phase 2,
    and CSP are all done. Remaining open items: the newly-found invoice
    PDF-link auth bug (if wanted), the 170-instance inline-style refactor
    (would allow dropping `style-src 'unsafe-inline'`, separate large
    effort), the hardcoded `API_BASE` fix, Greek/Filipino/other languages,
    or a genuinely new area if more hardening is wanted.
37. ~~Fix the invoice PDF link auth bug~~ **Done, separate follow-up
    turn** — replaced both plain `<a href>` PDF links with buttons that
    fetch an authenticated blob (new `apiBlob()` in `app.js`) and open it
    via `URL.createObjectURL()`, deliberately avoiding the token-in-URL
    anti-pattern. Live-verified both call sites via Claude-in-Chrome.
    Remaining open items: the 170-instance inline-style refactor (would
    allow dropping `style-src 'unsafe-inline'`, separate large effort),
    the hardcoded `API_BASE` fix, Greek/Filipino/other languages, or a
    genuinely new area if more hardening is wanted — no known bugs remain
    flagged anywhere in this backlog.
38. ~~Fix the hardcoded `API_BASE`~~ **Done, separate follow-up turn** —
    changed it to a same-origin relative path (`'/api'`), the objectively
    correct fix given this app's single-Express-app-serves-everything
    architecture, not just a local-dev patch. Live-verified via
    `read_network_requests` in Claude-in-Chrome that real API calls
    resolve and return `200`s. **No known bugs or flagged issues remain
    anywhere in this backlog.** Remaining open items are all
    optional/exploratory, not fixes: the 170-instance inline-style
    refactor (would allow dropping `style-src 'unsafe-inline'`, a large
    separate effort), Greek/Filipino/other languages, or a genuinely new
    area if more hardening is wanted (would need fresh investigation, no
    candidate is queued up).
39. **Auth-layer hardening scoped and implemented 2026-10-10** — see
    "Current Task" for the findings and what was done. Still open from that
    scoping: `trust proxy` (rate limiting behind a reverse proxy), the login
    timing difference for unknown emails, and a browser pass confirming the
    one-time re-login is clean. The fix set as proposed was: add a `type`
    claim to both tokens and reject non-access tokens in `authenticate()`
    (and non-refresh tokens in `/refresh`); store the refresh token as a
    SHA-256 hash (`node:crypto`, no new dependency) instead of bcrypt;
    type-check `email`/`password` in login/signup; fail startup in
    production if `JWT_SECRET` is unset. Plus a new test suite (#17).
    Existing sessions' refresh tokens would stop working once (users log
    in again). Other open items unchanged from 38.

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

Four commits so far: `111cced` (initial), `0f6d886` (state-file doc), `308be47`
(the `REPAIRPRO-CONTINUE` session's Contractor vertical + `inventoryItem`/
`enabledModules` frontend work + demo-login password fix), `4091199`
(documented the visual-browser-verification session). All committed at the
user's explicit request each time — keep following that pattern (ask before
committing) rather than committing automatically.

**Remote added this session** (previously local-only). Installed GitHub CLI
(`winget install --id GitHub.cli`), user ran `gh auth login` themselves
(interactive, account `elbuzoo`), then created a **private** GitHub repo and
pushed: `gh repo create repairpro --private --source=. --remote=origin --push`.
`master` now tracks `origin/master` at `https://github.com/elbuzoo/repairpro`.
User chose the repo name and private visibility explicitly when asked (both
were genuine judgment calls, not inferred).

**`REPAIRPRO-CONTINUE` #3 session:** the appliance-field-gating +
technicians.js fixes noted above were confirmed already committed as
`2ba6321` (this state file just hadn't been updated to reflect it) and were
pushed to `origin/master` this session at the user's request — local and
remote are now in sync. The Law Firm vertical
(`backend/config/verticals/lawFirm.js` + `index.js` registry line) was
committed as `5f90dd1`, the **Gym vertical**
(`backend/config/verticals/gym.js` + another `index.js` registry line) as
`c7b27f8`, the **Restaurant vertical**
(`backend/config/verticals/restaurant.js` + another `index.js` registry
line) as `a2417b1`, the **Medical vertical**
(`backend/config/verticals/medical.js` + another `index.js` registry line)
as `f15525c`, and the **Freelancer vertical**
(`backend/config/verticals/freelancer.js` + the final `index.js` registry
line/comment update, completing all 7 roadmap verticals) as `82bdedd`, and
the **PHASE 6 i18n work** (i18n dictionaries, `app.js` runtime +
`DOMContentLoaded` bug fix, `index.html` + all 9 component files, backend
`language` wiring, `CLAUDE.md` update) as `c7d82ba`, and the **eighth-language (Portuguese) addition**
(`frontend/i18n/pt.json` + the `SUPPORTED_LOCALES` generalization +
dropdown/`ALLOWED_LANGUAGES` updates) as `29283ea`, and the **ninth-language (French) addition**
(`frontend/i18n/fr.json` + the same dropdown/`ALLOWED_LANGUAGES`/
`SUPPORTED_LOCALES` pattern) as `f442ae7`, and the **tenth-language (Chinese) addition**
(`frontend/i18n/zh.json` + the same pattern) as `ebedeee`, and the **eleventh-language (German) addition**
(`frontend/i18n/de.json` + the same pattern) as `69ad482`, and the **twelfth-language (Italian) addition**
(`frontend/i18n/it.json` + the same pattern) as `45eb712`, and the **thirteenth-language (Japanese) addition**
(`frontend/i18n/ja.json` + the same pattern) as `88fdf52`, and the **fourteenth-language (Korean) addition**
(`frontend/i18n/ko.json` + the same pattern) as `545302a`, and the **fifteenth-language (Russian) addition**
(`frontend/i18n/ru.json` + the same pattern) as `9cea39f`, and the **sixteenth-language (Polish) addition**
(`frontend/i18n/pl.json` + the same pattern) as `2288ef9`, and the **seventeenth-language (Dutch) addition**
(`frontend/i18n/nl.json` + the same pattern) as `f4915b0`, and the **eighteenth-language (Vietnamese) addition**
(`frontend/i18n/vi.json` + the same pattern) as `bf32bc8`, and the **nineteenth-language (Turkish) addition**
(`frontend/i18n/tr.json` + the same pattern) as `5e87b75` — all pushed at
the user's request. The **twentieth-language (Thai) addition**
(`frontend/i18n/th.json` + the same pattern) was committed as `e73a0de`
and pushed — confirmed already done at the start of the
`REPAIRPRO-CONTINUE` #4 session (the prior note above calling it "not yet
committed" was stale). The **twenty-first-language (Hindi) addition**
(`frontend/i18n/hi.json` + the same pattern) was committed as `dcacebc`
(plus a follow-up state-doc-only fix as `cc88412`) and pushed to
`origin/master` at the user's request. The **twenty-second-language
(Indonesian) addition** (`frontend/i18n/id.json` + the same pattern) was
committed as `b020608` (plus a follow-up state-doc-only fix as
`edd5797`) and pushed at the user's request. The **twenty-third-language
(Ukrainian) addition** (`frontend/i18n/uk.json` + the same pattern) was
committed as `38aa18f` (plus a follow-up state-doc-only fix as
`df370c5`) and pushed at the user's request. The **twenty-fourth-language
(Swedish) addition** (`frontend/i18n/sv.json` + the same pattern) was
committed as `a6a79ab` (plus a follow-up state-doc-only fix as
`124dfa6`) and pushed at the user's request. The **twenty-fifth-language
(Romanian) addition** (`frontend/i18n/ro.json` + the same pattern) was
committed as `8c41c2b` and pushed at the user's request.

**`REPAIRPRO-CONTINUE` #5 session:** the technician-field module-gating fix
(`frontend/components/workorders.js`) was committed as `046b110` and pushed
to `origin/master` at the user's request.
`backend/config/verticals/contractor.js`'s temporary test edit was reverted
in place before committing (confirmed via `git diff` showing no output),
so it carries no changes in this commit.

Same `REPAIRPRO-CONTINUE` #5 session, continued: the new test
infrastructure (`backend/tests/`, `backend/package.json`'s `test` script),
the `invoices.js` tenant-isolation fix it found, and the `CLAUDE.md`
updates were committed as `214b190` and pushed at the user's request. Note
for anyone reproducing this locally: the `repairpro_test` MySQL database
this suite depends on is local-only infrastructure (created directly in
MySQL, schema pushed via Prisma, seeded via `prisma/seed.js`) — it is not
recreated by cloning the repo or running `npm install`, so a fresh
machine needs those one-time setup steps before `npm test` will pass (see
`CLAUDE.md`'s "Testing" section).

Same `REPAIRPRO-CONTINUE` #5 session, continued: the auth/permissions
suite (`backend/tests/auth-permissions.test.js`), the `testApp.js`
extensions, and the per-process-port fix to `backend/package.json`'s
`test` script were committed as `999ec6a` and pushed at the user's
request.

Same `REPAIRPRO-CONTINUE` #5 session, continued: the work-order
lifecycle suite (`backend/tests/work-order-lifecycle.test.js`) and
`CLAUDE.md` update were committed as `76c7348` and pushed at the user's
request.

Same `REPAIRPRO-CONTINUE` #5 session, continued: the per-vertical
signup-seeding suite (`backend/tests/vertical-signup-seeding.test.js`)
and `CLAUDE.md` update were committed as `4d53260` and pushed at the
user's request.

Same `REPAIRPRO-CONTINUE` #5 session, continued: the i18n key-parity
suite (`backend/tests/i18n-key-parity.test.js`) and `CLAUDE.md` update
— completing suites #1–5, the entire originally scoped test plan — were
committed as `e7e5d1d` and pushed at the user's request.

Same `REPAIRPRO-CONTINUE` #5 session, continued: the Arabic-RTL scoping
decision (`CLAUDE.md` only, no app code) was committed as `a17ac6d` and
pushed. The actual Phase 1 implementation (`frontend/i18n/ar.json` +
`app.js` + `styles.css` + `index.html` + `components/settings.js` +
both backend `ALLOWED_LANGUAGES` arrays + the `ar` entry added to all 20
pre-existing dictionaries) was committed as `366eebb` and pushed, both
at the user's request.

Same `REPAIRPRO-CONTINUE` #5 session, continued: the regenerated
`database/schema.sql`, the new `backend/scripts/dump-schema.mjs` +
`package.json` script, and the `README.md`/`CLAUDE.md` updates were
committed as `50f2320` and pushed at the user's request. Root-level
`schema.sql` was not touched.

Same `REPAIRPRO-CONTINUE` #5 session, continued: the root `schema.sql`
deletion and the `CLAUDE.md` update recording it were committed as
`1047351` and pushed at the user's request.

`REPAIRPRO-CONTINUE` #6 session: the settings write-permission fix
(`r`→`rw`), the `PUT /settings/company` fetch-then-merge fix for the
`tax_rate` `NOT NULL` bug, the new `backend/tests/settings-reports.test.js`
(suite #6), and the `CLAUDE.md` Testing-section update were committed as
`644fbb0` and pushed at the user's request. The untracked
`.claude/settings.json` (Claude Code plugin config) was deliberately left
out of the commit at the user's choice.

**This session** (direct request, not `REPAIRPRO-CONTINUE`): the new root
`eslint.config.js`, the `eslint`/`@eslint/js`/`globals` root
devDependencies + `package-lock.json` update, the root `package.json`
`lint` script, and all the lint-fix edits across `backend/middleware/
errorHandler.js`, `backend/prisma/seed.js`, `backend/routes/workOrders.js`,
`backend/server.js`, and `frontend/components/{inventory,invoices,payments,
reports,technicians,workorders}.js` were committed as `df9da96` and pushed
to `origin/master` at the user's request. `.claude/settings.json` was again
left untracked/out of the commit, same as the prior session's choice.

Same session, continued: `backend/tests/invoice-payment-lifecycle.test.js`
(suite #7) and the `CLAUDE.md` Testing-section update were committed as
`7261c3a` and pushed at the user's request.

Same session, continued: the `technicians.js`/`inventory.js` bug fixes,
`backend/tests/technician-inventory-management.test.js` (suite #8), and
the `CLAUDE.md` Testing-section update were committed as `3c9dfaf` and
pushed at the user's request.

Same session, continued: the `customers.js` `PUT /:id` bug fix,
`backend/tests/customer-appliance-management.test.js` (suite #9), and the
`CLAUDE.md` Testing-section update were committed as `e0a274b` and pushed
at the user's request.

Same session, continued: `backend/tests/auth-signup-validation.test.js`
(suite #10) and the `CLAUDE.md` Testing-section update were committed as
`52ba082` and pushed at the user's request. The XSS observation was logged
only in this state file's "Known Issues" (no app code changed for it, per
the user's request to note it rather than fix it).

Same session, continued: the XSS scoping decision (`CLAUDE.md`'s new
"Security rules" note plus this state file's updated "Known Issues" entry,
no app code) was committed as `191cc75` and pushed at the user's request.

Same session, continued: the XSS Phase 1 fix — the new `escapeHtml()`
utility in `frontend/app.js`, its application across all 9
`frontend/components/*.js` files, and the `CLAUDE.md` update recording it
as fixed and live-verified — was committed as `5909ca4` and pushed at the
user's request.

Same session, continued: the `server.js` 404-routing fix, the
`errorHandler.js` dead-code cleanup, `backend/tests/error-handling.test.js`
(suite #11), and the `CLAUDE.md` Testing-section update were committed as
`7c1ffba` and pushed at the user's request.

Same session, continued: `backend/tests/db-transaction-atomicity.test.js`
(suite #12) and the `CLAUDE.md` Testing-section update were committed as
`7d833c9` and pushed at the user's request.

Same session, continued: the `invoices.js` discount-validation fix,
`backend/tests/invoice-discount-validation.test.js` (suite #13), and the
`CLAUDE.md` Testing-section update were committed as `f1e5b6f` and pushed
at the user's request.

Same session, continued: the `payments.js` amount-validation fix,
`backend/tests/payment-amount-validation.test.js` (suite #14), and the
`CLAUDE.md` Testing-section update were committed as `bbed594` and pushed
at the user's request.

Same session, continued: the `inventory.js` fixes (negative-value
validation plus the `reorder_level` falsy-zero fix),
`backend/tests/inventory-quantity-validation.test.js` (suite #15), and the
`CLAUDE.md` Testing-section update were committed as `86dfb83` and pushed
at the user's request.

Same session, continued: the `workOrders.js` cost-validation fix, the
`invoices.js` date-ordering fix,
`backend/tests/work-order-invoice-date-validation.test.js` (suite #16),
and the `CLAUDE.md` Testing-section update were committed as `f4a4a2e`
and pushed at the user's request.

Separate later session: the XSS Phase 2 fix (`err.message` escaping
across `app.js` and 6 component files) and the `CLAUDE.md` Security-rules
update were committed as `6cd0be6` and pushed at the user's request.

Separate later session: the CSP scoping decision (`CLAUDE.md` only, no app
code) was committed as `3b1689c` and pushed. Then, same session, the CSP
implementation — the `helmet` policy in `server.js`, the `invoices.js`
inline-`onclick`-to-`addEventListener` fix, and the `CLAUDE.md` update
recording it as implemented and live-verified — was committed as
`b0b244b` and pushed at the user's request.

Separate follow-up turn: the invoice-PDF-link auth fix (`apiBlob()` +
`authedFetch()` in `app.js`, the `openInvoicePdf()` rewiring in
`invoices.js`) and the `CLAUDE.md` update recording it were committed as
`15cf420` and pushed at the user's request.
