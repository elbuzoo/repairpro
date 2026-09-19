/**
 * RepairPro - Inventory Routes
 */

import { Router } from 'express';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { query } from '../services/db.js';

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

    const [rows] = await query('SELECT * FROM inventory WHERE id = ? AND company_id = ?',
      [req.params.id, req.user.company_id]);
    if (!rows.length) return res.status(404).json({ error: 'Part not found.' });

    if (work_order_id) {
      const [workOrderRows] = await query(
        'SELECT id FROM work_orders WHERE id = ? AND company_id = ?',
        [work_order_id, req.user.company_id]
      );
      if (!workOrderRows.length) return res.status(404).json({ error: 'Work order not found.' });
    }

    let newQty = rows[0].quantity_on_hand;
    if (movement_type === 'in')          newQty += qty;
    else if (movement_type === 'out')    newQty -= qty;
    else                                  newQty  = qty;

    if (newQty < 0) {
      return res.status(400).json({ error: 'Adjustment would result in negative stock.' });
    }

    await query('UPDATE inventory SET quantity_on_hand = ? WHERE id = ?', [newQty, req.params.id]);
    await query(
      `INSERT INTO inventory_movements (inventory_id, work_order_id, user_id, movement_type, quantity, notes)
       VALUES (?,?,?,?,?,?)`,
      [req.params.id, work_order_id || null, req.user.id, movement_type, qty, notes || null]
    );

    res.json({ quantity_on_hand: newQty });
  } catch (err) { next(err); }
});

export default router;
