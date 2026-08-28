/**
 * RepairPro — Rutas de Clientes
 *
 * GET    /api/customers               → Listar clientes (búsqueda + paginación)
 * POST   /api/customers               → Crear cliente
 * GET    /api/customers/:id           → Obtener cliente por ID
 * PUT    /api/customers/:id           → Actualizar cliente
 * DELETE /api/customers/:id           → Desactivar cliente (soft delete)
 * GET    /api/customers/:id/history   → Historial: órdenes, facturas, aparatos
 */

import { Router }                        from 'express';
import { query }                         from '../services/db.js';
import { authenticate, requirePermission } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

// ── GET /api/customers ──────────────────────────────────────────────────────
router.get('/', requirePermission('customers', 'r'), async (req, res, next) => {
  try {
    const { search = '', page = 1, limit = 25 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);
    const params = [req.user.company_id];
    let where = 'c.company_id = ? AND c.is_active = 1';

    if (search) {
      where += ' AND (c.first_name LIKE ? OR c.last_name LIKE ? OR c.email LIKE ? OR c.phone LIKE ?)';
      const s = `%${search}%`;
      params.push(s, s, s, s);
    }

    const [rows] = await query(
      `SELECT
         c.id, c.first_name, c.last_name, c.email, c.phone,
         c.address, c.city, c.state, c.zip, c.created_at,
         COUNT(DISTINCT wo.id) AS total_orders,
         COALESCE(SUM(
           CASE WHEN inv.status IN ('sent','overdue','partial') THEN inv.amount_due ELSE 0 END
         ), 0) AS balance_due
       FROM customers c
       LEFT JOIN work_orders wo  ON wo.customer_id = c.id
       LEFT JOIN invoices    inv ON inv.customer_id = c.id
       WHERE ${where}
       GROUP BY c.id
       ORDER BY c.last_name, c.first_name
       LIMIT ? OFFSET ?`,
      [...params, Number(limit), offset]
    );

    // Total sin paginación
    const countParams = [req.user.company_id];
    let countWhere = 'company_id = ? AND is_active = 1';
    if (search) {
      countWhere += ' AND (first_name LIKE ? OR last_name LIKE ? OR email LIKE ? OR phone LIKE ?)';
      const s = `%${search}%`;
      countParams.push(s, s, s, s);
    }
    const [[{ total }]] = await query(
      `SELECT COUNT(*) AS total FROM customers WHERE ${countWhere}`,
      countParams
    );

    res.json({ data: rows, total, page: Number(page), limit: Number(limit) });
  } catch (err) {
    next(err);
  }
});

// ── POST /api/customers ─────────────────────────────────────────────────────
router.post('/', requirePermission('customers', 'rw'), async (req, res, next) => {
  try {
    const { first_name, last_name, email, phone, address, city, state, zip, notes } = req.body;

    if (!first_name || !last_name) {
      return res.status(400).json({ error: 'Nombre y apellido son obligatorios.' });
    }

    const [result] = await query(
      `INSERT INTO customers
         (company_id, first_name, last_name, email, phone, address, city, state, zip, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.company_id, first_name, last_name,
       email || null, phone || null, address || null,
       city || null, state || null, zip || null, notes || null]
    );

    const [[created]] = await query('SELECT * FROM customers WHERE id = ?', [result.insertId]);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

// ── GET /api/customers/:id ──────────────────────────────────────────────────
router.get('/:id', requirePermission('customers', 'r'), async (req, res, next) => {
  try {
    const [[customer]] = await query(
      'SELECT * FROM customers WHERE id = ? AND company_id = ? LIMIT 1',
      [req.params.id, req.user.company_id]
    );
    if (!customer) return res.status(404).json({ error: 'Cliente no encontrado.' });
    res.json(customer);
  } catch (err) {
    next(err);
  }
});

// ── PUT /api/customers/:id ──────────────────────────────────────────────────
router.put('/:id', requirePermission('customers', 'rw'), async (req, res, next) => {
  try {
    const { first_name, last_name, email, phone, address, city, state, zip, notes } = req.body;

    await query(
      `UPDATE customers SET
         first_name=?, last_name=?, email=?, phone=?,
         address=?, city=?, state=?, zip=?, notes=?
       WHERE id = ? AND company_id = ?`,
      [first_name, last_name, email || null, phone || null,
       address || null, city || null, state || null, zip || null, notes || null,
       req.params.id, req.user.company_id]
    );

    const [[updated]] = await query('SELECT * FROM customers WHERE id = ?', [req.params.id]);
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// ── DELETE /api/customers/:id ───────────────────────────────────────────────
router.delete('/:id', requirePermission('customers', 'rw'), async (req, res, next) => {
  try {
    await query(
      'UPDATE customers SET is_active = 0 WHERE id = ? AND company_id = ?',
      [req.params.id, req.user.company_id]
    );
    res.json({ message: 'Cliente desactivado correctamente.' });
  } catch (err) {
    next(err);
  }
});

// ── GET /api/customers/:id/history ─────────────────────────────────────────
router.get('/:id/history', requirePermission('customers', 'r'), async (req, res, next) => {
  try {
    const cid = req.params.id;
    const coid = req.user.company_id;

    const [workOrders] = await query(
      `SELECT
         wo.id, wo.order_number, wo.problem_description,
         wo.intake_date, wo.total_cost,
         rs.display_name AS status,
         CONCAT(t.first_name,' ',t.last_name) AS technician,
         CONCAT(ap.brand,' ',COALESCE(ap.model,'')) AS appliance
       FROM work_orders wo
       JOIN  repair_statuses rs ON rs.id = wo.status_id
       LEFT JOIN technicians   t  ON t.id  = wo.technician_id
       LEFT JOIN appliances    ap ON ap.id = wo.appliance_id
       WHERE wo.customer_id = ? AND wo.company_id = ?
       ORDER BY wo.intake_date DESC`,
      [cid, coid]
    );

    const [invoices] = await query(
      `SELECT id, invoice_number, issue_date, due_date,
              total, amount_paid, amount_due, status
       FROM invoices
       WHERE customer_id = ? AND company_id = ?
       ORDER BY issue_date DESC`,
      [cid, coid]
    );

    const [appliances] = await query(
      `SELECT a.id, a.brand, a.model, a.serial_number,
              a.purchase_date, a.warranty_expires,
              ac.name AS category
       FROM appliances a
       JOIN appliance_categories ac ON ac.id = a.category_id
       WHERE a.customer_id = ?
       ORDER BY a.brand`,
      [cid]
    );

    res.json({ workOrders, invoices, appliances });
  } catch (err) {
    next(err);
  }
});

export default router;
