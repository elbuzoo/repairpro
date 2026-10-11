/**
 * Suite #22: subscriptions (2026-10-11).
 *
 * A company's status comes from two dates on `companies` (trial_ends_at,
 * paid_through; see services/subscription.js). Signup starts a 30-day
 * trial. A lapsed company is read-only: middleware/auth.js answers every
 * non-GET request outside /api/auth with 402. Payment is recorded by the
 * operator (scripts/subscription.mjs), never through the API, so the tests
 * set the dates directly in the test database.
 *
 * Rate-limited calls in this file: 2 signups, 1 change-password.
 *
 * Same dedicated `repairpro_test` database as suites #1-21. Run with `npm test`.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { api, signupCompany, getBaseUrl } from './helpers/testApp.js';
import { query } from '../services/db.js';
import { subscriptionStatus } from '../services/subscription.js';
import { PLAN } from '../config/plans.js';

let a, b, customer, invoice;

const setDates = (company, trial, paid) =>
  query('UPDATE companies SET trial_ends_at = ?, paid_through = ? WHERE id = ?', [trial, paid, company.companyId]);
const status = async (company) => (await api('GET', '/api/subscription', { token: company.token })).data;
const addCustomer = (company) =>
  api('POST', '/api/customers', { token: company.token, body: { first_name: 'Sub', last_name: 'Scriber' } });

before(async () => {
  await getBaseUrl();
  a = await signupCompany();
  b = await signupCompany();
  customer = (await addCustomer(a)).data;
  invoice = (await api('POST', '/api/invoices', {
    token: a.token,
    body: { customer_id: customer.id, items: [{ description: 'Labor', item_type: 'labor', quantity: 1, unit_price: 50 }] }
  })).data;
});

after(() => {
  setImmediate(() => process.exit(0));
});

describe('subscriptionStatus()', () => {
  const now = new Date(Date.UTC(2026, 5, 15, 14, 30)); // 15 June 2026, mid-afternoon UTC
  const day = (y, m, d) => new Date(Date.UTC(y, m, d));     // how the pool returns a DATE column

  it('treats a company with no dates as active without a limit', () => {
    assert.deepEqual(subscriptionStatus({ trial_ends_at: null, paid_through: null }, now),
      { status: 'active', trialEndsAt: null, paidThrough: null, daysLeft: null });
  });

  it('counts the last day of a trial as still in trial', () => {
    assert.deepEqual(subscriptionStatus({ trial_ends_at: day(2026, 5, 15), paid_through: null }, now),
      { status: 'trial', trialEndsAt: '2026-06-15', paidThrough: null, daysLeft: 0 });
    assert.equal(subscriptionStatus({ trial_ends_at: day(2026, 5, 14), paid_through: null }, now).status, 'lapsed');
  });

  it('lets a current payment win over an expired trial, and lapses when both are past', () => {
    const paid = subscriptionStatus({ trial_ends_at: day(2026, 0, 1), paid_through: day(2026, 6, 15) }, now);
    assert.equal(paid.status, 'active');
    assert.equal(paid.daysLeft, 30);
    assert.equal(subscriptionStatus({ trial_ends_at: day(2026, 0, 1), paid_through: day(2026, 5, 1) }, now).status, 'lapsed');
  });

  it('keeps an unexpired trial running after a payment period has ended', () => {
    assert.equal(subscriptionStatus({ trial_ends_at: day(2026, 5, 20), paid_through: day(2026, 5, 1) }, now).status, 'trial');
  });
});

describe('A new company', () => {
  it('starts on a free trial of the plan\'s length', async () => {
    const s = await status(a);
    assert.equal(s.status, 'trial');
    assert.equal(s.daysLeft, PLAN.trialDays);
    assert.equal(s.paidThrough, null);
    assert.deepEqual(s.plan, { monthlyPrice: 49, currency: 'USD', trialDays: 30 });
  });

  it('is not offered card payments when no payment provider is configured', async () => {
    const s = await status(a);
    assert.equal(s.cardPayments, false);
    assert.equal(s.hasCardSubscription, false);
    assert.equal((await api('POST', '/api/subscription/checkout', { token: a.token })).status, 503);
    assert.equal((await api('POST', '/api/subscription/portal', { token: a.token })).status, 503);
  });

  it('cannot be read without signing in', async () => {
    assert.equal((await api('GET', '/api/subscription')).status, 401);
  });
});

describe('A lapsed company', () => {
  before(() => setDates(a, '2020-01-01', null));

  it('reports itself as lapsed', async () => {
    assert.equal((await status(a)).status, 'lapsed');
  });

  it('can still read and export its records', async () => {
    assert.equal((await api('GET', '/api/customers', { token: a.token })).status, 200);
    assert.equal((await api('GET', `/api/invoices/${invoice.id}`, { token: a.token })).status, 200);
    const pdf = await api('GET', `/api/invoices/${invoice.id}/pdf`, { token: a.token });
    assert.equal(pdf.status, 200);
    assert.ok(String(pdf.data).startsWith('%PDF'));
  });

  it('is refused every change with 402, and nothing is written', async () => {
    const attempts = [
      ['POST',   '/api/customers', { first_name: 'Should', last_name: 'Fail' }],
      ['PUT',    `/api/customers/${customer.id}`, { first_name: 'Changed', last_name: 'Name' }],
      ['DELETE', `/api/customers/${customer.id}`, undefined],
      ['POST',   '/api/payments', { invoice_id: invoice.id, amount: 1, payment_method: 'cash' }],
      ['POST',   `/api/invoices/${invoice.id}/send`, undefined],
      ['PUT',    '/api/settings/company', { name: 'Renamed While Lapsed' }]
    ];
    for (const [method, path, body] of attempts) {
      const res = await api(method, path, { token: a.token, body });
      assert.equal(res.status, 402, `${method} ${path}`);
      assert.equal(res.data.code, 'subscription_lapsed');
    }

    const after = await api('GET', `/api/customers/${customer.id}`, { token: a.token });
    assert.equal(after.data.first_name, 'Sub');
    assert.equal(after.data.is_active, 1);
    const [rows] = await query('SELECT COUNT(*) AS n FROM customers WHERE company_id = ?', [a.companyId]);
    assert.equal(rows[0].n, 1);
  });

  it('can still manage its own session', async () => {
    const res = await api('POST', '/api/auth/change-password', {
      token: a.token, body: { current_password: 'not-the-password', new_password: 'WhateverPass123!' }
    });
    assert.notEqual(res.status, 402);
  });

  it('does not affect another company', async () => {
    assert.equal((await addCustomer(b)).status, 201);
    assert.equal((await status(b)).status, 'trial');
  });
});

describe('Recording a payment', () => {
  it('reopens the account for changes', async () => {
    await setDates(a, '2020-01-01', '2099-12-31');
    const s = await status(a);
    assert.equal(s.status, 'active');
    assert.equal(s.paidThrough, '2099-12-31');
    assert.equal((await addCustomer(a)).status, 201);
  });

  it('cannot be done through the API', async () => {
    await setDates(a, '2020-01-01', '2020-02-01');
    // Lapsed: the settings write itself is refused...
    assert.equal((await api('PUT', '/api/settings/company', {
      token: a.token, body: { name: 'Free Forever', paid_through: '2099-01-01', trial_ends_at: '2099-01-01' }
    })).status, 402);

    // ...and on an active account the same fields are simply ignored.
    await api('PUT', '/api/settings/company', {
      token: b.token, body: { name: 'Company B', paid_through: '2099-01-01', trial_ends_at: '2099-01-01' }
    });
    assert.equal((await status(b)).paidThrough, null);
    assert.equal((await status(b)).daysLeft, PLAN.trialDays);
  });
});

describe('A company from before billing existed', () => {
  it('has no limit', async () => {
    await setDates(a, null, null);
    const s = await status(a);
    assert.equal(s.status, 'active');
    assert.equal(s.daysLeft, null);
    assert.equal((await addCustomer(a)).status, 201);
  });
});
