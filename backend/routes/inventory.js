/**
 * RepairPro - Inventory Routes
 */

import { Router } from 'express';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { query, transaction } from '../services/db.js';

const router = Router();
router.use(authenticate);

router.get('/', requirePermission('inventory', 'r'), async (req, res, next) => {
  try {
    const { search, low_stock } = req.query;
    const params = [req.user.company_id];
    let where = 'company_id = ? AND is_active = 1';

    if (search) {
      where += ' AND (name LIKE ? OR sku LIKE ? OR brand LIKE ?)';
      const s = `%${search}%`;
      params.push(s, s, s);
    }
    if (low_stock === 'true') {
      where += ' AND quantity_on_hand <= reorder_level';
    }

    const [rows] = await query(
      `SELECT * FROM inventory WHERE ${where} ORDER BY name`,
      params
    );
    res.json({ data: rows });
  } catch (err) { next(err); }
});

router.post('/', requirePermission('inventory', 'rw'), async (req, res, next) => {
  try {
    const { sku, name, description, category, brand, unit_cost, sell_price,
            quantity_on_hand, reorder_level, supplier, supplier_part_number, location } = req.body;
    if (!name) return res.status(400).json({ error: 'Part name is required.' });
    if ([unit_cost, sell_price, quantity_on_hand, reorder_level].some(v => Number(v) < 0)) {
      return res.status(400).json({ error: 'Cost, price, quantity, and reorder level cannot be negative.' });
    }

    const [result] = await query(
      `INSERT INTO inventory (company_id, sku, name, description, category, brand,
        unit_cost, sell_price, quantity_on_hand, reorder_level, supplier, supplier_part_number, location)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [req.user.company_id, sku || null, name, description || null, category || null,
       brand || null, unit_cost || 0, sell_price || 0, quantity_on_hand || 0,
       reorder_level !== undefined ? reorder_level : 5, supplier || null, supplier_part_number || null, location || null]
    );
    const [rows] = await query('SELECT * FROM inventory WHERE id = ?', [result.insertId]);
    res.status(201).json(rows[0]);
  } catch (err) { next(err); }
});

router.put('/:id', requirePermission('inventory', 'rw'), async (req, res, next) => {
  try {
    const { name, description, category, brand, unit_cost, sell_price,
            quantity_on_hand, reorder_level, supplier, location } = req.body;
    if ([unit_cost, sell_price, quantity_on_hand, reorder_level].some(v => Number(v) < 0)) {
      return res.status(400).json({ error: 'Cost, price, quantity, and reorder level cannot be negative.' });
    }
    await query(
      `UPDATE inventory SET name=?, description=?, category=?, brand=?, unit_cost=?, sell_price=?,
        quantity_on_hand=?, reorder_level=?, supplier=?, location=?
       WHERE id=? AND company_id=?`,
      [name, description || null, category || null, brand || null, unit_cost || 0,
       sell_price || 0, quantity_on_hand || 0, reorder_level !== undefined ? reorder_level : 5, supplier || null,
       location || null, req.params.id, req.user.company_id]
    );
    const [rows] = await query('SELECT * FROM inventory WHERE id = ? AND company_id = ?',
      [req.params.id, req.user.company_id]);
    if (!rows.length) return res.status(404).json({ error: 'Part not found.' });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

// Adjust stock (in/out/adjustment)
router.post('/:id/adjust', requirePermission('inventory', 'rw'), async (req, res, next) => {
  try {
    const { movement_type, quantity, notes, work_order_id } = req.body;
    const qty = Number(quantity);
    if (!['in','out','adjustment'].includes(movement_type) || !qty || qty < 0) {
      return res.status(400).json({ error: 'Valid movement_type and a positive quantity are required.' });
    }

    // Read, check and write the quantity under one row lock, the same
    // SELECT ... FOR UPDATE pattern as invoice stock: without it, two
    // concurrent adjustments read the same quantity and the second write
    // silently erased the first (confirmed: 8 concurrent outs of 1 took 2).
    const outcome = await transaction(async (conn) => {
      const [rows] = await conn.execute(
        'SELECT quantity_on_hand FROM inventory WHERE id = ? AND company_id = ? FOR UPDATE',
        [req.params.id, req.user.company_id]
      );
      if (!rows.length) return { status: 404, error: 'Part not found.' };

      if (work_order_id) {
        const [workOrderRows] = await conn.execute(
          'SELECT id FROM work_orders WHERE id = ? AND company_id = ?',
          [work_order_id, req.user.company_id]
        );
        if (!workOrderRows.length) return { status: 404, error: 'Work order not found.' };
      }

      let newQty = rows[0].quantity_on_hand;
      if (movement_type === 'in')          newQty += qty;
      else if (movement_type === 'out')    newQty -= qty;
      else                                  newQty  = qty;

      if (newQty < 0) return { status: 400, error: 'Adjustment would result in negative stock.' };

      // company_id again, so this write never depends on the check above.
      await conn.execute('UPDATE inventory SET quantity_on_hand = ? WHERE id = ? AND company_id = ?',
        [newQty, req.params.id, req.user.company_id]);
      await conn.execute(
        `INSERT INTO inventory_movements (inventory_id, work_order_id, user_id, movement_type, quantity, notes)
         VALUES (?,?,?,?,?,?)`,
        [req.params.id, work_order_id || null, req.user.id, movement_type, qty, notes || null]
      );
      return { newQty };
    });

    if (outcome.error) return res.status(outcome.status).json({ error: outcome.error });
    res.json({ quantity_on_hand: outcome.newQty });
  } catch (err) { next(err); }
});

// How far back an unbilled manual out still counts as "maybe the part this
// invoice line is billing". A repair can wait days or weeks for a part, and
// customers collect the device days after it is fixed, so a window of hours
// would miss the usual case. Manual outs are rare next to invoice sales, so
// 30 days stays short; each out is shown with its date for the user to judge.
export const UNBILLED_OUT_WINDOW_DAYS = 30;

// Recent manual 'out' movements of one product that no invoice caused. The
// invoice dialog asks about them when a line picks this product, so a part
// the technician already took out isn't taken out again (see CLAUDE.md, "One
// part can leave stock twice").
router.get('/:id/unbilled-outs', requirePermission('inventory', 'r'), async (req, res, next) => {
  try {
    const [product] = await query('SELECT id FROM inventory WHERE id = ? AND company_id = ?',
      [req.params.id, req.user.company_id]);
    if (!product.length) return res.status(404).json({ error: 'Part not found.' });

    const [rows] = await query(
      `SELECT m.id, m.quantity, m.notes, m.created_at, wo.order_number,
              CONCAT(u.first_name, ' ', u.last_name) AS user_name
       FROM inventory_movements m
       JOIN inventory i ON i.id = m.inventory_id AND i.company_id = ?
       LEFT JOIN work_orders wo ON wo.id = m.work_order_id AND wo.company_id = ?
       LEFT JOIN users u ON u.id = m.user_id AND u.company_id = ?
       WHERE m.inventory_id = ? AND m.movement_type = 'out' AND m.invoice_id IS NULL
         AND m.created_at >= NOW() - INTERVAL ${UNBILLED_OUT_WINDOW_DAYS} DAY
       ORDER BY m.created_at DESC, m.id DESC
       LIMIT 10`,
      [req.user.company_id, req.user.company_id, req.user.company_id, req.params.id]
    );
    res.json({ window_days: UNBILLED_OUT_WINDOW_DAYS, data: rows });
  } catch (err) { next(err); }
});

export default router;
