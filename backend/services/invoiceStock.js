/**
 * RepairPro - Invoice stock
 *
 * An invoice takes its stock out the first time it leaves 'draft', whatever
 * status it moves to (sent, paid, partial, overdue). A draft is not a sale,
 * so it never touches stock; a paid-at-the-counter invoice that was never
 * sent still does. 'draft' is the only way in and 'void' is terminal: neither
 * transition can be undone, so the stock is taken exactly once and given back
 * (by voiding) at most once.
 *
 * Invoice lines are immutable on purpose. Any future edit of lines must adjust
 * quantity_on_hand by the difference and record the matching movement with
 * the invoice_id -- see CLAUDE.md and tests/invoice-items-immutability.test.js.
 */

/**
 * Locks the caller's invoice row for the rest of the transaction, so two
 * requests leaving draft at the same time (a payment and an email, say)
 * are serialised. Lock order is invoice, then products -- the same order as
 * voiding -- so this can't deadlock with it.
 */
export async function lockInvoice(conn, invoiceId, companyId) {
  const [rows] = await conn.execute(
    `SELECT id, invoice_number, status, total, amount_paid, amount_due
     FROM invoices WHERE id = ? AND company_id = ? FOR UPDATE`,
    [invoiceId, companyId]
  );
  return rows[0] || null;
}

/**
 * Takes this invoice's linked lines out of stock, unless it already did.
 * Call it only on the transition out of 'draft', with the invoice row locked
 * (lockInvoice). Returns stock_warnings for the products that ended up
 * negative or at/below their reorder level.
 */
export async function takeInvoiceStock(conn, { invoiceId, invoiceNumber, companyId, userId }) {
  // Idempotency guard, the same evidence voiding uses: the recorded movements.
  // Drafts created before stock moved to this point already took theirs.
  const [[taken]] = await conn.execute(
    `SELECT COUNT(*) AS n FROM inventory_movements WHERE invoice_id = ? AND movement_type = 'out'`,
    [invoiceId]
  );
  if (Number(taken.n) > 0) return [];

  // A line with takes_stock = 0 bills a part that already left stock by a
  // manual adjustment; it must not take it a second time.
  const [lines] = await conn.execute(
    `SELECT inventory_id, SUM(quantity) AS quantity FROM invoice_items
     WHERE invoice_id = ? AND inventory_id IS NOT NULL AND takes_stock = 1
     GROUP BY inventory_id ORDER BY inventory_id`,
    [invoiceId]
  );
  if (!lines.length) return [];

  const qtyById = new Map(lines.map(l => [l.inventory_id, Number(l.quantity)]));
  const ids = [...qtyById.keys()];
  // Scoped to the company and locked in id order, like invoice creation used to.
  const [products] = await conn.execute(
    `SELECT id, name, quantity_on_hand, reorder_level, unit_cost FROM inventory
     WHERE company_id = ? AND id IN (${ids.map(() => '?').join(',')})
     ORDER BY id FOR UPDATE`,
    [companyId, ...ids]
  );

  // Going negative is allowed (the sale happened); the caller gets a warning.
  const warnings = [];
  for (const p of products) {
    const qty = qtyById.get(p.id);
    await conn.execute(
      'UPDATE inventory SET quantity_on_hand = quantity_on_hand - ? WHERE id = ? AND company_id = ?',
      [qty, p.id, companyId]
    );
    await conn.execute(
      `INSERT INTO inventory_movements (inventory_id, invoice_id, user_id, movement_type, quantity, unit_cost, notes)
       VALUES (?,?,?,?,?,?,?)`,
      [p.id, invoiceId, userId, 'out', qty, p.unit_cost, `Invoice ${invoiceNumber}`]
    );
    const left = p.quantity_on_hand - qty;
    // "Low" matches the inventory list's low_stock filter (<= reorder level).
    if (left < 0 || left <= p.reorder_level) {
      warnings.push({
        inventory_id: p.id, name: p.name,
        quantity_on_hand: left, reorder_level: p.reorder_level,
        kind: left < 0 ? 'negative' : 'low'
      });
    }
  }
  return warnings;
}
