/**
 * RepairPro - Work Order Routes
 */

import { Router } from 'express';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { query } from '../services/db.js';
import { sendMail } from '../services/mailer.js';
import { trackingPath } from '../services/tracking.js';
import { appUrl } from '../services/passwordTokens.js';
import { translator } from '../services/i18n.js';

const router = Router();
router.use(authenticate);

// ── List work orders ───────────────────────────────────────────────────────────
router.get('/', requirePermission('work_orders', 'r'), async (req, res, next) => {
  try {
    const { status, technician_id, search, stale, page = 1, limit = 25 } = req.query;
    // LIMIT/OFFSET are interpolated rather than bound: mysql2 cannot send them
    // over MySQL 8's binary protocol (Incorrect arguments to
    // mysqld_stmt_execute). Both are coerced to integers, so this is safe.
    const lim = Math.min(Math.max(parseInt(limit, 10) || 25, 1), 100);
    const off = Math.max((parseInt(page, 10) || 1) - 1, 0) * lim;
    const params = [req.user.company_id];
    let where = 'wo.company_id = ?';

    if (status) { where += ' AND rs.name = ?'; params.push(status); }
    if (technician_id) { where += ' AND wo.technician_id = ?'; params.push(technician_id); }
    // Still open more than a week after intake (same rule as the dashboard count).
    if (stale === 'true') {
      where += ` AND rs.name NOT IN ('delivered','cancelled') AND wo.intake_date < CURDATE() - INTERVAL 7 DAY`;
    }
    if (search) {
      where += ` AND (wo.order_number LIKE ? OR c.first_name LIKE ? OR c.last_name LIKE ?)`;
      const s = `%${search}%`;
      params.push(s, s, s);
    }

    const [rows] = await query(
      `SELECT wo.id, wo.order_number, wo.intake_date, wo.priority,
              wo.problem_description, wo.labor_cost, wo.parts_cost, wo.total_cost,
              rs.name AS status_key, rs.display_name AS status, rs.color AS status_color,
              CONCAT(c.first_name,' ',c.last_name) AS customer_name, c.phone AS customer_phone,
              CONCAT(t.first_name,' ',t.last_name) AS technician_name,
              ac.brand AS appliance_brand, ac.model AS appliance_model,
              acat.name AS appliance_category
       FROM work_orders wo
       JOIN repair_statuses rs ON rs.id = wo.status_id
       JOIN customers c ON c.id = wo.customer_id
       LEFT JOIN technicians t ON t.id = wo.technician_id
       LEFT JOIN appliances ac ON ac.id = wo.appliance_id
       LEFT JOIN appliance_categories acat ON acat.id = ac.category_id
       WHERE ${where}
       ORDER BY FIELD(wo.priority,'urgent','high','normal','low'), wo.intake_date DESC
       LIMIT ${lim} OFFSET ${off}`,
      params
    );

    res.json({ data: rows });
  } catch (err) { next(err); }
});

// ── List statuses (company-scoped) ──────────────────────────────────────────────
router.get('/statuses', requirePermission('work_orders', 'r'), async (req, res, next) => {
  try {
    const [rows] = await query(
      'SELECT id, name AS `key`, display_name AS label, color, sort_order FROM repair_statuses WHERE company_id = ? ORDER BY sort_order',
      [req.user.company_id]
    );
    res.json({ data: rows });
  } catch (err) { next(err); }
});

// ── Create work order ──────────────────────────────────────────────────────────
router.post('/', requirePermission('work_orders', 'rw'), async (req, res, next) => {
  try {
    const {
      customer_id, appliance_id, technician_id, problem_description,
      priority = 'normal', intake_date, estimated_completion, customer_notes
    } = req.body;

    if (!customer_id || !problem_description) {
      return res.status(400).json({ error: 'Customer and problem description are required.' });
    }

    const [customerRows] = await query(
      'SELECT id FROM customers WHERE id = ? AND company_id = ?',
      [customer_id, req.user.company_id]
    );
    if (!customerRows.length) return res.status(404).json({ error: 'Customer not found.' });

    if (appliance_id) {
      const [applianceRows] = await query(
        `SELECT a.id FROM appliances a JOIN customers c ON c.id = a.customer_id
         WHERE a.id = ? AND c.company_id = ?`,
        [appliance_id, req.user.company_id]
      );
      if (!applianceRows.length) return res.status(404).json({ error: 'Appliance not found.' });
    }

    if (technician_id) {
      const [technicianRows] = await query(
        'SELECT id FROM technicians WHERE id = ? AND company_id = ?',
        [technician_id, req.user.company_id]
      );
      if (!technicianRows.length) return res.status(404).json({ error: 'Technician not found.' });
    }

    const [initialStatusRows] = await query(
      'SELECT id FROM repair_statuses WHERE company_id = ? ORDER BY sort_order LIMIT 1',
      [req.user.company_id]
    );
    if (!initialStatusRows.length) {
      return res.status(500).json({ error: 'No work order statuses configured for this company.' });
    }
    const initialStatusId = initialStatusRows[0].id;

    // Generate order number: WO-YYYY-NNNN
    const year = new Date().getFullYear();
    // Sequence comes from the numbers already issued this year, not from
    // intake dates: a backdated order would otherwise go uncounted and every
    // later order would be handed the same number (409 on each create).
    const [countRows] = await query(
      `SELECT COALESCE(MAX(CAST(SUBSTRING_INDEX(order_number, '-', -1) AS UNSIGNED)), 0) AS last
       FROM work_orders WHERE company_id = ? AND order_number LIKE ?`,
      [req.user.company_id, `WO-${year}-%`]
    );
    const seq = String(Number(countRows[0].last) + 1).padStart(4, '0');
    const orderNumber = `WO-${year}-${seq}`;

    const [result] = await query(
      `INSERT INTO work_orders
        (order_number, company_id, customer_id, appliance_id, technician_id, status_id,
         problem_description, priority, intake_date, estimated_completion, customer_notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [orderNumber, req.user.company_id, customer_id, appliance_id || null,
       technician_id || null, initialStatusId, problem_description, priority,
       intake_date || new Date().toISOString().split('T')[0],
       estimated_completion || null, customer_notes || null, req.user.id]
    );

    await query(
      `INSERT INTO repair_notes (work_order_id, user_id, note, is_customer_visible)
       VALUES (?, ?, 'Work order created.', 0)`,
      [result.insertId, req.user.id]
    );

    const [rows] = await query('SELECT * FROM work_orders WHERE id = ?', [result.insertId]);
    res.status(201).json(rows[0]);
  } catch (err) { next(err); }
});

// ── Get single work order ──────────────────────────────────────────────────────
router.get('/:id', requirePermission('work_orders', 'r'), async (req, res, next) => {
  try {
    const [rows] = await query(
      `SELECT wo.*, rs.name AS status_key, rs.display_name AS status, rs.color AS status_color,
              CONCAT(c.first_name,' ',c.last_name) AS customer_name, c.phone AS customer_phone,
              c.email AS customer_email, c.address AS customer_address,
              CONCAT(t.first_name,' ',t.last_name) AS technician_name, t.phone AS tech_phone,
              ac.brand, ac.model, ac.serial_number, ac.warranty_expires,
              acat.name AS appliance_category
       FROM work_orders wo
       JOIN repair_statuses rs ON rs.id = wo.status_id
       JOIN customers c ON c.id = wo.customer_id
       LEFT JOIN technicians t ON t.id = wo.technician_id
       LEFT JOIN appliances ac ON ac.id = wo.appliance_id
       LEFT JOIN appliance_categories acat ON acat.id = ac.category_id
       WHERE wo.id = ? AND wo.company_id = ?`,
      [req.params.id, req.user.company_id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Work order not found.' });

    const [notes] = await query(
      `SELECT rn.*, CONCAT(u.first_name,' ',u.last_name) AS author
       FROM repair_notes rn
       LEFT JOIN users u ON u.id = rn.user_id
       WHERE rn.work_order_id = ?
       ORDER BY rn.created_at ASC`,
      [req.params.id]
    );

    res.json({ ...rows[0], notes, tracking_path: trackingPath(rows[0].id) });
  } catch (err) { next(err); }
});

// ── Email the customer their tracking link ─────────────────────────────────────
router.post('/:id/send-tracking', requirePermission('work_orders', 'rw'), async (req, res, next) => {
  try {
    const [rows] = await query(
      `SELECT wo.id, wo.order_number, c.first_name, c.email AS customer_email,
              comp.name AS company_name, comp.email AS company_email, comp.phone AS company_phone,
              comp.language
       FROM work_orders wo
       JOIN customers c ON c.id = wo.customer_id
       JOIN companies comp ON comp.id = wo.company_id
       WHERE wo.id = ? AND wo.company_id = ?`,
      [req.params.id, req.user.company_id]
    );
    const wo = rows[0];
    if (!wo) return res.status(404).json({ error: 'Work order not found.' });
    if (!wo.customer_email) {
      return res.status(400).json({ error: 'This customer has no email address on file.' });
    }

    const t = translator(wo.language);
    try {
      await sendMail({
        to: wo.customer_email,
        replyTo: wo.company_email || undefined,
        subject: t('emails.trackingSubject', { number: wo.order_number, company: wo.company_name }),
        text: `${t('emails.greeting', { name: wo.first_name })}\n\n` +
              `${t('emails.trackingIntro', { number: wo.order_number })}\n` +
              `${appUrl()}${trackingPath(wo.id)}\n\n` +
              (wo.company_phone ? t('emails.questionsReplyOrCall', { phone: wo.company_phone }) : t('emails.questionsReply')) + '\n\n' +
              `${wo.company_name}`
      });
    } catch (err) {
      console.error('[work-orders] Failed to email tracking link:', err.message);
      return res.status(502).json({ error: 'The email could not be sent. Check the email settings and try again.' });
    }
    res.json({ message: 'Tracking link emailed.', to: wo.customer_email });
  } catch (err) { next(err); }
});

// ── Update work order ──────────────────────────────────────────────────────────
router.put('/:id', requirePermission('work_orders', 'rw'), async (req, res, next) => {
  try {
    const {
      technician_id, status_id, diagnosis, labor_cost, parts_cost,
      estimated_completion, completed_date, priority, internal_notes, customer_notes
    } = req.body;

    if (Number(labor_cost) < 0 || Number(parts_cost) < 0) {
      return res.status(400).json({ error: 'Labor cost and parts cost cannot be negative.' });
    }

    const [statusRows] = await query(
      'SELECT id FROM repair_statuses WHERE id = ? AND company_id = ?',
      [status_id, req.user.company_id]
    );
    if (!statusRows.length) return res.status(404).json({ error: 'Status not found.' });

    if (technician_id) {
      const [technicianRows] = await query(
        'SELECT id FROM technicians WHERE id = ? AND company_id = ?',
        [technician_id, req.user.company_id]
      );
      if (!technicianRows.length) return res.status(404).json({ error: 'Technician not found.' });
    }

    const total = (Number(labor_cost) || 0) + (Number(parts_cost) || 0);

    await query(
      `UPDATE work_orders SET
        technician_id=?, status_id=?, diagnosis=?, labor_cost=?, parts_cost=?, total_cost=?,
        estimated_completion=?, completed_date=?, priority=?, internal_notes=?, customer_notes=?
       WHERE id=? AND company_id=?`,
      [technician_id || null, status_id, diagnosis || null, Number(labor_cost) || 0,
       Number(parts_cost) || 0, total, estimated_completion || null,
       completed_date || null, priority || 'normal',
       internal_notes || null, customer_notes || null,
       req.params.id, req.user.company_id]
    );

    const [rows] = await query('SELECT * FROM work_orders WHERE id = ? AND company_id = ?',
      [req.params.id, req.user.company_id]);
    if (!rows.length) return res.status(404).json({ error: 'Work order not found.' });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

// ── Update status only ─────────────────────────────────────────────────────────
router.patch('/:id/status', requirePermission('work_orders', 'rw'), async (req, res, next) => {
  try {
    const { status_id, note } = req.body;

    const [statusRows] = await query(
      'SELECT id FROM repair_statuses WHERE id = ? AND company_id = ?',
      [status_id, req.user.company_id]
    );
    if (!statusRows.length) return res.status(404).json({ error: 'Status not found.' });

    const [result] = await query('UPDATE work_orders SET status_id = ? WHERE id = ? AND company_id = ?',
      [status_id, req.params.id, req.user.company_id]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Work order not found.' });

    if (note) {
      await query(
        `INSERT INTO repair_notes (work_order_id, user_id, note) VALUES (?, ?, ?)`,
        [req.params.id, req.user.id, note]
      );
    }
    res.json({ message: 'Status updated.' });
  } catch (err) { next(err); }
});

// ── Add repair note ────────────────────────────────────────────────────────────
router.post('/:id/notes', requirePermission('work_orders', 'rw'), async (req, res, next) => {
  try {
    const { note, is_customer_visible = false } = req.body;
    if (!note) return res.status(400).json({ error: 'Note content required.' });

    const [woRows] = await query(
      'SELECT id FROM work_orders WHERE id = ? AND company_id = ?',
      [req.params.id, req.user.company_id]
    );
    if (!woRows.length) return res.status(404).json({ error: 'Work order not found.' });

    const [result] = await query(
      `INSERT INTO repair_notes (work_order_id, user_id, note, is_customer_visible)
       VALUES (?, ?, ?, ?)`,
      [req.params.id, req.user.id, note, is_customer_visible ? 1 : 0]
    );

    const [rows] = await query(
      `SELECT rn.*, CONCAT(u.first_name,' ',u.last_name) AS author
       FROM repair_notes rn LEFT JOIN users u ON u.id = rn.user_id
       WHERE rn.id = ?`,
      [result.insertId]
    );
    res.status(201).json(rows[0]);
  } catch (err) { next(err); }
});

export default router;
