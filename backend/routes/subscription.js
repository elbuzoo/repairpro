/**
 * RepairPro - Subscription Routes
 * GET  /api/subscription            status, for the banner and Settings card
 * POST /api/subscription/checkout   admin: start paying by card
 * POST /api/subscription/portal     admin: manage card / cancel
 *
 * The subscription dates themselves are never writable here. They change
 * only through the payment provider's signed webhook (routes/webhooks.js)
 * or the operator's script (scripts/subscription.mjs).
 */

import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { query } from '../services/db.js';
import { PLAN } from '../config/plans.js';
import { appUrl } from '../services/passwordTokens.js';
import { isConfigured, createCheckout, customerPortalUrl } from '../services/lemonSqueezy.js';

const router = Router();
router.use(authenticate);

const PROVIDER_DOWN = 'The payment service could not be reached. Please try again in a moment.';

async function billingRow(companyId) {
  const [rows] = await query(
    'SELECT billing_subscription_id, billing_status FROM companies WHERE id = ?',
    [companyId]
  );
  return rows[0] || {};
}

router.get('/', async (req, res, next) => {
  try {
    const billing = await billingRow(req.user.company_id);
    res.json({
      ...req.subscription,
      plan: { monthlyPrice: PLAN.monthlyPrice, currency: PLAN.currency, trialDays: PLAN.trialDays },
      contactEmail: process.env.SUPPORT_EMAIL || null,
      // Whether "pay by card" can be offered, and whether a card subscription exists.
      cardPayments: isConfigured(),
      hasCardSubscription: Boolean(billing.billing_subscription_id),
      billingStatus: billing.billing_status || null
    });
  } catch (err) { next(err); }
});

router.post('/checkout', requireRole('admin'), async (req, res, next) => {
  try {
    if (!isConfigured()) return res.status(503).json({ error: 'Card payments are not set up yet.' });

    let url;
    try {
      // The company comes from the signed-in user, never from the request body.
      url = await createCheckout({
        companyId:   req.user.company_id,
        email:       req.user.email,
        redirectUrl: `${appUrl()}/`
      });
    } catch (err) {
      console.error('[subscription] Checkout creation failed:', err.message);
      return res.status(502).json({ error: PROVIDER_DOWN });
    }
    res.json({ url });
  } catch (err) { next(err); }
});

router.post('/portal', requireRole('admin'), async (req, res, next) => {
  try {
    if (!isConfigured()) return res.status(503).json({ error: 'Card payments are not set up yet.' });

    const billing = await billingRow(req.user.company_id);
    if (!billing.billing_subscription_id) {
      return res.status(404).json({ error: 'This company has no card subscription.' });
    }

    let url;
    try {
      url = await customerPortalUrl(billing.billing_subscription_id);
    } catch (err) {
      console.error('[subscription] Portal lookup failed:', err.message);
      return res.status(502).json({ error: PROVIDER_DOWN });
    }
    res.json({ url });
  } catch (err) { next(err); }
});

export default router;
