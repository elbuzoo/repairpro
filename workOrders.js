/**
 * RepairPro — Rutas de Órdenes de Trabajo
 *
 * GET    /api/work-orders             → Listar (filtros: status, technician_id, search)
 * POST   /api/work-orders             → Crear orden
 * GET    /api/work-orders/:id         → Detalle con notas
 * PUT    /api/work-orders/:id         → Actualizar diagnóstico, costos, técnico
 * PATCH  /api/work-orders/:id/status  → Cambiar solo el estado
 * POST   /api/work-orders/:id/notes   → Agregar nota de actividad
 */

import { Router }                        from 'express';
import { query }                         from '../services/db.js';
import { authenticate, requirePermission } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

// ── GET /api/work-orders ────────────────────────────────────────────────────
router.get('/', requirePermission('work_orders', 'r'), async (req, res, next) => {
  try {
    const { status, technician_id, search, page = 1, limit = 50 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);
    const params = [req.user.company_id];
    let where = 'wo.company_id = ?';

    if (status)        { where += ' AND rs.name = ?';          params.push(status); }
    if (technician_id) { where += ' AND wo.technician_id = ?'; params.push(technician_id); }
    if (search) {
      where += ' AND (wo.order_number LIKE ? OR c.first_name LIKE ? OR c.last_name LIKE ?)';
      const s = `%${search}%`;
      params.push(s, s, s);
    }

    const [rows] = await query(
      `SELECT
         wo.id, wo.order_number, wo.intake_date, wo.priority,
         wo.problem_description, wo.labor_cost, wo.parts_cost, wo.total_cost,
         wo.technician_id, wo.customer_id, wo.appliance_id,
         rs.name        AS status_key,
         rs.display_name AS status,
         rs.color       AS status_color,
         CONCAT(c.first_name,' ',c.last_name) AS customer_name,
         c.phone        AS customer_phone,
         CONCAT(t.first_name,' ',t.last_name) AS technician_name,
         ap.brand       AS appliance_brand,
         ap.model       AS appliance_model,
         acat.name      AS appliance_category
       FROM work_orders wo
       JOIN  repair_statuses     rs   ON rs.id   = wo.status_id
       JOIN  customers           c    ON c.id    = wo.customer_id
       LEFT JOIN technicians     t    ON t.id    = wo.technician_id
       LEFT JOIN appliances      ap   ON ap.id   = wo.appliance_id
       LEFT JOIN appliance_categories acat ON acat.id = ap.category_id
       WHERE ${where}
       ORDER BY
         FIELD(wo.priority,'urgent','high','normal','low'),
         wo.intake_date DESC
       LIMIT ? OFFSET ?`,
      [...params, Number(limit), offset]
    );

    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

// ── POST /api/work-orders ───────────────────────────────────────────────────
router.post('/', requirePermission('work_orders', 'rw'), async (req, res, next) => {
  try {
    const {
      customer_id, appliance_id, technician_id,
      problem_description, priority = 'normal',
      intake_date, estimated_completion, customer_notes,
    } = req.body;

    if (!customer_id || !problem_description) {
      return res.status(400).json({
        error: 'customer_id y problem_description son obligatorios.',
      });
    }

    // Genera número de orden: WO-YYYY-NNNN
    const year = new Date().getFullYear();
    const [[{ cnt }]] = await query(
      `SELECT COUNT(*) AS cnt FROM work_orders
       WHERE company_id = ? AND YEAR(intake_date) = ?`,
      [req.user.company_id, year]
    );
    const orderNumber = `WO-${year}-${String(Number(cnt) + 1).padStart(4, '0')}`;

    const today = new Date().toISOString().split('T')[0];

    const [result] = await query(
      `INSERT INTO work_orders
         (order_number, company_id, customer_id, appliance_id, technician_id,
          status_id, problem_description, priority, intake_date,
          estimated_completion, customer_notes, created_by)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`,
      [orderNumber, req.user.company_id, customer_id,
       appliance_id || null, technician_id || null,
       problem_description, priority,
       intake_date || today,
       estimated_completion || null, customer_notes || null,
       req.user.id]
    );

    // Nota de actividad automática
    await query(
      `INSERT INTO repair_notes (work_order_id, user_id, note, is_customer_visible)
       VALUES (?, ?, 'Orden de trabajo creada.', 0)`,
      [result.insertId, req.user.id]
    );

    const [[created]] = await query(
      'SELECT * FROM work_orders WHERE id = ?',
      [result.insertId]
    );
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

// ── GET /api/work-orders/:id ────────────────────────────────────────────────
router.get('/:id', requirePermission('work_orders', 'r'), async (req, res, next) => {
  try {
    const [[wo]] = await query(
      `SELECT
         wo.*,
         rs.name        AS status_key,
         rs.display_name AS status,
         rs.color       AS status_color,
         rs.id          AS status_id,
         CONCAT(c.first_name,' ',c.last_name) AS customer_name,
         c.phone        AS customer_phone,
         c.email        AS customer_email,
         c.address      AS customer_address,
         CONCAT(t.first_name,' ',t.last_name) AS technician_name,
         t.phone        AS tech_phone,
         ap.brand, ap.model, ap.serial_number, ap.warranty_expires,
         acat.name      AS appliance_category
       FROM work_orders wo
       JOIN  repair_statuses     rs   ON rs.id   = wo.status_id
       JOIN  customers           c    ON c.id    = wo.customer_id
       LEFT JOIN technicians     t    ON t.id    = wo.technician_id
       LEFT JOIN appliances      ap   ON ap.id   = wo.appliance_id
       LEFT JOIN appliance_categories acat ON acat.id = ap.category_id
       WHERE wo.id = ? AND wo.company_id = ?
       LIMIT 1`,
      [req.params.id, req.user.company_id]
    );

    if (!wo) return res.status(404).json({ error: 'Orden de trabajo no encontrada.' });

    const [notes] = await query(
      `SELECT rn.*, CONCAT(u.first_name,' ',u.last_name) AS author
       FROM repair_notes rn
       LEFT JOIN users u ON u.id = rn.user_id
       WHERE rn.work_order_id = ?
       ORDER BY rn.created_at ASC`,
      [req.params.id]
    );

    res.json({ ...wo, notes });
  } catch (err) {
    next(err);
  }
});

// ── PUT /api/work-orders/:id ────────────────────────────────────────────────
router.put('/:id', requirePermission('work_orders', 'rw'), async (req, res, next) => {
  try {
    const {
      technician_id, status_id, diagnosis,
      labor_cost, parts_cost,
      estimated_completion, completed_date,
      priority, internal_notes, customer_notes,
    } = req.body;

    const total = (Number(labor_cost) || 0) + (Number(parts_cost) || 0);

    await query(
      `UPDATE work_orders SET
         technician_id=?, status_id=?, diagnosis=?,
         labor_cost=?, parts_cost=?, total_cost=?,
         estimated_completion=?, completed_date=?,
         priority=?, internal_notes=?, customer_notes=?
       WHERE id = ? AND company_id = ?`,
      [technician_id || null, status_id, diagnosis || null,
       Number(labor_cost) || 0, Number(parts_cost) || 0, total,
       estimated_completion || null, completed_date || null,
       priority || 'normal', internal_notes || null, customer_notes || null,
       req.params.id, req.user.company_id]
    );

    const [[updated]] = await query(
      'SELECT * FROM work_orders WHERE id = ?',
      [req.params.id]
    );
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// ── PATCH /api/work-orders/:id/status ──────────────────────────────────────
router.patch('/:id/status', requirePermission('work_orders', 'rw'), async (req, res, next) => {
  try {
    const { status_id, note } = req.body;

    if (!status_id) {
      return res.status(400).json({ error: 'status_id es obligatorio.' });
    }

    await query(
      'UPDATE work_orders SET status_id = ? WHERE id = ? AND company_id = ?',
      [status_id, req.params.id, req.user.company_id]
    );

    if (note) {
      await query(
        `INSERT INTO repair_notes (work_order_id, user_id, note, is_customer_visible)
         VALUES (?, ?, ?, 0)`,
        [req.params.id, req.user.id, note]
      );
    }

    res.json({ message: 'Estado actualizado correctamente.' });
  } catch (err) {
    next(err);
  }
});

// ── POST /api/work-orders/:id/notes ────────────────────────────────────────
router.post('/:id/notes', requirePermission('work_orders', 'rw'), async (req, res, next) => {
  try {
    const { note, is_customer_visible = false } = req.body;

    if (!note || !note.trim()) {
      return res.status(400).json({ error: 'El contenido de la nota es obligatorio.' });
    }

    const [result] = await query(
      `INSERT INTO repair_notes (work_order_id, user_id, note, is_customer_visible)
       VALUES (?, ?, ?, ?)`,
      [req.params.id, req.user.id, note.trim(), is_customer_visible ? 1 : 0]
    );

    const [[created]] = await query(
      `SELECT rn.*, CONCAT(u.first_name,' ',u.last_name) AS author
       FROM repair_notes rn
       LEFT JOIN users u ON u.id = rn.user_id
       WHERE rn.id = ?`,
      [result.insertId]
    );

    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

export default router;
