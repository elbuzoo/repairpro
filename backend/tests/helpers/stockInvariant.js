/**
 * The invoice/stock invariant, checked per invoice and per product for one
 * company:
 *
 *   draft            -> its movements net to 0 (a draft is not a sale)
 *   void / cancelled -> its movements net to 0 (voiding gave everything back)
 *   anything else    -> 'out' minus 'in' equals the quantity on its lines
 *                       linked to that product that take stock
 *                       (takes_stock = 1; a 0 line only bills a part that
 *                       already left by a manual adjustment)
 *
 * If someone adds editing of invoice lines without adjusting stock, an
 * invoice's lines and its movements stop matching and this fails.
 */
import assert from 'node:assert/strict';
import { query } from '../../services/db.js';

export async function assertStockInvariant(companyId) {
  const [rows] = await query(
    `SELECT inv.id, inv.invoice_number, inv.status, k.inventory_id,
            COALESCE(l.qty, 0) AS line_qty, COALESCE(m.net, 0) AS net_out
     FROM invoices inv
     JOIN (
       SELECT invoice_id, inventory_id FROM invoice_items WHERE inventory_id IS NOT NULL
       UNION
       SELECT invoice_id, inventory_id FROM inventory_movements WHERE invoice_id IS NOT NULL
     ) k ON k.invoice_id = inv.id
     LEFT JOIN (
       SELECT invoice_id, inventory_id, SUM(quantity) AS qty
       FROM invoice_items WHERE inventory_id IS NOT NULL AND takes_stock = 1
       GROUP BY invoice_id, inventory_id
     ) l ON l.invoice_id = inv.id AND l.inventory_id = k.inventory_id
     LEFT JOIN (
       SELECT invoice_id, inventory_id,
              SUM(CASE movement_type WHEN 'out' THEN quantity WHEN 'in' THEN -quantity ELSE 0 END) AS net
       FROM inventory_movements WHERE invoice_id IS NOT NULL
       GROUP BY invoice_id, inventory_id
     ) m ON m.invoice_id = inv.id AND m.inventory_id = k.inventory_id
     WHERE inv.company_id = ?`,
    [companyId]
  );

  const broken = rows.filter(r => {
    const expected = ['draft', 'void', 'cancelled'].includes(r.status) ? 0 : Number(r.line_qty);
    return Number(r.net_out) !== expected;
  });
  assert.deepEqual(
    broken.map(r => ({ invoice: r.invoice_number, status: r.status, inventory_id: r.inventory_id,
      line_qty: Number(r.line_qty), net_out: Number(r.net_out) })),
    [],
    'Invoice lines and stock movements disagree (see services/invoiceStock.js and CLAUDE.md)'
  );
  return rows.length;
}
