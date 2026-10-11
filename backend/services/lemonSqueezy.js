/**
 * RepairPro - Lemon Squeezy (card payments for subscriptions)
 *
 * Lemon Squeezy hosts the checkout page, charges the card each month and is
 * the legal seller; RepairPro never sees card details. This module is the
 * only place that talks to its API or understands its webhook format.
 *
 * Configuration (all four are needed for card payments to be offered):
 *   LEMONSQUEEZY_API_KEY         API key (test-mode or live)
 *   LEMONSQUEEZY_STORE_ID        numeric store id
 *   LEMONSQUEEZY_VARIANT_ID      variant id of the monthly subscription product
 *   LEMONSQUEEZY_WEBHOOK_SECRET  signing secret chosen when creating the webhook
 * Without them the app falls back to manual billing (scripts/subscription.mjs).
 */

import crypto from 'node:crypto';

const config = () => ({
  apiKey:    process.env.LEMONSQUEEZY_API_KEY,
  storeId:   process.env.LEMONSQUEEZY_STORE_ID,
  variantId: process.env.LEMONSQUEEZY_VARIANT_ID,
  secret:    process.env.LEMONSQUEEZY_WEBHOOK_SECRET,
  // Overridable so the test suite can point at a local stand-in.
  apiUrl:    process.env.LEMONSQUEEZY_API_URL || 'https://api.lemonsqueezy.com'
});

export function isConfigured() {
  const c = config();
  return Boolean(c.apiKey && c.storeId && c.variantId && c.secret);
}

async function request(method, path, body) {
  const { apiKey, apiUrl } = config();
  const res = await fetch(`${apiUrl}${path}`, {
    method,
    headers: {
      Accept: 'application/vnd.api+json',
      'Content-Type': 'application/vnd.api+json',
      Authorization: `Bearer ${apiKey}`
    },
    body: body ? JSON.stringify(body) : undefined
  });
  if (!res.ok) {
    throw new Error(`Lemon Squeezy ${method} ${path} failed with ${res.status}`);
  }
  return res.json();
}

/**
 * Creates a hosted checkout for one company and returns its URL.
 * companyId travels as custom data and comes back, signed, in the webhook --
 * that is how a payment is matched to a company.
 */
export async function createCheckout({ companyId, email, redirectUrl }) {
  const { storeId, variantId } = config();
  const json = await request('POST', '/v1/checkouts', {
    data: {
      type: 'checkouts',
      attributes: {
        product_options: { redirect_url: redirectUrl },
        checkout_data: { email, custom: { company_id: String(companyId) } }
      },
      relationships: {
        store:   { data: { type: 'stores',   id: String(storeId) } },
        variant: { data: { type: 'variants', id: String(variantId) } }
      }
    }
  });
  return json.data.attributes.url;
}

/** The customer portal link is pre-signed and short-lived, so it is fetched on demand. */
export async function customerPortalUrl(subscriptionId) {
  const json = await request('GET', `/v1/subscriptions/${encodeURIComponent(subscriptionId)}`);
  return json.data.attributes.urls.customer_portal;
}

/** @param {Buffer} rawBody  @param {string} signature  value of the X-Signature header */
export function verifyWebhookSignature(rawBody, signature) {
  const { secret } = config();
  if (!secret || typeof signature !== 'string' || !Buffer.isBuffer(rawBody)) return false;
  const expected = Buffer.from(crypto.createHmac('sha256', secret).update(rawBody).digest('hex'), 'utf8');
  const given    = Buffer.from(signature, 'utf8');
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

/**
 * Reduces a webhook event to what RepairPro acts on, or null when the event
 * is not about this app's subscription product.
 *
 * paidThrough (YYYY-MM-DD, UTC) is the last day the company keeps full access:
 *   active / on_trial  -> the renewal date
 *   past_due           -> the next retry date, so a failed card gets a grace period
 *   cancelled / expired -> the end of the period already paid for
 *   paused / unpaid    -> unchanged (undefined)
 */
export function readSubscriptionEvent(event) {
  const data = event?.data;
  if (data?.type !== 'subscriptions' || !data.attributes) return null;

  const { storeId, variantId } = config();
  const a = data.attributes;
  if (String(a.store_id) !== String(storeId) || String(a.variant_id) !== String(variantId)) return null;

  const companyId = Number(event.meta?.custom_data?.company_id);
  if (!Number.isInteger(companyId) || companyId <= 0) return null;

  const day = (iso) => (typeof iso === 'string' && !Number.isNaN(Date.parse(iso))) ? new Date(iso).toISOString().slice(0, 10) : undefined;
  let paidThrough;
  if (['active', 'on_trial', 'past_due'].includes(a.status)) paidThrough = day(a.renews_at);
  else if (['cancelled', 'expired'].includes(a.status))      paidThrough = day(a.ends_at);

  return { companyId, subscriptionId: String(data.id), status: String(a.status), paidThrough };
}
