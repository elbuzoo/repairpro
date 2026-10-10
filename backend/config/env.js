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
 * mysql2 `ssl` option. Managed databases only accept TLS connections:
 * set DB_SSL=true, plus DB_CA_CERT (PEM text) when the provider signs with
 * its own CA rather than a public one. Unset means a plain connection, as
 * for a local MySQL.
 */
export function dbSslConfig(env = process.env) {
  if (env.DB_SSL !== 'true') return undefined;
  return env.DB_CA_CERT
    ? { ca: env.DB_CA_CERT, rejectUnauthorized: true }
    : { rejectUnauthorized: true };
}

/**
 * Lower-cased name of a request header carrying the real client address,
 * from CLIENT_IP_HEADER, or null. For hosts whose edge sets such a header
 * itself (e.g. `do-connecting-ip` on DigitalOcean App Platform) -- more
 * dependable than counting X-Forwarded-For hops. Only set this when the
 * app is reachable solely through that edge: otherwise a client could send
 * the header itself.
 */
export function clientIpHeader(env = process.env) {
  const raw = (env.CLIENT_IP_HEADER || '').trim().toLowerCase();
  return raw || null;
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
