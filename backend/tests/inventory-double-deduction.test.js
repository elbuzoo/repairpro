/**
 * Suite #27: one physical part leaves stock exactly once.
 *
 * Two paths take stock: a manual "out" adjustment (POST /inventory/:id/adjust,
 * the technician takes the part) and an invoice line linked to the product
 * when the invoice leaves draft (services/invoiceStock.js). Nothing links the
 * two in the UI, so the same part could leave twice. See CLAUDE.md, "One part
 * can leave stock twice".
 *
 * Rules under test:
 *   - invoice_items.takes_stock (default 1). A line with takes_stock = 0 bills
 *     the product but never moves stock: not when leaving draft, not on void.
 *     Invalid values are a 400.
 *   - GET /inventory/:id/unbilled-outs lists the product's recent manual 'out'
 *     movements that no invoice caused, newest first, within
 *     UNBILLED_OUT_WINDOW_DAYS. Not invoice outs, not 'in', not older ones;
 *     another company's product is a 404.
 *   - /adjust reads and writes the quantity under a row lock: concurrent
 *     adjustments never lose one, and never go below zero.
 *   - After every test, the stock invariant holds (lines with takes_stock = 0
 *     count for nothing).
 *
 * Same dedicated `repairpro_test` database as the other suites.
 */
import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { api, signupCompany, getBaseUrl } from './helpers/testApp.js';
import { assertStockInvariant } from './helpers/stockInvariant.js';
import { query } from '../services/db.js';

let A, B, customerA;

before(async () => {
  await getBaseUrl();
  A = await signupCompany();
  B = await signupCompany();
  const c = await api('POST', '/api/customers', { token: A.token, body: { first_name: 'Twice', last_name: 'Buyer' } });
  customerA = c.data;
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
    body: { name: 'Part', quantity_on_hand: 10, reorder_level: 0, unit_cost: 4, sell_price: 9, ...fields }
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  return res.data;
}

async function stockOf(id) {
  const [[row]] = await query('SELECT quantity_on_hand FROM inventory WHERE id = ?', [id]);
  return row.quantity_on_hand;
}

const adjust = (productId, movement_type, quantity, extra = {}, company = A) =>
  api('POST', `/api/inventory/${productId}/adjust`, { token: company.token, body: { movement_type, quantity, ...extra } });

const line = (inventory_id, quantity, extra = {}) =>
  ({ description: 'Part line', item_type: 'part', quantity, unit_price: 9, inventory_id, ...extra });

const createInvoice = (items) =>
  api('POST', '/api/invoices', { token: A.token, body: { customer_id: customerA.id, items } });

const send = (invoiceId) =>
  api('PATCH', `/api/invoices/${invoiceId}/status`, { token: A.token, body: { status: 'sent' } });

const unbilledOuts = (productId, company = A) =>
  api('GET', `/api/inventory/${productId}/unbilled-outs`, { token: company.token });

describe('A line can bill a part without taking it from stock again', () => {
  it('takes_stock defaults to 1: the line takes stock as before', async () => {
    const p = await createProduct(A);
    const inv = await createInvoice([line(p.id, 2)]);
    assert.equal(inv.status, 201, JSON.stringify(inv.data));
    const [[item]] = await query('SELECT takes_stock FROM invoice_items WHERE invoice_id = ?', [inv.data.id]);
    assert.equal(item.takes_stock, 1);
    assert.equal((await send(inv.data.id)).status, 200);
    assert.equal(await stockOf(p.id), 8);
  });

  it('the technician took it out by hand; the invoice bills it with takes_stock false: stock leaves once', async () => {
    const p = await createProduct(A);
    assert.equal((await adjust(p.id, 'out', 1, { notes: 'Installed by technician' })).status, 200);
    assert.equal(await stockOf(p.id), 9);

    const inv = await createInvoice([line(p.id, 1, { takes_stock: false })]);
    assert.equal(inv.status, 201, JSON.stringify(inv.data));
    const sent = await send(inv.data.id);
    assert.equal(sent.status, 200);
    assert.deepEqual(sent.data.stock_warnings, []);
    assert.equal(await stockOf(p.id), 9);
    const [moves] = await query('SELECT id FROM inventory_movements WHERE invoice_id = ?', [inv.data.id]);
    assert.equal(moves.length, 0);

    // Voiding gives back only what the invoice took: nothing.
    const voided = await api('DELETE', `/api/invoices/${inv.data.id}`, { token: A.token });
    assert.equal(voided.status, 200);
    assert.deepEqual(voided.data.restocked, []);
    assert.equal(await stockOf(p.id), 9);
  });

  it('mixed lines of one product: only the lines that take stock count', async () => {
    const p = await createProduct(A);
    const inv = await createInvoice([line(p.id, 2), line(p.id, 1, { takes_stock: 0 }), line(p.id, 3, { takes_stock: true })]);
    assert.equal(inv.status, 201, JSON.stringify(inv.data));
    const paid = await api('POST', '/api/payments', {
      token: A.token, body: { invoice_id: inv.data.id, payment_method: 'cash', amount: 1 }
    });
    assert.equal(paid.status, 201, JSON.stringify(paid.data));
    assert.equal(await stockOf(p.id), 5);
  });

  it('GET /invoices/:id returns takes_stock on each line', async () => {
    const p = await createProduct(A);
    const inv = await createInvoice([line(p.id, 1, { takes_stock: false }), line(p.id, 1)]);
    const got = await api('GET', `/api/invoices/${inv.data.id}`, { token: A.token });
    assert.deepEqual(got.data.items.map(i => i.takes_stock), [0, 1]);
  });

  it('rejects a takes_stock that is not a boolean, 0 or 1, and writes nothing', async () => {
    const p = await createProduct(A);
    const [[before]] = await query('SELECT COUNT(*) AS n FROM invoices WHERE company_id = ?', [A.companyId]);
    for (const v of ['no', 2, null]) {
      const res = await createInvoice([line(p.id, 1, { takes_stock: v })]);
      assert.equal(res.status, 400, `takes_stock ${JSON.stringify(v)}`);
    }
    const [[afterCount]] = await query('SELECT COUNT(*) AS n FROM invoices WHERE company_id = ?', [A.companyId]);
    assert.equal(afterCount.n, before.n);
  });
});

describe('Recent manual outs without an invoice', () => {
  it('lists manual outs, newest first, with quantity, date, notes and work order', async () => {
    const p = await createProduct(A);
    const wo = await api('POST', '/api/work-orders', {
      token: A.token, body: { customer_id: customerA.id, problem_description: 'Leaks' }
    });
    assert.equal(wo.status, 201, JSON.stringify(wo.data));

    await adjust(p.id, 'out', 1, { notes: 'First' });
    await adjust(p.id, 'out', 2, { notes: 'Second', work_order_id: wo.data.id });
    // Make the order unambiguous (both rows can share a second).
    await query(
      `UPDATE inventory_movements SET created_at = created_at - INTERVAL 1 HOUR
       WHERE inventory_id = ? AND notes = 'First'`, [p.id]);

    const res = await unbilledOuts(p.id);
    assert.equal(res.status, 200, JSON.stringify(res.data));
    assert.equal(res.data.window_days, 30);
    assert.deepEqual(res.data.data.map(m => [m.quantity, m.notes, m.order_number]),
      [[2, 'Second', wo.data.order_number], [1, 'First', null]]);
    assert.ok(!Number.isNaN(Date.parse(res.data.data[0].created_at)));
  });

  it("leaves out invoice outs, 'in' and 'adjustment' movements, and outs older than the window", async () => {
    const p = await createProduct(A);
    const inv = await createInvoice([line(p.id, 1)]);
    await send(inv.data.id);
    await adjust(p.id, 'in', 5);
    await adjust(p.id, 'adjustment', 20);
    await adjust(p.id, 'out', 1, { notes: 'Old' });
    await query(
      `UPDATE inventory_movements SET created_at = NOW() - INTERVAL 31 DAY
       WHERE inventory_id = ? AND notes = 'Old'`, [p.id]);

    const res = await unbilledOuts(p.id);
    assert.equal(res.status, 200);
    assert.deepEqual(res.data.data, []);
  });

  it("another company's product is a 404", async () => {
    const theirs = await createProduct(B);
    await adjust(theirs.id, 'out', 1, {}, B);
    const res = await unbilledOuts(theirs.id, A);
    assert.equal(res.status, 404);
  });
});

describe('/adjust never loses a concurrent adjustment', () => {
  it('N concurrent outs of 1 leave exactly N fewer, with N movements', async () => {
    const p = await createProduct(A, { quantity_on_hand: 20 });
    const N = 8;
    const results = await Promise.all(Array.from({ length: N }, () => adjust(p.id, 'out', 1)));
    assert.deepEqual(results.map(r => r.status), Array(N).fill(200));
    assert.equal(await stockOf(p.id), 20 - N);
    const [[m]] = await query(
      `SELECT COUNT(*) AS n FROM inventory_movements WHERE inventory_id = ? AND movement_type = 'out'`, [p.id]);
    assert.equal(Number(m.n), N);
  });

  it('concurrent ins and outs net out exactly', async () => {
    const p = await createProduct(A, { quantity_on_hand: 10 });
    const reqs = [];
    for (let i = 0; i < 5; i++) reqs.push(adjust(p.id, 'in', 3), adjust(p.id, 'out', 2));
    const results = await Promise.all(reqs);
    assert.ok(results.every(r => r.status === 200), JSON.stringify(results.map(r => r.status)));
    assert.equal(await stockOf(p.id), 10 + 5 * 3 - 5 * 2);
  });

  it('more concurrent outs than stock: the extra ones are refused, stock ends at 0, never below', async () => {
    const p = await createProduct(A, { quantity_on_hand: 3 });
    const results = await Promise.all(Array.from({ length: 6 }, () => adjust(p.id, 'out', 1)));
    assert.equal(results.filter(r => r.status === 200).length, 3);
    assert.equal(results.filter(r => r.status === 400).length, 3);
    assert.equal(await stockOf(p.id), 0);
  });
});
