/**
 * RepairPro - Payments Routes
 */

import { Router } from 'express';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { query, transaction } from '../services/db.js';
import { lockInvoice, takeInvoiceStock } from '../services/invoiceStock.js';

const router = Router();
router.use(authenticate);

// ── List payments ──────────────────────────────────────────────────────────────
router.get('/', requirePermission('payments', 'r'), async (req, res, next) => {
  try {
    const { page = 1, limit = 25 } = req.query;
    // LIMIT/OFFSET are interpolated rather than bound: mysql2 cannot send them
    // over MySQL 8's binary protocol (Incorrect arguments to
    // mysqld_stmt_execute). Both are coerced to integers, so this is safe.
    // The cap is high because the CSV export asks for everything at once.
    const lim = Math.min(Math.max(parseInt(limit, 10) || 25, 1), 100000);
    const off = Math.max((parseInt(page, 10) || 1) - 1, 0) * lim;

    const [rows] = await query(
      `SELECT p.*, inv.invoice_number, inv.total AS invoice_total,
              CONCAT(c.first_name,' ',c.last_name) AS customer_name
       FROM payments p
       JOIN invoices inv ON inv.id = p.invoice_id
       JOIN customers c ON c.id = inv.customer_id
       WHERE p.company_id = ?
       ORDER BY p.payment_date DESC, p.created_at DESC
       LIMIT ${lim} OFFSET ${off}`,
      [req.user.company_id]
    );
    res.json({ data: rows });
  } catch (err) { next(err); }
});

// ── Record payment ─────────────────────────────────────────────────────────────
router.post('/', requirePermission('payments', 'rw'), async (req, res, next) => {
  try {
    const { invoice_id, payment_method, amount, reference_number, notes, payment_date } = req.body;

    if (!invoice_id || !payment_method || !amount) {
      return res.status(400).json({ error: 'Invoice, payment method, and amount are required.' });
    }
    if (Number(amount) <= 0) {
      return res.status(400).json({ error: 'Payment amount must be greater than zero.' });
    }

    const outcome = await transaction(async (conn) => {
      // Read the balance under lock, so two payments (or a payment and an
      // email) on the same invoice are serialised.
      const inv = await lockInvoice(conn, invoice_id, req.user.company_id);
      if (!inv) return { status: 404, error: 'Invoice not found.' };
      // A void invoice keeps its amount_due, and its stock went back when it
      // was voided: paying it would revive the sale with nothing deducted.
      if (inv.status === 'void' || inv.status === 'cancelled') {
        return { status: 409, error: 'A void invoice cannot be paid.' };
      }
      if (Number(amount) > Number(inv.amount_due)) {
        return { status: 400, error: 'Payment amount exceeds balance due.' };
      }

      await conn.execute(
        `INSERT INTO payments (invoice_id, company_id, payment_method, amount, reference_number, notes, payment_date, created_by)
         VALUES (?,?,?,?,?,?,?,?)`,
        [invoice_id, req.user.company_id, payment_method, amount,
         reference_number || null, notes || null,
         payment_date || new Date().toISOString().split('T')[0], req.user.id]
      );

      // In cents: 10 + 58.04 is 68.03999... in floating point, which left an
      // exactly-paid invoice 'partial' with a balance too small to pay.
      const cents   = (n) => Math.round(Number(n) * 100);
      const newPaid = (cents(inv.amount_paid) + cents(amount)) / 100;
      const newDue  = (cents(inv.total) - cents(inv.amount_paid) - cents(amount)) / 100;
      const newStatus = newDue <= 0 ? 'paid' : 'partial';

      await conn.execute(
        'UPDATE invoices SET amount_paid = ?, amount_due = ?, status = ? WHERE id = ? AND company_id = ?',
        [newPaid, Math.max(0, newDue), newStatus, inv.id, req.user.company_id]
      );

      // Paying a draft (a counter sale never sent) is what makes it a sale.
      const warnings = inv.status === 'draft'
        ? await takeInvoiceStock(conn, {
            invoiceId: inv.id, invoiceNumber: inv.invoice_number,
            companyId: req.user.company_id, userId: req.user.id
          })
        : [];
      return { status: 201, warnings };
    });

    if (outcome.error) return res.status(outcome.status).json({ error: outcome.error });
    res.status(201).json({ message: 'Payment recorded successfully.', stock_warnings: outcome.warnings });
  } catch (err) { next(err); }
});

export default router;
