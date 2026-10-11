/**
 * Suite #23: card payments through Lemon Squeezy (2026-10-11).
 *
 * Covers POST /api/webhooks/lemonsqueezy (signature, mapping a subscription
 * event onto a company's paid-through date) and POST /api/subscription/
 * checkout and /portal. No request leaves the machine: LEMONSQUEEZY_API_URL
 * points services/lemonSqueezy.js at a small HTTP server started here that
 * records what it was asked.
 *
 * The environment variables are set before testApp boots the server, and
 * testApp.js is therefore imported dynamically (same reason as suite #20).
 *
 * Rate-limited calls in this file: 2 signups, 1 login.
 * Same dedicated `repairpro_test` database as suites #1-22. Run with `npm test`.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';

const SECRET  = 'test-signing-secret';
const STORE   = '4242';
const VARIANT = '9001';

// ── Stand-in for api.lemonsqueezy.com ────────────────────────────────────────
const received = [];
let failNext = false;
const stub = http.createServer((req, res) => {
  let raw = '';
  req.on('data', chunk => { raw += chunk; });
  req.on('end', () => {
    received.push({ method: req.method, url: req.url, auth: req.headers.authorization, body: raw ? JSON.parse(raw) : null });
    res.setHeader('Content-Type', 'application/vnd.api+json');
    if (failNext) { failNext = false; res.statusCode = 500; return res.end('{}'); }
    if (req.method === 'POST' && req.url === '/v1/checkouts') {
      res.statusCode = 201;
      return res.end(JSON.stringify({ data: { type: 'checkouts', id: 'chk_1', attributes: { url: 'https://checkout.example/chk_1' } } }));
    }
    if (req.method === 'GET' && req.url.startsWith('/v1/subscriptions/')) {
      return res.end(JSON.stringify({ data: { type: 'subscriptions', id: req.url.split('/').pop(), attributes: { urls: { customer_portal: 'https://portal.example/abc' } } } }));
    }
    res.statusCode = 404;
    res.end('{}');
  });
});
await new Promise(resolve => stub.listen(0, resolve));

process.env.LEMONSQUEEZY_API_KEY        = 'test-api-key';
process.env.LEMONSQUEEZY_STORE_ID       = STORE;
process.env.LEMONSQUEEZY_VARIANT_ID     = VARIANT;
process.env.LEMONSQUEEZY_WEBHOOK_SECRET = SECRET;
process.env.LEMONSQUEEZY_API_URL        = `http://localhost:${stub.address().port}`;

const { api, signupCompany, createUserWithRole, getBaseUrl } = await import('./helpers/testApp.js');
const { query } = await import('../services/db.js');

let a, b, baseUrl;

const sign = (raw, secret = SECRET) => crypto.createHmac('sha256', secret).update(raw).digest('hex');

async function webhook(payload, { signature, raw } = {}) {
  const body = raw ?? JSON.stringify(payload);
  const res = await fetch(`${baseUrl}/api/webhooks/lemonsqueezy`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(signature === null ? {} : { 'X-Signature': signature ?? sign(body) }) },
    body
  });
  return { status: res.status, data: await res.json().catch(() => undefined) };
}

const subscriptionEvent = (companyId, attributes, { id = 'sub_100', name = 'subscription_updated' } = {}) => ({
  meta: { event_name: name, custom_data: { company_id: String(companyId) } },
  data: { type: 'subscriptions', id, attributes: { store_id: Number(STORE), variant_id: Number(VARIANT), ends_at: null, ...attributes } }
});

const company = async (c) => (await query(
  `SELECT DATE_FORMAT(paid_through, '%Y-%m-%d') AS paid_through, billing_subscription_id, billing_status
   FROM companies WHERE id = ?`, [c.companyId]))[0][0];
const status = async (c) => (await api('GET', '/api/subscription', { token: c.token })).data;
const lapse = (c) => query(`UPDATE companies SET trial_ends_at = '2020-01-01', paid_through = NULL WHERE id = ?`, [c.companyId]);

before(async () => {
  baseUrl = await getBaseUrl();
  a = await signupCompany();
  b = await signupCompany();
});

after(() => {
  stub.close();
  setTimeout(() => process.exit(0), 100);
});

describe('Webhook signature', () => {
  const event = () => subscriptionEvent(a.companyId, { status: 'active', renews_at: '2030-01-15T10:00:00.000000Z' });

  it('rejects a missing, wrong or wrongly-keyed signature and changes nothing', async () => {
    const raw = JSON.stringify(event());
    assert.equal((await webhook(null, { raw, signature: null })).status, 401);
    assert.equal((await webhook(null, { raw, signature: 'deadbeef' })).status, 401);
    assert.equal((await webhook(null, { raw, signature: sign(raw, 'some-other-secret') })).status, 401);
    assert.equal((await company(a)).paid_through, null);
  });

  it('rejects a body that was altered after signing', async () => {
    const raw = JSON.stringify(event());
    const tampered = raw.replace(`"${a.companyId}"`, `"${b.companyId}"`);
    assert.equal((await webhook(null, { raw: tampered, signature: sign(raw) })).status, 401);
    assert.equal((await company(b)).paid_through, null);
  });

  it('answers 400 to a correctly signed body that is not JSON', async () => {
    assert.equal((await webhook(null, { raw: 'not json' })).status, 400);
  });
});

describe('Subscription events', () => {
  it('an active subscription pays the company through its renewal date and reopens a lapsed account', async () => {
    await lapse(a);
    assert.equal((await status(a)).status, 'lapsed');

    const res = await webhook(subscriptionEvent(a.companyId, { status: 'active', renews_at: '2030-01-15T10:00:00.000000Z' }, { name: 'subscription_created' }));
    assert.deepEqual(res, { status: 200, data: { received: true, applied: true } });

    assert.deepEqual(await company(a), { paid_through: '2030-01-15', billing_subscription_id: 'sub_100', billing_status: 'active' });
    const s = await status(a);
    assert.equal(s.status, 'active');
    assert.equal(s.hasCardSubscription, true);
    assert.equal(s.cardPayments, true);
    assert.equal((await api('POST', '/api/customers', { token: a.token, body: { first_name: 'Paid', last_name: 'Up' } })).status, 201);
  });

  it('a renewal moves the date forward; delivering the same event twice changes nothing', async () => {
    const renewal = subscriptionEvent(a.companyId, { status: 'active', renews_at: '2030-02-15T10:00:00.000000Z' });
    await webhook(renewal);
    await webhook(renewal);
    assert.equal((await company(a)).paid_through, '2030-02-15');
  });

  it('a failed card keeps access until the next retry date', async () => {
    await webhook(subscriptionEvent(a.companyId, { status: 'past_due', renews_at: '2030-02-19T10:00:00.000000Z' }));
    assert.deepEqual(await company(a), { paid_through: '2030-02-19', billing_subscription_id: 'sub_100', billing_status: 'past_due' });
  });

  it('a cancelled subscription keeps access to the end of the period already paid for', async () => {
    await webhook(subscriptionEvent(a.companyId, { status: 'cancelled', renews_at: '2030-03-15T10:00:00.000000Z', ends_at: '2030-03-15T10:00:00.000000Z' }, { name: 'subscription_cancelled' }));
    assert.deepEqual(await company(a), { paid_through: '2030-03-15', billing_subscription_id: 'sub_100', billing_status: 'cancelled' });
    assert.equal((await status(a)).status, 'active');
  });

  it('an expired subscription ends access', async () => {
    await webhook(subscriptionEvent(a.companyId, { status: 'expired', renews_at: null, ends_at: '2021-03-15T10:00:00.000000Z' }, { name: 'subscription_expired' }));
    assert.equal((await company(a)).paid_through, '2021-03-15');
    assert.equal((await status(a)).status, 'lapsed');
  });

  it('paused and unpaid record the status without moving the date', async () => {
    await webhook(subscriptionEvent(a.companyId, { status: 'active', renews_at: '2030-05-01T00:00:00.000000Z' }));
    for (const state of ['paused', 'unpaid']) {
      await webhook(subscriptionEvent(a.companyId, { status: state, renews_at: '2031-01-01T00:00:00.000000Z' }));
      assert.deepEqual(await company(a), { paid_through: '2030-05-01', billing_subscription_id: 'sub_100', billing_status: state });
    }
  });

  it('never touches a company other than the one named in the signed event', async () => {
    assert.deepEqual(await company(b), { paid_through: null, billing_subscription_id: null, billing_status: null });
  });
});

describe('Events that are acknowledged but ignored', () => {
  const ignored = async (payload) => {
    const before = await company(b);
    const res = await webhook(payload);
    assert.equal(res.status, 200);
    assert.equal(res.data.applied, false);
    assert.deepEqual(await company(b), before);
  };
  const active = { status: 'active', renews_at: '2030-01-15T10:00:00.000000Z' };

  it('another product, another store, or an object that is not a subscription', async () => {
    await ignored(subscriptionEvent(b.companyId, { ...active, variant_id: 1 }));
    await ignored(subscriptionEvent(b.companyId, { ...active, store_id: 1 }));
    const invoice = subscriptionEvent(b.companyId, active, { name: 'subscription_payment_success' });
    invoice.data.type = 'subscription-invoices';
    await ignored(invoice);
    await ignored({ meta: { event_name: 'order_created', custom_data: { company_id: String(b.companyId) } }, data: { type: 'orders', id: '1', attributes: {} } });
  });

  it('a missing or malformed company id', async () => {
    const none = subscriptionEvent(b.companyId, active);
    delete none.meta.custom_data;
    await ignored(none);
    for (const bad of ['abc', '-5', '1 OR 1=1', '']) {
      const event = subscriptionEvent(b.companyId, active);
      event.meta.custom_data.company_id = bad;
      await ignored(event);
    }
  });

  it('a company that does not exist', async () => {
    const res = await webhook(subscriptionEvent(999999999, active));
    assert.deepEqual(res, { status: 200, data: { received: true, applied: false } });
  });
});

describe('Starting a checkout', () => {
  it('asks the provider for a checkout tied to the caller\'s own company, whatever the body says', async () => {
    received.length = 0;
    const res = await api('POST', '/api/subscription/checkout', { token: b.token, body: { company_id: a.companyId, companyId: a.companyId } });
    assert.deepEqual(res, { status: 200, data: { url: 'https://checkout.example/chk_1' } });

    assert.equal(received.length, 1);
    const sent = received[0];
    assert.equal(sent.method, 'POST');
    assert.equal(sent.url, '/v1/checkouts');
    assert.equal(sent.auth, 'Bearer test-api-key');
    assert.deepEqual(sent.body.data.attributes.checkout_data, { email: b.email, custom: { company_id: String(b.companyId) } });
    assert.deepEqual(sent.body.data.relationships, {
      store:   { data: { type: 'stores',   id: STORE } },
      variant: { data: { type: 'variants', id: VARIANT } }
    });
  });

  it('is still possible for a lapsed company', async () => {
    await lapse(b);
    assert.equal((await api('POST', '/api/customers', { token: b.token, body: { first_name: 'No', last_name: 'Way' } })).status, 402);
    assert.equal((await api('POST', '/api/subscription/checkout', { token: b.token })).status, 200);
    await query('UPDATE companies SET trial_ends_at = NULL WHERE id = ?', [b.companyId]);
  });

  it('is for admins only, and needs a login', async () => {
    const tech = await createUserWithRole(b, 'technician');
    assert.equal((await api('POST', '/api/subscription/checkout', { token: tech.token })).status, 403);
    assert.equal((await api('POST', '/api/subscription/portal', { token: tech.token })).status, 403);
    assert.equal((await api('POST', '/api/subscription/checkout')).status, 401);
  });

  it('reports a provider failure as 502 without leaking details', async () => {
    failNext = true;
    const res = await api('POST', '/api/subscription/checkout', { token: b.token });
    assert.equal(res.status, 502);
    assert.ok(!JSON.stringify(res.data).includes('test-api-key'));
  });
});

describe('Managing billing', () => {
  it('returns the provider\'s portal link for a company with a card subscription', async () => {
    received.length = 0;
    const res = await api('POST', '/api/subscription/portal', { token: a.token });
    assert.deepEqual(res, { status: 200, data: { url: 'https://portal.example/abc' } });
    assert.equal(received[0].url, '/v1/subscriptions/sub_100');
  });

  it('answers 404 for a company without one', async () => {
    assert.equal((await api('POST', '/api/subscription/portal', { token: b.token })).status, 404);
  });
});
