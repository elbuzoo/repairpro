/**
 * Suite #12: database transaction atomicity tests.
 *
 * services/db.js's transaction() wrapper (begin -> callback -> commit, or
 * rollback + rethrow on error, always release()) backs every multi-statement
 * write in the app (invoice + its line items, payment + invoice balance
 * update, signup's company + user + seed rows) but had never been directly
 * tested -- every prior suite only exercised the happy path.
 *
 * Uses invoice creation (invoice row + a loop of invoice_items inserts,
 * routes/invoices.js POST /) as the real-world vehicle, since it's the one
 * transactional write where a later statement can be made to fail on
 * demand via ordinary request input (an invalid item_type or an
 * over-length description), after an earlier statement in the same
 * transaction has already succeeded -- exactly the scenario that would
 * leak a partial row if rollback were broken.
 *
 * This is regression-hardening, not a bug hunt with a known target:
 * empirically confirmed via a manual request against the dev server before
 * writing this suite that rollback already works correctly (the invoice
 * count didn't change after a forced mid-transaction failure). No app bug
 * expected or found here -- same category as suites #4, #5, and #9's
 * appliances half.
 *
 * Same dedicated `repairpro_test` database as suites #1-11. Run with `npm test`.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { api, signupCompany, getBaseUrl } from './helpers/testApp.js';
import { query } from '../services/db.js';

before(async () => {
  await getBaseUrl();
});

after(() => {
  setImmediate(() => process.exit(0));
});

async function createCustomer(owner) {
  const res = await api('POST', '/api/customers', {
    token: owner.token,
    body: { first_name: 'Atom', last_name: 'Icity' }
  });
  assert.equal(res.status, 201, `setup: create customer failed: ${JSON.stringify(res.data)}`);
  return res.data;
}

async function invoiceCount(companyId) {
  const [rows] = await query('SELECT COUNT(*) AS cnt FROM invoices WHERE company_id = ?', [companyId]);
  return rows[0].cnt;
}

async function itemCount(companyId) {
  const [rows] = await query(
    `SELECT COUNT(*) AS cnt FROM invoice_items ii
     JOIN invoices i ON i.id = ii.invoice_id
     WHERE i.company_id = ?`,
    [companyId]
  );
  return rows[0].cnt;
}

describe('Invoice creation transaction atomicity', () => {
  it('rolls back the invoice row and any already-inserted items when a later item has an invalid item_type', async () => {
    const fresh = await signupCompany();
    const cust = await createCustomer(fresh);
    assert.equal(await invoiceCount(fresh.companyId), 0);

    const res = await api('POST', '/api/invoices', {
      token: fresh.token,
      body: {
        customer_id: cust.id,
        items: [
          { description: 'Good item', item_type: 'labor', quantity: 1, unit_price: 10 },
          { description: 'Bad item', item_type: 'not-a-real-enum-value', quantity: 1, unit_price: 5 }
        ]
      }
    });
    assert.equal(res.status, 500, `expected the invalid item_type to fail the request: ${JSON.stringify(res.data)}`);

    assert.equal(await invoiceCount(fresh.companyId), 0, 'the invoice row must not have leaked past the rollback');
    assert.equal(await itemCount(fresh.companyId), 0, 'the first (valid) item must not have leaked past the rollback');
  });

  it('rolls back when a later item description exceeds the column length', async () => {
    const fresh = await signupCompany();
    const cust = await createCustomer(fresh);

    const res = await api('POST', '/api/invoices', {
      token: fresh.token,
      body: {
        customer_id: cust.id,
        items: [
          { description: 'Good item', item_type: 'labor', quantity: 1, unit_price: 10 },
          { description: 'x'.repeat(300), item_type: 'part', quantity: 1, unit_price: 5 }
        ]
      }
    });
    assert.equal(res.status, 500, `expected the over-length description to fail the request: ${JSON.stringify(res.data)}`);

    assert.equal(await invoiceCount(fresh.companyId), 0);
    assert.equal(await itemCount(fresh.companyId), 0);
  });

  it('does not skip an invoice number after a rolled-back attempt', async () => {
    const fresh = await signupCompany();
    const cust = await createCustomer(fresh);
    const year = new Date().getFullYear();

    const first = await api('POST', '/api/invoices', {
      token: fresh.token,
      body: { customer_id: cust.id, items: [{ description: 'First', item_type: 'labor', quantity: 1, unit_price: 10 }] }
    });
    assert.equal(first.status, 201);
    assert.equal(first.data.invoice_number, `INV-${year}-0001`);

    const failed = await api('POST', '/api/invoices', {
      token: fresh.token,
      body: {
        customer_id: cust.id,
        items: [{ description: 'Bad item', item_type: 'not-a-real-enum-value', quantity: 1, unit_price: 5 }]
      }
    });
    assert.equal(failed.status, 500);

    const second = await api('POST', '/api/invoices', {
      token: fresh.token,
      body: { customer_id: cust.id, items: [{ description: 'Second', item_type: 'labor', quantity: 1, unit_price: 20 }] }
    });
    assert.equal(second.status, 201);
    assert.equal(second.data.invoice_number, `INV-${year}-0002`, 'the failed attempt must not have consumed a number');
  });

  it('the connection pool stays healthy after a rollback (a subsequent request still succeeds)', async () => {
    const fresh = await signupCompany();
    const cust = await createCustomer(fresh);

    const failed = await api('POST', '/api/invoices', {
      token: fresh.token,
      body: {
        customer_id: cust.id,
        items: [{ description: 'Bad item', item_type: 'not-a-real-enum-value', quantity: 1, unit_price: 5 }]
      }
    });
    assert.equal(failed.status, 500);

    const after1 = await api('GET', '/api/customers', { token: fresh.token });
    assert.equal(after1.status, 200);
    const after2 = await api('POST', '/api/invoices', {
      token: fresh.token,
      body: { customer_id: cust.id, items: [{ description: 'Recovered', item_type: 'labor', quantity: 1, unit_price: 15 }] }
    });
    assert.equal(after2.status, 201);
  });
});
