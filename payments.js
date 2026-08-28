/**
 * RepairPro — Rutas de Pagos
 *
 * GET  /api/payments  → Listar pagos de la compañía
 * POST /api/payments  → Registrar un pago (actualiza balance de factura)
 */

import { Router }                        from 'express';
import { query, transaction }            from '../services/db.js';
import { authenticate, requirePermission } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

// ── GET /api/payments ───────────────────────────────────────────────────────
router.get('/', requirePermission('payments', 'r'), async (req, res, next) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    const [rows] = await query(
      `SELECT
         p.*,
         inv.invoice_number,
         inv.total    AS invoice_total,
         CONCAT(c.first_name,' ',c.last_name) AS customer_name
       FROM payments p
       JOIN invoices  inv ON inv.id = p.invoice_id
       JOIN customers c   ON c.id  = inv.customer_id
       WHERE p.company_id = ?
       ORDER BY p.payment_date DESC, p.created_at DESC
       LIMIT ? OFFSET ?`,
      [req.user.company_id, Number(limit), offset]
    );

    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

// ── POST /api/payments ──────────────────────────────────────────────────────
router.post('/', requirePermission('payments', 'rw'), async (req, res, next) => {
  try {
    const {
      invoice_id, payment_method, amount,
      reference_number, notes, payment_date,
    } = req.body;

    if (!invoice_id || !payment_method || !amount) {
      return res.status(400).json({
        error: 'invoice_id, payment_method y amount son obligatorios.',
      });
    }

    const payAmount = Number(amount);
    if (payAmount <= 0) {
      return res.status(400).json({ error: 'El monto debe ser mayor que cero.' });
    }

    // Valida que la factura existe y pertenece a la compañía
    const [[inv]] = await query(
      'SELECT id, total, amount_paid, amount_due, status FROM invoices WHERE id = ? AND company_id = ? LIMIT 1',
      [invoice_id, req.user.company_id]
    );

    if (!inv) {
      return res.status(404).json({ error: 'Factura no encontrada.' });
    }
    if (['paid', 'void', 'cancelled'].includes(inv.status)) {
      return res.status(400).json({ error: `No se puede pagar una factura con estado '${inv.status}'.` });
    }
    if (payAmount > Number(inv.amount_due) + 0.01) {
      return res.status(400).json({
        error: `El monto ($${payAmount.toFixed(2)}) excede el saldo pendiente ($${Number(inv.amount_due).toFixed(2)}).`,
      });
    }

    await transaction(async (conn) => {
      const today = new Date().toISOString().split('T')[0];

      await conn.execute(
        `INSERT INTO payments
           (invoice_id, company_id, payment_method, amount,
            reference_number, notes, payment_date, created_by)
         VALUES (?,?,?,?,?,?,?,?)`,
        [invoice_id, req.user.company_id, payment_method, payAmount,
         reference_number || null, notes || null,
         payment_date || today, req.user.id]
      );

      const newPaid = Number(inv.amount_paid) + payAmount;
      const newDue  = Math.max(0, Number(inv.total) - newPaid);
      const newStatus = newDue <= 0.009 ? 'paid' : 'partial';

      await conn.execute(
        'UPDATE invoices SET amount_paid = ?, amount_due = ?, status = ? WHERE id = ?',
        [newPaid, newDue, newStatus, invoice_id]
      );
    });

    res.status(201).json({ message: 'Pago registrado correctamente.' });
  } catch (err) {
    next(err);
  }
});

export default router;
