/**
 * RepairPro - Public (no login) Routes
 * GET /api/public/track/:token
 *
 * Read by the customer-facing status page (frontend/track.html). The token
 * is the only credential, so the response carries no prices, no internal
 * notes and no customer contact details -- only what the shop would tell
 * the customer on the phone.
 */

import { Router } from 'express';
import { query } from '../services/db.js';
import { parseTrackingToken } from '../services/tracking.js';

const router = Router();

router.get('/track/:token', async (req, res, next) => {
  try {
    const workOrderId = parseTrackingToken(req.params.token);
    if (!workOrderId) return res.status(404).json({ error: 'Order not found.' });

    const [rows] = await query(
      `SELECT wo.id, wo.company_id, wo.order_number, wo.intake_date, wo.estimated_completion,
              rs.name AS status_key, rs.display_name AS status_label, rs.sort_order AS status_order,
              c.first_name AS customer_first_name,
              ac.brand, ac.model, acat.name AS category,
              comp.name AS company_name, comp.phone AS company_phone,
              comp.email AS company_email, comp.language
       FROM work_orders wo
       JOIN repair_statuses rs ON rs.id = wo.status_id
       JOIN customers c ON c.id = wo.customer_id
       JOIN companies comp ON comp.id = wo.company_id
       LEFT JOIN appliances ac ON ac.id = wo.appliance_id
       LEFT JOIN appliance_categories acat ON acat.id = ac.category_id
       WHERE wo.id = ?`,
      [workOrderId]
    );
    const wo = rows[0];
    if (!wo) return res.status(404).json({ error: 'Order not found.' });

    const [statuses] = await query(
      'SELECT name, display_name, sort_order FROM repair_statuses WHERE company_id = ? ORDER BY sort_order',
      [wo.company_id]
    );
    const [notes] = await query(
      `SELECT note, created_at FROM repair_notes
       WHERE work_order_id = ? AND is_customer_visible = 1
       ORDER BY created_at DESC`,
      [wo.id]
    );

    // "Cancelled" is only a step when it is where the order actually is.
    const steps = statuses
      .filter(s => s.name !== 'cancelled' || s.name === wo.status_key)
      .map(s => ({
        key: s.name,
        label: s.display_name,
        state: s.name === wo.status_key ? 'current' : (s.sort_order < wo.status_order ? 'done' : 'upcoming')
      }));

    res.json({
      orderNumber: wo.order_number,
      customerFirstName: wo.customer_first_name,
      item: [wo.brand, wo.model].filter(Boolean).join(' ') || null,
      category: wo.category,
      intakeDate: wo.intake_date,
      estimatedCompletion: wo.estimated_completion,
      status: { key: wo.status_key, label: wo.status_label },
      steps,
      updates: notes.map(n => ({ note: n.note, date: n.created_at })),
      company: { name: wo.company_name, phone: wo.company_phone, email: wo.company_email, language: wo.language }
    });
  } catch (err) { next(err); }
});

export default router;
