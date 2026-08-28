/**
 * RepairPro — Rutas de Electrodomésticos
 *
 * GET  /api/appliances/categories          → Lista de categorías
 * GET  /api/appliances/customer/:customerId → Aparatos de un cliente
 * POST /api/appliances                     → Registrar aparato
 */

import { Router }                        from 'express';
import { query }                         from '../services/db.js';
import { authenticate, requirePermission } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

// ── GET /api/appliances/categories ─────────────────────────────────────────
router.get('/categories', async (req, res, next) => {
  try {
    const [rows] = await query(
      'SELECT * FROM appliance_categories ORDER BY name ASC'
    );
    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

// ── GET /api/appliances/customer/:customerId ────────────────────────────────
router.get('/customer/:customerId', requirePermission('customers', 'r'), async (req, res, next) => {
  try {
    const [rows] = await query(
      `SELECT a.*, ac.name AS category_name
       FROM appliances a
       JOIN appliance_categories ac ON ac.id = a.category_id
       WHERE a.customer_id = ?
       ORDER BY a.brand, a.model`,
      [req.params.customerId]
    );
    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

// ── POST /api/appliances ────────────────────────────────────────────────────
router.post('/', requirePermission('customers', 'rw'), async (req, res, next) => {
  try {
    const {
      customer_id, category_id, brand, model,
      serial_number, purchase_date, warranty_expires, notes,
    } = req.body;

    if (!customer_id || !category_id || !brand) {
      return res.status(400).json({
        error: 'customer_id, category_id y brand son obligatorios.',
      });
    }

    const [result] = await query(
      `INSERT INTO appliances
         (customer_id, category_id, brand, model,
          serial_number, purchase_date, warranty_expires, notes)
       VALUES (?,?,?,?,?,?,?,?)`,
      [customer_id, category_id, brand,
       model || null, serial_number || null,
       purchase_date || null, warranty_expires || null,
       notes || null]
    );

    const [[created]] = await query(
      `SELECT a.*, ac.name AS category_name
       FROM appliances a
       JOIN appliance_categories ac ON ac.id = a.category_id
       WHERE a.id = ?`,
      [result.insertId]
    );

    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

export default router;
