/**
 * Suite #16: work order cost bounds + invoice date ordering tests.
 *
 * Closes out the numeric/business-rule validation sweep started by suite
 * #13. Both findings here are lower severity than suites #13/#14/#15 --
 * cosmetic bad data (a negative work-order total, a nonsensical due date),
 * not a stuck financial state or a fraud vector -- flagged as such when
 * proposed, and built anyway at the user's explicit request.
 *
 * Confirmed both empirically against the dev server before fixing:
 *  - workOrders.js's PUT /:id accepted negative labor_cost/parts_cost,
 *    producing a negative total_cost (e.g. labor_cost: -500 -> total_cost:
 *    -500).
 *  - invoices.js's POST / accepted a due_date years before issue_date with
 *    no ordering check at all.
 *
 * Fixed by rejecting negative labor_cost/parts_cost in workOrders.js, and
 * by comparing the effective (default-applied) issue_date/due_date in
 * invoices.js before creating the invoice.
 *
 * Same dedicated `repairpro_test` database as suites #1-15. Run with `npm test`.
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

async function createCustomer(owner) {
  const res = await api('POST', '/api/customers', {
    token: owner.token,
    body: { first_name: 'Date', last_name: 'Order' }
  });
  assert.equal(res.status, 201, `setup: create customer failed: ${JSON.stringify(res.data)}`);
  return res.data;
}

async function createWorkOrder(owner, custId) {
  const res = await api('POST', '/api/work-orders', {
    token: owner.token,
    body: { customer_id: custId, problem_description: 'Test' }
  });
  assert.equal(res.status, 201, `setup: create work order failed: ${JSON.stringify(res.data)}`);
  return res.data;
}

async function firstStatus(owner) {
  const res = await api('GET', '/api/work-orders/statuses', { token: owner.token });
  return res.data.data[0];
}

describe('Work order cost bounds (regression: negative-total bug)', () => {
  it('rejects a negative labor_cost or parts_cost', async () => {
    const cust = await createCustomer(company);
    const wo = await createWorkOrder(company, cust.id);
    const status = await firstStatus(company);

    const badLabor = await api('PUT', `/api/work-orders/${wo.id}`, {
      token: company.token,
      body: { status_id: status.id, labor_cost: -500, parts_cost: 0 }
    });
    assert.equal(badLabor.status, 400);

    const badParts = await api('PUT', `/api/work-orders/${wo.id}`, {
      token: company.token,
      body: { status_id: status.id, labor_cost: 0, parts_cost: -25 }
    });
    assert.equal(badParts.status, 400);
  });

  it('accepts zero for both cost fields (boundary)', async () => {
    const cust = await createCustomer(company);
    const wo = await createWorkOrder(company, cust.id);
    const status = await firstStatus(company);

    const res = await api('PUT', `/api/work-orders/${wo.id}`, {
      token: company.token,
      body: { status_id: status.id, labor_cost: 0, parts_cost: 0 }
    });
    assert.equal(res.status, 200);
    assert.equal(Number(res.data.total_cost), 0);
  });
});

describe('Invoice date ordering (regression: due-before-issue bug)', () => {
  it('rejects a due_date before the issue_date', async () => {
    const cust = await createCustomer(company);
    const res = await api('POST', '/api/invoices', {
      token: company.token,
      body: {
        customer_id: cust.id,
        issue_date: '2026-09-19',
        due_date: '2020-01-01',
        items: [{ description: 'Test', item_type: 'labor', quantity: 1, unit_price: 100 }]
      }
    });
    assert.equal(res.status, 400);
  });

  it('rejects a due_date before today when issue_date is defaulted', async () => {
    const cust = await createCustomer(company);
    const res = await api('POST', '/api/invoices', {
      token: company.token,
      body: {
        customer_id: cust.id,
        due_date: '2020-01-01',
        items: [{ description: 'Test', item_type: 'labor', quantity: 1, unit_price: 100 }]
      }
    });
    assert.equal(res.status, 400);
  });

  it('accepts a due_date equal to the issue_date (boundary)', async () => {
    const cust = await createCustomer(company);
    const res = await api('POST', '/api/invoices', {
      token: company.token,
      body: {
        customer_id: cust.id,
        issue_date: '2026-09-19',
        due_date: '2026-09-19',
        items: [{ description: 'Test', item_type: 'labor', quantity: 1, unit_price: 100 }]
      }
    });
    assert.equal(res.status, 201, JSON.stringify(res.data));
  });

  it('accepts a normal invoice with no dates specified (both default to today)', async () => {
    const cust = await createCustomer(company);
    const res = await api('POST', '/api/invoices', {
      token: company.token,
      body: { customer_id: cust.id, items: [{ description: 'Test', item_type: 'labor', quantity: 1, unit_price: 100 }] }
    });
    assert.equal(res.status, 201, JSON.stringify(res.data));
  });
});
