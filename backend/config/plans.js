/**
 * RepairPro - Subscription plan
 *
 * One plan: a flat monthly price per company, unlimited staff. Payment is
 * collected outside the app (the operator invoices the shop and records the
 * paid-through date with `npm run subscription`); there is no card processing.
 */
export const PLAN = {
  monthlyPrice: 49,
  currency: 'USD',
  trialDays: 30
};
