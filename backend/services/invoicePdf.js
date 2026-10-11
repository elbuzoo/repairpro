/**
 * RepairPro - Invoice PDF
 *
 * One renderer shared by the download route and the "email to customer"
 * route. Standard PDF fonts only (Helvetica), so text outside Latin-1 does
 * not render correctly -- see CLAUDE.md on Arabic/complex-script PDFs.
 */

import PDFDocument from 'pdfkit';
import { query } from './db.js';

const INK    = '#151B26';
const TEXT   = '#333C4A';
const MUTED  = '#66707F';
const RULE   = '#C3CAD5';
const FILL   = '#EBEEF3';
const NAVY   = '#1F3A68';
const RED    = '#9E2F27';
const GREEN  = '#255A3A';

const LEFT   = 54;
const RIGHT  = 558;
const WIDTH  = RIGHT - LEFT;
const BOTTOM = 708;

const money = (n) => `$${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
// DATE columns arrive as UTC midnight (see services/db.js), so format in UTC
// or the printed day slips back one in any timezone west of Greenwich.
const day   = (d) => d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '';
const METHOD_LABELS = {
  cash: 'Cash', credit_card: 'Credit card', debit_card: 'Debit card',
  bank_transfer: 'Bank transfer', check: 'Check', mobile: 'Mobile payment', other: 'Other'
};
const STATUS_LABELS = { draft: 'Draft', sent: 'Sent', paid: 'Paid', partial: 'Partially paid', overdue: 'Overdue', void: 'Void' };

/**
 * Everything the renderer needs, scoped to the caller's company.
 * Resolves to null when the invoice is not that company's.
 */
export async function loadInvoiceDocument(invoiceId, companyId) {
  const [rows] = await query(
    `SELECT inv.*,
            CONCAT(c.first_name,' ',c.last_name) AS customer_name,
            c.email AS customer_email, c.phone AS customer_phone,
            c.address AS customer_address, c.city, c.state, c.zip,
            wo.order_number,
            comp.name AS company_name, comp.address AS company_address,
            comp.city AS company_city, comp.state AS company_state, comp.zip AS company_zip,
            comp.phone AS company_phone, comp.email AS company_email, comp.website AS company_website
     FROM invoices inv
     JOIN customers c ON c.id = inv.customer_id
     JOIN companies comp ON comp.id = inv.company_id
     LEFT JOIN work_orders wo ON wo.id = inv.work_order_id
     WHERE inv.id = ? AND inv.company_id = ?`,
    [invoiceId, companyId]
  );
  if (!rows.length) return null;

  const [items] = await query(
    'SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY sort_order',
    [invoiceId]
  );
  const [payments] = await query(
    'SELECT * FROM payments WHERE invoice_id = ? ORDER BY payment_date',
    [invoiceId]
  );
  const [settings] = await query(
    `SELECT setting_key, setting_value FROM settings
     WHERE company_id = ? AND setting_key IN ('logo', 'invoice_notes')`,
    [companyId]
  );
  const settingsMap = Object.fromEntries(settings.map(s => [s.setting_key, s.setting_value]));

  return { inv: rows[0], items, payments, logo: settingsMap.logo, footerNote: settingsMap.invoice_notes };
}

// A logo is stored as a PNG/JPEG data URL (see routes/settings.js).
function logoBuffer(dataUrl) {
  const match = /^data:image\/(?:png|jpeg);base64,(.+)$/.exec(dataUrl || '');
  return match ? Buffer.from(match[1], 'base64') : null;
}

/** Draws the invoice and returns the (already ended) PDFDocument stream. */
export function renderInvoicePdf({ inv, items, payments, logo, footerNote }) {
  const doc = new PDFDocument({ margin: LEFT, size: 'LETTER', info: { Title: `Invoice ${inv.invoice_number}`, Author: inv.company_name } });

  const rule = (y, color = RULE, from = LEFT, to = RIGHT) => {
    doc.moveTo(from, y).lineTo(to, y).lineWidth(0.6).strokeColor(color).stroke();
  };

  // ── Letterhead ──────────────────────────────────────────────────────────────
  let headBottom = 54;
  const image = logoBuffer(logo);
  let drewLogo = false;
  if (image) {
    try {
      doc.image(image, LEFT, 50, { fit: [150, 46] });
      drewLogo = true;
      headBottom = 104;
    } catch { /* unreadable image: fall back to the name alone */ }
  }
  doc.font('Helvetica-Bold').fontSize(drewLogo ? 11 : 17).fillColor(INK)
     .text(inv.company_name, LEFT, drewLogo ? 104 : 52, { width: 300 });
  const cityLine = [inv.company_city, [inv.company_state, inv.company_zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const contact = [inv.company_address, cityLine, [inv.company_phone, inv.company_email].filter(Boolean).join('  |  '), inv.company_website].filter(Boolean);
  doc.font('Helvetica').fontSize(8.5).fillColor(MUTED);
  for (const line of contact) doc.text(line, LEFT, doc.y + 1.5, { width: 300 });
  headBottom = Math.max(headBottom, doc.y);

  doc.font('Helvetica-Bold').fontSize(20).fillColor(INK).text('Invoice', 358, 50, { width: 200, align: 'right' });
  doc.font('Helvetica').fontSize(10).fillColor(TEXT).text(inv.invoice_number, 358, 76, { width: 200, align: 'right' });

  // Six fine rules: the same ridged band as the application's title bars.
  let y = Math.max(headBottom, 96) + 12;
  for (let i = 0; i < 6; i++) rule(y + i * 2);
  y += 26;

  // ── Parties and dates ───────────────────────────────────────────────────────
  doc.font('Helvetica').fontSize(8.5).fillColor(MUTED).text('Bill to', LEFT, y);
  doc.font('Helvetica-Bold').fontSize(11).fillColor(INK).text(inv.customer_name, LEFT, y + 13, { width: 280 });
  doc.font('Helvetica').fontSize(9).fillColor(TEXT);
  const customerCity = [inv.city, [inv.state, inv.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  for (const line of [inv.customer_address, customerCity, inv.customer_phone, inv.customer_email].filter(Boolean)) {
    doc.text(line, LEFT, doc.y + 2, { width: 280 });
  }
  const partiesBottom = doc.y;

  const facts = [
    ['Issued', day(inv.issue_date)],
    ['Due', day(inv.due_date)],
    ...(inv.order_number ? [['Work order', inv.order_number]] : []),
    ['Status', STATUS_LABELS[inv.status] || inv.status]
  ];
  let fy = y;
  for (const [label, value] of facts) {
    doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(label, 380, fy, { width: 70 });
    doc.font('Helvetica').fontSize(9).fillColor(INK).text(value, 450, fy, { width: 108, align: 'right' });
    fy += 15;
  }
  y = Math.max(partiesBottom, fy) + 22;

  // ── Line items ──────────────────────────────────────────────────────────────
  const COL = { desc: LEFT + 8, qty: 330, unit: 384, total: 470 };
  const tableHeader = () => {
    doc.rect(LEFT, y, WIDTH, 20).fill(FILL);
    rule(y + 20);
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor(TEXT)
       .text('Description', COL.desc, y + 6, { width: 260 })
       .text('Qty',         COL.qty,  y + 6, { width: 46, align: 'right' })
       .text('Unit price',  COL.unit, y + 6, { width: 78, align: 'right' })
       .text('Amount',      COL.total, y + 6, { width: 80, align: 'right' });
    y += 20;
  };
  const ensureRoom = (needed, onNewPage) => {
    if (y + needed <= BOTTOM) return;
    doc.addPage();
    y = 54;
    if (onNewPage) onNewPage();
  };

  tableHeader();
  for (const item of items) {
    doc.font('Helvetica').fontSize(9);
    const rowHeight = Math.max(doc.heightOfString(String(item.description || ''), { width: 260 }) + 11, 20);
    ensureRoom(rowHeight, tableHeader);
    doc.fillColor(INK).text(String(item.description || ''), COL.desc, y + 6, { width: 260 });
    doc.fillColor(TEXT)
       .text(String(Number(item.quantity)), COL.qty, y + 6, { width: 46, align: 'right' })
       .text(money(item.unit_price), COL.unit, y + 6, { width: 78, align: 'right' })
       .text(money(item.total), COL.total, y + 6, { width: 80, align: 'right' });
    y += rowHeight;
    rule(y, '#DCE1E8');
  }

  // ── Totals ──────────────────────────────────────────────────────────────────
  const paid = Number(inv.amount_paid) > 0 || payments.length > 0;
  ensureRoom(110 + payments.length * 14);
  y += 12;
  const totalLine = (label, value, { bold = false, color = TEXT, size = 9 } = {}) => {
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(size).fillColor(bold ? color : MUTED)
       .text(label, 370, y, { width: 100 });
    doc.fillColor(color).text(value, 470, y, { width: 80, align: 'right' });
    y += size + 7;
  };
  totalLine('Subtotal', money(inv.subtotal));
  if (Number(inv.discount_amount) > 0) totalLine('Discount', `-${money(inv.discount_amount)}`);
  totalLine(`Tax (${(Number(inv.tax_rate) * 100).toFixed(2).replace(/\.?0+$/, '')}%)`, money(inv.tax_amount));
  rule(y - 2, RULE, 370, RIGHT); y += 5;
  totalLine('Total', money(inv.total), { bold: true, color: INK, size: 10.5 });

  if (paid) {
    for (const p of payments) {
      totalLine(`${day(p.payment_date)}, ${METHOD_LABELS[p.payment_method] || p.payment_method}`, `-${money(p.amount)}`);
    }
    rule(y - 2, RULE, 370, RIGHT); y += 5;
  }
  const due = Number(inv.amount_due);
  if (inv.status === 'void') {
    totalLine('Void', '', { bold: true, color: MUTED, size: 10.5 });
  } else if (due > 0) {
    doc.rect(362, y - 5, RIGHT - 362, 24).fill(FILL);
    y += 2;
    totalLine('Balance due', money(due), { bold: true, color: paid ? RED : NAVY, size: 10.5 });
  } else {
    totalLine('Paid in full', '', { bold: true, color: GREEN, size: 10.5 });
  }

  // ── Notes ───────────────────────────────────────────────────────────────────
  if (inv.notes) {
    doc.font('Helvetica').fontSize(9);
    ensureRoom(doc.heightOfString(inv.notes, { width: 300 }) + 34);
    y += 14;
    doc.font('Helvetica').fontSize(8.5).fillColor(MUTED).text('Notes', LEFT, y);
    doc.font('Helvetica').fontSize(9).fillColor(TEXT).text(inv.notes, LEFT, y + 13, { width: 300 });
  }

  // ── Footer (last page) ──────────────────────────────────────────────────────
  rule(726);
  doc.font('Helvetica').fontSize(8.5).fillColor(MUTED)
     .text(footerNote || 'Thank you for your business.', LEFT, 734, { width: WIDTH, align: 'center', lineBreak: false, height: 12, ellipsis: true });

  doc.end();
  return doc;
}

/** Renders to a Buffer, for attaching to an email. */
export function invoicePdfBuffer(data) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    const doc = renderInvoicePdf(data);
    doc.on('data', chunk => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
}
