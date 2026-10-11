/**
 * RepairPro - Subscription status
 *
 * Derived from two dates on `companies`:
 *   paid_through  -- last day the company has paid for
 *   trial_ends_at -- last day of the free trial (set at signup)
 * Both null means no limit: companies created before billing existed.
 * A lapsed company is read-only (enforced in middleware/auth.js).
 */

// Days are compared in UTC throughout: the pool (services/db.js) hands DATE
// columns back as UTC midnight, and signup sets the trial from UTC_DATE().
const toDay = (value) => {
  if (!value) return null;
  const d = new Date(value);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
};
const isoDay = (d) => d ? d.toISOString().slice(0, 10) : null;

/**
 * @param {{trial_ends_at: Date|string|null, paid_through: Date|string|null}} company
 * @returns {{status: 'active'|'trial'|'lapsed', trialEndsAt: string|null, paidThrough: string|null, daysLeft: number|null}}
 */
export function subscriptionStatus(company, now = new Date()) {
  const today = toDay(now);
  const trial = toDay(company.trial_ends_at);
  const paid  = toDay(company.paid_through);
  const days  = (until) => Math.round((until - today) / 86400000);

  let status, daysLeft = null;
  if (paid && paid >= today)        { status = 'active'; daysLeft = days(paid); }
  else if (trial && trial >= today) { status = 'trial';  daysLeft = days(trial); }
  else if (!paid && !trial)         { status = 'active'; }
  else                              { status = 'lapsed'; }

  return { status, trialEndsAt: isoDay(trial), paidThrough: isoDay(paid), daysLeft };
}
