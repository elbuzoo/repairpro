/**
 * RepairPro - Appliances Routes
 */
import { Router } from 'express';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { query } from '../services/db.js';

const router = Router();
router.use(authenticate);

router.get('/categories', async (req, res, next) => {
  try {
    const [rows] = await query(
      'SELECT * FROM appliance_categories WHERE company_id = ? ORDER BY name',
      [req.user.company_id]
    );
    res.json({ data: rows });
  } catch (err) { next(err); }
});

router.get('/customer/:customerId', requirePermission('customers', 'r'), async (req, res, next) => {
  try {
    const [rows] = await query(
      `SELECT a.*, ac.name AS category_name FROM appliances a
       JOIN appliance_categories ac ON ac.id=a.category_id
       JOIN customers c ON c.id=a.customer_id
       WHERE a.customer_id=? AND c.company_id=?
       ORDER BY a.brand, a.model`,
      [req.params.customerId, req.user.company_id]
    );
    res.json({ data: rows });
  } catch (err) { next(err); }
});

router.post('/', requirePermission('customers', 'rw'), async (req, res, next) => {
  try {
    const { customer_id, category_id, brand, model, serial_number, purchase_date, warranty_expires, notes } = req.body;
    if (!customer_id || !category_id || !brand) {
      return res.status(400).json({ error: 'Customer, category, and brand are required.' });
    }

    const [customerRows] = await query(
      'SELECT id FROM customers WHERE id=? AND company_id=?',
      [customer_id, req.user.company_id]
    );
    if (!customerRows.length) {
      return res.status(404).json({ error: 'Customer not found.' });
    }

    const [categoryRows] = await query(
      'SELECT id FROM appliance_categories WHERE id=? AND company_id=?',
      [category_id, req.user.company_id]
    );
    if (!categoryRows.length) {
      return res.status(404).json({ error: 'Category not found.' });
    }

    const [result] = await query(
      `INSERT INTO appliances (customer_id, category_id, brand, model, serial_number, purchase_date, warranty_expires, notes)
       VALUES (?,?,?,?,?,?,?,?)`,
      [customer_id, category_id, brand, model || null, serial_number || null,
       purchase_date || null, warranty_expires || null, notes || null]
    );
    const [rows] = await query(
      `SELECT a.*, ac.name AS category_name FROM appliances a
       JOIN appliance_categories ac ON ac.id=a.category_id
       JOIN customers c ON c.id=a.customer_id
       WHERE a.id=? AND c.company_id=?`,
      [result.insertId, req.user.company_id]
    );
    res.status(201).json(rows[0]);
  } catch (err) { next(err); }
});

export default router;
