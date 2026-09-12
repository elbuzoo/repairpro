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
