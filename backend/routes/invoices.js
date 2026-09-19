/**
 * RepairPro - Invoice Routes
 */

import { Router } from 'express';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { query, transaction } from '../services/db.js';
import PDFDocument from 'pdfkit';

const router = Router();
router.use(authenticate);

// ── List invoices ──────────────────────────────────────────────────────────────
router.get('/', requirePermission('invoices', 'r'), async (req, res, next) => {
  try {
    const { status, page = 1, limit = 25, search } = req.query;
    const offset = (Number(page) - 1) * Number(limit);
    const params = [req.user.company_id];
    let where = 'inv.company_id = ?';

    if (status)  { where += ' AND inv.status = ?'; params.push(status); }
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
       ORDER BY inv.issue_date DESC LIMIT ? OFFSET ?`,
      [...params, Number(limit), offset]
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

    // Invoice number
    const year = new Date().getFullYear();
    const [cntRows] = await query(
      'SELECT COUNT(*) AS cnt FROM invoices WHERE company_id = ? AND YEAR(issue_date) = ?',
      [req.user.company_id, year]
    );
    const invoiceNumber = `INV-${year}-${String(cntRows[0].cnt + 1).padStart(4, '0')}`;

    const discount_amount = discount_type === 'percent'
      ? subtotal * (discount_value / 100)
      : Number(discount_value);
    const tax_amount  = (subtotal - discount_amount) * tax_rate;
    const total       = subtotal - discount_amount + tax_amount;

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
          `INSERT INTO invoice_items (invoice_id, inventory_id, item_type, description, quantity, unit_price, total, sort_order)
           VALUES (?,?,?,?,?,?,?,?)`,
          [invId, it.inventory_id || null, it.item_type || 'part', it.description,
           it.quantity, it.unit_price, it.quantity * it.unit_price, i]
        );
      }
      return invId;
    });

    const [rows] = await query('SELECT * FROM invoices WHERE id = ?', [invoiceId]);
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
router.patch('/:id/status', requirePermission('invoices', 'rw'), async (req, res, next) => {
  try {
    const { status } = req.body;
    const [result] = await query('UPDATE invoices SET status = ? WHERE id = ? AND company_id = ?',
      [status, req.params.id, req.user.company_id]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Invoice not found.' });
    res.json({ message: 'Invoice status updated.' });
  } catch (err) { next(err); }
});

// ── Delete invoice ─────────────────────────────────────────────────────────────
router.delete('/:id', requirePermission('invoices', 'rw'), async (req, res, next) => {
  try {
    const [result] = await query('UPDATE invoices SET status = "void" WHERE id = ? AND company_id = ?',
      [req.params.id, req.user.company_id]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Invoice not found.' });
    res.json({ message: 'Invoice voided.' });
  } catch (err) { next(err); }
});

// ── Generate PDF ───────────────────────────────────────────────────────────────
router.get('/:id/pdf', requirePermission('invoices', 'r'), async (req, res, next) => {
  try {
    const [rows] = await query(
      `SELECT inv.*,
              CONCAT(c.first_name,' ',c.last_name) AS customer_name,
              c.email AS customer_email, c.phone AS customer_phone,
              c.address AS customer_address, c.city, c.state, c.zip,
              comp.name AS company_name, comp.address AS company_address,
              comp.phone AS company_phone, comp.email AS company_email
       FROM invoices inv
       JOIN customers c ON c.id = inv.customer_id
       JOIN companies comp ON comp.id = inv.company_id
       WHERE inv.id = ? AND inv.company_id = ?`,
      [req.params.id, req.user.company_id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Invoice not found.' });

    const inv = rows[0];
    const [items] = await query(
      'SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY sort_order',
      [req.params.id]
    );
    const [payments] = await query(
      'SELECT * FROM payments WHERE invoice_id = ? ORDER BY payment_date',
      [req.params.id]
    );

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${inv.invoice_number}.pdf"`);

    const doc = new PDFDocument({ margin: 50, size: 'LETTER' });
    doc.pipe(res);

    const BLUE  = '#1D4ED8';
    const GRAY  = '#6B7280';
    const DARK  = '#111827';
    const LIGHT = '#F3F4F6';

    // Header
    doc.fontSize(24).fillColor(BLUE).font('Helvetica-Bold').text(inv.company_name, 50, 50);
    doc.fontSize(9).fillColor(GRAY).font('Helvetica')
       .text(inv.company_address || '', 50, 78)
       .text(`${inv.company_phone || ''} | ${inv.company_email || ''}`, 50, 90);

    // Invoice label
    doc.fontSize(28).fillColor(DARK).font('Helvetica-Bold').text('INVOICE', 350, 50, { align: 'right', width: 200 });
    doc.fontSize(10).fillColor(GRAY).font('Helvetica')
       .text(`#${inv.invoice_number}`, 350, 82, { align: 'right', width: 200 })
       .text(`Date: ${inv.issue_date}`, 350, 96, { align: 'right', width: 200 })
       .text(`Due: ${inv.due_date}`, 350, 110, { align: 'right', width: 200 });

    // Divider
    doc.moveTo(50, 130).lineTo(562, 130).strokeColor('#E5E7EB').stroke();

    // Bill to
    doc.fontSize(9).fillColor(GRAY).font('Helvetica-Bold').text('BILL TO', 50, 145);
    doc.fontSize(11).fillColor(DARK).font('Helvetica-Bold').text(inv.customer_name, 50, 158);
    doc.fontSize(9).fillColor(GRAY).font('Helvetica')
       .text(inv.customer_address || '', 50, 172)
       .text(`${inv.city || ''}, ${inv.state || ''} ${inv.zip || ''}`, 50, 184)
       .text(inv.customer_email || '', 50, 196)
       .text(inv.customer_phone || '', 50, 208);

    // Table header
    const tableTop = 240;
    doc.rect(50, tableTop, 512, 22).fill(BLUE);
    doc.fontSize(9).fillColor('white').font('Helvetica-Bold')
       .text('Description',    55,  tableTop + 7, { width: 240 })
       .text('Qty',           295,  tableTop + 7, { width: 50, align: 'center' })
       .text('Unit Price',    345,  tableTop + 7, { width: 90, align: 'right' })
       .text('Total',         435,  tableTop + 7, { width: 80, align: 'right' });

    // Table rows
    let y = tableTop + 22;
    items.forEach((item, i) => {
      if (i % 2 === 0) doc.rect(50, y, 512, 20).fill(LIGHT);
      doc.fontSize(9).fillColor(DARK).font('Helvetica')
         .text(item.description,               55, y + 5, { width: 240 })
         .text(String(item.quantity),          295, y + 5, { width: 50, align: 'center' })
         .text(`$${Number(item.unit_price).toFixed(2)}`, 345, y + 5, { width: 90, align: 'right' })
         .text(`$${Number(item.total).toFixed(2)}`,      435, y + 5, { width: 80, align: 'right' });
      y += 20;
    });

    // Totals
    y += 15;
    const fmt = (n) => `$${Number(n).toFixed(2)}`;
    const totLine = (label, val, bold = false) => {
      doc.fontSize(9)
         .font(bold ? 'Helvetica-Bold' : 'Helvetica')
         .fillColor(bold ? DARK : GRAY)
         .text(label, 380, y, { width: 100 })
         .text(val, 480, y, { width: 82, align: 'right' });
      y += 16;
    };
    totLine('Subtotal:', fmt(inv.subtotal));
    if (inv.discount_amount > 0) totLine('Discount:', `-${fmt(inv.discount_amount)}`);
    totLine('Tax:', fmt(inv.tax_amount));
    doc.moveTo(380, y).lineTo(562, y).strokeColor('#E5E7EB').stroke(); y += 4;
    totLine('Total:', fmt(inv.total), true);

    // Payments
    if (payments.length) {
      y += 10;
      doc.fontSize(9).fillColor(GRAY).font('Helvetica-Bold').text('PAYMENTS', 380, y); y += 14;
      payments.forEach(p => {
        doc.fontSize(9).fillColor(GRAY).font('Helvetica')
           .text(`${p.payment_date} — ${p.payment_method}`, 380, y, { width: 100 })
           .text(fmt(p.amount), 480, y, { width: 82, align: 'right' });
        y += 14;
      });
      doc.moveTo(380, y).lineTo(562, y).strokeColor('#E5E7EB').stroke(); y += 4;
      const remaining = Number(inv.amount_due);
      doc.fontSize(11).fillColor(remaining > 0 ? '#DC2626' : '#10B981').font('Helvetica-Bold')
         .text(remaining > 0 ? 'Balance Due:' : 'PAID IN FULL', 380, y, { width: 100 })
         .text(remaining > 0 ? fmt(remaining) : '', 480, y, { width: 82, align: 'right' });
    }

    // Notes
    if (inv.notes) {
      doc.fontSize(9).fillColor(GRAY).font('Helvetica-Bold').text('NOTES', 50, y + 10);
      doc.fontSize(9).fillColor(DARK).font('Helvetica').text(inv.notes, 50, y + 23, { width: 300 });
    }

    // Footer
    doc.fontSize(8).fillColor('#9CA3AF').font('Helvetica')
       .text('Thank you for your business!', 50, 720, { align: 'center', width: 512 });

    doc.end();
  } catch (err) { next(err); }
});

export default router;
