/**
 * Suite #8: technician + inventory management tests.
 *
 * Bundles the two remaining small, related route files with no dedicated
 * correctness suite (same pattern as suite #6 bundling settings.js/reports.js).
 *
 * Caught two real, live bugs while scoping this suite, fixed alongside it:
 *  1. `technicians.js`'s `POST /` and `PUT /:id` were gated with
 *     `requirePermission('technicians', 'r')` (read-only) instead of `'rw'`
 *     -- the same bug shape suite #6 found in settings.js. The seeded
 *     `manager` role has exactly `technicians:'r'`, so a manager could
 *     actually create/edit technicians despite the permission model saying
 *     they shouldn't be able to.
 *  2. `inventory.js`'s `POST /:id/adjust` never verified a client-supplied
 *     `work_order_id` belonged to the caller's company before storing it on
 *     `inventory_movements` -- the same "unverified FK from the request
 *     body" bug shape CLAUDE.md's multi-tenancy rules already call out for
 *     workOrders.js/invoices.js, just not previously ported to this route.
 *
 * Same dedicated `repairpro_test` database as suites #1-7. Run with `npm test`.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { api, signupCompany, createUserWithRole, getBaseUrl } from './helpers/testApp.js';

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
    body: { first_name: 'Tara', last_name: 'Testcustomer', ...overrides }
  });
  assert.equal(res.status, 201, `setup: create customer failed: ${JSON.stringify(res.data)}`);
  return res.data;
}

async function createTechnician(owner, overrides = {}) {
  const res = await api('POST', '/api/technicians', {
    token: owner.token,
    body: { first_name: 'Terry', last_name: 'Technician', ...overrides }
  });
  assert.equal(res.status, 201, `setup: create technician failed: ${JSON.stringify(res.data)}`);
  return res.data;
}

async function statuses(owner) {
  const res = await api('GET', '/api/work-orders/statuses', { token: owner.token });
  return res.data.data;
}

describe('Technicians: creation and update', () => {
  it('rejects a missing first_name or last_name', async () => {
    const res = await api('POST', '/api/technicians', {
      token: company.token,
      body: { first_name: 'OnlyFirst' }
    });
    assert.equal(res.status, 400);
  });

  it('stores specializations and defaults commission_rate to 0', async () => {
    const tech = await createTechnician(company, { specializations: ['refrigeration', 'hvac'] });
    // mysql2 auto-parses native JSON columns, so this is already a real array.
    assert.deepEqual(tech.specializations, ['refrigeration', 'hvac']);
    assert.equal(Number(tech.commission_rate), 0);
  });

  it('updates a technician and 404s for a non-existent id', async () => {
    const tech = await createTechnician(company);
    // commission_rate is stored as a fraction (0.15 = 15%), matching how the
    // frontend divides its percentage input by 100 before sending.
    const update = await api('PUT', `/api/technicians/${tech.id}`, {
      token: company.token,
      body: { first_name: 'Renamed', last_name: 'Technician', commission_rate: 0.15 }
    });
    assert.equal(update.status, 200);
    assert.equal(update.data.first_name, 'Renamed');
    assert.equal(Number(update.data.commission_rate), 0.15);

    const missing = await api('PUT', '/api/technicians/999999999', {
      token: company.token,
      body: { first_name: 'Nobody', last_name: 'Home' }
    });
    assert.equal(missing.status, 404);
  });

  it('rejects writes from a role with only technicians:r (regression: r/rw permission-gate bug)', async () => {
    const manager = await createUserWithRole(company, 'manager');

    const read = await api('GET', '/api/technicians', { token: manager.token });
    assert.equal(read.status, 200);

    const create = await api('POST', '/api/technicians', {
      token: manager.token,
      body: { first_name: 'Should', last_name: 'Fail' }
    });
    assert.equal(create.status, 403);

    const tech = await createTechnician(company);
    const update = await api('PUT', `/api/technicians/${tech.id}`, {
      token: manager.token,
      body: { first_name: 'Should', last_name: 'AlsoFail' }
    });
    assert.equal(update.status, 403);
  });
});

describe('Technicians: job-count aggregation', () => {
  it('computes total_jobs, completed_jobs, and active_jobs', async () => {
    const fresh = await signupCompany();
    const tech = await createTechnician(fresh);
    const cust = await createCustomer(fresh);
    const allStatuses = await statuses(fresh);
    const delivered = allStatuses.find(s => s.key === 'delivered');
    assert.ok(delivered, 'seeded statuses must include a delivered status');

    await api('POST', '/api/work-orders', {
      token: fresh.token,
      body: { customer_id: cust.id, technician_id: tech.id, problem_description: 'Job one' }
    });
    const wo2 = await api('POST', '/api/work-orders', {
      token: fresh.token,
      body: { customer_id: cust.id, technician_id: tech.id, problem_description: 'Job two' }
    });
    await api('PATCH', `/api/work-orders/${wo2.data.id}/status`, {
      token: fresh.token,
      body: { status_id: delivered.id }
    });

    const list = await api('GET', '/api/technicians', { token: fresh.token });
    const row = list.data.data.find(t => t.id === tech.id);
    assert.equal(Number(row.total_jobs), 2);
    assert.equal(Number(row.completed_jobs), 1);
    assert.equal(Number(row.active_jobs), 1);
  });
});

describe('Inventory: creation, update, and filtering', () => {
  it('rejects a missing name', async () => {
    const res = await api('POST', '/api/inventory', {
      token: company.token,
      body: { sku: 'NO-NAME' }
    });
    assert.equal(res.status, 400);
  });

  it('defaults quantity_on_hand to 0 and reorder_level to 5 when omitted', async () => {
    const res = await api('POST', '/api/inventory', {
      token: company.token,
      body: { name: 'Unnamed Part Defaults' }
    });
    assert.equal(res.status, 201);
    assert.equal(Number(res.data.quantity_on_hand), 0);
    assert.equal(Number(res.data.reorder_level), 5);
  });

  it('updates an item and 404s for a non-existent id', async () => {
    const create = await api('POST', '/api/inventory', {
      token: company.token,
      body: { name: 'Original Name', unit_cost: 5, sell_price: 10 }
    });
    const update = await api('PUT', `/api/inventory/${create.data.id}`, {
      token: company.token,
      body: { name: 'Updated Name', unit_cost: 6, sell_price: 12 }
    });
    assert.equal(update.status, 200);
    assert.equal(update.data.name, 'Updated Name');

    const missing = await api('PUT', '/api/inventory/999999999', {
      token: company.token,
      body: { name: 'Nobody Home' }
    });
    assert.equal(missing.status, 404);
  });

  it('search filters by name/sku/brand', async () => {
    const fresh = await signupCompany();
    await api('POST', '/api/inventory', {
      token: fresh.token,
      body: { name: 'Compressor Relay', sku: 'CR-100' }
    });
    await api('POST', '/api/inventory', {
      token: fresh.token,
      body: { name: 'Door Gasket', sku: 'DG-200' }
    });

    const bySearch = await api('GET', '/api/inventory?search=Relay', { token: fresh.token });
    assert.equal(bySearch.data.data.length, 1);
    assert.equal(bySearch.data.data[0].name, 'Compressor Relay');
  });

  it('low_stock filters to items at or below their reorder_level', async () => {
    const fresh = await signupCompany();
    const low = await api('POST', '/api/inventory', {
      token: fresh.token,
      body: { name: 'Low Stock Part', quantity_on_hand: 2, reorder_level: 5 }
    });
    const healthy = await api('POST', '/api/inventory', {
      token: fresh.token,
      body: { name: 'Healthy Stock Part', quantity_on_hand: 20, reorder_level: 5 }
    });

    const lowStock = await api('GET', '/api/inventory?low_stock=true', { token: fresh.token });
    assert.ok(lowStock.data.data.some(i => i.id === low.data.id));
    assert.ok(!lowStock.data.data.some(i => i.id === healthy.data.id));
  });
});

describe('Inventory: stock adjustments', () => {
  it('"in" increases and "out" decreases quantity_on_hand', async () => {
    const item = await api('POST', '/api/inventory', {
      token: company.token,
      body: { name: 'Adjustable Part', quantity_on_hand: 10 }
    });

    const stockIn = await api('POST', `/api/inventory/${item.data.id}/adjust`, {
      token: company.token,
      body: { movement_type: 'in', quantity: 5 }
    });
    assert.equal(stockIn.status, 200);
    assert.equal(stockIn.data.quantity_on_hand, 15);

    const stockOut = await api('POST', `/api/inventory/${item.data.id}/adjust`, {
      token: company.token,
      body: { movement_type: 'out', quantity: 3 }
    });
    assert.equal(stockOut.status, 200);
    assert.equal(stockOut.data.quantity_on_hand, 12);
  });

  it('"adjustment" sets quantity_on_hand to the given absolute value', async () => {
    const item = await api('POST', '/api/inventory', {
      token: company.token,
      body: { name: 'Recounted Part', quantity_on_hand: 10 }
    });

    const adjust = await api('POST', `/api/inventory/${item.data.id}/adjust`, {
      token: company.token,
      body: { movement_type: 'adjustment', quantity: 7 }
    });
    assert.equal(adjust.status, 200);
    assert.equal(adjust.data.quantity_on_hand, 7);
  });

  it('rejects an invalid movement_type or a missing/zero quantity', async () => {
    const item = await api('POST', '/api/inventory', {
      token: company.token,
      body: { name: 'Validation Part', quantity_on_hand: 10 }
    });

    const badType = await api('POST', `/api/inventory/${item.data.id}/adjust`, {
      token: company.token,
      body: { movement_type: 'sideways', quantity: 5 }
    });
    assert.equal(badType.status, 400);

    const zeroQty = await api('POST', `/api/inventory/${item.data.id}/adjust`, {
      token: company.token,
      body: { movement_type: 'in', quantity: 0 }
    });
    assert.equal(zeroQty.status, 400);
  });

  it('404s an adjustment against a non-existent item id', async () => {
    const res = await api('POST', '/api/inventory/999999999/adjust', {
      token: company.token,
      body: { movement_type: 'in', quantity: 1 }
    });
    assert.equal(res.status, 404);
  });

  it("rejects a work_order_id belonging to another company (regression: unverified FK)", async () => {
    const otherCompany = await signupCompany();
    const otherCustomer = await createCustomer(otherCompany);
    const otherWorkOrder = await api('POST', '/api/work-orders', {
      token: otherCompany.token,
      body: { customer_id: otherCustomer.id, problem_description: 'Belongs to another company' }
    });
    assert.equal(otherWorkOrder.status, 201);

    const item = await api('POST', '/api/inventory', {
      token: company.token,
      body: { name: 'Cross-tenant FK Part', quantity_on_hand: 10 }
    });

    const adjust = await api('POST', `/api/inventory/${item.data.id}/adjust`, {
      token: company.token,
      body: { movement_type: 'out', quantity: 1, work_order_id: otherWorkOrder.data.id }
    });
    assert.equal(adjust.status, 404);

    // Confirm the rejected adjustment didn't mutate the item's quantity.
    const list = await api('GET', '/api/inventory', { token: company.token });
    const row = list.data.data.find(i => i.id === item.data.id);
    assert.equal(row.quantity_on_hand, 10);
  });

  it('accepts a work_order_id belonging to the caller\'s own company', async () => {
    const cust = await createCustomer(company);
    const wo = await api('POST', '/api/work-orders', {
      token: company.token,
      body: { customer_id: cust.id, problem_description: 'Own company work order' }
    });
    const item = await api('POST', '/api/inventory', {
      token: company.token,
      body: { name: 'Same-tenant FK Part', quantity_on_hand: 10 }
    });

    const adjust = await api('POST', `/api/inventory/${item.data.id}/adjust`, {
      token: company.token,
      body: { movement_type: 'out', quantity: 1, work_order_id: wo.data.id }
    });
    assert.equal(adjust.status, 200);
    assert.equal(adjust.data.quantity_on_hand, 9);
  });
});
