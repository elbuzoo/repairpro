/**
 * RepairPro - Customer Routes
 * GET    /api/customers
 * POST   /api/customers
 * GET    /api/customers/:id
 * PUT    /api/customers/:id
 * DELETE /api/customers/:id
 * GET    /api/customers/:id/history
 */

import { Router } from 'express';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { query } from '../services/db.js';

const router = Router();
router.use(authenticate);

// ── List customers ─────────────────────────────────────────────────────────────
router.get('/', requirePermission('customers', 'r'), async (req, res, next) => {
  try {
    const { search, page = 1, limit = 25 } = req.query;
    // LIMIT/OFFSET are interpolated rather than bound: mysql2 cannot send them
    // over MySQL 8's binary protocol (Incorrect arguments to
    // mysqld_stmt_execute). Both are coerced to integers, so this is safe.
    const lim = Math.min(Math.max(parseInt(limit, 10) || 25, 1), 100);
    const off = Math.max((parseInt(page, 10) || 1) - 1, 0) * lim;

    let sql = `
      SELECT c.id, c.first_name, c.last_name, c.email, c.phone,
             c.address, c.city, c.state, c.zip, c.created_at,
             COUNT(DISTINCT wo.id) AS total_orders,
             COALESCE(SUM(CASE WHEN inv.status IN ('sent','overdue','partial') THEN inv.amount_due ELSE 0 END), 0) AS balance_due
      FROM customers c
      LEFT JOIN work_orders wo  ON wo.customer_id = c.id
      LEFT JOIN invoices inv ON inv.customer_id = c.id
      WHERE c.company_id = ? AND c.is_active = 1
    `;
    const params = [req.user.company_id];

    if (search) {
      sql += ` AND (c.first_name LIKE ? OR c.last_name LIKE ? OR c.email LIKE ? OR c.phone LIKE ?)`;
      const s = `%${search}%`;
      params.push(s, s, s, s);
    }

    sql += ` GROUP BY c.id ORDER BY c.last_name, c.first_name LIMIT ${lim} OFFSET ${off}`;

    const [rows] = await query(sql, params);

    // Count total
    const [countRows] = await query(
      `SELECT COUNT(*) AS total FROM customers WHERE company_id = ? AND is_active = 1` +
      (search ? ` AND (first_name LIKE ? OR last_name LIKE ? OR email LIKE ? OR phone LIKE ?)` : ''),
      search ? [req.user.company_id, `%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`]
             : [req.user.company_id]
    );

    res.json({ data: rows, total: countRows[0].total, page: Number(page), limit: Number(limit) });
  } catch (err) { next(err); }
});

// ── Create customer ────────────────────────────────────────────────────────────
router.post('/', requirePermission('customers', 'rw'), async (req, res, next) => {
  try {
    const { first_name, last_name, email, phone, address, city, state, zip, notes } = req.body;
    if (!first_name || !last_name) {
      return res.status(400).json({ error: 'First and last name are required.' });
    }

    const [result] = await query(
      `INSERT INTO customers (company_id, first_name, last_name, email, phone, address, city, state, zip, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.company_id, first_name, last_name, email || null, phone || null,
       address || null, city || null, state || null, zip || null, notes || null]
    );

    const [rows] = await query('SELECT * FROM customers WHERE id = ?', [result.insertId]);
    res.status(201).json(rows[0]);
  } catch (err) { next(err); }
});

// ── Get customer by ID ─────────────────────────────────────────────────────────
router.get('/:id', requirePermission('customers', 'r'), async (req, res, next) => {
  try {
    const [rows] = await query(
      'SELECT * FROM customers WHERE id = ? AND company_id = ?',
      [req.params.id, req.user.company_id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Customer not found.' });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

// ── Update customer ────────────────────────────────────────────────────────────
router.put('/:id', requirePermission('customers', 'rw'), async (req, res, next) => {
  try {
    const { first_name, last_name, email, phone, address, city, state, zip, notes } = req.body;
    if (!first_name || !last_name) {
      return res.status(400).json({ error: 'First and last name are required.' });
    }
    await query(
      `UPDATE customers SET first_name=?, last_name=?, email=?, phone=?, address=?,
       city=?, state=?, zip=?, notes=? WHERE id=? AND company_id=?`,
      [first_name, last_name, email || null, phone || null, address || null,
       city || null, state || null, zip || null, notes || null,
       req.params.id, req.user.company_id]
    );
    const [rows] = await query('SELECT * FROM customers WHERE id = ? AND company_id = ?',
      [req.params.id, req.user.company_id]);
    if (!rows.length) return res.status(404).json({ error: 'Customer not found.' });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

// ── Delete (soft) ──────────────────────────────────────────────────────────────
router.delete('/:id', requirePermission('customers', 'rw'), async (req, res, next) => {
  try {
    await query(
      'UPDATE customers SET is_active = 0 WHERE id = ? AND company_id = ?',
      [req.params.id, req.user.company_id]
    );
    res.json({ message: 'Customer removed.' });
  } catch (err) { next(err); }
});

// ── Customer history (work orders + invoices) ──────────────────────────────────
router.get('/:id/history', requirePermission('customers', 'r'), async (req, res, next) => {
  try {
    const [workOrders] = await query(
      `SELECT wo.id, wo.order_number, wo.problem_description, wo.intake_date,
              wo.total_cost, rs.display_name AS status,
              CONCAT(t.first_name,' ',t.last_name) AS technician,
              CONCAT(ac.brand,' ',ac.model) AS appliance
       FROM work_orders wo
       JOIN repair_statuses rs ON rs.id = wo.status_id
       LEFT JOIN technicians t ON t.id = wo.technician_id
       LEFT JOIN appliances ac ON ac.id = wo.appliance_id
       WHERE wo.customer_id = ? AND wo.company_id = ?
       ORDER BY wo.intake_date DESC`,
      [req.params.id, req.user.company_id]
    );

    const [invoices] = await query(
      `SELECT id, invoice_number, issue_date, due_date, total, amount_paid, amount_due, status
       FROM invoices WHERE customer_id = ? AND company_id = ?
       ORDER BY issue_date DESC`,
      [req.params.id, req.user.company_id]
    );

    const [appliances] = await query(
      `SELECT a.id, a.brand, a.model, a.serial_number, a.purchase_date, a.warranty_expires,
              ac.name AS category
       FROM appliances a
       JOIN appliance_categories ac ON ac.id = a.category_id
       JOIN customers cc ON cc.id = a.customer_id
       WHERE a.customer_id = ? AND cc.company_id = ?`,
      [req.params.id, req.user.company_id]
    );

    res.json({ workOrders, invoices, appliances });
  } catch (err) { next(err); }
});

export default router;
