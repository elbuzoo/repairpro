# RepairPro — Appliance Repair Management System

A full-stack, production-ready platform for managing appliance repair operations.
Built with Node.js, Express, MySQL, and a vanilla JS SPA frontend.

---

## Features

- **Dashboard** — KPI cards, monthly revenue chart, open work order status
- **Customers** — Full CRUD, contact info, service history, appliance registry
- **Work Orders** — Complete repair workflow with status tracking and activity logs
- **Technicians** — Staff management, specializations, performance stats
- **Inventory** — Parts tracking, stock adjustments, low-stock alerts
- **Invoices** — Create, send, and manage invoices with PDF generation
- **Payments** — Record multi-method payments with partial payment support
- **Reports** — Monthly sales, technician performance, collection rate analytics
- **Settings** — Company profile, tax rate, invoice defaults

## Tech Stack

| Layer    | Technology                      |
|----------|---------------------------------|
| Backend  | Node.js 18+, Express 4          |
| Database | MySQL 8.0+                      |
| Auth     | JWT (bcrypt, access + refresh)  |
| PDF      | PDFKit                          |
| Frontend | Vanilla JS ES Modules (no build)|
| Fonts    | Inter + DM Mono (Google Fonts)  |

---

## Project Structure

```
repairpro/
├── database/
│   └── schema.sql              # Full MySQL schema (DDL only; seed data lives in backend/prisma/seed.js)
├── backend/
│   ├── server.js               # Express app entry point
│   ├── package.json
│   ├── .env.example            # Environment variable template
│   ├── services/
│   │   └── db.js               # MySQL connection pool
│   ├── middleware/
│   │   ├── auth.js             # JWT middleware + RBAC
│   │   ├── errorHandler.js
│   │   └── notFound.js
│   └── routes/
│       ├── auth.js             # Login, refresh, logout
│       ├── customers.js
│       ├── technicians.js
│       ├── appliances.js
│       ├── workOrders.js
│       ├── inventory.js
│       ├── invoices.js         # Includes PDF generation
│       ├── payments.js
│       ├── reports.js
│       └── settings.js
└── frontend/
    ├── index.html              # SPA shell
    ├── styles.css              # Full design system
    ├── app.js                  # Router, API client, auth
    └── components/
        ├── dashboard.js
        ├── customers.js
        ├── workorders.js
        ├── technicians.js
        ├── inventory.js
        ├── invoices.js
        ├── payments.js
        ├── reports.js
        └── settings.js
```

---

## Setup Instructions

### 1. Database

```bash
# Create the database schema (structure only, no data)
mysql -u root -p < database/schema.sql

# Seed demo data (from backend/, after configuring .env below)
npm run prisma:seed
```

### 2. Backend

```bash
cd backend
npm install

# Configure environment
cp .env.example .env
# Edit .env with your MySQL credentials and JWT secret

npm run dev     # Development (nodemon)
npm start       # Production
```

Backend runs on: **http://localhost:3001**

### 3. Frontend

The frontend is a vanilla JS ES module SPA — **no build step required**.

Serve it with any static server:

```bash
# Option A: VS Code Live Server (extension)
# Open frontend/index.html and click "Go Live"

# Option B: Python
cd frontend
python3 -m http.server 3000

# Option C: Node http-server
npx http-server frontend -p 3000

# Option D: Let the Express backend serve it
# Copy frontend/ to backend/../frontend/dist/
# Express will serve it automatically
```

Frontend runs on: **http://localhost:3000**

---

## Demo Credentials

| Email                    | Password  | Role          |
|--------------------------|-----------|---------------|
| admin@repairpro.com      | Admin123! | Administrator |

---

## API Reference

### Auth
```
POST   /api/auth/login           Login and receive tokens
POST   /api/auth/refresh         Refresh access token
GET    /api/auth/me              Get current user
POST   /api/auth/logout          Invalidate refresh token
```

### Core Resources
```
GET    /api/customers            List customers (search, pagination)
POST   /api/customers            Create customer
GET    /api/customers/:id        Get customer
PUT    /api/customers/:id        Update customer
GET    /api/customers/:id/history  Work orders + invoices + appliances

GET    /api/work-orders          List work orders (filter by status/tech)
POST   /api/work-orders          Create work order
GET    /api/work-orders/:id      Get detail with notes
PUT    /api/work-orders/:id      Update work order
PATCH  /api/work-orders/:id/status  Update status only
POST   /api/work-orders/:id/notes   Add activity note

GET    /api/invoices             List invoices
POST   /api/invoices             Create invoice
GET    /api/invoices/:id         Get invoice with items + payments
GET    /api/invoices/:id/pdf     Download PDF
PATCH  /api/invoices/:id/status  Update status
DELETE /api/invoices/:id         Void invoice

GET    /api/payments             List payments
POST   /api/payments             Record payment

GET    /api/inventory            List parts (search, low_stock filter)
POST   /api/inventory            Add part
PUT    /api/inventory/:id        Update part
POST   /api/inventory/:id/adjust Adjust stock

GET    /api/technicians          List technicians with stats
POST   /api/technicians          Add technician
PUT    /api/technicians/:id      Update technician

GET    /api/appliances/categories   List appliance categories
GET    /api/appliances/customer/:id Customer's appliances
POST   /api/appliances              Register appliance

GET    /api/reports/dashboard    KPIs + recent orders + revenue chart
GET    /api/reports/sales        Monthly sales breakdown
GET    /api/reports/technicians  Technician performance

GET    /api/settings             Company info + settings map
PUT    /api/settings/company     Update company profile
PUT    /api/settings/:key        Set a setting key
```

---

## User Roles & Permissions

| Role         | Customers | Work Orders | Invoices | Payments | Reports | Settings |
|--------------|-----------|-------------|----------|----------|---------|----------|
| Admin        | ✅ RW     | ✅ RW       | ✅ RW    | ✅ RW    | ✅      | ✅       |
| Manager      | ✅ RW     | ✅ RW       | ✅ RW    | ✅ RW    | ✅      | 👁       |
| Technician   | 👁        | ✅ RW       | —        | —        | —       | —        |
| Receptionist | ✅ RW     | ✅ RW       | 👁       | 👁       | —       | —        |
| Accounting   | —         | —           | ✅ RW    | ✅ RW    | ✅      | —        |

---

## Environment Variables

```env
NODE_ENV=development
PORT=3001
CLIENT_URL=http://localhost:3000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=repairpro
JWT_SECRET=your_long_random_secret
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your@email.com
SMTP_PASS=your_app_password
```

---

## Deploying to DigitalOcean

The app runs as one App Platform service (API + frontend) with a managed
MySQL cluster. The spec is in `.do/app.yaml`. Rough cost: about $5/month for
the app plus about $15/month for the database.

**Never run `prisma/seed.js` against the production database** -- it creates
a demo company whose password is published in this README. Production
tables and roles are created by `npm run db:init` (runs automatically before
every deploy; it only adds what is missing).

### 1. Accounts and domain

1. Buy a domain from any registrar.
2. Create a DigitalOcean account.
3. Create a Brevo account. Under *Senders, Domains & Dedicated IPs*,
   authenticate your domain (Brevo gives you DNS records to add at the
   registrar). Under *SMTP & API*, note the SMTP login and create an SMTP key.

### 2. Database

In DigitalOcean: *Databases → Create → MySQL 8*, smallest plan, name it
`repairpro-db`, in the same region as the app (`nyc` in the spec -- change
both if your customers are elsewhere).

### 3. App

1. *Apps → Create App*, connect GitHub, pick `elbuzoo/repairpro`, branch
   `master`, and use the spec in `.do/app.yaml`.
2. Before the first deploy, edit `EMAIL_FROM` to an address on your domain,
   and `SUPPORT_EMAIL` to the address shops should write to about billing.
3. Add three **encrypted** environment variables to the `web` service:
   - `JWT_SECRET` -- a long random string, e.g. the output of
     `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
   - `SMTP_USER` -- the Brevo SMTP login
   - `SMTP_PASS` -- the Brevo SMTP key
4. In the database's *Settings → Trusted sources*, add the app, so nothing
   else can connect to it.
5. Deploy. The `init-db` job should log
   `Database ready: 16 of 16 tables created, 5 of 5 roles added.`

### 4. Domain

In the app's *Settings → Domains*, add your domain and create the DNS record
it shows you. HTTPS is issued automatically. `APP_URL` follows the app's
primary domain, so reset-password links use it once it is set as primary.

### 5. Check it

- `https://<your-domain>/api/health` returns `{"status":"ok"}`.
- Sign up a company, then use *Forgot password?* and confirm the email
  arrives and the link opens your domain.
- Rate limiting: the spec assumes App Platform reports the visitor's address
  in the `do-connecting-ip` header. Confirm it by making a few requests from
  two different networks and comparing the `X-RateLimit-Remaining` response
  header on any `/api/...` call: each network should count down on its own.
  If both share one counter, the header assumption is wrong and
  `CLIENT_IP_HEADER`/`TRUST_PROXY` need adjusting.

### Subscriptions

Each new company gets a 30-day free trial; after that the plan is $49 per
company per month (`backend/config/plans.js`, which `frontend/pricing.html`
and `frontend/terms.html` must match). There is no card processing: you
invoice the shop yourself and record the payment. A company whose trial or
paid period has ended becomes read-only until you do.

Run these from `backend/` with `.env`'s `DB_*` values pointed at the
database you mean to change:

```bash
npm run subscription -- list                        # every company and its status
npm run subscription -- paid 12 2026-12-31          # company 12 has paid through that date
npm run subscription -- trial 12 2026-11-30         # extend (or end) company 12's trial
```

### Card payments (Lemon Squeezy)

Optional. When the four `LEMONSQUEEZY_*` variables are set, an admin sees
**Subscribe** in Settings, pays on Lemon Squeezy's hosted page, and the
company's paid-through date is kept up to date automatically. Without them
the app stays on manual billing (above). Stripe is not available to
businesses in the Dominican Republic; Lemon Squeezy pays out to Dominican
bank accounts.

1. Create a Lemon Squeezy account and store. Stay in **test mode** until
   the whole flow has worked once.
2. Create a product: subscription, $49, billed monthly, no free trial (the
   app already gives its own 30-day trial). Note the product's **variant id**
   and your **store id**.
3. *Settings → API*: create an API key.
4. *Settings → Webhooks*: add `https://<your-domain>/api/webhooks/lemonsqueezy`,
   choose a signing secret, and tick every `subscription_*` event.
5. Set `LEMONSQUEEZY_STORE_ID` and `LEMONSQUEEZY_VARIANT_ID` in
   `.do/app.yaml`; add `LEMONSQUEEZY_API_KEY` and
   `LEMONSQUEEZY_WEBHOOK_SECRET` as encrypted variables on the `web` service.
6. Check it in test mode: sign up a company, press **Subscribe**, pay with
   Lemon Squeezy's test card, and confirm Settings shows "Paid through …"
   and `npm run subscription -- list` shows the new date. Then repeat steps
   2-5 in live mode (live mode has its own keys, product and webhook).

The webhook must be reachable from the internet, so this cannot be tested
end to end against `localhost` without a tunnel.

### After a schema change

`db:init` does not alter existing tables. Apply the change to the production
database yourself (for example `npx prisma db push` with `DATABASE_URL`
pointed at it, from a machine listed in the database's trusted sources),
then regenerate `database/schema.sql` with `npm run db:dump-schema`.
