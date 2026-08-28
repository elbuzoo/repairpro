/**
 * RepairPro — Rutas de Facturas
 *
 * GET    /api/invoices          → Listar facturas
 * POST   /api/invoices          → Crear factura con líneas
 * GET    /api/invoices/:id      → Detalle con líneas y pagos
 * PATCH  /api/invoices/:id/status → Cambiar estado
 * DELETE /api/invoices/:id      → Anular factura (void)
 * GET    /api/invoices/:id/pdf  → Descargar PDF
 */

import { Router }                        from 'express';
import PDFDocument                        from 'pdfkit';
import { query, transaction }            from '../services/db.js';
import { authenticate, requirePermission } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

// ── GET /api/invoices ───────────────────────────────────────────────────────
router.get('/', requirePermission('invoices', 'r'), async (req, res, next) => {
  try {
    const { status, search, page = 1, limit = 50 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);
    const params = [req.user.company_id];
    let where = 'inv.company_id = ?';

    if (status) { where += ' AND inv.status = ?';  params.push(status); }
    if (search) {
      where += ' AND (inv.invoice_number LIKE ? OR c.first_name LIKE ? OR c.last_name LIKE ?)';
      const s = `%${search}%`;
      params.push(s, s, s);
    }

    const [rows] = await query(
      `SELECT
         inv.id, inv.invoice_number, inv.status,
         inv.issue_date, inv.due_date,
         inv.subtotal, inv.tax_amount, inv.discount_amount,
         inv.total, inv.amount_paid, inv.amount_due,
         CONCAT(c.first_name,' ',c.last_name) AS customer_name,
         c.email  AS customer_email,
         wo.order_number
       FROM invoices inv
       JOIN  customers   c  ON c.id  = inv.customer_id
       LEFT JOIN work_orders wo ON wo.id = inv.work_order_id
       WHERE ${where}
       ORDER BY inv.issue_date DESC
       LIMIT ? OFFSET ?`,
      [...params, Number(limit), offset]
    );

    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

// ── POST /api/invoices ──────────────────────────────────────────────────────
router.post('/', requirePermission('invoices', 'rw'), async (req, res, next) => {
  try {
    const {
      customer_id, work_order_id,
      issue_date, due_date,
      items = [],
      tax_rate = 0.08,
      discount_type = 'fixed', discount_value = 0,
      notes, terms,
    } = req.body;

    if (!customer_id) {
      return res.status(400).json({ error: 'customer_id es obligatorio.' });
    }
    if (!items.length) {
      return res.status(400).json({ error: 'Se requiere al menos un ítem en la factura.' });
    }

    const year = new Date().getFullYear();
    const today = new Date().toISOString().split('T')[0];

    const [[{ cnt }]] = await query(
      'SELECT COUNT(*) AS cnt FROM invoices WHERE company_id = ? AND YEAR(issue_date) = ?',
      [req.user.company_id, year]
    );
    const invoiceNumber = `INV-${year}-${String(Number(cnt) + 1).padStart(4, '0')}`;

    const subtotal = items.reduce((s, i) => s + (Number(i.quantity) * Number(i.unit_price)), 0);
    const discountAmount = discount_type === 'percent'
      ? subtotal * (Number(discount_value) / 100)
      : Number(discount_value);
    const taxAmount = (subtotal - discountAmount) * Number(tax_rate);
    const total = subtotal - discountAmount + taxAmount;

    const invoiceId = await transaction(async (conn) => {
      const [r] = await conn.execute(
        `INSERT INTO invoices
           (invoice_number, company_id, customer_id, work_order_id, status,
            issue_date, due_date, subtotal, tax_rate, tax_amount,
            discount_type, discount_value, discount_amount, total, amount_due,
            notes, terms, created_by)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [invoiceNumber, req.user.company_id, customer_id,
         work_order_id || null, 'draft',
         issue_date || today, due_date || today,
         subtotal, Number(tax_rate), taxAmount,
         discount_type, Number(discount_value), discountAmount,
         total, total,
         notes || null, terms || null, req.user.id]
      );
      const id = r.insertId;

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        await conn.execute(
          `INSERT INTO invoice_items
             (invoice_id, inventory_id, item_type, description, quantity, unit_price, total, sort_order)
           VALUES (?,?,?,?,?,?,?,?)`,
          [id, item.inventory_id || null, item.item_type || 'part',
           item.description, Number(item.quantity), Number(item.unit_price),
           Number(item.quantity) * Number(item.unit_price), i]
        );
      }
      return id;
    });

    const [[created]] = await query('SELECT * FROM invoices WHERE id = ?', [invoiceId]);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

// ── GET /api/invoices/:id ───────────────────────────────────────────────────
router.get('/:id', requirePermission('invoices', 'r'), async (req, res, next) => {
  try {
    const [[inv]] = await query(
      `SELECT
         inv.*,
         CONCAT(c.first_name,' ',c.last_name) AS customer_name,
         c.email    AS customer_email,
         c.phone    AS customer_phone,
         c.address  AS customer_address,
         c.city, c.state, c.zip,
         co.name    AS company_name,
         co.address AS company_address,
         co.phone   AS company_phone,
         co.email   AS company_email,
         wo.order_number
       FROM invoices inv
       JOIN  customers  c  ON c.id  = inv.customer_id
       JOIN  companies  co ON co.id = inv.company_id
       LEFT JOIN work_orders wo ON wo.id = inv.work_order_id
       WHERE inv.id = ? AND inv.company_id = ?
       LIMIT 1`,
      [req.params.id, req.user.company_id]
    );

    if (!inv) return res.status(404).json({ error: 'Factura no encontrada.' });

    const [items] = await query(
      'SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY sort_order',
      [req.params.id]
    );
    const [payments] = await query(
      'SELECT * FROM payments WHERE invoice_id = ? ORDER BY payment_date DESC',
      [req.params.id]
    );

    res.json({ ...inv, items, payments });
  } catch (err) {
    next(err);
  }
});

// ── PATCH /api/invoices/:id/status ─────────────────────────────────────────
router.patch('/:id/status', requirePermission('invoices', 'rw'), async (req, res, next) => {
  try {
    const { status } = req.body;
    const allowed = ['draft','sent','paid','partial','overdue','cancelled','void'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ error: `Estado inválido. Valores permitidos: ${allowed.join(', ')}` });
    }

    await query(
      'UPDATE invoices SET status = ? WHERE id = ? AND company_id = ?',
      [status, req.params.id, req.user.company_id]
    );
    res.json({ message: 'Estado de factura actualizado.' });
  } catch (err) {
    next(err);
  }
});

// ── DELETE /api/invoices/:id ────────────────────────────────────────────────
router.delete('/:id', requirePermission('invoices', 'rw'), async (req, res, next) => {
  try {
    await query(
      'UPDATE invoices SET status = "void" WHERE id = ? AND company_id = ?',
      [req.params.id, req.user.company_id]
    );
    res.json({ message: 'Factura anulada.' });
  } catch (err) {
    next(err);
  }
});

// ── GET /api/invoices/:id/pdf ───────────────────────────────────────────────
router.get('/:id/pdf', requirePermission('invoices', 'r'), async (req, res, next) => {
  try {
    const [[inv]] = await query(
      `SELECT inv.*,
              CONCAT(c.first_name,' ',c.last_name) AS customer_name,
              c.email   AS customer_email, c.phone AS customer_phone,
              c.address AS customer_address, c.city, c.state, c.zip,
              co.name   AS company_name,   co.address AS company_address,
              co.phone  AS company_phone,  co.email   AS company_email
       FROM invoices inv
       JOIN customers c  ON c.id  = inv.customer_id
       JOIN companies co ON co.id = inv.company_id
       WHERE inv.id = ? AND inv.company_id = ? LIMIT 1`,
      [req.params.id, req.user.company_id]
    );
    if (!inv) return res.status(404).json({ error: 'Factura no encontrada.' });

    const [items]    = await query('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY sort_order', [req.params.id]);
    const [payments] = await query('SELECT * FROM payments WHERE invoice_id = ? ORDER BY payment_date', [req.params.id]);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${inv.invoice_number}.pdf"`);

    const doc  = new PDFDocument({ margin: 50, size: 'LETTER' });
    doc.pipe(res);

    const BLUE = '#1D4ED8';
    const GRAY = '#6B7280';
    const DARK = '#111827';
    const LIGHT = '#F3F4F6';
    const fmt = (n) => `$${Number(n || 0).toFixed(2)}`;

    // Encabezado
    doc.fontSize(22).fillColor(BLUE).font('Helvetica-Bold')
       .text(inv.company_name || 'RepairPro', 50, 50);
    doc.fontSize(9).fillColor(GRAY).font('Helvetica')
       .text(inv.company_address || '', 50, 76)
       .text(`${inv.company_phone || ''} | ${inv.company_email || ''}`, 50, 88);

    // Número de factura (derecha)
    doc.fontSize(26).fillColor(DARK).font('Helvetica-Bold')
       .text('FACTURA', 350, 50, { align: 'right', width: 200 });
    doc.fontSize(10).fillColor(GRAY).font('Helvetica')
       .text(`# ${inv.invoice_number}`, 350, 80, { align: 'right', width: 200 })
       .text(`Fecha: ${inv.issue_date}`, 350, 94, { align: 'right', width: 200 })
       .text(`Vence: ${inv.due_date}`, 350, 108, { align: 'right', width: 200 });

    doc.moveTo(50, 128).lineTo(562, 128).strokeColor('#E5E7EB').stroke();

    // Facturar a
    doc.fontSize(8).fillColor(GRAY).font('Helvetica-Bold').text('FACTURAR A', 50, 144);
    doc.fontSize(11).fillColor(DARK).font('Helvetica-Bold').text(inv.customer_name, 50, 156);
    doc.fontSize(9).fillColor(GRAY).font('Helvetica')
       .text(inv.customer_address || '', 50, 170)
       .text(inv.customer_email  || '', 50, 182)
       .text(inv.customer_phone  || '', 50, 194);

    // Tabla de ítems
    const tTop = 228;
    doc.rect(50, tTop, 512, 20).fill(BLUE);
    doc.fontSize(8).fillColor('white').font('Helvetica-Bold')
       .text('Descripción', 56, tTop + 6, { width: 240 })
       .text('Tipo',       296, tTop + 6, { width: 60 })
       .text('Cant.',      356, tTop + 6, { width: 40, align: 'center' })
       .text('Precio U.',  396, tTop + 6, { width: 70, align: 'right' })
       .text('Total',      466, tTop + 6, { width: 90, align: 'right' });

    let y = tTop + 20;
    items.forEach((item, i) => {
      if (i % 2 === 0) doc.rect(50, y, 512, 18).fill(LIGHT);
      doc.fontSize(9).fillColor(DARK).font('Helvetica')
         .text(item.description, 56, y + 4, { width: 240 })
         .text(item.item_type || '', 296, y + 4, { width: 60 })
         .text(String(item.quantity), 356, y + 4, { width: 40, align: 'center' })
         .text(fmt(item.unit_price), 396, y + 4, { width: 70, align: 'right' })
         .text(fmt(item.total), 466, y + 4, { width: 90, align: 'right' });
      y += 18;
    });

    // Totales
    y += 12;
    const totLine = (label, val, bold = false) => {
      doc.fontSize(9)
         .font(bold ? 'Helvetica-Bold' : 'Helvetica')
         .fillColor(bold ? DARK : GRAY)
         .text(label, 380, y, { width: 100 })
         .text(val,   480, y, { width: 82, align: 'right' });
      y += 15;
    };

    totLine('Subtotal:', fmt(inv.subtotal));
    if (Number(inv.discount_amount) > 0)
      totLine('Descuento:', `-${fmt(inv.discount_amount)}`);
    totLine(`Impuesto (${(Number(inv.tax_rate) * 100).toFixed(0)}%):`, fmt(inv.tax_amount));
    doc.moveTo(380, y).lineTo(562, y).strokeColor('#E5E7EB').stroke(); y += 4;
    totLine('Total:', fmt(inv.total), true);

    if (payments.length) {
      y += 8;
      doc.fontSize(8).fillColor(GRAY).font('Helvetica-Bold').text('PAGOS RECIBIDOS', 380, y); y += 12;
      payments.forEach(p => {
        doc.fontSize(9).fillColor(GRAY).font('Helvetica')
           .text(`${p.payment_date} — ${p.payment_method}`, 380, y, { width: 100 })
           .text(fmt(p.amount), 480, y, { width: 82, align: 'right' });
        y += 13;
      });
      doc.moveTo(380, y).lineTo(562, y).strokeColor('#E5E7EB').stroke(); y += 4;
      const saldo = Number(inv.amount_due);
      doc.fontSize(11).fillColor(saldo > 0 ? '#DC2626' : '#10B981').font('Helvetica-Bold')
         .text(saldo > 0 ? 'Saldo pendiente:' : 'PAGADO', 380, y, { width: 100 })
         .text(saldo > 0 ? fmt(saldo) : '', 480, y, { width: 82, align: 'right' });
    }

    if (inv.notes) {
      doc.fontSize(8).fillColor(GRAY).font('Helvetica-Bold').text('NOTAS', 50, y + 10);
      doc.fontSize(9).fillColor(DARK).font('Helvetica').text(inv.notes, 50, y + 22, { width: 300 });
    }

    doc.fontSize(8).fillColor('#9CA3AF').font('Helvetica')
       .text('Gracias por confiar en RepairPro.', 50, 720, { align: 'center', width: 512 });

    doc.end();
  } catch (err) {
    next(err);
  }
});

export default router;
