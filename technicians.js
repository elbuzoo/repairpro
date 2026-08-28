/**
 * RepairPro — Rutas de Técnicos
 *
 * GET  /api/technicians      → Listar técnicos con estadísticas
 * POST /api/technicians      → Crear técnico
 * PUT  /api/technicians/:id  → Actualizar técnico
 */

import { Router }                        from 'express';
import { query }                         from '../services/db.js';
import { authenticate, requirePermission } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

// ── GET /api/technicians ────────────────────────────────────────────────────
router.get('/', requirePermission('technicians', 'r'), async (req, res, next) => {
  try {
    const [rows] = await query(
      `SELECT
         t.*,
         COUNT(DISTINCT wo.id) AS total_jobs,
         SUM(CASE WHEN rs.name = 'delivered' THEN 1 ELSE 0 END)                        AS completed_jobs,
         SUM(CASE WHEN rs.name NOT IN ('delivered','cancelled') THEN 1 ELSE 0 END)      AS active_jobs
       FROM technicians t
       LEFT JOIN work_orders    wo ON wo.technician_id = t.id
       LEFT JOIN repair_statuses rs ON rs.id = wo.status_id
       WHERE t.company_id = ? AND t.is_active = 1
       GROUP BY t.id
       ORDER BY t.first_name`,
      [req.user.company_id]
    );

    // Parsea especialidades (JSON almacenado como string)
    const data = rows.map(t => ({
      ...t,
      specializations: (() => {
        try {
          return typeof t.specializations === 'string'
            ? JSON.parse(t.specializations)
            : (t.specializations || []);
        } catch { return []; }
      })(),
    }));

    res.json({ data });
  } catch (err) {
    next(err);
  }
});

// ── POST /api/technicians ───────────────────────────────────────────────────
router.post('/', requirePermission('technicians', 'r'), async (req, res, next) => {
  try {
    const {
      first_name, last_name, email, phone,
      specializations = [], commission_rate = 0, notes,
    } = req.body;

    if (!first_name || !last_name) {
      return res.status(400).json({ error: 'Nombre y apellido son obligatorios.' });
    }

    const [result] = await query(
      `INSERT INTO technicians
         (company_id, first_name, last_name, email, phone, specializations, commission_rate, notes)
       VALUES (?,?,?,?,?,?,?,?)`,
      [req.user.company_id, first_name, last_name,
       email || null, phone || null,
       JSON.stringify(specializations),
       Number(commission_rate) || 0,
       notes || null]
    );

    const [[created]] = await query('SELECT * FROM technicians WHERE id = ?', [result.insertId]);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

// ── PUT /api/technicians/:id ────────────────────────────────────────────────
router.put('/:id', requirePermission('technicians', 'r'), async (req, res, next) => {
  try {
    const {
      first_name, last_name, email, phone,
      specializations, commission_rate, notes,
    } = req.body;

    await query(
      `UPDATE technicians SET
         first_name=?, last_name=?, email=?, phone=?,
         specializations=?, commission_rate=?, notes=?
       WHERE id = ? AND company_id = ?`,
      [first_name, last_name,
       email || null, phone || null,
       JSON.stringify(specializations || []),
       Number(commission_rate) || 0,
       notes || null,
       req.params.id, req.user.company_id]
    );

    const [[updated]] = await query('SELECT * FROM technicians WHERE id = ?', [req.params.id]);
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

export default router;
