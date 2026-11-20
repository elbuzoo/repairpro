/**
 * Suite #14: payment amount validation tests.
 *
 * payments.js's POST / had no positivity check on `amount` -- another
 * unvalidated financial field in an already-covered file (suite #7 only
 * ever exercised positive payment amounts), same bug shape as suite #13's
 * invoice discount finding. Confirmed a real, live bug empirically against
 * the dev server before fixing: `!amount` only rejects `0`/missing (a
 * negative number is truthy in JS), and the overpayment check
 * (`amount > amount_due`) never fires for a negative amount against a
 * positive balance. Recording a payment of -50 against a fully-paid
 * ($108, amount_due: 0, status: 'paid') invoice was accepted, silently
 * reverting it to amount_paid: 58 / amount_due: 50 / status: 'partial' --
 * a fake negative "payment" sitting in the history indistinguishable from
 * a real one, effectively letting anyone with payments:'rw' un-pay a real
 * invoice.
 *
 * Fixed by validating `amount > 0` before any DB work.
 *
 * Same dedicated `repairpro_test` database as suites #1-13. Run with `npm test`.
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

async function createInvoice(owner, overrides = {}) {
  const cust = await api('POST', '/api/customers', {
    token: owner.token,
    body: { first_name: 'Pay', last_name: 'Ment' }
  });
  assert.equal(cust.status, 201, `setup: create customer failed: ${JSON.stringify(cust.data)}`);

  const inv = await api('POST', '/api/invoices', {
    token: owner.token,
    body: {
      customer_id: cust.data.id,
      items: [{ description: 'Labor', item_type: 'labor', quantity: 1, unit_price: 100 }],
      tax_rate: 0.08,
      ...overrides
    }
  });
  assert.equal(inv.status, 201, `setup: create invoice failed: ${JSON.stringify(inv.data)}`);
  return inv.data;
}

describe('Payment amount validation (regression: negative-amount bug)', () => {
  it('rejects a negative amount', async () => {
    const inv = await createInvoice(company);
    const res = await api('POST', '/api/payments', {
      token: company.token,
      body: { invoice_id: inv.id, payment_method: 'cash', amount: -50 }
    });
    assert.equal(res.status, 400);
  });

  it('rejects an amount of exactly zero', async () => {
    const inv = await createInvoice(company);
    const res = await api('POST', '/api/payments', {
      token: company.token,
      body: { invoice_id: inv.id, payment_method: 'cash', amount: 0 }
    });
    assert.equal(res.status, 400);
  });

  it('accepts a normal positive payment', async () => {
    const inv = await createInvoice(company);
    const res = await api('POST', '/api/payments', {
      token: company.token,
      body: { invoice_id: inv.id, payment_method: 'cash', amount: 50 }
    });
    assert.equal(res.status, 201);
  });

  it('a negative "payment" can no longer un-pay a fully-paid invoice (direct regression)', async () => {
    const inv = await createInvoice(company);
    assert.equal(Number(inv.total), 108);

    const full = await api('POST', '/api/payments', {
      token: company.token,
      body: { invoice_id: inv.id, payment_method: 'cash', amount: 108 }
    });
    assert.equal(full.status, 201);

    const before = await api('GET', `/api/invoices/${inv.id}`, { token: company.token });
    assert.equal(before.data.status, 'paid');
    assert.equal(Number(before.data.amount_paid), 108);
    assert.equal(Number(before.data.amount_due), 0);

    const negative = await api('POST', '/api/payments', {
      token: company.token,
      body: { invoice_id: inv.id, payment_method: 'cash', amount: -50 }
    });
    assert.equal(negative.status, 400, 'the negative "payment" that used to un-pay the invoice must now be rejected');

    const after1 = await api('GET', `/api/invoices/${inv.id}`, { token: company.token });
    assert.equal(after1.data.status, 'paid', 'a rejected negative payment must not change invoice status');
    assert.equal(Number(after1.data.amount_paid), 108);
    assert.equal(Number(after1.data.amount_due), 0);
    assert.equal(after1.data.payments.length, 1, 'the rejected negative payment must not appear in payment history');
  });
});

describe('Paying the exact balance in instalments (regression: floating-point cents)', () => {
  it('ends paid with nothing due when the instalments add up to the total', async () => {
    // 7 x $9 + 8% tax = $68.04. In floating point 10 + 58.04 is 68.03999...,
    // which used to leave the invoice 'partial' with amount_due 0 -- and
    // then no payment at all could be recorded against it.
    const inv = await createInvoice(company, {
      items: [{ description: 'Parts', item_type: 'part', quantity: 7, unit_price: 9 }]
    });
    assert.equal(Number(inv.total), 68.04);

    const pay = (amount) => api('POST', '/api/payments', {
      token: company.token,
      body: { invoice_id: inv.id, payment_method: 'cash', amount }
    });
    assert.equal((await pay(10)).status, 201);
    assert.equal((await pay(58.04)).status, 201);

    const after = await api('GET', `/api/invoices/${inv.id}`, { token: company.token });
    assert.equal(after.data.status, 'paid');
    assert.equal(Number(after.data.amount_paid), 68.04);
    assert.equal(Number(after.data.amount_due), 0);
  });
});
