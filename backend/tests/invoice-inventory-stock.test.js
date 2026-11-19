/**
 * Suite #24: invoices take stock out of inventory, and voiding gives it back.
 *
 * Rules under test (routes/invoices.js):
 *   - POST /invoices: every line with an inventory_id takes its quantity out
 *     of that product's stock, with one 'out' inventory_movements row per
 *     product carrying the invoice_id -- inside the same transaction as the
 *     invoice itself.
 *   - Stock may go negative; the response then carries stock_warnings
 *     ('negative', or 'low' when quantity_on_hand <= reorder_level).
 *   - Lines linked to inventory need a whole-number quantity >= 1 (stock is
 *     INT; invoice_items.quantity is DECIMAL). Unlinked lines may be fractional.
 *   - A product from another company is refused (404) and nothing is written.
 *   - Printing/sending never touches stock.
 *   - DELETE /invoices/:id voids exactly once, returning what the recorded
 *     'out' movements took -- even under two concurrent voids.
 *   - PATCH /:id/status can't set 'void'/'cancelled' or change a void invoice.
 *
 * Same dedicated `repairpro_test` database as the other suites. Run with `npm test`.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { api, signupCompany, getBaseUrl } from './helpers/testApp.js';
import { query } from '../services/db.js';

let A, B, customerA;

before(async () => {
  await getBaseUrl();
  A = await signupCompany();
  B = await signupCompany();
  const c = await api('POST', '/api/customers', { token: A.token, body: { first_name: 'Stock', last_name: 'Buyer' } });
  customerA = c.data;
});

after(() => {
  setImmediate(() => process.exit(0));
});

async function createProduct(company, fields = {}) {
  const res = await api('POST', '/api/inventory', {
    token: company.token,
    body: { name: 'Part', quantity_on_hand: 10, reorder_level: 2, unit_cost: 4, sell_price: 9, ...fields }
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  return res.data;
}

async function stockOf(id) {
  const [[row]] = await query('SELECT quantity_on_hand FROM inventory WHERE id = ?', [id]);
  return row.quantity_on_hand;
}

function invoice(items, company = A, customer = customerA) {
  return api('POST', '/api/invoices', { token: company.token, body: { customer_id: customer.id, items } });
}

const line = (inventory_id, quantity, extra = {}) =>
  ({ description: 'Part line', item_type: 'part', quantity, unit_price: 9, inventory_id, ...extra });

describe('Taking stock out at creation', () => {
  it('deducts each linked line and records one movement per product', async () => {
    const p1 = await createProduct(A, { name: 'Filter' });
    const p2 = await createProduct(A, { name: 'Belt' });
    const res = await invoice([
      line(p1.id, 2), line(p1.id, 1), line(p2.id, 4),
      { description: 'Labor', item_type: 'labor', quantity: 1.5, unit_price: 50 } // unlinked, fractional OK
    ]);
    assert.equal(res.status, 201, JSON.stringify(res.data));
    assert.deepEqual(res.data.stock_warnings, []);
    assert.equal(await stockOf(p1.id), 7);
    assert.equal(await stockOf(p2.id), 6);

    const [moves] = await query(
      'SELECT inventory_id, movement_type, quantity, unit_cost FROM inventory_movements WHERE invoice_id = ? ORDER BY inventory_id',
      [res.data.id]);
    assert.deepEqual(moves.map(m => [m.inventory_id, m.movement_type, m.quantity]),
      [[p1.id, 'out', 3], [p2.id, 'out', 4]]);
    assert.equal(Number(moves[0].unit_cost), 4);
  });

  it('allows going negative and warns, and warns when at or below the reorder level', async () => {
    const neg = await createProduct(A, { name: 'Scarce', quantity_on_hand: 1, reorder_level: 0 });
    const low = await createProduct(A, { name: 'Lowish', quantity_on_hand: 5, reorder_level: 3 });
    const ok  = await createProduct(A, { name: 'Plenty', quantity_on_hand: 50, reorder_level: 3 });
    const res = await invoice([line(neg.id, 3), line(low.id, 2), line(ok.id, 1)]);
    assert.equal(res.status, 201, JSON.stringify(res.data));
    assert.equal(await stockOf(neg.id), -2);

    const byId = Object.fromEntries(res.data.stock_warnings.map(w => [w.inventory_id, w]));
    assert.equal(Object.keys(byId).length, 2);
    assert.deepEqual(byId[neg.id], { inventory_id: neg.id, name: 'Scarce', quantity_on_hand: -2, reorder_level: 0, kind: 'negative' });
    assert.deepEqual(byId[low.id], { inventory_id: low.id, name: 'Lowish', quantity_on_hand: 3, reorder_level: 3, kind: 'low' });
  });

  it('rejects a fractional, zero or negative quantity on a linked line, touching nothing', async () => {
    const p = await createProduct(A);
    for (const q of [1.5, 0, -1]) {
      const res = await invoice([line(p.id, q)]);
      assert.equal(res.status, 400, `quantity ${q}`);
    }
    assert.equal(await stockOf(p.id), 10);
  });

  it("refuses another company's product and rolls the whole invoice back", async () => {
    const mine = await createProduct(A);
    const theirs = await createProduct(B);
    const [[before]] = await query('SELECT COUNT(*) AS n FROM invoices WHERE company_id = ?', [A.companyId]);

    const res = await invoice([line(mine.id, 1), line(theirs.id, 1)]);
    assert.equal(res.status, 404);
    assert.equal(await stockOf(mine.id), 10);
    assert.equal(await stockOf(theirs.id), 10);
    const [[afterCount]] = await query('SELECT COUNT(*) AS n FROM invoices WHERE company_id = ?', [A.companyId]);
    assert.equal(afterCount.n, before.n);
  });

  it('never deducts when the PDF is generated, however many times', async () => {
    const p = await createProduct(A);
    const res = await invoice([line(p.id, 2)]);
    for (let i = 0; i < 2; i++) {
      const pdf = await fetch(`${await getBaseUrl()}/api/invoices/${res.data.id}/pdf`,
        { headers: { Authorization: `Bearer ${A.token}` } });
      assert.equal(pdf.status, 200);
      await pdf.arrayBuffer();
    }
    assert.equal(await stockOf(p.id), 8);
  });
});

describe('Voiding gives stock back exactly once', () => {
  it('returns the stock with an "in" movement, and a second void returns nothing', async () => {
    const p = await createProduct(A);
    const inv = await invoice([line(p.id, 4)]);
    assert.equal(await stockOf(p.id), 6);

    const v1 = await api('DELETE', `/api/invoices/${inv.data.id}`, { token: A.token });
    assert.equal(v1.status, 200);
    assert.equal(v1.data.already_void, false);
    assert.deepEqual(v1.data.restocked, [{ inventory_id: p.id, quantity: 4 }]);
    assert.equal(await stockOf(p.id), 10);

    const v2 = await api('DELETE', `/api/invoices/${inv.data.id}`, { token: A.token });
    assert.equal(v2.status, 200);
    assert.equal(v2.data.already_void, true);
    assert.equal(await stockOf(p.id), 10);

    const [moves] = await query('SELECT movement_type, quantity FROM inventory_movements WHERE invoice_id = ? ORDER BY id', [inv.data.id]);
    assert.deepEqual(moves.map(m => [m.movement_type, m.quantity]), [['out', 4], ['in', 4]]);
  });

  it('returns stock only once under concurrent voids', async () => {
    const p = await createProduct(A);
    const inv = await invoice([line(p.id, 3)]);
    const results = await Promise.all(Array.from({ length: 5 }, () =>
      api('DELETE', `/api/invoices/${inv.data.id}`, { token: A.token })));
    assert.ok(results.every(r => r.status === 200));
    assert.equal(results.filter(r => r.data.already_void === false).length, 1);
    assert.equal(await stockOf(p.id), 10);
  });

  it('voids an invoice with no recorded movements without touching stock', async () => {
    const p = await createProduct(A);
    const inv = await invoice([{ description: 'Labor only', item_type: 'labor', quantity: 1, unit_price: 40 }]);
    const v = await api('DELETE', `/api/invoices/${inv.data.id}`, { token: A.token });
    assert.equal(v.status, 200);
    assert.deepEqual(v.data.restocked, []);
    assert.equal(await stockOf(p.id), 10);
  });

  it("can't void another company's invoice (404, stock untouched)", async () => {
    const p = await createProduct(A);
    const inv = await invoice([line(p.id, 2)]);
    const v = await api('DELETE', `/api/invoices/${inv.data.id}`, { token: B.token });
    assert.equal(v.status, 404);
    assert.equal(await stockOf(p.id), 8);
    const [[row]] = await query('SELECT status FROM invoices WHERE id = ?', [inv.data.id]);
    assert.equal(row.status, 'draft');
  });
});

describe('PATCH /:id/status cannot bypass the void path', () => {
  it("rejects 'void' and 'cancelled' as targets", async () => {
    const p = await createProduct(A);
    const inv = await invoice([line(p.id, 1)]);
    for (const status of ['void', 'cancelled']) {
      const r = await api('PATCH', `/api/invoices/${inv.data.id}/status`, { token: A.token, body: { status } });
      assert.equal(r.status, 400);
    }
    assert.equal(await stockOf(p.id), 9);
  });

  it('refuses to reopen a void invoice', async () => {
    const p = await createProduct(A);
    const inv = await invoice([line(p.id, 1)]);
    await api('DELETE', `/api/invoices/${inv.data.id}`, { token: A.token });
    const r = await api('PATCH', `/api/invoices/${inv.data.id}/status`, { token: A.token, body: { status: 'draft' } });
    assert.equal(r.status, 409);
    const [[row]] = await query('SELECT status FROM invoices WHERE id = ?', [inv.data.id]);
    assert.equal(row.status, 'void');
  });

  it('still updates a normal status, and 404s for another company', async () => {
    const inv = await invoice([{ description: 'x', quantity: 1, unit_price: 1 }]);
    const ok = await api('PATCH', `/api/invoices/${inv.data.id}/status`, { token: A.token, body: { status: 'sent' } });
    assert.equal(ok.status, 200);
    const foreign = await api('PATCH', `/api/invoices/${inv.data.id}/status`, { token: B.token, body: { status: 'paid' } });
    assert.equal(foreign.status, 404);
  });
});
