/**
 * RepairPro - Environment configuration checks
 */

// Settings the app cannot run correctly without once it is public. In
// development each has a workable fallback (see .env.example).
const REQUIRED_IN_PRODUCTION = ['JWT_SECRET', 'APP_URL', 'SMTP_HOST', 'EMAIL_FROM'];

/**
 * @returns {string[]} names of required settings that are unset, or [] outside production
 */
export function missingProductionConfig(env = process.env) {
  if (env.NODE_ENV !== 'production') return [];
  return REQUIRED_IN_PRODUCTION.filter(name => !env[name]);
}

/**
 * Value for Express's `trust proxy` setting, from TRUST_PROXY: a hop count
 * ("1" behind a single reverse proxy) or an address/subnet list. Unset means
 * no proxy is trusted. A bare "true" is deliberately not accepted -- it
 * trusts any X-Forwarded-For value a client sends, which would let a caller
 * pick their own rate-limit identity.
 */
export function trustProxySetting(env = process.env) {
  const raw = (env.TRUST_PROXY || '').trim();
  if (!raw || raw === 'false' || raw === 'true') return false;
  return /^\d+$/.test(raw) ? Number(raw) : raw;
}
