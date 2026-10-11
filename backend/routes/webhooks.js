/**
 * RepairPro - Payment provider webhooks
 * POST /api/webhooks/lemonsqueezy
 *
 * Called by Lemon Squeezy, not by a signed-in user: the request's signature
 * is the only credential. server.js mounts this router with a raw body
 * parser (before express.json) because the signature covers the exact bytes.
 */

import { Router } from 'express';
import { query } from '../services/db.js';
import { verifyWebhookSignature, readSubscriptionEvent } from '../services/lemonSqueezy.js';

const router = Router();

router.post('/lemonsqueezy', async (req, res, next) => {
  try {
    if (!verifyWebhookSignature(req.body, req.get('X-Signature'))) {
      return res.status(401).json({ error: 'Invalid signature.' });
    }

    let event;
    try {
      event = JSON.parse(req.body.toString('utf8'));
    } catch {
      return res.status(400).json({ error: 'Invalid JSON.' });
    }

    // Anything that is not about our subscription product is acknowledged
    // and ignored, so the provider does not keep retrying it.
    const sub = readSubscriptionEvent(event);
    if (!sub) return res.json({ received: true, applied: false });

    const [result] = sub.paidThrough
      ? await query(
          'UPDATE companies SET billing_subscription_id = ?, billing_status = ?, paid_through = ? WHERE id = ?',
          [sub.subscriptionId, sub.status, sub.paidThrough, sub.companyId]
        )
      : await query(
          'UPDATE companies SET billing_subscription_id = ?, billing_status = ? WHERE id = ?',
          [sub.subscriptionId, sub.status, sub.companyId]
        );

    res.json({ received: true, applied: result.affectedRows > 0 });
  } catch (err) { next(err); }
});

export default router;
