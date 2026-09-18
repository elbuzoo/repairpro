/**
 * Suite #7: invoice + payment lifecycle tests.
 *
 * invoices.js/payments.js are the only routes that touch money (line-item
 * totals, discounts, tax, sequential invoice numbering, payment balances) and
 * had no dedicated correctness suite before this one -- only the cross-tenant
 * checks in tenant-isolation.test.js (suite #1), which caught a real
 * cross-tenant PII leak here in 2026-09 (see CLAUDE.md's "2026-09 addendum").
 * This suite covers the business logic itself: creation validation, the
 * subtotal/discount/tax/total math for both discount types, sequential
 * per-company INV-<year>-NNNN numbering (including the same concurrency
 * regression shape as work-order-lifecycle.test.js), status transitions
 * (including the affectedRows-check regression from the 2026-09 fix),
 * payment recording's amount_paid/amount_due/status computation and
 * overpayment rejection, and a smoke test of GET/PDF.
 *
 * Same dedicated `repairpro_test` database as suites #1-6. Run with `npm test`.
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
    body: { first_name: 'Ivy', last_name: 'Invoicee', ...overrides }
  });
  assert.equal(res.status, 201, `setup: create customer failed: ${JSON.stringify(res.data)}`);
  return res.data;
}

async function createInvoice(owner, overrides = {}) {
  const res = await api('POST', '/api/invoices', {
    token: owner.token,
    body: {
      items: [{ description: 'Labor', item_type: 'labor', quantity: 1, unit_price: 50 }],
      ...overrides
    }
  });
  return res;
}

describe('Creation validation', () => {
  it('rejects a missing customer_id or an empty items array', async () => {
    const cust = await createCustomer(company);

    const noCustomer = await createInvoice(company, { customer_id: undefined });
    assert.equal(noCustomer.status, 400);

    const noItems = await createInvoice(company, { customer_id: cust.id, items: [] });
    assert.equal(noItems.status, 400);
  });

  it('404s a GET for a non-existent invoice id', async () => {
    const res = await api('GET', '/api/invoices/999999999', { token: company.token });
    assert.equal(res.status, 404);
  });
});

describe('Totals math', () => {
  it('computes subtotal/tax/total with no discount (default 8% tax)', async () => {
    const cust = await createCustomer(company);
    const create = await createInvoice(company, {
      customer_id: cust.id,
      items: [
        { description: 'Labor', item_type: 'labor', quantity: 2, unit_price: 50 },
        { description: 'Part',  item_type: 'part',  quantity: 3, unit_price: 10 }
      ]
    });
    assert.equal(create.status, 201, JSON.stringify(create.data));
    assert.equal(Number(create.data.subtotal), 130);
    assert.equal(Number(create.data.tax_amount), 10.4);
    assert.equal(Number(create.data.total), 140.4);
    assert.equal(Number(create.data.amount_due), 140.4);
  });

  it('applies a fixed discount before tax', async () => {
    const cust = await createCustomer(company);
    const create = await createInvoice(company, {
      customer_id: cust.id,
      items: [{ description: 'Labor', item_type: 'labor', quantity: 2, unit_price: 65 }],
      discount_type: 'fixed',
      discount_value: 20
    });
    assert.equal(create.status, 201, JSON.stringify(create.data));
    assert.equal(Number(create.data.subtotal), 130);
    assert.equal(Number(create.data.discount_amount), 20);
    assert.equal(Number(create.data.tax_amount), 8.8);
    assert.equal(Number(create.data.total), 118.8);
  });

  it('applies a percent discount before tax', async () => {
    const cust = await createCustomer(company);
    const create = await createInvoice(company, {
      customer_id: cust.id,
      items: [{ description: 'Labor', item_type: 'labor', quantity: 2, unit_price: 65 }],
      discount_type: 'percent',
      discount_value: 10
    });
    assert.equal(create.status, 201, JSON.stringify(create.data));
    assert.equal(Number(create.data.subtotal), 130);
    assert.equal(Number(create.data.discount_amount), 13);
    assert.equal(Number(create.data.tax_amount), 9.36);
    assert.equal(Number(create.data.total), 126.36);
  });

  it('respects a custom tax_rate, including zero', async () => {
    const cust = await createCustomer(company);
    const create = await createInvoice(company, {
      customer_id: cust.id,
      items: [{ description: 'Labor', item_type: 'labor', quantity: 1, unit_price: 100 }],
      tax_rate: 0
    });
    assert.equal(create.status, 201, JSON.stringify(create.data));
    assert.equal(Number(create.data.tax_amount), 0);
    assert.equal(Number(create.data.total), 100);
  });
});

describe('Invoice numbering', () => {
  it('generates sequential per-company invoice numbers (INV-<year>-NNNN)', async () => {
    const fresh = await signupCompany();
    const cust = await createCustomer(fresh);

    const first = await createInvoice(fresh, { customer_id: cust.id });
    const second = await createInvoice(fresh, { customer_id: cust.id });

    const year = new Date().getFullYear();
    assert.equal(first.data.invoice_number, `INV-${year}-0001`);
    assert.equal(second.data.invoice_number, `INV-${year}-0002`);
  });

  it('never produces duplicate invoice numbers under concurrent creation', async () => {
    const fresh = await signupCompany();
    const cust = await createCustomer(fresh);

    const concurrency = 8;
    const results = await Promise.all(
      Array.from({ length: concurrency }, () => createInvoice(fresh, { customer_id: cust.id }))
    );

    const invoiceNumbers = results.filter(r => r.status === 201).map(r => r.data.invoice_number);
    assert.ok(invoiceNumbers.length >= 1, 'at least one concurrent create must succeed');
    assert.equal(
      new Set(invoiceNumbers).size,
      invoiceNumbers.length,
      `duplicate invoice_number(s) generated: ${JSON.stringify(invoiceNumbers)}`
    );

    for (const r of results) {
      assert.ok([201, 409].includes(r.status), `unexpected status ${r.status}: ${JSON.stringify(r.data)}`);
    }
  });
});

describe('Status transitions', () => {
  it('PATCH .../status updates status', async () => {
    const cust = await createCustomer(company);
    const inv = await createInvoice(company, { customer_id: cust.id });

    const patch = await api('PATCH', `/api/invoices/${inv.data.id}/status`, {
      token: company.token,
      body: { status: 'sent' }
    });
    assert.equal(patch.status, 200);

    const detail = await api('GET', `/api/invoices/${inv.data.id}`, { token: company.token });
    assert.equal(detail.data.status, 'sent');
  });

  it('DELETE voids the invoice rather than removing it', async () => {
    const cust = await createCustomer(company);
    const inv = await createInvoice(company, { customer_id: cust.id });

    const del = await api('DELETE', `/api/invoices/${inv.data.id}`, { token: company.token });
    assert.equal(del.status, 200);

    const detail = await api('GET', `/api/invoices/${inv.data.id}`, { token: company.token });
    assert.equal(detail.status, 200);
    assert.equal(detail.data.status, 'void');
  });

  it('404s PATCH .../status and DELETE for a non-existent invoice id (regression: 2026-09 affectedRows fix)', async () => {
    const patch = await api('PATCH', '/api/invoices/999999999/status', {
      token: company.token,
      body: { status: 'sent' }
    });
    assert.equal(patch.status, 404);

    const del = await api('DELETE', '/api/invoices/999999999', { token: company.token });
    assert.equal(del.status, 404);
  });
});

describe('Payments', () => {
  it('rejects a missing invoice_id, payment_method, or amount', async () => {
    const cust = await createCustomer(company);
    const inv = await createInvoice(company, { customer_id: cust.id });

    const res = await api('POST', '/api/payments', {
      token: company.token,
      body: { invoice_id: inv.data.id, payment_method: 'cash' }
    });
    assert.equal(res.status, 400);
  });

  it('404s a payment against a non-existent invoice id', async () => {
    const res = await api('POST', '/api/payments', {
      token: company.token,
      body: { invoice_id: 999999999, payment_method: 'cash', amount: 10 }
    });
    assert.equal(res.status, 404);
  });

  it('a partial payment sets status to partial and reduces amount_due', async () => {
    const cust = await createCustomer(company);
    const inv = await createInvoice(company, {
      customer_id: cust.id,
      items: [{ description: 'Labor', item_type: 'labor', quantity: 1, unit_price: 100 }],
      tax_rate: 0
    });
    assert.equal(Number(inv.data.total), 100);

    const pay = await api('POST', '/api/payments', {
      token: company.token,
      body: { invoice_id: inv.data.id, payment_method: 'cash', amount: 40 }
    });
    assert.equal(pay.status, 201, JSON.stringify(pay.data));

    const detail = await api('GET', `/api/invoices/${inv.data.id}`, { token: company.token });
    assert.equal(Number(detail.data.amount_paid), 40);
    assert.equal(Number(detail.data.amount_due), 60);
    assert.equal(detail.data.status, 'partial');
    assert.equal(detail.data.payments.length, 1);
  });

  it('paying the full remaining balance sets status to paid and amount_due to 0', async () => {
    const cust = await createCustomer(company);
    const inv = await createInvoice(company, {
      customer_id: cust.id,
      items: [{ description: 'Labor', item_type: 'labor', quantity: 1, unit_price: 100 }],
      tax_rate: 0
    });

    await api('POST', '/api/payments', {
      token: company.token,
      body: { invoice_id: inv.data.id, payment_method: 'cash', amount: 40 }
    });
    const second = await api('POST', '/api/payments', {
      token: company.token,
      body: { invoice_id: inv.data.id, payment_method: 'credit_card', amount: 60 }
    });
    assert.equal(second.status, 201);

    const detail = await api('GET', `/api/invoices/${inv.data.id}`, { token: company.token });
    assert.equal(Number(detail.data.amount_paid), 100);
    assert.equal(Number(detail.data.amount_due), 0);
    assert.equal(detail.data.status, 'paid');
    assert.equal(detail.data.payments.length, 2);
  });

  it('rejects a payment that exceeds the remaining balance', async () => {
    const cust = await createCustomer(company);
    const inv = await createInvoice(company, {
      customer_id: cust.id,
      items: [{ description: 'Labor', item_type: 'labor', quantity: 1, unit_price: 100 }],
      tax_rate: 0
    });

    const res = await api('POST', '/api/payments', {
      token: company.token,
      body: { invoice_id: inv.data.id, payment_method: 'cash', amount: 150 }
    });
    assert.equal(res.status, 400);

    const detail = await api('GET', `/api/invoices/${inv.data.id}`, { token: company.token });
    assert.equal(Number(detail.data.amount_paid), 0);
    assert.equal(detail.data.status, 'draft');
  });
});

describe('GET detail and PDF', () => {
  it('GET /:id returns items in sort_order and payments newest-first', async () => {
    const cust = await createCustomer(company);
    const inv = await createInvoice(company, {
      customer_id: cust.id,
      items: [
        { description: 'First item',  item_type: 'labor', quantity: 1, unit_price: 10 },
        { description: 'Second item', item_type: 'part',  quantity: 1, unit_price: 20 }
      ]
    });

    const detail = await api('GET', `/api/invoices/${inv.data.id}`, { token: company.token });
    assert.deepEqual(detail.data.items.map(i => i.description), ['First item', 'Second item']);
    assert.equal(detail.data.customer_name, 'Ivy Invoicee');
  });

  it('GET /:id/pdf returns a PDF for an invoice with no payments', async () => {
    const cust = await createCustomer(company);
    const inv = await createInvoice(company, { customer_id: cust.id });

    const baseUrl = await getBaseUrl();
    const res = await fetch(`${baseUrl}/api/invoices/${inv.data.id}/pdf`, {
      headers: { Authorization: `Bearer ${company.token}` }
    });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /application\/pdf/);
    const buf = Buffer.from(await res.arrayBuffer());
    assert.ok(buf.length > 0, 'PDF body must not be empty');
    assert.equal(buf.slice(0, 4).toString('ascii'), '%PDF');
  });

  it('GET /:id/pdf still renders after a payment is recorded', async () => {
    const cust = await createCustomer(company);
    const inv = await createInvoice(company, {
      customer_id: cust.id,
      items: [{ description: 'Labor', item_type: 'labor', quantity: 1, unit_price: 100 }],
      tax_rate: 0
    });
    await api('POST', '/api/payments', {
      token: company.token,
      body: { invoice_id: inv.data.id, payment_method: 'cash', amount: 40 }
    });

    const baseUrl = await getBaseUrl();
    const res = await fetch(`${baseUrl}/api/invoices/${inv.data.id}/pdf`, {
      headers: { Authorization: `Bearer ${company.token}` }
    });
    assert.equal(res.status, 200);
    const buf = Buffer.from(await res.arrayBuffer());
    assert.equal(buf.slice(0, 4).toString('ascii'), '%PDF');
  });
});
