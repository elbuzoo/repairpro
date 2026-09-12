/**
 * Suite #3: work-order lifecycle tests.
 *
 * Covers creation validation, order-number generation (including the
 * historical "order-number collision" bug shape -- concurrent creates must
 * never produce duplicate order numbers within a company, guarded today by
 * the work_orders.@@unique([companyId, orderNumber]) constraint plus the
 * COUNT(*)-based sequence in workOrders.js), the initial status/repair-note
 * seeded on creation, status transitions via PATCH .../status, freeform
 * notes via POST .../notes, cost-total computation on PUT, technician
 * (re)assignment, and list filtering.
 *
 * Same dedicated `repairpro_test` database as suites #1-2. Run with `npm test`.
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

async function createCustomer(owner, overrides = {}) {
  const res = await api('POST', '/api/customers', {
    token: owner.token,
    body: { first_name: 'Nora', last_name: 'Customer', ...overrides }
  });
  assert.equal(res.status, 201, `setup: create customer failed: ${JSON.stringify(res.data)}`);
  return res.data;
}

async function createTechnician(owner) {
  const res = await api('POST', '/api/technicians', {
    token: owner.token,
    body: { first_name: 'Tina', last_name: 'Tech' }
  });
  assert.equal(res.status, 201, `setup: create technician failed: ${JSON.stringify(res.data)}`);
  return res.data;
}

async function statuses(owner) {
  const res = await api('GET', '/api/work-orders/statuses', { token: owner.token });
  return res.data.data;
}

describe('Creation validation', () => {
  it('rejects a missing customer_id or problem_description', async () => {
    const noCustomer = await api('POST', '/api/work-orders', {
      token: company.token,
      body: { problem_description: 'Broken thing' }
    });
    assert.equal(noCustomer.status, 400);

    const cust = await createCustomer(company);
    const noProblem = await api('POST', '/api/work-orders', {
      token: company.token,
      body: { customer_id: cust.id }
    });
    assert.equal(noProblem.status, 400);
  });

  it('404s a GET for a non-existent work order id', async () => {
    const res = await api('GET', '/api/work-orders/999999999', { token: company.token });
    assert.equal(res.status, 404);
  });
});

describe('Order creation: initial state', () => {
  it('seeds the first status (by sort_order) and a "Work order created." note', async () => {
    const fresh = await signupCompany();
    const cust = await createCustomer(fresh);
    const allStatuses = await statuses(fresh);

    const create = await api('POST', '/api/work-orders', {
      token: fresh.token,
      body: { customer_id: cust.id, problem_description: 'Freezer not cold' }
    });
    assert.equal(create.status, 201);

    const detail = await api('GET', `/api/work-orders/${create.data.id}`, { token: fresh.token });
    assert.equal(detail.data.status_id, allStatuses[0].id);
    assert.equal(detail.data.notes.length, 1);
    assert.equal(detail.data.notes[0].note, 'Work order created.');
  });

  it('generates sequential per-company order numbers (WO-<year>-NNNN)', async () => {
    const fresh = await signupCompany();
    const cust = await createCustomer(fresh);

    const first = await api('POST', '/api/work-orders', {
      token: fresh.token,
      body: { customer_id: cust.id, problem_description: 'First issue' }
    });
    const second = await api('POST', '/api/work-orders', {
      token: fresh.token,
      body: { customer_id: cust.id, problem_description: 'Second issue' }
    });

    const year = new Date().getFullYear();
    assert.equal(first.data.order_number, `WO-${year}-0001`);
    assert.equal(second.data.order_number, `WO-${year}-0002`);
  });

  it("never produces duplicate order numbers under concurrent creation (regression: the historical order-number collision bug)", async () => {
    const fresh = await signupCompany();
    const cust = await createCustomer(fresh);

    const concurrency = 8;
    const results = await Promise.all(
      Array.from({ length: concurrency }, () => api('POST', '/api/work-orders', {
        token: fresh.token,
        body: { customer_id: cust.id, problem_description: 'Concurrent create' }
      }))
    );

    const orderNumbers = results.filter(r => r.status === 201).map(r => r.data.order_number);
    assert.ok(orderNumbers.length >= 1, 'at least one concurrent create must succeed');
    assert.equal(
      new Set(orderNumbers).size,
      orderNumbers.length,
      `duplicate order_number(s) generated: ${JSON.stringify(orderNumbers)}`
    );

    // Every non-201 result must be a real rejection -- the DB's unique
    // constraint firing on a COUNT(*) race, translated by errorHandler.js
    // into a 409 -- never a silent 201 with a colliding number (already
    // covered by the Set-size assert above).
    for (const r of results) {
      assert.ok([201, 409].includes(r.status), `unexpected status ${r.status}: ${JSON.stringify(r.data)}`);
    }
  });
});

describe('Status transitions', () => {
  it('PATCH .../status moves to a new status and can attach a note', async () => {
    const cust = await createCustomer(company);
    const wo = await api('POST', '/api/work-orders', {
      token: company.token,
      body: { customer_id: cust.id, problem_description: 'Needs diagnosis' }
    });
    const allStatuses = await statuses(company);
    const nextStatus = allStatuses[1];

    const patch = await api('PATCH', `/api/work-orders/${wo.data.id}/status`, {
      token: company.token,
      body: { status_id: nextStatus.id, note: 'Diagnosed: bad capacitor.' }
    });
    assert.equal(patch.status, 200);

    const detail = await api('GET', `/api/work-orders/${wo.data.id}`, { token: company.token });
    assert.equal(detail.data.status_id, nextStatus.id);
    assert.ok(detail.data.notes.some(n => n.note === 'Diagnosed: bad capacitor.'));
  });

  it('rejects a status_id that does not belong to the company', async () => {
    const cust = await createCustomer(company);
    const wo = await api('POST', '/api/work-orders', {
      token: company.token,
      body: { customer_id: cust.id, problem_description: 'Needs diagnosis' }
    });

    const patch = await api('PATCH', `/api/work-orders/${wo.data.id}/status`, {
      token: company.token,
      body: { status_id: 999999999 }
    });
    assert.equal(patch.status, 404);
  });
});

describe('Notes', () => {
  it('preserves multiple notes in creation order alongside the initial system note', async () => {
    const cust = await createCustomer(company);
    const wo = await api('POST', '/api/work-orders', {
      token: company.token,
      body: { customer_id: cust.id, problem_description: 'Multiple notes test' }
    });

    await api('POST', `/api/work-orders/${wo.data.id}/notes`, {
      token: company.token,
      body: { note: 'Called customer.', is_customer_visible: true }
    });
    await api('POST', `/api/work-orders/${wo.data.id}/notes`, {
      token: company.token,
      body: { note: 'Ordered part.' }
    });

    const detail = await api('GET', `/api/work-orders/${wo.data.id}`, { token: company.token });
    assert.equal(detail.data.notes.length, 3);
    assert.deepEqual(
      detail.data.notes.map(n => n.note),
      ['Work order created.', 'Called customer.', 'Ordered part.']
    );
    assert.equal(detail.data.notes[1].is_customer_visible, 1);
    assert.equal(detail.data.notes[2].is_customer_visible, 0);
  });

  it('rejects an empty note', async () => {
    const cust = await createCustomer(company);
    const wo = await api('POST', '/api/work-orders', {
      token: company.token,
      body: { customer_id: cust.id, problem_description: 'Empty note test' }
    });
    const res = await api('POST', `/api/work-orders/${wo.data.id}/notes`, {
      token: company.token,
      body: {}
    });
    assert.equal(res.status, 400);
  });
});

describe('Updates: costs and technician assignment', () => {
  it('computes total_cost as labor_cost + parts_cost', async () => {
    const cust = await createCustomer(company);
    const wo = await api('POST', '/api/work-orders', {
      token: company.token,
      body: { customer_id: cust.id, problem_description: 'Cost totals test' }
    });
    const allStatuses = await statuses(company);

    const update = await api('PUT', `/api/work-orders/${wo.data.id}`, {
      token: company.token,
      body: { status_id: allStatuses[0].id, labor_cost: 120.5, parts_cost: 45.25 }
    });
    assert.equal(update.status, 200);
    assert.equal(Number(update.data.total_cost), 165.75);

    const detail = await api('GET', `/api/work-orders/${wo.data.id}`, { token: company.token });
    assert.equal(Number(detail.data.total_cost), 165.75);
  });

  it('assigns and then unassigns a technician', async () => {
    const cust = await createCustomer(company);
    const tech = await createTechnician(company);
    const wo = await api('POST', '/api/work-orders', {
      token: company.token,
      body: { customer_id: cust.id, technician_id: tech.id, problem_description: 'Technician test' }
    });
    assert.equal(wo.data.technician_id, tech.id);

    const allStatuses = await statuses(company);
    const unassign = await api('PUT', `/api/work-orders/${wo.data.id}`, {
      token: company.token,
      body: { status_id: allStatuses[0].id, technician_id: null, labor_cost: 0, parts_cost: 0 }
    });
    assert.equal(unassign.status, 200);
    assert.equal(unassign.data.technician_id, null);
  });

  it('rejects an update referencing a non-existent status_id', async () => {
    const cust = await createCustomer(company);
    const wo = await api('POST', '/api/work-orders', {
      token: company.token,
      body: { customer_id: cust.id, problem_description: 'Bad status update' }
    });
    const res = await api('PUT', `/api/work-orders/${wo.data.id}`, {
      token: company.token,
      body: { status_id: 999999999, labor_cost: 0, parts_cost: 0 }
    });
    assert.equal(res.status, 404);
  });
});

describe('List filtering', () => {
  it('filters by status and by technician_id', async () => {
    const fresh = await signupCompany();
    const cust = await createCustomer(fresh);
    const tech = await createTechnician(fresh);
    const allStatuses = await statuses(fresh);

    const wo1 = await api('POST', '/api/work-orders', {
      token: fresh.token,
      body: { customer_id: cust.id, technician_id: tech.id, problem_description: 'Filter test 1' }
    });
    const wo2 = await api('POST', '/api/work-orders', {
      token: fresh.token,
      body: { customer_id: cust.id, problem_description: 'Filter test 2' }
    });
    await api('PATCH', `/api/work-orders/${wo2.data.id}/status`, {
      token: fresh.token,
      body: { status_id: allStatuses[1].id }
    });

    const byStatus = await api('GET', `/api/work-orders?status=${allStatuses[1].key}`, { token: fresh.token });
    assert.ok(byStatus.data.data.some(w => w.id === wo2.data.id));
    assert.ok(!byStatus.data.data.some(w => w.id === wo1.data.id));

    const byTech = await api('GET', `/api/work-orders?technician_id=${tech.id}`, { token: fresh.token });
    assert.ok(byTech.data.data.some(w => w.id === wo1.data.id));
    assert.ok(!byTech.data.data.some(w => w.id === wo2.data.id));
  });

  it('search matches by order number and by customer name', async () => {
    const fresh = await signupCompany();
    const cust = await createCustomer(fresh, { first_name: 'Zelda', last_name: 'Searchable' });
    const wo = await api('POST', '/api/work-orders', {
      token: fresh.token,
      body: { customer_id: cust.id, problem_description: 'Search test' }
    });

    const byOrderNumber = await api('GET', `/api/work-orders?search=${wo.data.order_number}`, { token: fresh.token });
    assert.ok(byOrderNumber.data.data.some(w => w.id === wo.data.id));

    const byCustomerName = await api('GET', '/api/work-orders?search=Zelda', { token: fresh.token });
    assert.ok(byCustomerName.data.data.some(w => w.id === wo.data.id));
  });
});
