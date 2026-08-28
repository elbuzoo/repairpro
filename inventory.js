/**
 * RepairPro — Rutas de Inventario
 *
 * GET  /api/inventory            → Listar partes (search, low_stock)
 * POST /api/inventory            → Agregar parte
 * PUT  /api/inventory/:id        → Actualizar parte
 * POST /api/inventory/:id/adjust → Ajuste de stock (in/out/adjustment)
 */

import { Router }                        from 'express';
import { query }                         from '../services/db.js';
import { authenticate, requirePermission } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

// ── GET /api/inventory ──────────────────────────────────────────────────────
router.get('/', requirePermission('inventory', 'r'), async (req, res, next) => {
  try {
    const { search, low_stock } = req.query;
    const params = [req.user.company_id];
    let where = 'company_id = ? AND is_active = 1';

    if (search) {
      where += ' AND (name LIKE ? OR sku LIKE ? OR brand LIKE ? OR category LIKE ?)';
      const s = `%${search}%`;
      params.push(s, s, s, s);
    }
    if (low_stock === 'true') {
      where += ' AND quantity_on_hand <= reorder_level';
    }

    const [rows] = await query(
      `SELECT * FROM inventory WHERE ${where} ORDER BY name ASC`,
      params
    );

    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

// ── POST /api/inventory ─────────────────────────────────────────────────────
router.post('/', requirePermission('inventory', 'rw'), async (req, res, next) => {
  try {
    const {
      sku, name, description, category, brand,
      unit_cost, sell_price, quantity_on_hand,
      reorder_level, supplier, supplier_part_number, location,
    } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'El nombre de la parte es obligatorio.' });
    }

    const [result] = await query(
      `INSERT INTO inventory
         (company_id, sku, name, description, category, brand,
          unit_cost, sell_price, quantity_on_hand, reorder_level,
          supplier, supplier_part_number, location)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [req.user.company_id,
       sku || null, name,
       description || null, category || null, brand || null,
       Number(unit_cost) || 0, Number(sell_price) || 0,
       Number(quantity_on_hand) || 0, Number(reorder_level) || 5,
       supplier || null, supplier_part_number || null, location || null]
    );

    const [[created]] = await query('SELECT * FROM inventory WHERE id = ?', [result.insertId]);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

// ── PUT /api/inventory/:id ──────────────────────────────────────────────────
router.put('/:id', requirePermission('inventory', 'rw'), async (req, res, next) => {
  try {
    const {
      name, description, category, brand,
      unit_cost, sell_price, quantity_on_hand,
      reorder_level, supplier, location,
    } = req.body;

    await query(
      `UPDATE inventory SET
         name=?, description=?, category=?, brand=?,
         unit_cost=?, sell_price=?, quantity_on_hand=?,
         reorder_level=?, supplier=?, location=?
       WHERE id = ? AND company_id = ?`,
      [name, description || null, category || null, brand || null,
       Number(unit_cost) || 0, Number(sell_price) || 0,
       Number(quantity_on_hand) || 0, Number(reorder_level) || 5,
       supplier || null, location || null,
       req.params.id, req.user.company_id]
    );

    const [[updated]] = await query('SELECT * FROM inventory WHERE id = ?', [req.params.id]);
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// ── POST /api/inventory/:id/adjust ─────────────────────────────────────────
router.post('/:id/adjust', requirePermission('inventory', 'rw'), async (req, res, next) => {
  try {
    const { movement_type, quantity, notes, work_order_id } = req.body;

    const validTypes = ['in', 'out', 'adjustment'];
    if (!validTypes.includes(movement_type)) {
      return res.status(400).json({
        error: `movement_type debe ser: ${validTypes.join(', ')}`,
      });
    }

    const qty = Number(quantity);
    if (!qty || qty <= 0) {
      return res.status(400).json({ error: 'quantity debe ser un número positivo.' });
    }

    const [[part]] = await query(
      'SELECT id, quantity_on_hand FROM inventory WHERE id = ? AND company_id = ? LIMIT 1',
      [req.params.id, req.user.company_id]
    );

    if (!part) {
      return res.status(404).json({ error: 'Parte no encontrada.' });
    }

    let newQty = Number(part.quantity_on_hand);
    if (movement_type === 'in')          newQty += qty;
    else if (movement_type === 'out')    newQty -= qty;
    else                                  newQty  = qty; // adjustment = valor exacto

    if (newQty < 0) {
      return res.status(400).json({ error: 'El stock no puede quedar negativo.' });
    }

    await query(
      'UPDATE inventory SET quantity_on_hand = ? WHERE id = ?',
      [newQty, req.params.id]
    );

    await query(
      `INSERT INTO inventory_movements
         (inventory_id, work_order_id, user_id, movement_type, quantity, notes)
       VALUES (?,?,?,?,?,?)`,
      [req.params.id, work_order_id || null, req.user.id,
       movement_type, qty, notes || null]
    );

    res.json({ quantity_on_hand: newQty });
  } catch (err) {
    next(err);
  }
});

export default router;
