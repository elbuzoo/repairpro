/**
 * Suite #9: customer + appliance management tests.
 *
 * Bundles the last two route files with no dedicated correctness suite
 * (customers.js/appliances.js), same bundling pattern as suites #6 and #8.
 * This completes correctness coverage across all 11 backend route files.
 *
 * Caught a real, live bug in customers.js -- notable because CLAUDE.md
 * names this file as the reference pattern other routes are told to
 * follow: `PUT /api/customers/:id` did zero validation and had no `|| null`
 * fallback for `first_name`/`last_name` (both NOT NULL columns), unlike
 * `POST /`. A partial update omitting either field made them `undefined`,
 * which mysql2 rejects before the query ever reaches the DB
 * ("Bind parameters must not contain undefined"), surfacing as a raw 500
 * instead of a clean 400 -- same failure family as the settings.js
 * `tax_rate` bug suite #6 found, different trigger. Fixed by validating
 * required fields the same way POST already does.
 *
 * appliances.js's cross-tenant FK-ownership checks (customer_id/category_id)
 * are already covered by tenant-isolation.test.js (suite #1) -- this suite
 * only covers same-company correctness, plus confirms there's genuinely no
 * PUT/DELETE route (appliances are append-only by design here, not a gap).
 *
 * Same dedicated `repairpro_test` database as suites #1-8. Run with `npm test`.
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
    body: { first_name: 'Cara', last_name: 'Customer', ...overrides }
  });
  assert.equal(res.status, 201, `setup: create customer failed: ${JSON.stringify(res.data)}`);
  return res.data;
}

async function firstCategory(owner) {
  const res = await api('GET', '/api/appliances/categories', { token: owner.token });
  assert.ok(res.data.data.length, 'setup: expected at least one seeded appliance category');
  return res.data.data[0];
}

describe('Customers: creation and validation', () => {
  it('rejects a missing first_name or last_name', async () => {
    const res = await api('POST', '/api/customers', {
      token: company.token,
      body: { first_name: 'OnlyFirst' }
    });
    assert.equal(res.status, 400);
  });

  it('creates a customer with optional fields defaulting to null', async () => {
    const cust = await createCustomer(company);
    assert.equal(cust.email, null);
    assert.equal(cust.phone, null);
    assert.equal(cust.is_active, 1);
  });

  it('404s a GET for a non-existent customer id', async () => {
    const res = await api('GET', '/api/customers/999999999', { token: company.token });
    assert.equal(res.status, 404);
  });
});

describe('Customers: list search, pagination, and balance aggregation', () => {
  it('search filters by name/email/phone', async () => {
    const fresh = await signupCompany();
    await createCustomer(fresh, { first_name: 'Zelda', last_name: 'Searchtarget' });
    await createCustomer(fresh, { first_name: 'Other', last_name: 'Person' });

    const res = await api('GET', '/api/customers?search=Zelda', { token: fresh.token });
    assert.equal(res.data.data.length, 1);
    assert.equal(res.data.data[0].first_name, 'Zelda');
  });

  it('returns total/page/limit alongside paginated data', async () => {
    const fresh = await signupCompany();
    await createCustomer(fresh);
    await createCustomer(fresh);
    await createCustomer(fresh);

    const res = await api('GET', '/api/customers?limit=2&page=1', { token: fresh.token });
    assert.equal(res.data.data.length, 2);
    assert.equal(res.data.total, 3);
    assert.equal(res.data.page, 1);
    assert.equal(res.data.limit, 2);
  });

  it('balance_due sums only sent/overdue/partial invoices, not draft/paid/void', async () => {
    const fresh = await signupCompany();
    const cust = await createCustomer(fresh);

    const draft = await api('POST', '/api/invoices', {
      token: fresh.token,
      body: { customer_id: cust.id, items: [{ description: 'Draft', item_type: 'labor', quantity: 1, unit_price: 100 }] }
    });
    const sent = await api('POST', '/api/invoices', {
      token: fresh.token,
      body: { customer_id: cust.id, items: [{ description: 'Sent', item_type: 'labor', quantity: 1, unit_price: 50 }] }
    });
    await api('PATCH', `/api/invoices/${sent.data.id}/status`, { token: fresh.token, body: { status: 'sent' } });

    // draft stays draft (excluded); sent counts toward balance_due
    const list = await api('GET', '/api/customers', { token: fresh.token });
    const row = list.data.data.find(c => c.id === cust.id);
    assert.equal(Number(row.balance_due), Number(sent.data.amount_due));
    assert.ok(Number(row.balance_due) !== Number(draft.data.amount_due) + Number(sent.data.amount_due));
  });
});

describe('Customers: update', () => {
  it('updates a customer and returns the new values', async () => {
    const cust = await createCustomer(company);
    const update = await api('PUT', `/api/customers/${cust.id}`, {
      token: company.token,
      body: { first_name: 'Renamed', last_name: 'Customer', email: 'renamed@example.com' }
    });
    assert.equal(update.status, 200);
    assert.equal(update.data.first_name, 'Renamed');
    assert.equal(update.data.email, 'renamed@example.com');
  });

  it('404s an update for a non-existent customer id', async () => {
    const res = await api('PUT', '/api/customers/999999999', {
      token: company.token,
      body: { first_name: 'Nobody', last_name: 'Home' }
    });
    assert.equal(res.status, 404);
  });

  it('rejects a partial update omitting first_name/last_name instead of 500ing (regression)', async () => {
    const cust = await createCustomer(company);
    const res = await api('PUT', `/api/customers/${cust.id}`, {
      token: company.token,
      body: { phone: '555-0100' }
    });
    assert.equal(res.status, 400);

    // Confirm the rejected update didn't corrupt the existing row.
    const detail = await api('GET', `/api/customers/${cust.id}`, { token: company.token });
    assert.equal(detail.data.first_name, 'Cara');
    assert.equal(detail.data.phone, null);
  });
});

describe('Customers: soft delete', () => {
  it('DELETE deactivates a customer and hides them from the list, but GET /:id can still fetch them directly', async () => {
    const fresh = await signupCompany();
    const cust = await createCustomer(fresh);

    const del = await api('DELETE', `/api/customers/${cust.id}`, { token: fresh.token });
    assert.equal(del.status, 200);

    const list = await api('GET', '/api/customers', { token: fresh.token });
    assert.ok(!list.data.data.some(c => c.id === cust.id));

    const detail = await api('GET', `/api/customers/${cust.id}`, { token: fresh.token });
    assert.equal(detail.status, 200);
    assert.equal(detail.data.is_active, 0);
  });
});

describe('Customers: history aggregation', () => {
  it('GET /:id/history returns work orders, invoices, and appliances scoped to that customer', async () => {
    const cust = await createCustomer(company);
    const category = await firstCategory(company);

    await api('POST', '/api/work-orders', {
      token: company.token,
      body: { customer_id: cust.id, problem_description: 'History test work order' }
    });
    await api('POST', '/api/invoices', {
      token: company.token,
      body: { customer_id: cust.id, items: [{ description: 'History test invoice', item_type: 'labor', quantity: 1, unit_price: 25 }] }
    });
    await api('POST', '/api/appliances', {
      token: company.token,
      body: { customer_id: cust.id, category_id: category.id, brand: 'HistoryBrand' }
    });

    const history = await api('GET', `/api/customers/${cust.id}/history`, { token: company.token });
    assert.equal(history.data.workOrders.length, 1);
    assert.equal(history.data.workOrders[0].problem_description, 'History test work order');
    assert.equal(history.data.invoices.length, 1);
    assert.equal(history.data.appliances.length, 1);
    assert.equal(history.data.appliances[0].brand, 'HistoryBrand');
  });

  it('history is empty for a customer with no records', async () => {
    const cust = await createCustomer(company);
    const history = await api('GET', `/api/customers/${cust.id}/history`, { token: company.token });
    assert.deepEqual(history.data.workOrders, []);
    assert.deepEqual(history.data.invoices, []);
    assert.deepEqual(history.data.appliances, []);
  });
});

describe('Appliances: creation validation', () => {
  it('rejects a missing customer_id, category_id, or brand', async () => {
    const cust = await createCustomer(company);
    const category = await firstCategory(company);

    const noCustomer = await api('POST', '/api/appliances', {
      token: company.token,
      body: { category_id: category.id, brand: 'Acme' }
    });
    assert.equal(noCustomer.status, 400);

    const noCategory = await api('POST', '/api/appliances', {
      token: company.token,
      body: { customer_id: cust.id, brand: 'Acme' }
    });
    assert.equal(noCategory.status, 400);

    const noBrand = await api('POST', '/api/appliances', {
      token: company.token,
      body: { customer_id: cust.id, category_id: category.id }
    });
    assert.equal(noBrand.status, 400);
  });

  it('creates an appliance and returns it joined with its category name', async () => {
    const cust = await createCustomer(company);
    const category = await firstCategory(company);

    const create = await api('POST', '/api/appliances', {
      token: company.token,
      body: { customer_id: cust.id, category_id: category.id, brand: 'Acme', model: 'X100' }
    });
    assert.equal(create.status, 201);
    assert.equal(create.data.brand, 'Acme');
    assert.equal(create.data.model, 'X100');
    assert.equal(create.data.category_name, category.name);
  });

  it('lists appliances for a customer within the same company', async () => {
    const cust = await createCustomer(company);
    const category = await firstCategory(company);
    await api('POST', '/api/appliances', {
      token: company.token,
      body: { customer_id: cust.id, category_id: category.id, brand: 'ListedBrand' }
    });

    const list = await api('GET', `/api/appliances/customer/${cust.id}`, { token: company.token });
    assert.equal(list.status, 200);
    assert.ok(list.data.data.some(a => a.brand === 'ListedBrand'));
  });

  it('has no PUT or DELETE route (append-only by design, not an oversight)', async () => {
    const cust = await createCustomer(company);
    const category = await firstCategory(company);
    const create = await api('POST', '/api/appliances', {
      token: company.token,
      body: { customer_id: cust.id, category_id: category.id, brand: 'Immutable' }
    });

    const put = await api('PUT', `/api/appliances/${create.data.id}`, {
      token: company.token,
      body: { brand: 'Changed' }
    });
    assert.equal(put.status, 404);

    const del = await api('DELETE', `/api/appliances/${create.data.id}`, { token: company.token });
    assert.equal(del.status, 404);
  });
});
