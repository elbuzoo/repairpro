/**
 * RepairPro - Default roles
 *
 * The global `roles` rows every installation needs (signup assigns `admin`;
 * the others are offered when adding staff). Shared by prisma/seed.js (dev)
 * and scripts/init-db.mjs (production) so the two cannot drift apart.
 */

export const DEFAULT_ROLES = [
  { id: 1, name: 'admin', displayName: 'Administrator', permissions: { all: true } },
  { id: 2, name: 'manager', displayName: 'Manager', permissions: { customers: 'rw', work_orders: 'rw', invoices: 'rw', payments: 'rw', reports: 'r', inventory: 'rw', technicians: 'r', settings: 'r' } },
  { id: 3, name: 'technician', displayName: 'Technician', permissions: { customers: 'r', work_orders: 'rw', inventory: 'r' } },
  { id: 4, name: 'receptionist', displayName: 'Receptionist', permissions: { customers: 'rw', work_orders: 'rw', invoices: 'r', payments: 'r' } },
  { id: 5, name: 'accounting', displayName: 'Accounting', permissions: { invoices: 'rw', payments: 'rw', reports: 'rw' } }
];
