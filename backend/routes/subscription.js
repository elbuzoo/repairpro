/**
 * RepairPro - Subscription Routes
 * GET /api/subscription
 *
 * Read-only: any signed-in user can see their company's status (the app
 * shows a banner from it). Changing it is an operator action, done with
 * scripts/subscription.mjs, never through the API.
 */

import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { PLAN } from '../config/plans.js';

const router = Router();
router.use(authenticate);

router.get('/', (req, res) => {
  res.json({
    ...req.subscription,
    plan: { monthlyPrice: PLAN.monthlyPrice, currency: PLAN.currency, trialDays: PLAN.trialDays },
    contactEmail: process.env.SUPPORT_EMAIL || null
  });
});

export default router;
