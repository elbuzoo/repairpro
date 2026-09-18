import { Router } from 'express';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { query } from '../services/db.js';

const router = Router();
router.use(authenticate);

router.get('/', requirePermission('technicians', 'r'), async (req, res, next) => {
  try {
    const [rows] = await query(
      `SELECT t.*,
              COUNT(DISTINCT wo.id) AS total_jobs,
              SUM(CASE WHEN rs.name='delivered' THEN 1 ELSE 0 END) AS completed_jobs,
              SUM(CASE WHEN rs.name NOT IN ('delivered','cancelled') THEN 1 ELSE 0 END) AS active_jobs
       FROM technicians t
       LEFT JOIN work_orders wo ON wo.technician_id=t.id
       LEFT JOIN repair_statuses rs ON rs.id=wo.status_id
       WHERE t.company_id=? AND t.is_active=1
       GROUP BY t.id ORDER BY t.first_name`,
      [req.user.company_id]
    );
    res.json({ data: rows });
  } catch (err) { next(err); }
});

router.post('/', requirePermission('technicians', 'rw'), async (req, res, next) => {
  try {
    const { first_name, last_name, email, phone, specializations, commission_rate, notes } = req.body;
    if (!first_name || !last_name) return res.status(400).json({ error: 'Name required.' });

    const [result] = await query(
      `INSERT INTO technicians (company_id, first_name, last_name, email, phone, specializations, commission_rate, notes)
       VALUES (?,?,?,?,?,?,?,?)`,
      [req.user.company_id, first_name, last_name, email || null, phone || null,
       JSON.stringify(specializations || []), commission_rate || 0, notes || null]
    );
    const [rows] = await query('SELECT * FROM technicians WHERE id = ?', [result.insertId]);
    res.status(201).json(rows[0]);
  } catch (err) { next(err); }
});

router.put('/:id', requirePermission('technicians', 'rw'), async (req, res, next) => {
  try {
    const { first_name, last_name, email, phone, specializations, commission_rate, notes } = req.body;
    await query(
      `UPDATE technicians SET first_name=?, last_name=?, email=?, phone=?,
        specializations=?, commission_rate=?, notes=?
       WHERE id=? AND company_id=?`,
      [first_name, last_name, email || null, phone || null,
       JSON.stringify(specializations || []), commission_rate || 0, notes || null,
       req.params.id, req.user.company_id]
    );
    const [rows] = await query('SELECT * FROM technicians WHERE id = ? AND company_id = ?',
      [req.params.id, req.user.company_id]);
    if (!rows.length) return res.status(404).json({ error: 'Technician not found.' });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

export default router;
