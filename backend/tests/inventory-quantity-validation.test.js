/**
 * Suite #15: inventory quantity/price bounds validation tests.
 *
 * Same "unvalidated numeric field" bug shape as suites #13/#14, found by
 * sweeping the remaining routes flagged as candidates: inventory.js had no
 * floor check anywhere. Confirmed empirically against the dev server
 * before fixing: an 'out' adjustment of 20 against an item with 5 in
 * stock succeeded, producing quantity_on_hand: -15; creating or updating
 * an item with a negative quantity_on_hand/unit_cost/sell_price/
 * reorder_level was accepted outright. Lower severity than the
 * invoice/payment bugs -- nothing gets permanently "stuck," it's
 * physically nonsensical data (negative stock, negative prices) rather
 * than a broken financial state.
 *
 * Fixed by rejecting negative unit_cost/sell_price/quantity_on_hand/
 * reorder_level on POST/PUT, rejecting a negative `quantity` in the
 * /adjust body, and rejecting any adjustment (chiefly 'out') that would
 * drive quantity_on_hand below zero.
 *
 * Same dedicated `repairpro_test` database as suites #1-14. Run with `npm test`.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { api, signupCompany, getBaseUrl } from './helpers/testApp.js';

let company;

before(async () => {
  await getBaseUrl();
  company = await signupCompany();
});

after(() => {
  setImmediate(() => process.exit(0));
});

describe('Creation/update bounds validation (regression: negative-value bugs)', () => {
  it('rejects a negative quantity_on_hand, unit_cost, sell_price, or reorder_level on create', async () => {
    for (const field of ['quantity_on_hand', 'unit_cost', 'sell_price', 'reorder_level']) {
      const res = await api('POST', '/api/inventory', {
        token: company.token,
        body: { name: `Bad ${field}`, [field]: -1 }
      });
      assert.equal(res.status, 400, `expected a negative ${field} to be rejected`);
    }
  });

  it('accepts zero for quantity_on_hand, unit_cost, sell_price, and reorder_level (boundary)', async () => {
    const res = await api('POST', '/api/inventory', {
      token: company.token,
      body: { name: 'Zeroed Part', quantity_on_hand: 0, unit_cost: 0, sell_price: 0, reorder_level: 0 }
    });
    assert.equal(res.status, 201, JSON.stringify(res.data));
    assert.equal(res.data.quantity_on_hand, 0);
    assert.equal(res.data.reorder_level, 0);
  });

  it('rejects a negative quantity_on_hand on update', async () => {
    const create = await api('POST', '/api/inventory', {
      token: company.token,
      body: { name: 'Updatable Part', quantity_on_hand: 5 }
    });
    const update = await api('PUT', `/api/inventory/${create.data.id}`, {
      token: company.token,
      body: { name: 'Updatable Part', quantity_on_hand: -5 }
    });
    assert.equal(update.status, 400);
  });
});

describe('Stock adjustment bounds validation (regression: over-withdrawal bug)', () => {
  it('rejects a negative quantity in the adjust body', async () => {
    const item = await api('POST', '/api/inventory', {
      token: company.token,
      body: { name: 'Adjust Target', quantity_on_hand: 10 }
    });
    const res = await api('POST', `/api/inventory/${item.data.id}/adjust`, {
      token: company.token,
      body: { movement_type: 'in', quantity: -5 }
    });
    assert.equal(res.status, 400);
  });

  it("rejects an 'out' adjustment that would drive stock below zero, leaving quantity_on_hand untouched", async () => {
    const item = await api('POST', '/api/inventory', {
      token: company.token,
      body: { name: 'Overdrawn Part', quantity_on_hand: 5 }
    });

    const res = await api('POST', `/api/inventory/${item.data.id}/adjust`, {
      token: company.token,
      body: { movement_type: 'out', quantity: 20 }
    });
    assert.equal(res.status, 400);

    const list = await api('GET', '/api/inventory', { token: company.token });
    const row = list.data.data.find(i => i.id === item.data.id);
    assert.equal(row.quantity_on_hand, 5, 'the rejected adjustment must not have changed the stored quantity');
  });

  it("accepts an 'out' adjustment that exactly zeroes out the stock (boundary)", async () => {
    const item = await api('POST', '/api/inventory', {
      token: company.token,
      body: { name: 'Exactly Zeroed Part', quantity_on_hand: 5 }
    });

    const res = await api('POST', `/api/inventory/${item.data.id}/adjust`, {
      token: company.token,
      body: { movement_type: 'out', quantity: 5 }
    });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    assert.equal(res.data.quantity_on_hand, 0);
  });
});
