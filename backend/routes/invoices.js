/**
 * RepairPro - Invoice Routes
 */

import { Router } from 'express';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { query, transaction } from '../services/db.js';
import { sendMail } from '../services/mailer.js';
import { loadInvoiceDocument, renderInvoicePdf, invoicePdfBuffer } from '../services/invoicePdf.js';
import { translator } from '../services/i18n.js';
import { lockInvoice, takeInvoiceStock } from '../services/invoiceStock.js';

const router = Router();
router.use(authenticate);

// ── List invoices ──────────────────────────────────────────────────────────────
router.get('/', requirePermission('invoices', 'r'), async (req, res, next) => {
  try {
    const { status, page = 1, limit = 25, search } = req.query;
    // LIMIT/OFFSET are interpolated rather than bound: mysql2 cannot send them
    // over MySQL 8's binary protocol (Incorrect arguments to
    // mysqld_stmt_execute). Both are coerced to integers, so this is safe.
    const lim = Math.min(Math.max(parseInt(limit, 10) || 25, 1), 100);
    const off = Math.max((parseInt(page, 10) || 1) - 1, 0) * lim;
    const params = [req.user.company_id];
    let where = 'inv.company_id = ?';

    if (status === 'overdue') {
      // Nothing flips an invoice to "overdue" on its own, so the filter also
      // matches unpaid invoices whose due date has passed.
      where += ` AND (inv.status = 'overdue' OR (inv.status IN ('sent','partial') AND inv.due_date < CURDATE()))`;
    } else if (status) { where += ' AND inv.status = ?'; params.push(status); }
    if (search)  {
      where += ` AND (inv.invoice_number LIKE ? OR c.first_name LIKE ? OR c.last_name LIKE ?)`;
      const s = `%${search}%`;
      params.push(s, s, s);
    }

    const [rows] = await query(
      `SELECT inv.id, inv.invoice_number, inv.status, inv.issue_date, inv.due_date,
              inv.total, inv.amount_paid, inv.amount_due,
              CONCAT(c.first_name,' ',c.last_name) AS customer_name,
              c.email AS customer_email,
              wo.order_number
       FROM invoices inv
       JOIN customers c ON c.id = inv.customer_id
       LEFT JOIN work_orders wo ON wo.id = inv.work_order_id
       WHERE ${where}
       ORDER BY inv.issue_date DESC LIMIT ${lim} OFFSET ${off}`,
      params
    );

    res.json({ data: rows });
  } catch (err) { next(err); }
});

// ── Create invoice ─────────────────────────────────────────────────────────────
router.post('/', requirePermission('invoices', 'rw'), async (req, res, next) => {
  try {
    const {
      customer_id, work_order_id, issue_date, due_date,
      items = [], tax_rate = 0.08,
      discount_type = 'fixed', discount_value = 0,
      notes, terms
    } = req.body;

    if (!customer_id || !items.length) {
      return res.status(400).json({ error: 'Customer and at least one line item are required.' });
    }

    // Lines linked to an inventory product will take stock out when the
    // invoice leaves draft (services/invoiceStock.js), and stock is counted in
    // whole units (inventory.quantity_on_hand and inventory_movements.quantity
    // are INT), so those lines need a positive whole-number quantity.
    // Unlinked lines (labor hours etc.) may stay fractional --
    // invoice_items.quantity is DECIMAL(10,3).
    //
    // takes_stock (default true) says whether a linked line takes its units
    // out of stock. false bills a part that already left by a manual "out"
    // adjustment (the technician took it), so it doesn't leave twice; the UI
    // asks only when such a recent out exists (GET /inventory/:id/unbilled-outs).
    const stockOut = new Map(); // inventory_id -> units, several lines may share a product
    for (const it of items) {
      if (it.takes_stock !== undefined && ![true, false, 0, 1].includes(it.takes_stock)) {
        return res.status(400).json({ error: 'takes_stock must be true or false.' });
      }
      if (it.inventory_id === undefined || it.inventory_id === null || it.inventory_id === '') continue;
      const invId = Number(it.inventory_id);
      const qty = Number(it.quantity);
      if (!Number.isInteger(invId) || invId <= 0) {
        return res.status(400).json({ error: 'Invalid inventory item.' });
      }
      if (!Number.isInteger(qty) || qty <= 0) {
        return res.status(400).json({ error: 'Lines linked to inventory need a whole-number quantity of at least 1.' });
      }
      stockOut.set(invId, (stockOut.get(invId) || 0) + qty);
    }

    const subtotal = items.reduce((s, i) => s + (i.quantity * i.unit_price), 0);
    if (Number(discount_value) < 0) {
      return res.status(400).json({ error: 'Discount value cannot be negative.' });
    }
    if (discount_type === 'percent' && Number(discount_value) > 100) {
      return res.status(400).json({ error: 'Percent discount cannot exceed 100%.' });
    }
    if (discount_type === 'fixed' && Number(discount_value) > subtotal) {
      return res.status(400).json({ error: 'Fixed discount cannot exceed the subtotal.' });
    }

    const today = new Date().toISOString().split('T')[0];
    if (new Date(due_date || today) < new Date(issue_date || today)) {
      return res.status(400).json({ error: 'Due date cannot be before the issue date.' });
    }

    const [customerRows] = await query(
      'SELECT id FROM customers WHERE id = ? AND company_id = ?',
      [customer_id, req.user.company_id]
    );
    if (!customerRows.length) return res.status(404).json({ error: 'Customer not found.' });

    if (work_order_id) {
      const [workOrderRows] = await query(
        'SELECT id FROM work_orders WHERE id = ? AND company_id = ?',
        [work_order_id, req.user.company_id]
      );
      if (!workOrderRows.length) return res.status(404).json({ error: 'Work order not found.' });
    }

    // Every linked product must belong to the caller's company. A product
    // from another company simply isn't found.
    const productIds = [...stockOut.keys()];
    if (productIds.length) {
      const [productRows] = await query(
        `SELECT id FROM inventory WHERE company_id = ? AND id IN (${productIds.map(() => '?').join(',')})`,
        [req.user.company_id, ...productIds]
      );
      if (productRows.length !== productIds.length) {
        return res.status(404).json({ error: 'Inventory item not found.' });
      }
    }

    // Invoice number
    const year = new Date().getFullYear();
    // From the numbers already issued this year, not from issue dates -- see
    // the same note in workOrders.js.
    const [cntRows] = await query(
      `SELECT COALESCE(MAX(CAST(SUBSTRING_INDEX(invoice_number, '-', -1) AS UNSIGNED)), 0) AS last
       FROM invoices WHERE company_id = ? AND invoice_number LIKE ?`,
      [req.user.company_id, `INV-${year}-%`]
    );
    const invoiceNumber = `INV-${year}-${String(Number(cntRows[0].last) + 1).padStart(4, '0')}`;

    const discount_amount = discount_type === 'percent'
      ? subtotal * (discount_value / 100)
      : Number(discount_value);
    const tax_amount  = (subtotal - discount_amount) * tax_rate;
    const total       = subtotal - discount_amount + tax_amount;

    // A new invoice is a draft, and a draft is not a sale: stock is taken
    // only when it leaves draft (services/invoiceStock.js).
    const invoiceId = await transaction(async (conn) => {
      const [res1] = await conn.execute(
        `INSERT INTO invoices
          (invoice_number, company_id, customer_id, work_order_id, status,
           issue_date, due_date, subtotal, tax_rate, tax_amount,
           discount_type, discount_value, discount_amount, total, amount_due, notes, terms, created_by)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [invoiceNumber, req.user.company_id, customer_id, work_order_id || null, 'draft',
         issue_date || today, due_date || today, subtotal, tax_rate, tax_amount,
         discount_type, discount_value, discount_amount, total, total, notes || null, terms || null, req.user.id]
      );
      const invId = res1.insertId;

      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        await conn.execute(
          `INSERT INTO invoice_items (invoice_id, inventory_id, takes_stock, item_type, description, quantity, unit_price, total, sort_order)
           VALUES (?,?,?,?,?,?,?,?,?)`,
          [invId, it.inventory_id || null, it.takes_stock === false || it.takes_stock === 0 ? 0 : 1,
           it.item_type || 'part', it.description,
           it.quantity, it.unit_price, it.quantity * it.unit_price, i]
        );
      }
      return invId;
    });

    const [rows] = await query('SELECT * FROM invoices WHERE id = ? AND company_id = ?', [invoiceId, req.user.company_id]);
    res.status(201).json(rows[0]);
  } catch (err) { next(err); }
});

// ── Get invoice (with items and payments) ──────────────────────────────────────
router.get('/:id', requirePermission('invoices', 'r'), async (req, res, next) => {
  try {
    const [rows] = await query(
      `SELECT inv.*,
              CONCAT(c.first_name,' ',c.last_name) AS customer_name,
              c.email AS customer_email, c.phone AS customer_phone,
              c.address AS customer_address, c.city, c.state, c.zip,
              wo.order_number,
              comp.name AS company_name, comp.address AS company_address,
              comp.phone AS company_phone, comp.email AS company_email
       FROM invoices inv
       JOIN customers c ON c.id = inv.customer_id
       JOIN companies comp ON comp.id = inv.company_id
       LEFT JOIN work_orders wo ON wo.id = inv.work_order_id
       WHERE inv.id = ? AND inv.company_id = ?`,
      [req.params.id, req.user.company_id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Invoice not found.' });

    const [items] = await query(
      'SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY sort_order',
      [req.params.id]
    );
    const [payments] = await query(
      'SELECT * FROM payments WHERE invoice_id = ? ORDER BY payment_date DESC',
      [req.params.id]
    );

    res.json({ ...rows[0], items, payments });
  } catch (err) { next(err); }
});

// ── Update invoice status ──────────────────────────────────────────────────────
// Statuses a caller may set directly. 'draft' is accepted only as a no-op on a
// draft; 'void'/'cancelled' go through DELETE /:id, which returns the stock.
const PATCHABLE_STATUSES = ['sent', 'paid', 'partial', 'overdue'];

router.patch('/:id/status', requirePermission('invoices', 'rw'), async (req, res, next) => {
  try {
    const { status } = req.body;
    // Voiding returns stock, so it only happens through DELETE /:id.
    if (status === 'void' || status === 'cancelled') {
      return res.status(400).json({ error: 'Use the void action to void an invoice.' });
    }
    if (!['draft', ...PATCHABLE_STATUSES].includes(status)) {
      return res.status(400).json({ error: 'Invalid invoice status.' });
    }

    const outcome = await transaction(async (conn) => {
      const inv = await lockInvoice(conn, req.params.id, req.user.company_id);
      if (!inv) return null;
      // 'draft' is the way in and 'void' is terminal; neither is reversible.
      // Reopening a void invoice would count a sale whose stock went back;
      // returning to draft would leave a draft whose stock already went out.
      if (inv.status === 'void' || inv.status === 'cancelled') {
        return { conflict: 'A void invoice cannot be changed.' };
      }
      if (status === 'draft' && inv.status !== 'draft') {
        return { conflict: 'An invoice cannot go back to draft.' };
      }

      await conn.execute('UPDATE invoices SET status = ? WHERE id = ? AND company_id = ?',
        [status, inv.id, req.user.company_id]);
      const warnings = inv.status === 'draft' && status !== 'draft'
        ? await takeInvoiceStock(conn, {
            invoiceId: inv.id, invoiceNumber: inv.invoice_number,
            companyId: req.user.company_id, userId: req.user.id
          })
        : [];
      return { warnings };
    });

    if (!outcome) return res.status(404).json({ error: 'Invoice not found.' });
    if (outcome.conflict) return res.status(409).json({ error: outcome.conflict });
    res.json({ message: 'Invoice status updated.', stock_warnings: outcome.warnings });
  } catch (err) { next(err); }
});

// ── Void invoice (returns its stock) ───────────────────────────────────────────
router.delete('/:id', requirePermission('invoices', 'rw'), async (req, res, next) => {
  try {
    const outcome = await transaction(async (conn) => {
      // The conditional UPDATE is what makes voiding happen exactly once: it
      // locks the row, so a second, concurrent void waits, then matches
      // nothing and returns no stock.
      const [result] = await conn.execute(
        `UPDATE invoices SET status = 'void' WHERE id = ? AND company_id = ? AND status <> 'void'`,
        [req.params.id, req.user.company_id]
      );
      if (!result.affectedRows) {
        const [rows] = await conn.execute('SELECT id FROM invoices WHERE id = ? AND company_id = ?',
          [req.params.id, req.user.company_id]);
        return rows.length ? { alreadyVoid: true, restocked: [] } : null;
      }

      // Return what this invoice actually took, from its recorded movements
      // (invoices created before stock tracking have none, and get nothing back).
      const [taken] = await conn.execute(
        `SELECT m.inventory_id, SUM(m.quantity) AS quantity, MAX(m.unit_cost) AS unit_cost
         FROM inventory_movements m
         JOIN inventory i ON i.id = m.inventory_id AND i.company_id = ?
         WHERE m.invoice_id = ? AND m.movement_type = 'out'
         GROUP BY m.inventory_id
         ORDER BY m.inventory_id`,
        [req.user.company_id, req.params.id]
      );
      const [[inv]] = await conn.execute('SELECT invoice_number FROM invoices WHERE id = ? AND company_id = ?',
        [req.params.id, req.user.company_id]);
      for (const m of taken) {
        await conn.execute(
          'UPDATE inventory SET quantity_on_hand = quantity_on_hand + ? WHERE id = ? AND company_id = ?',
          [m.quantity, m.inventory_id, req.user.company_id]
        );
        await conn.execute(
          `INSERT INTO inventory_movements (inventory_id, invoice_id, user_id, movement_type, quantity, unit_cost, notes)
           VALUES (?,?,?,?,?,?,?)`,
          [m.inventory_id, req.params.id, req.user.id, 'in', m.quantity, m.unit_cost, `Void of invoice ${inv.invoice_number}`]
        );
      }
      return {
        alreadyVoid: false,
        restocked: taken.map(m => ({ inventory_id: m.inventory_id, quantity: Number(m.quantity) }))
      };
    });

    if (!outcome) return res.status(404).json({ error: 'Invoice not found.' });
    res.json({
      message: outcome.alreadyVoid ? 'Invoice was already void.' : 'Invoice voided.',
      already_void: outcome.alreadyVoid,
      restocked: outcome.restocked
    });
  } catch (err) { next(err); }
});

// ── Generate PDF ───────────────────────────────────────────────────────────────
router.get('/:id/pdf', requirePermission('invoices', 'r'), async (req, res, next) => {
  try {
    const data = await loadInvoiceDocument(req.params.id, req.user.company_id);
    if (!data) return res.status(404).json({ error: 'Invoice not found.' });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${data.inv.invoice_number}.pdf"`);
    renderInvoicePdf(data).pipe(res);
  } catch (err) { next(err); }
});

// ── Email the invoice to the customer ──────────────────────────────────────────
router.post('/:id/send', requirePermission('invoices', 'rw'), async (req, res, next) => {
  try {
    const data = await loadInvoiceDocument(req.params.id, req.user.company_id);
    if (!data) return res.status(404).json({ error: 'Invoice not found.' });

    const { inv } = data;
    if (inv.status === 'void') return res.status(400).json({ error: 'A void invoice cannot be sent.' });
    if (!inv.customer_email) {
      return res.status(400).json({ error: 'This customer has no email address on file.' });
    }

    const due = Number(inv.amount_due);
    const money = (n) => `$${Number(n).toFixed(2)}`;
    // Written in the shop's own display language, like the rest of what its customers see.
    const t = translator(inv.company_language);
    const dueDate = new Date(inv.due_date).toLocaleDateString(inv.company_language || 'en', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
    try {
      await sendMail({
        to: inv.customer_email,
        replyTo: inv.company_email || undefined,
        subject: t('emails.invoiceSubject', { number: inv.invoice_number, company: inv.company_name }),
        text: `${t('emails.greeting', { name: inv.customer_name })}\n\n` +
              `${t('emails.invoiceIntro', { number: inv.invoice_number, company: inv.company_name })}\n\n` +
              `${t('emails.invoiceTotal', { amount: money(inv.total) })}\n` +
              (due > 0 ? t('emails.invoiceBalance', { amount: money(due), date: dueDate }) : t('emails.invoicePaid')) + '\n\n' +
              (inv.company_phone ? t('emails.questionsReplyOrCall', { phone: inv.company_phone }) : t('emails.questionsReply')) + '\n\n' +
              `${inv.company_name}`,
        attachments: [{
          filename: `${inv.invoice_number}.pdf`,
          content: await invoicePdfBuffer(data),
          contentType: 'application/pdf'
        }]
      });
    } catch (err) {
      console.error('[invoices] Failed to email invoice:', err.message);
      return res.status(502).json({ error: 'The email could not be sent. Check the email settings and try again.' });
    }

    // Emailing a draft is what sends it -- and leaving draft takes the stock
    // out. Re-read under lock: a payment may have moved it meanwhile.
    const outcome = await transaction(async (conn) => {
      const locked = await lockInvoice(conn, inv.id, req.user.company_id);
      if (!locked || locked.status !== 'draft') return { status: locked?.status ?? inv.status, warnings: [] };
      await conn.execute(`UPDATE invoices SET status = 'sent' WHERE id = ? AND company_id = ?`,
        [locked.id, req.user.company_id]);
      const warnings = await takeInvoiceStock(conn, {
        invoiceId: locked.id, invoiceNumber: locked.invoice_number,
        companyId: req.user.company_id, userId: req.user.id
      });
      return { status: 'sent', warnings };
    });
    res.json({ message: 'Invoice emailed.', to: inv.customer_email, status: outcome.status, stock_warnings: outcome.warnings });
  } catch (err) { next(err); }
});

export default router;
