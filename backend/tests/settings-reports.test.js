/**
 * Suite #6: settings & reports tests.
 *
 * Both route files had zero test coverage before this suite (named
 * explicitly as the gap in CLAUDE.md's "Testing" section). Writing it
 * caught a real bug: settings.js's PUT /company and PUT /:key were gated
 * with requirePermission('settings', 'r') -- read-only -- instead of 'rw'
 * like every other write route in the codebase, so a role with only
 * settings:'r' (the seeded 'manager' role) could actually write company
 * settings. Fixed alongside this suite; the permission tests below are
 * the regression test for that fix.
 *
 * Also covers reports.js's aggregation correctness (dashboard KPIs,
 * monthly sales, technician performance) against real fixture data, not
 * just permission checks.
 *
 * Same dedicated `repairpro_test` database as suites #1-5. Run with `npm test`.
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

async function createWorkOrder(owner, customerId, extra = {}) {
  const res = await api('POST', '/api/work-orders', {
    token: owner.token,
    body: { customer_id: customerId, problem_description: 'Broken thing', ...extra }
  });
  assert.equal(res.status, 201, `setup: create work order failed: ${JSON.stringify(res.data)}`);
  return res.data;
}

async function setStatus(owner, workOrderId, statusId) {
  const res = await api('PATCH', `/api/work-orders/${workOrderId}/status`, {
    token: owner.token,
    body: { status_id: statusId }
  });
  assert.equal(res.status, 200, `setup: status update failed: ${JSON.stringify(res.data)}`);
}

async function createInvoice(owner, customerId, unitPrice = 100) {
  const res = await api('POST', '/api/invoices', {
    token: owner.token,
    body: {
      customer_id: customerId,
      items: [{ description: 'Labor', item_type: 'labor', quantity: 1, unit_price: unitPrice }]
    }
  });
  assert.equal(res.status, 201, `setup: create invoice failed: ${JSON.stringify(res.data)}`);
  return res.data;
}

async function recordPayment(owner, invoiceId, amount) {
  const res = await api('POST', '/api/payments', {
    token: owner.token,
    body: { invoice_id: invoiceId, payment_method: 'cash', amount }
  });
  assert.equal(res.status, 201, `setup: record payment failed: ${JSON.stringify(res.data)}`);
}

describe('Settings permissions (regression: write gate was checking "r" not "rw")', () => {
  it('admin can read and update company settings and a language', async () => {
    const get = await api('GET', '/api/settings', { token: company.token });
    assert.equal(get.status, 200);
    assert.equal(get.data.company.id, company.companyId);

    const put = await api('PUT', '/api/settings/company', {
      token: company.token,
      body: { name: 'Updated Co Name', language: 'es' }
    });
    assert.equal(put.status, 200);

    const after1 = await api('GET', '/api/settings', { token: company.token });
    assert.equal(after1.data.company.name, 'Updated Co Name');
    assert.equal(after1.data.company.language, 'es');
  });

  it('rejects an invalid language', async () => {
    const res = await api('PUT', '/api/settings/company', {
      token: company.token,
      body: { name: 'X', language: 'not-a-real-locale' }
    });
    assert.equal(res.status, 400);
  });

  it('a manager (settings:"r") can read but NOT write company settings', async () => {
    const manager = await createUserWithRole(company, 'manager');

    const get = await api('GET', '/api/settings', { token: manager.token });
    assert.equal(get.status, 200);

    const putCompany = await api('PUT', '/api/settings/company', {
      token: manager.token,
      body: { name: 'Hijacked By Manager' }
    });
    assert.equal(putCompany.status, 403, 'settings:"r" must not permit writes');

    const putKey = await api('PUT', '/api/settings/some-key', {
      token: manager.token,
      body: { value: 'hijacked' }
    });
    assert.equal(putKey.status, 403, 'settings:"r" must not permit writes');

    // Confirm the rejected write didn't sneak through.
    const stillOriginal = await api('GET', '/api/settings', { token: company.token });
    assert.notEqual(stillOriginal.data.company.name, 'Hijacked By Manager');
  });

  it('a role with no "settings" permission at all is rejected on both read and write', async () => {
    const technician = await createUserWithRole(company, 'technician');

    const get = await api('GET', '/api/settings', { token: technician.token });
    assert.equal(get.status, 403);

    const put = await api('PUT', '/api/settings/company', {
      token: technician.token,
      body: { name: 'Should not work' }
    });
    assert.equal(put.status, 403);
  });

  it('stores and retrieves an arbitrary settings key', async () => {
    const put = await api('PUT', '/api/settings/invoice_footer', {
      token: company.token,
      body: { value: 'Thanks for your business!' }
    });
    assert.equal(put.status, 200);

    const get = await api('GET', '/api/settings', { token: company.token });
    assert.equal(get.data.settings.invoice_footer, 'Thanks for your business!');
  });
});

describe('Reports: dashboard KPIs', () => {
  it('aggregates revenue, AR, open work orders, and customer count correctly for the caller\'s company only', async () => {
    const fresh = await signupCompany();
    const other = await signupCompany();

    const cust = await createCustomer(fresh);
    const allStatuses = await statuses(fresh);
    const openStatus = allStatuses.find(s => !['delivered', 'cancelled'].includes(s.key));
    const closedStatus = allStatuses.find(s => s.key === 'delivered') || allStatuses[allStatuses.length - 1];

    const woOpen = await createWorkOrder(fresh, cust.id);
    await setStatus(fresh, woOpen.id, openStatus.id);
    const woClosed = await createWorkOrder(fresh, cust.id);
    await setStatus(fresh, woClosed.id, closedStatus.id);

    // Invoice A: created, then explicitly marked "sent" with no payment.
    // subtotal 300 * 1.08 tax = total/due 324. Counts toward AR (status
    // "sent"), not toward this-month revenue (amount_paid stays 0).
    const invoiceA = await createInvoice(fresh, cust.id, 300);
    const markSent = await api('PATCH', `/api/invoices/${invoiceA.id}/status`, {
      token: fresh.token, body: { status: 'sent' }
    });
    assert.equal(markSent.status, 200);

    // Invoice B: subtotal 200 * 1.08 tax = total 216, due 216. A partial
    // payment of 80 moves it to status "partial" (due 136) and contributes
    // 80 to this-month revenue.
    const invoiceB = await createInvoice(fresh, cust.id, 200);
    await recordPayment(fresh, invoiceB.id, 80);

    // Noise in another company -- must never leak into fresh's dashboard.
    const otherCust = await createCustomer(other);
    await createInvoice(other, otherCust.id, 9999);

    const dash = await api('GET', '/api/reports/dashboard', { token: fresh.token });
    assert.equal(dash.status, 200);
    assert.equal(Number(dash.data.monthRevenue), 80);
    assert.equal(Number(dash.data.totalAR), 324 + 136);
    assert.equal(Number(dash.data.openWorkOrders), 1);
    assert.equal(Number(dash.data.totalCustomers), 1);
    assert.ok(dash.data.recentOrders.some(o => o.order_number === woOpen.order_number));
    assert.ok(dash.data.recentOrders.some(o => o.order_number === woClosed.order_number));
    assert.ok(!dash.data.recentOrders.some(o => Number(o.total_cost) === 9999));

    const thisMonth = new Date().toLocaleString('en-US', { month: 'short' });
    const monthEntry = dash.data.monthlyRevenue.find(m => m.month === thisMonth);
    assert.ok(monthEntry, 'expected a monthlyRevenue entry for the current month');
    assert.equal(Number(monthEntry.revenue), 80);
  });

  it('requires "reports" permission (technician role has none)', async () => {
    const technician = await createUserWithRole(company, 'technician');
    const res = await api('GET', '/api/reports/dashboard', { token: technician.token });
    assert.equal(res.status, 403);
  });
});

describe('Reports: monthly sales', () => {
  it('sums gross/collected/outstanding per month, scoped to the requested year and company', async () => {
    const fresh = await signupCompany();
    const cust = await createCustomer(fresh);
    const year = new Date().getFullYear();

    // subtotal 300 * 1.08 (default tax_rate) = total/gross 324.
    const inv = await createInvoice(fresh, cust.id, 300);
    await recordPayment(fresh, inv.id, 100);

    const res = await api('GET', `/api/reports/sales?year=${year}`, { token: fresh.token });
    assert.equal(res.status, 200);
    const thisMonthNum = new Date().getMonth() + 1;
    const row = res.data.data.find(r => r.month_num === thisMonthNum);
    assert.ok(row, 'expected a row for the current month');
    assert.equal(Number(row.gross), 324);
    assert.equal(Number(row.collected), 100);
    assert.equal(Number(row.outstanding), 224);
    assert.equal(Number(row.invoice_count), 1);
  });

  it('excludes voided invoices from the sales report', async () => {
    const fresh = await signupCompany();
    const cust = await createCustomer(fresh);
    const inv = await createInvoice(fresh, cust.id, 500);
    const del = await api('DELETE', `/api/invoices/${inv.id}`, { token: fresh.token });
    assert.equal(del.status, 200);

    const year = new Date().getFullYear();
    const res = await api('GET', `/api/reports/sales?year=${year}`, { token: fresh.token });
    const thisMonthNum = new Date().getMonth() + 1;
    const row = res.data.data.find(r => r.month_num === thisMonthNum);
    assert.ok(!row, 'a voided invoice must not appear in the sales report at all');
  });
});

describe('Reports: technician performance', () => {
  it('counts total/completed jobs and cost totals per technician, scoped to the company', async () => {
    const fresh = await signupCompany();
    const cust = await createCustomer(fresh);
    const tech = await createTechnician(fresh);
    const allStatuses = await statuses(fresh);
    const deliveredStatus = allStatuses.find(s => s.key === 'delivered') || allStatuses[allStatuses.length - 1];

    const wo = await createWorkOrder(fresh, cust.id, { technician_id: tech.id });
    const update = await api('PUT', `/api/work-orders/${wo.id}`, {
      token: fresh.token,
      body: { status_id: deliveredStatus.id, technician_id: tech.id, labor_cost: 60, parts_cost: 40 }
    });
    assert.equal(update.status, 200);

    const res = await api('GET', '/api/reports/technicians', { token: fresh.token });
    assert.equal(res.status, 200);
    const row = res.data.data.find(r => r.technician === `${tech.first_name} ${tech.last_name}`);
    assert.ok(row, 'expected a row for the created technician');
    assert.equal(Number(row.total_jobs), 1);
    assert.equal(Number(row.completed), deliveredStatus.key === 'delivered' ? 1 : 0);
    assert.equal(Number(row.total_labor), 60);
    assert.equal(Number(row.total_parts), 40);
  });
});
