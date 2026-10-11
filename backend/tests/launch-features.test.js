/**
 * Suite #21: launch features (2026-10-11).
 *
 * Covers the backend half of: emailing an invoice to its customer
 * (POST /api/invoices/:id/send), the company logo setting, the smarter
 * "overdue" invoice filter, public work-order tracking links
 * (GET /api/public/track/:token, POST /api/work-orders/:id/send-tracking),
 * staff invitations (POST /api/users with no password, POST
 * /api/users/:id/invite), and the dashboard's "needs attention" counts.
 *
 * Emails are read from services/mailer.js's `outbox` (NODE_ENV=test).
 * Rate-limited calls in this file: 2 signups, 1 reset-password, 1 login.
 *
 * Same dedicated `repairpro_test` database as suites #1-20. Run with `npm test`.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { api, signupCompany, getBaseUrl } from './helpers/testApp.js';
import { query } from '../services/db.js';
import { outbox } from '../services/mailer.js';

// 1x1 transparent PNG
const TINY_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

let a, b;
let customer, customerNoEmail;

const post = (path, token, body) => api('POST', path, { token, body });
const get  = (path, token) => api('GET', path, { token });

async function makeInvoice(token, customerId, extra = {}) {
  const res = await post('/api/invoices', token, {
    customer_id: customerId,
    items: [{ description: 'Labor', item_type: 'labor', quantity: 1, unit_price: 100 }],
    ...extra
  });
  assert.equal(res.status, 201);
  return res.data;
}

async function makeWorkOrder(token, customerId, extra = {}) {
  const res = await post('/api/work-orders', token, {
    customer_id: customerId, problem_description: 'Does not start', ...extra
  });
  assert.equal(res.status, 201);
  return res.data;
}

before(async () => {
  await getBaseUrl();
  a = await signupCompany();
  b = await signupCompany();
  customer = (await post('/api/customers', a.token, {
    first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.com', phone: '555-0100'
  })).data;
  customerNoEmail = (await post('/api/customers', a.token, { first_name: 'No', last_name: 'Email' })).data;
});

after(() => {
  setImmediate(() => process.exit(0));
});

describe('Emailing an invoice', () => {
  it('sends the PDF to the customer and marks a draft as sent', async () => {
    const inv = await makeInvoice(a.token, customer.id);
    outbox.length = 0;

    const res = await post(`/api/invoices/${inv.id}/send`, a.token);
    assert.equal(res.status, 200);
    assert.equal(res.data.to, 'ada@example.com');
    assert.equal(res.data.status, 'sent');

    assert.equal(outbox.length, 1);
    const mail = outbox[0];
    assert.equal(mail.to, 'ada@example.com');
    assert.match(mail.subject, new RegExp(inv.invoice_number));
    assert.match(mail.text, /Balance due: \$108\.00/);
    assert.equal(mail.attachments.length, 1);
    assert.equal(mail.attachments[0].filename, `${inv.invoice_number}.pdf`);
    assert.equal(mail.attachments[0].content.subarray(0, 4).toString(), '%PDF');

    const after = await get(`/api/invoices/${inv.id}`, a.token);
    assert.equal(after.data.status, 'sent');
  });

  it('refuses when the customer has no email, and sends nothing', async () => {
    const inv = await makeInvoice(a.token, customerNoEmail.id);
    outbox.length = 0;
    const res = await post(`/api/invoices/${inv.id}/send`, a.token);
    assert.equal(res.status, 400);
    assert.equal(outbox.length, 0);
  });

  it('refuses a void invoice', async () => {
    const inv = await makeInvoice(a.token, customer.id);
    await api('DELETE', `/api/invoices/${inv.id}`, { token: a.token });
    assert.equal((await post(`/api/invoices/${inv.id}/send`, a.token)).status, 400);
  });

  it('returns 404 for another company\'s invoice, and sends nothing', async () => {
    const inv = await makeInvoice(a.token, customer.id);
    outbox.length = 0;
    assert.equal((await post(`/api/invoices/${inv.id}/send`, b.token)).status, 404);
    assert.equal(outbox.length, 0);
  });
});

describe('Company logo', () => {
  const putLogo = (value, token = a.token) => api('PUT', '/api/settings/logo', { token, body: { value } });

  it('rejects anything that is not a PNG or JPEG data URL', async () => {
    assert.equal((await putLogo('https://example.com/logo.png')).status, 400);
    assert.equal((await putLogo('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=')).status, 400);
    assert.equal((await putLogo({ nope: true })).status, 400);
  });

  it('rejects an image that is too large', async () => {
    assert.equal((await putLogo(`data:image/png;base64,${'A'.repeat(61000)}`)).status, 400);
  });

  it('stores a valid logo and the invoice PDF still renders with it', async () => {
    assert.equal((await putLogo(TINY_PNG)).status, 200);
    const settings = await get('/api/settings', a.token);
    assert.equal(settings.data.settings.logo, TINY_PNG);

    const inv = await makeInvoice(a.token, customer.id);
    const pdf = await get(`/api/invoices/${inv.id}/pdf`, a.token);
    assert.equal(pdf.status, 200);
    assert.ok(String(pdf.data).startsWith('%PDF'));
  });

  it('can be removed again', async () => {
    assert.equal((await putLogo('')).status, 200);
    const settings = await get('/api/settings', a.token);
    assert.equal(settings.data.settings.logo, '');
  });
});

describe('Overdue invoice filter', () => {
  it('includes a sent invoice whose due date has passed, but not a draft or a future one', async () => {
    const past = await makeInvoice(a.token, customer.id, { issue_date: '2020-01-01', due_date: '2020-01-15' });
    await api('PATCH', `/api/invoices/${past.id}/status`, { token: a.token, body: { status: 'sent' } });
    const draft = await makeInvoice(a.token, customer.id, { issue_date: '2020-02-01', due_date: '2020-02-15' });
    const future = await makeInvoice(a.token, customer.id, { due_date: '2099-01-01' });
    await api('PATCH', `/api/invoices/${future.id}/status`, { token: a.token, body: { status: 'sent' } });

    // A backdated invoice must not break numbering for the ones after it.
    assert.notEqual(draft.invoice_number, past.invoice_number);

    const res = await get('/api/invoices?status=overdue&limit=500', a.token);
    const ids = res.data.data.map(i => i.id);
    assert.ok(ids.includes(past.id));
    assert.ok(!ids.includes(draft.id));
    assert.ok(!ids.includes(future.id));
  });
});

describe('Work order tracking link', () => {
  let wo, trackingPath;

  it('is returned with the work order and opens without a login', async () => {
    wo = await makeWorkOrder(a.token, customer.id);
    const detail = await get(`/api/work-orders/${wo.id}`, a.token);
    trackingPath = detail.data.tracking_path;
    assert.match(trackingPath, new RegExp(`^/track/${wo.id}-[A-Za-z0-9_-]{22}$`));

    const res = await get(`/api/public${trackingPath}`);
    assert.equal(res.status, 200);
    assert.equal(res.data.orderNumber, wo.order_number);
    assert.equal(res.data.customerFirstName, 'Ada');
    assert.equal(res.data.status.key, detail.data.status_key);
    assert.equal(res.data.steps.filter(s => s.state === 'current').length, 1);
    assert.ok(!res.data.steps.some(s => s.key === 'cancelled'));
  });

  it('exposes no contact details, prices or internal fields', async () => {
    const res = await get(`/api/public${trackingPath}`);
    const body = JSON.stringify(res.data);
    assert.ok(!body.includes('ada@example.com'));
    assert.ok(!body.includes('555-0100'));
    assert.ok(!body.includes('Lovelace'));
    assert.ok(!('total_cost' in res.data) && !('labor_cost' in res.data) && !('internal_notes' in res.data));
  });

  it('shows customer-visible notes only', async () => {
    await post(`/api/work-orders/${wo.id}/notes`, a.token, { note: 'Internal: supplier is slow' });
    await post(`/api/work-orders/${wo.id}/notes`, a.token, { note: 'Part ordered, arriving Friday', is_customer_visible: true });

    const res = await get(`/api/public${trackingPath}`);
    assert.deepEqual(res.data.updates.map(u => u.note), ['Part ordered, arriving Friday']);
  });

  it('rejects a guessed or tampered link', async () => {
    const other = await makeWorkOrder(a.token, customer.id);
    const signature = trackingPath.split('-').slice(1).join('-');
    assert.equal((await get(`/api/public/track/${other.id}-${signature}`)).status, 404);
    assert.equal((await get(`/api/public/track/${wo.id}`)).status, 404);
    assert.equal((await get('/api/public/track/not-a-token')).status, 404);
    assert.equal((await get(`/api/public/track/999999999-${signature}`)).status, 404);
  });

  it('can be emailed to the customer, within the caller\'s company only', async () => {
    outbox.length = 0;
    const res = await post(`/api/work-orders/${wo.id}/send-tracking`, a.token);
    assert.equal(res.status, 200);
    assert.equal(outbox.length, 1);
    assert.equal(outbox[0].to, 'ada@example.com');
    assert.ok(outbox[0].text.includes(trackingPath));

    assert.equal((await post(`/api/work-orders/${wo.id}/send-tracking`, b.token)).status, 404);
    const noEmail = await makeWorkOrder(a.token, customerNoEmail.id);
    assert.equal((await post(`/api/work-orders/${noEmail.id}/send-tracking`, a.token)).status, 400);
    assert.equal(outbox.length, 1);
  });
});

describe('Staff invitations', () => {
  let roleId, invited;
  const NEW_PASSWORD = 'InvitedPass123!';

  it('creates the user without a password and emails a set-password link', async () => {
    const roles = await get('/api/users/roles', a.token);
    roleId = roles.data.data.find(r => r.name === 'technician').id;
    const email = `invitee-${Date.now()}@example.com`;
    outbox.length = 0;

    const res = await post('/api/users', a.token, { first_name: 'Ivy', last_name: 'Invited', email, role_id: roleId });
    assert.equal(res.status, 201);
    assert.equal(res.data.invited, true);
    assert.equal(res.data.invitation_sent, true);
    assert.ok(!('password_hash' in res.data));
    invited = res.data;

    assert.equal(outbox.length, 1);
    assert.equal(outbox[0].to, email);
    assert.match(outbox[0].text, /#reset=\S+/);
  });

  it('can be resent while the user has never signed in', async () => {
    outbox.length = 0;
    assert.equal((await post(`/api/users/${invited.id}/invite`, a.token)).status, 200);
    assert.equal(outbox.length, 1);
    assert.equal((await post(`/api/users/${invited.id}/invite`, b.token)).status, 404);
  });

  it('lets the invited user set a password and sign in, after which resending is refused', async () => {
    const token = outbox.at(-1).text.match(/#reset=(\S+)/)[1];
    const reset = await post('/api/auth/reset-password', undefined, { token, password: NEW_PASSWORD });
    assert.equal(reset.status, 200);

    const login = await post('/api/auth/login', undefined, { email: invited.email, password: NEW_PASSWORD });
    assert.equal(login.status, 200);
    assert.equal(login.data.user.role, 'technician');

    assert.equal((await post(`/api/users/${invited.id}/invite`, a.token)).status, 400);
  });

  it('still accepts an admin-chosen password, and still rejects a short one', async () => {
    const ok = await post('/api/users', a.token, {
      first_name: 'Pat', last_name: 'Password', email: `pw-${Date.now()}@example.com`, role_id: roleId, password: 'LongEnough1!'
    });
    assert.equal(ok.status, 201);
    assert.ok(!ok.data.invited);

    const short = await post('/api/users', a.token, {
      first_name: 'Sam', last_name: 'Short', email: `short-${Date.now()}@example.com`, role_id: roleId, password: 'short'
    });
    assert.equal(short.status, 400);
  });
});

describe('Dashboard "needs attention" counts', () => {
  it('counts overdue invoices, low stock and long-open work orders for the caller\'s company only', async () => {
    const before = (await get('/api/reports/dashboard', b.token)).data.attention;
    assert.deepEqual(before, { overdueInvoices: { count: 0, amount: 0 }, lowStock: 0, staleWorkOrders: 0 });

    const cust = (await post('/api/customers', b.token, { first_name: 'Bea', last_name: 'Busy' })).data;
    const inv = await makeInvoice(b.token, cust.id, { issue_date: '2020-01-01', due_date: '2020-01-15' });
    await api('PATCH', `/api/invoices/${inv.id}/status`, { token: b.token, body: { status: 'sent' } });
    await post('/api/inventory', b.token, { name: 'Belt', quantity_on_hand: 1, reorder_level: 5 });
    await post('/api/inventory', b.token, { name: 'Fuse', quantity_on_hand: 50, reorder_level: 5 });
    const old = await makeWorkOrder(b.token, cust.id, { intake_date: '2020-01-01' });
    const recent = await makeWorkOrder(b.token, cust.id);

    const res = (await get('/api/reports/dashboard', b.token)).data.attention;
    assert.equal(res.overdueInvoices.count, 1);
    assert.equal(Number(res.overdueInvoices.amount), 108);
    assert.equal(res.lowStock, 1);
    assert.equal(res.staleWorkOrders, 1);

    const stale = await get('/api/work-orders?stale=true&limit=100', b.token);
    const ids = stale.data.data.map(w => w.id);
    assert.ok(ids.includes(old.id));
    assert.ok(!ids.includes(recent.id));
  });

  it('is unaffected by the other company\'s data', async () => {
    const [rows] = await query('SELECT COUNT(*) AS n FROM invoices WHERE company_id = ?', [a.companyId]);
    assert.ok(rows[0].n > 0);
    const res = (await get('/api/reports/dashboard', b.token)).data.attention;
    assert.equal(res.overdueInvoices.count, 1);
  });
});

describe('Emails and invoice PDFs in the company\'s language', () => {
  const setLanguage = (language) => api('PUT', '/api/settings/company', { token: a.token, body: { name: 'Taller Uno', language } });
  after(() => setLanguage('en'));

  it('writes the invoice email in Spanish for a Spanish company, and the PDF still renders', async () => {
    assert.equal((await setLanguage('es')).status, 200);
    const inv = await makeInvoice(a.token, customer.id);
    outbox.length = 0;

    assert.equal((await post(`/api/invoices/${inv.id}/send`, a.token)).status, 200);
    const mail = outbox[0];
    assert.equal(mail.subject, `Factura ${inv.invoice_number} de Taller Uno`);
    assert.match(mail.text, /^Hola, Ada Lovelace:/);
    assert.match(mail.text, /Saldo pendiente: \$108\.00, con vencimiento el /);
    assert.ok(!/Balance due|Hello/.test(mail.text));
    assert.equal(mail.attachments[0].content.subarray(0, 4).toString(), '%PDF');
  });

  it('writes the tracking and invitation emails in that language too', async () => {
    const wo = await makeWorkOrder(a.token, customer.id);
    outbox.length = 0;
    await post(`/api/work-orders/${wo.id}/send-tracking`, a.token);
    assert.match(outbox[0].subject, /^Siga su orden /);
    assert.match(outbox[0].text, /\/track\/\d+-/);

    const roles = await get('/api/users/roles', a.token);
    const roleId = roles.data.data.find(r => r.name === 'receptionist').id;
    outbox.length = 0;
    await post('/api/users', a.token, { first_name: 'Inés', last_name: 'Invitada', email: `es-${Date.now()}@example.com`, role_id: roleId });
    assert.match(outbox[0].subject, /^Le han invitado a Taller Uno/);
    assert.match(outbox[0].text, /#reset=\S+/);
  });

  it('uses the language for the email but English labels in the PDF when the PDF fonts cannot draw it', async () => {
    assert.equal((await setLanguage('ru')).status, 200);
    const inv = await makeInvoice(a.token, customer.id);
    outbox.length = 0;

    assert.equal((await post(`/api/invoices/${inv.id}/send`, a.token)).status, 200);
    assert.match(outbox[0].subject, /^Счёт /);
    const pdf = await get(`/api/invoices/${inv.id}/pdf`, a.token);
    assert.equal(pdf.status, 200);
    assert.ok(String(pdf.data).startsWith('%PDF'));
  });
});
