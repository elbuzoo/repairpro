/**
 * Suite #24: an invoice takes stock out the first time it leaves draft, and
 * voiding gives it back.
 *
 * Rules under test (services/invoiceStock.js, routes/invoices.js, routes/payments.js):
 *   - POST /invoices creates a draft and never touches stock. Lines linked to
 *     inventory still need a whole-number quantity >= 1 and a product of the
 *     caller's own company (404, nothing written).
 *   - Leaving draft -- by payment (a counter sale never sent), by email, or by
 *     PATCH /:id/status -- takes each linked line out of stock, one 'out'
 *     movement per product carrying the invoice_id. Exactly once: the recorded
 *     movements are the guard, and the invoice row is locked meanwhile.
 *   - stock_warnings ('negative', or 'low' at/below the reorder level) come
 *     back from whichever request took the stock.
 *   - Voiding returns what the recorded 'out' movements took, exactly once;
 *     a voided draft has nothing to return.
 *   - 'draft' is the way in and 'void' is terminal: going back to draft, or
 *     out of void by PATCH or by payment, is a 409.
 *   - After every test, the stock invariant (tests/helpers/stockInvariant.js)
 *     holds for both companies.
 *
 * Same dedicated `repairpro_test` database as the other suites. Run with `npm test`.
 */
import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { api, signupCompany, getBaseUrl } from './helpers/testApp.js';
import { assertStockInvariant } from './helpers/stockInvariant.js';
import { query } from '../services/db.js';

let A, B, customerA, mailCustomerA;

before(async () => {
  await getBaseUrl();
  A = await signupCompany();
  B = await signupCompany();
  const c = await api('POST', '/api/customers', { token: A.token, body: { first_name: 'Stock', last_name: 'Buyer' } });
  customerA = c.data;
  const m = await api('POST', '/api/customers', {
    token: A.token, body: { first_name: 'Mail', last_name: 'Buyer', email: 'mail-buyer@example.com' }
  });
  mailCustomerA = m.data;
});

afterEach(async () => {
  await assertStockInvariant(A.companyId);
  await assertStockInvariant(B.companyId);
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

async function movementsOf(invoiceId) {
  const [moves] = await query(
    'SELECT inventory_id, movement_type, quantity, unit_cost FROM inventory_movements WHERE invoice_id = ? ORDER BY id',
    [invoiceId]);
  return moves;
}

async function statusOf(invoiceId) {
  const [[row]] = await query('SELECT status FROM invoices WHERE id = ?', [invoiceId]);
  return row.status;
}

async function invoice(items, company = A, customer = customerA) {
  const res = await api('POST', '/api/invoices', { token: company.token, body: { customer_id: customer.id, items } });
  return res;
}

const line = (inventory_id, quantity, extra = {}) =>
  ({ description: 'Part line', item_type: 'part', quantity, unit_price: 9, inventory_id, ...extra });

const pay = (invoiceId, amount, company = A) =>
  api('POST', '/api/payments', { token: company.token, body: { invoice_id: invoiceId, payment_method: 'cash', amount } });

const patchStatus = (invoiceId, status, company = A) =>
  api('PATCH', `/api/invoices/${invoiceId}/status`, { token: company.token, body: { status } });

describe('A draft never touches stock', () => {
  it('creates the draft with its linked lines, without deducting or recording movements', async () => {
    const p1 = await createProduct(A, { name: 'Filter' });
    const p2 = await createProduct(A, { name: 'Belt' });
    const res = await invoice([
      line(p1.id, 2), line(p1.id, 1), line(p2.id, 4),
      { description: 'Labor', item_type: 'labor', quantity: 1.5, unit_price: 50 } // unlinked, fractional OK
    ]);
    assert.equal(res.status, 201, JSON.stringify(res.data));
    assert.equal(res.data.status, 'draft');
    assert.equal(res.data.stock_warnings, undefined);
    assert.equal(await stockOf(p1.id), 10);
    assert.equal(await stockOf(p2.id), 10);
    assert.deepEqual(await movementsOf(res.data.id), []);
  });

  it('rejects a fractional, zero or negative quantity on a linked line', async () => {
    const p = await createProduct(A);
    for (const q of [1.5, 0, -1]) {
      const res = await invoice([line(p.id, q)]);
      assert.equal(res.status, 400, `quantity ${q}`);
    }
    assert.equal(await stockOf(p.id), 10);
  });

  it("refuses another company's product and writes no invoice", async () => {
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

  it('never deducts when the PDF is generated', async () => {
    const p = await createProduct(A);
    const res = await invoice([line(p.id, 2)]);
    for (let i = 0; i < 2; i++) {
      const pdf = await fetch(`${await getBaseUrl()}/api/invoices/${res.data.id}/pdf`,
        { headers: { Authorization: `Bearer ${A.token}` } });
      assert.equal(pdf.status, 200);
      await pdf.arrayBuffer();
    }
    assert.equal(await stockOf(p.id), 10);
  });

  it('voiding a draft returns nothing, because nothing was taken', async () => {
    const p = await createProduct(A);
    const inv = await invoice([line(p.id, 3)]);
    const v = await api('DELETE', `/api/invoices/${inv.data.id}`, { token: A.token });
    assert.equal(v.status, 200);
    assert.equal(v.data.already_void, false);
    assert.deepEqual(v.data.restocked, []);
    assert.equal(await stockOf(p.id), 10);
    assert.deepEqual(await movementsOf(inv.data.id), []);
  });

  it("PATCH to 'draft' on a draft is a no-op and takes nothing", async () => {
    const p = await createProduct(A);
    const inv = await invoice([line(p.id, 2)]);
    const r = await patchStatus(inv.data.id, 'draft');
    assert.equal(r.status, 200);
    assert.deepEqual(r.data.stock_warnings, []);
    assert.equal(await stockOf(p.id), 10);
  });
});

describe('Leaving draft takes the stock out, once', () => {
  it('by payment: a counter sale never sent still deducts, and a second payment does not', async () => {
    const p1 = await createProduct(A, { name: 'Valve' });
    const p2 = await createProduct(A, { name: 'Hose' });
    const inv = await invoice([line(p1.id, 2), line(p1.id, 1), line(p2.id, 4)]);

    const first = await pay(inv.data.id, 10);
    assert.equal(first.status, 201, JSON.stringify(first.data));
    assert.deepEqual(first.data.stock_warnings, []);
    assert.equal(await statusOf(inv.data.id), 'partial');
    assert.equal(await stockOf(p1.id), 7);
    assert.equal(await stockOf(p2.id), 6);

    const moves = await movementsOf(inv.data.id);
    assert.deepEqual(moves.map(m => [m.inventory_id, m.movement_type, m.quantity]),
      [[p1.id, 'out', 3], [p2.id, 'out', 4]]);
    assert.equal(Number(moves[0].unit_cost), 4);

    const [[row]] = await query('SELECT amount_due FROM invoices WHERE id = ?', [inv.data.id]);
    const second = await pay(inv.data.id, Number(row.amount_due));
    assert.equal(second.status, 201);
    assert.deepEqual(second.data.stock_warnings, []);
    assert.equal(await statusOf(inv.data.id), 'paid');
    assert.equal(await stockOf(p1.id), 7);
    assert.equal((await movementsOf(inv.data.id)).length, 2);
  });

  it('by email: sending a draft deducts and reports warnings', async () => {
    const p = await createProduct(A, { name: 'Gasket', quantity_on_hand: 3, reorder_level: 1 });
    const inv = await invoice([line(p.id, 2)], A, mailCustomerA);

    const sent = await api('POST', `/api/invoices/${inv.data.id}/send`, { token: A.token });
    assert.equal(sent.status, 200, JSON.stringify(sent.data));
    assert.equal(sent.data.status, 'sent');
    assert.deepEqual(sent.data.stock_warnings, [
      { inventory_id: p.id, name: 'Gasket', quantity_on_hand: 1, reorder_level: 1, kind: 'low' }
    ]);
    assert.equal(await stockOf(p.id), 1);

    const again = await api('POST', `/api/invoices/${inv.data.id}/send`, { token: A.token });
    assert.equal(again.status, 200);
    assert.deepEqual(again.data.stock_warnings, []);
    assert.equal(await stockOf(p.id), 1);
  });

  it('by PATCH: any non-draft target deducts, and later status changes do not', async () => {
    const p = await createProduct(A);
    const inv = await invoice([line(p.id, 4)]);
    const r1 = await patchStatus(inv.data.id, 'sent');
    assert.equal(r1.status, 200);
    assert.equal(await stockOf(p.id), 6);
    for (const status of ['overdue', 'partial', 'paid']) {
      const r = await patchStatus(inv.data.id, status);
      assert.equal(r.status, 200, status);
      assert.deepEqual(r.data.stock_warnings, []);
    }
    assert.equal(await stockOf(p.id), 6);
    assert.equal((await movementsOf(inv.data.id)).length, 1);
  });

  it('allows going negative and warns, with the warnings on the request that took the stock', async () => {
    const neg = await createProduct(A, { name: 'Scarce', quantity_on_hand: 1, reorder_level: 0 });
    const low = await createProduct(A, { name: 'Lowish', quantity_on_hand: 5, reorder_level: 3 });
    const ok  = await createProduct(A, { name: 'Plenty', quantity_on_hand: 50, reorder_level: 3 });
    const inv = await invoice([line(neg.id, 3), line(low.id, 2), line(ok.id, 1)]);
    const r = await patchStatus(inv.data.id, 'sent');
    assert.equal(r.status, 200);
    assert.equal(await stockOf(neg.id), -2);

    const byId = Object.fromEntries(r.data.stock_warnings.map(w => [w.inventory_id, w]));
    assert.equal(Object.keys(byId).length, 2);
    assert.deepEqual(byId[neg.id], { inventory_id: neg.id, name: 'Scarce', quantity_on_hand: -2, reorder_level: 0, kind: 'negative' });
    assert.deepEqual(byId[low.id], { inventory_id: low.id, name: 'Lowish', quantity_on_hand: 3, reorder_level: 3, kind: 'low' });
  });

  it('deducts exactly once when a payment, a PATCH and an email race on the same draft', async () => {
    const p = await createProduct(A);
    const inv = await invoice([line(p.id, 3)], A, mailCustomerA);
    const results = await Promise.all([
      pay(inv.data.id, 5),
      patchStatus(inv.data.id, 'sent'),
      api('POST', `/api/invoices/${inv.data.id}/send`, { token: A.token }),
      patchStatus(inv.data.id, 'overdue')
    ]);
    assert.ok(results.every(r => r.status === 200 || r.status === 201), JSON.stringify(results.map(r => r.status)));
    assert.equal(await stockOf(p.id), 7);
    assert.deepEqual((await movementsOf(inv.data.id)).map(m => m.movement_type), ['out']);
  });

  it('does not deduct again for a draft that already took its stock (created by the earlier code)', async () => {
    const p = await createProduct(A);
    const inv = await invoice([line(p.id, 2)]);
    // What POST /invoices used to do at creation.
    await query('UPDATE inventory SET quantity_on_hand = quantity_on_hand - 2 WHERE id = ?', [p.id]);
    await query(
      `INSERT INTO inventory_movements (inventory_id, invoice_id, user_id, movement_type, quantity, unit_cost)
       VALUES (?, ?, ?, 'out', 2, 4)`, [p.id, inv.data.id, A.userId]);

    const r = await pay(inv.data.id, 5);
    assert.equal(r.status, 201);
    assert.equal(await stockOf(p.id), 8);
    assert.equal((await movementsOf(inv.data.id)).length, 1);
  });
});

describe('Voiding gives stock back exactly once', () => {
  it('returns the stock with an "in" movement, and a second void returns nothing', async () => {
    const p = await createProduct(A);
    const inv = await invoice([line(p.id, 4)]);
    await patchStatus(inv.data.id, 'sent');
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

    assert.deepEqual((await movementsOf(inv.data.id)).map(m => [m.movement_type, m.quantity]), [['out', 4], ['in', 4]]);
  });

  it('returns stock only once under concurrent voids', async () => {
    const p = await createProduct(A);
    const inv = await invoice([line(p.id, 3)]);
    await pay(inv.data.id, 1);
    assert.equal(await stockOf(p.id), 7);
    const results = await Promise.all(Array.from({ length: 5 }, () =>
      api('DELETE', `/api/invoices/${inv.data.id}`, { token: A.token })));
    assert.ok(results.every(r => r.status === 200));
    assert.equal(results.filter(r => r.data.already_void === false).length, 1);
    assert.equal(await stockOf(p.id), 10);
  });

  it("can't void another company's invoice (404, stock untouched)", async () => {
    const p = await createProduct(A);
    const inv = await invoice([line(p.id, 2)]);
    await patchStatus(inv.data.id, 'sent');
    const v = await api('DELETE', `/api/invoices/${inv.data.id}`, { token: B.token });
    assert.equal(v.status, 404);
    assert.equal(await stockOf(p.id), 8);
    assert.equal(await statusOf(inv.data.id), 'sent');
  });
});

describe("'draft' is the way in and 'void' is terminal", () => {
  it("rejects 'void' and 'cancelled' as PATCH targets, and unknown statuses", async () => {
    const p = await createProduct(A);
    const inv = await invoice([line(p.id, 1)]);
    for (const status of ['void', 'cancelled', 'refunded', '', undefined]) {
      const r = await patchStatus(inv.data.id, status);
      assert.equal(r.status, 400, String(status));
    }
    assert.equal(await statusOf(inv.data.id), 'draft');
    assert.equal(await stockOf(p.id), 10);
  });

  it('refuses to put an invoice back into draft', async () => {
    const p = await createProduct(A);
    const inv = await invoice([line(p.id, 2)]);
    await patchStatus(inv.data.id, 'sent');
    const r = await patchStatus(inv.data.id, 'draft');
    assert.equal(r.status, 409);
    assert.equal(await statusOf(inv.data.id), 'sent');
    assert.equal(await stockOf(p.id), 8);
  });

  it('refuses every PATCH out of void, for a voided draft and a voided sale alike', async () => {
    const p = await createProduct(A);
    const voidedDraft = await invoice([line(p.id, 1)]);
    const voidedSale = await invoice([line(p.id, 2)]);
    await patchStatus(voidedSale.data.id, 'sent');
    for (const inv of [voidedDraft, voidedSale]) {
      await api('DELETE', `/api/invoices/${inv.data.id}`, { token: A.token });
      for (const status of ['draft', 'sent', 'paid', 'partial', 'overdue']) {
        const r = await patchStatus(inv.data.id, status);
        assert.equal(r.status, 409, `${status} from void`);
      }
      assert.equal(await statusOf(inv.data.id), 'void');
    }
    assert.equal(await stockOf(p.id), 10);
  });

  it('refuses a payment on a void invoice, writing no payment', async () => {
    const p = await createProduct(A);
    const inv = await invoice([line(p.id, 2)]);
    await patchStatus(inv.data.id, 'sent');
    await api('DELETE', `/api/invoices/${inv.data.id}`, { token: A.token });

    const r = await pay(inv.data.id, 5);
    assert.equal(r.status, 409);
    assert.equal(await statusOf(inv.data.id), 'void');
    assert.equal(await stockOf(p.id), 10);
    const [[cnt]] = await query('SELECT COUNT(*) AS n FROM payments WHERE invoice_id = ?', [inv.data.id]);
    assert.equal(cnt.n, 0);
  });

  it('refuses to email a void invoice', async () => {
    const inv = await invoice([{ description: 'x', quantity: 1, unit_price: 1 }], A, mailCustomerA);
    await api('DELETE', `/api/invoices/${inv.data.id}`, { token: A.token });
    const r = await api('POST', `/api/invoices/${inv.data.id}/send`, { token: A.token });
    assert.equal(r.status, 400);
  });

  it("404s another company's PATCH and payment, leaving the draft and the stock alone", async () => {
    const p = await createProduct(A);
    const inv = await invoice([line(p.id, 2)]);
    assert.equal((await patchStatus(inv.data.id, 'paid', B)).status, 404);
    assert.equal((await pay(inv.data.id, 5, B)).status, 404);
    assert.equal(await statusOf(inv.data.id), 'draft');
    assert.equal(await stockOf(p.id), 10);
  });
});
