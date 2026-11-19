/**
 * Suite #1: cross-tenant isolation regression tests.
 *
 * Targets the bug shapes CLAUDE.md's 2026-08 tenant-isolation sweep found and
 * fixed (unscoped read-back after a scoped write; trusting a client-supplied
 * FK without checking it belongs to the caller's company; side-effect writes
 * gated on the wrong check), plus a general sweep of every tenant-owned route
 * to make sure company A's token can never read or write company B's rows.
 *
 * Requires a dedicated `repairpro_test` MySQL database (schema pushed via
 * `prisma db push`, roles seeded via `node prisma/seed.js`) -- see the
 * project's REPAIRPRO_STATE.md for setup notes. Run with `npm test`.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { api, signupCompany, getBaseUrl } from './helpers/testApp.js';

let A, B;

before(async () => {
  await getBaseUrl();
  A = await signupCompany();
  B = await signupCompany();
});

after(() => {
  // server.js starts its own HTTP listener and mysql2 pool with no handles
  // exported to close them, so force-exit once the suite finishes instead
  // of hanging the process indefinitely.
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

async function firstCategory(owner) {
  const res = await api('GET', '/api/appliances/categories', { token: owner.token });
  return res.data.data[0];
}

async function firstStatus(owner) {
  const res = await api('GET', '/api/work-orders/statuses', { token: owner.token });
  return res.data.data[0];
}

async function createAppliance(owner, customerId, categoryId) {
  const res = await api('POST', '/api/appliances', {
    token: owner.token,
    body: { customer_id: customerId, category_id: categoryId, brand: 'Acme' }
  });
  assert.equal(res.status, 201, `setup: create appliance failed: ${JSON.stringify(res.data)}`);
  return res.data;
}

async function createWorkOrder(owner, customerId, extra = {}) {
  const res = await api('POST', '/api/work-orders', {
    token: owner.token,
    body: { customer_id: customerId, problem_description: 'Broken thing', ...extra }
  });
  assert.equal(res.status, 201, `setup: create work order failed: ${JSON.stringify(res.data)}`);
  return res.data;
}

async function createInventoryItem(owner) {
  const res = await api('POST', '/api/inventory', {
    token: owner.token,
    body: { name: 'Widget', unit_cost: 1, sell_price: 2, quantity_on_hand: 10 }
  });
  assert.equal(res.status, 201, `setup: create inventory item failed: ${JSON.stringify(res.data)}`);
  return res.data;
}

async function createInvoice(owner, customerId, workOrderId) {
  const res = await api('POST', '/api/invoices', {
    token: owner.token,
    body: {
      customer_id: customerId,
      work_order_id: workOrderId || undefined,
      items: [{ description: 'Labor', item_type: 'labor', quantity: 1, unit_price: 50 }]
    }
  });
  assert.equal(res.status, 201, `setup: create invoice failed: ${JSON.stringify(res.data)}`);
  return res.data;
}

describe('Customers', () => {
  it("B cannot read, update, or list A's customer", async () => {
    const cust = await createCustomer(A);

    const get = await api('GET', `/api/customers/${cust.id}`, { token: B.token });
    assert.equal(get.status, 404);

    const put = await api('PUT', `/api/customers/${cust.id}`, {
      token: B.token,
      body: { first_name: 'Hacked', last_name: 'Name' }
    });
    assert.equal(put.status, 404);

    const list = await api('GET', '/api/customers?limit=200', { token: B.token });
    assert.ok(!list.data.data.some(c => c.id === cust.id));

    // Confirm B's failed PUT didn't mutate A's row (the "unscoped read-back
    // after a scoped write" bug shape -- the write itself must be a no-op).
    const stillA = await api('GET', `/api/customers/${cust.id}`, { token: A.token });
    assert.equal(stillA.data.first_name, 'Nora');
  });

  it("history endpoint returns empty data for a customer outside the caller's company (no leak)", async () => {
    const cust = await createCustomer(A);
    const history = await api('GET', `/api/customers/${cust.id}/history`, { token: B.token });
    assert.equal(history.status, 200);
    assert.deepEqual(history.data.workOrders, []);
    assert.deepEqual(history.data.invoices, []);
    assert.deepEqual(history.data.appliances, []);
  });
});

describe('Technicians', () => {
  it("B cannot update or list A's technician", async () => {
    const tech = await createTechnician(A);

    const put = await api('PUT', `/api/technicians/${tech.id}`, {
      token: B.token,
      body: { first_name: 'Hijacked', last_name: 'Tech' }
    });
    assert.equal(put.status, 404);

    const list = await api('GET', '/api/technicians', { token: B.token });
    assert.ok(!list.data.data.some(t => t.id === tech.id));
  });
});

describe('Appliances', () => {
  it('rejects a customer_id belonging to another company', async () => {
    const custA = await createCustomer(A);
    const catB = await firstCategory(B);

    const res = await api('POST', '/api/appliances', {
      token: B.token,
      body: { customer_id: custA.id, category_id: catB.id, brand: 'Acme' }
    });
    assert.equal(res.status, 404);
    assert.match(res.data.error, /Customer not found/);
  });

  it('rejects a category_id belonging to another company', async () => {
    const custB = await createCustomer(B);
    const catA = await firstCategory(A);

    const res = await api('POST', '/api/appliances', {
      token: B.token,
      body: { customer_id: custB.id, category_id: catA.id, brand: 'Acme' }
    });
    assert.equal(res.status, 404);
    assert.match(res.data.error, /Category not found/);
  });

  it('customer/:customerId lookup returns no rows for a foreign customer', async () => {
    const custA = await createCustomer(A);
    const res = await api('GET', `/api/appliances/customer/${custA.id}`, { token: B.token });
    assert.equal(res.status, 200);
    assert.deepEqual(res.data.data, []);
  });
});

describe('Work Orders', () => {
  it("rejects creation referencing another company's customer", async () => {
    const custA = await createCustomer(A);
    const res = await api('POST', '/api/work-orders', {
      token: B.token,
      body: { customer_id: custA.id, problem_description: 'Broken thing' }
    });
    assert.equal(res.status, 404);
    assert.match(res.data.error, /Customer not found/);
  });

  it("rejects creation referencing another company's technician", async () => {
    const custB = await createCustomer(B);
    const techA = await createTechnician(A);
    const res = await api('POST', '/api/work-orders', {
      token: B.token,
      body: { customer_id: custB.id, technician_id: techA.id, problem_description: 'Broken thing' }
    });
    assert.equal(res.status, 404);
    assert.match(res.data.error, /Technician not found/);
  });

  it("rejects creation referencing another company's appliance", async () => {
    const custA = await createCustomer(A);
    const catA = await firstCategory(A);
    const applianceA = await createAppliance(A, custA.id, catA.id);
    const custB = await createCustomer(B);

    const res = await api('POST', '/api/work-orders', {
      token: B.token,
      body: { customer_id: custB.id, appliance_id: applianceA.id, problem_description: 'Broken thing' }
    });
    assert.equal(res.status, 404);
    assert.match(res.data.error, /Appliance not found/);
  });

  it("B cannot read, update, patch-status, or add notes to A's work order", async () => {
    const custA = await createCustomer(A);
    const wo = await createWorkOrder(A, custA.id);
    const statusB = await firstStatus(B);

    const get = await api('GET', `/api/work-orders/${wo.id}`, { token: B.token });
    assert.equal(get.status, 404);

    const put = await api('PUT', `/api/work-orders/${wo.id}`, {
      token: B.token,
      body: { status_id: statusB.id, labor_cost: 999, parts_cost: 999 }
    });
    assert.equal(put.status, 404);

    const patch = await api('PATCH', `/api/work-orders/${wo.id}/status`, {
      token: B.token,
      body: { status_id: statusB.id }
    });
    assert.equal(patch.status, 404);

    const note = await api('POST', `/api/work-orders/${wo.id}/notes`, {
      token: B.token,
      body: { note: 'injected note' }
    });
    assert.equal(note.status, 404);

    // Confirm none of B's rejected attempts mutated A's work order.
    const stillA = await api('GET', `/api/work-orders/${wo.id}`, { token: A.token });
    assert.equal(Number(stillA.data.labor_cost), 0);
    assert.ok(!stillA.data.notes.some(n => n.note === 'injected note'));
  });

  it("B's work order list never includes A's work order", async () => {
    const custA = await createCustomer(A);
    const wo = await createWorkOrder(A, custA.id);
    const list = await api('GET', '/api/work-orders?limit=200', { token: B.token });
    assert.ok(!list.data.data.some(w => w.id === wo.id));
  });
});

describe('Inventory', () => {
  it("B cannot update or adjust stock on A's inventory item", async () => {
    const item = await createInventoryItem(A);

    const put = await api('PUT', `/api/inventory/${item.id}`, {
      token: B.token,
      body: { name: 'Hijacked', quantity_on_hand: 0 }
    });
    assert.equal(put.status, 404);

    const adjust = await api('POST', `/api/inventory/${item.id}/adjust`, {
      token: B.token,
      body: { movement_type: 'in', quantity: 5 }
    });
    assert.equal(adjust.status, 404);

    const list = await api('GET', '/api/inventory', { token: B.token });
    assert.ok(!list.data.data.some(i => i.id === item.id));
  });
});

describe('Invoices', () => {
  it("rejects creation referencing another company's customer", async () => {
    const custA = await createCustomer(A);
    const res = await api('POST', '/api/invoices', {
      token: B.token,
      body: {
        customer_id: custA.id,
        items: [{ description: 'Labor', item_type: 'labor', quantity: 1, unit_price: 50 }]
      }
    });
    assert.equal(res.status, 404, 'invoice creation must verify customer_id belongs to the caller\'s company (CLAUDE.md multi-tenancy rule)');
  });

  it("rejects creation referencing another company's work order", async () => {
    const custA = await createCustomer(A);
    const woA = await createWorkOrder(A, custA.id);
    const custB = await createCustomer(B);

    const res = await api('POST', '/api/invoices', {
      token: B.token,
      body: {
        customer_id: custB.id,
        work_order_id: woA.id,
        items: [{ description: 'Labor', item_type: 'labor', quantity: 1, unit_price: 50 }]
      }
    });
    assert.equal(res.status, 404, 'invoice creation must verify work_order_id belongs to the caller\'s company');
  });

  it("B cannot read, patch-status, delete, or PDF A's invoice", async () => {
    const custA = await createCustomer(A);
    const inv = await createInvoice(A, custA.id);

    const get = await api('GET', `/api/invoices/${inv.id}`, { token: B.token });
    assert.equal(get.status, 404);

    // 'sent', not 'void': 'void' is now refused (400) for everyone before any
    // lookup, since voiding only happens through DELETE (it returns stock).
    const patch = await api('PATCH', `/api/invoices/${inv.id}/status`, {
      token: B.token,
      body: { status: 'sent' }
    });
    assert.equal(patch.status, 404);

    const del = await api('DELETE', `/api/invoices/${inv.id}`, { token: B.token });
    assert.equal(del.status, 404);

    const pdf = await api('GET', `/api/invoices/${inv.id}/pdf`, { token: B.token });
    assert.equal(pdf.status, 404);

    // Confirm B's rejected patch/delete didn't mutate A's invoice.
    const stillA = await api('GET', `/api/invoices/${inv.id}`, { token: A.token });
    assert.equal(stillA.data.status, 'draft');
  });

  it("B's invoice list never includes A's invoice", async () => {
    const custA = await createCustomer(A);
    const inv = await createInvoice(A, custA.id);
    const list = await api('GET', '/api/invoices?limit=200', { token: B.token });
    assert.ok(!list.data.data.some(i => i.id === inv.id));
  });
});

describe('Payments', () => {
  it("rejects a payment referencing another company's invoice", async () => {
    const custA = await createCustomer(A);
    const inv = await createInvoice(A, custA.id);

    const res = await api('POST', '/api/payments', {
      token: B.token,
      body: { invoice_id: inv.id, payment_method: 'cash', amount: 10 }
    });
    assert.equal(res.status, 404);
  });

  it("B's payment list never includes A's payment", async () => {
    const custA = await createCustomer(A);
    const inv = await createInvoice(A, custA.id);
    const pay = await api('POST', '/api/payments', {
      token: A.token,
      body: { invoice_id: inv.id, payment_method: 'cash', amount: 10 }
    });
    assert.equal(pay.status, 201);

    const list = await api('GET', '/api/payments', { token: B.token });
    assert.ok(!list.data.data.some(p => p.invoice_number === inv.invoice_number));
  });
});
