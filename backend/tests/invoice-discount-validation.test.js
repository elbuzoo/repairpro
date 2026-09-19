/**
 * Suite #13: invoice discount validation tests.
 *
 * invoices.js's POST / had zero bounds checking on discount_value, found
 * while reviewing already-covered files for edge cases (suite #7 only
 * exercised valid discount values). Confirmed two real bugs empirically
 * against the dev server before fixing:
 *
 *  1. An oversized discount (a percent discount over 100%, or a fixed
 *     discount larger than the subtotal) produced a negative
 *     tax_amount/total/amount_due. Once created, the invoice was
 *     permanently stuck -- payments.js's overpayment check
 *     (amount > amount_due) rejects *any* positive payment against a
 *     negative balance, since anything positive "exceeds" a negative
 *     number. No path to resolution short of direct DB intervention.
 *  2. A negative discount_value acted as a hidden surcharge -- it
 *     increased the total instead of being rejected, since the code never
 *     checked the sign.
 *
 * Fixed by validating discount_value (non-negative, percent <= 100%,
 * fixed <= subtotal) before ever computing totals or touching the DB,
 * returning a clean 400 instead of a silently nonsensical invoice.
 *
 * Same dedicated `repairpro_test` database as suites #1-12. Run with `npm test`.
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
    body: { first_name: 'Dis', last_name: 'Count' }
  });
  assert.equal(res.status, 201, `setup: create customer failed: ${JSON.stringify(res.data)}`);
  return res.data;
}

describe('Discount bounds validation (regression: negative-total bug)', () => {
  it('rejects a percent discount over 100%', async () => {
    const cust = await createCustomer(company);
    const res = await api('POST', '/api/invoices', {
      token: company.token,
      body: {
        customer_id: cust.id,
        discount_type: 'percent',
        discount_value: 150,
        items: [{ description: 'Test', item_type: 'labor', quantity: 1, unit_price: 100 }]
      }
    });
    assert.equal(res.status, 400);
  });

  it('rejects a fixed discount larger than the subtotal', async () => {
    const cust = await createCustomer(company);
    const res = await api('POST', '/api/invoices', {
      token: company.token,
      body: {
        customer_id: cust.id,
        discount_type: 'fixed',
        discount_value: 500,
        items: [{ description: 'Test', item_type: 'labor', quantity: 1, unit_price: 100 }]
      }
    });
    assert.equal(res.status, 400);
  });

  it('rejects a negative discount_value for either discount type', async () => {
    const cust = await createCustomer(company);

    const percentRes = await api('POST', '/api/invoices', {
      token: company.token,
      body: {
        customer_id: cust.id,
        discount_type: 'percent',
        discount_value: -10,
        items: [{ description: 'Test', item_type: 'labor', quantity: 1, unit_price: 100 }]
      }
    });
    assert.equal(percentRes.status, 400);

    const fixedRes = await api('POST', '/api/invoices', {
      token: company.token,
      body: {
        customer_id: cust.id,
        discount_type: 'fixed',
        discount_value: -50,
        items: [{ description: 'Test', item_type: 'labor', quantity: 1, unit_price: 100 }]
      }
    });
    assert.equal(fixedRes.status, 400);
  });

  it('accepts a percent discount of exactly 100%', async () => {
    const cust = await createCustomer(company);
    const res = await api('POST', '/api/invoices', {
      token: company.token,
      body: {
        customer_id: cust.id,
        discount_type: 'percent',
        discount_value: 100,
        tax_rate: 0,
        items: [{ description: 'Test', item_type: 'labor', quantity: 1, unit_price: 100 }]
      }
    });
    assert.equal(res.status, 201, JSON.stringify(res.data));
    assert.equal(Number(res.data.discount_amount), 100);
    assert.equal(Number(res.data.total), 0);
    assert.equal(Number(res.data.amount_due), 0);
  });

  it('accepts a fixed discount exactly equal to the subtotal', async () => {
    const cust = await createCustomer(company);
    const res = await api('POST', '/api/invoices', {
      token: company.token,
      body: {
        customer_id: cust.id,
        discount_type: 'fixed',
        discount_value: 100,
        tax_rate: 0,
        items: [{ description: 'Test', item_type: 'labor', quantity: 1, unit_price: 100 }]
      }
    });
    assert.equal(res.status, 201, JSON.stringify(res.data));
    assert.equal(Number(res.data.total), 0);
  });

  it('never produces a negative total/amount_due, confirming the original bug is closed', async () => {
    const cust = await createCustomer(company);
    const res = await api('POST', '/api/invoices', {
      token: company.token,
      body: {
        customer_id: cust.id,
        discount_type: 'percent',
        discount_value: 200,
        items: [{ description: 'Test', item_type: 'labor', quantity: 1, unit_price: 100 }]
      }
    });
    assert.equal(res.status, 400, 'the request that used to produce a -$54 total must now be rejected outright');
  });
});
