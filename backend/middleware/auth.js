/**
 * RepairPro - Authentication Middleware
 */

import jwt from 'jsonwebtoken';
import { query } from '../services/db.js';
import { subscriptionStatus } from '../services/subscription.js';

// .env is loaded by services/db.js (imported above), so process.env is
// populated by the time this line runs. The fallback is for local dev only.
if (!process.env.JWT_SECRET && process.env.NODE_ENV === 'production') {
  throw new Error('JWT_SECRET must be set when NODE_ENV=production.');
}
const JWT_SECRET = process.env.JWT_SECRET || 'repairpro_dev_secret_change_in_production';

/**
 * Verify JWT and attach user to req.user
 */
export async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token provided.' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);

    // Refresh tokens share the same secret -- only an access token may
    // authenticate a request.
    if (decoded.type !== 'access') {
      return res.status(401).json({ error: 'Invalid token.' });
    }

    const [rows] = await query(
      `SELECT u.id, u.company_id, u.first_name, u.last_name, u.email,
              u.is_active, r.name AS role, r.permissions,
              c.trial_ends_at, c.paid_through
       FROM users u
       JOIN roles r ON r.id = u.role_id
       JOIN companies c ON c.id = u.company_id
       WHERE u.id = ? AND u.is_active = 1`,
      [decoded.userId]
    );

    if (!rows.length) {
      return res.status(401).json({ error: 'User not found or inactive.' });
    }

    const { trial_ends_at, paid_through, ...user } = rows[0];
    req.user = user;
    req.subscription = subscriptionStatus({ trial_ends_at, paid_through });

    // A lapsed company is read-only: it can still sign in, look at and export
    // everything, and manage its own session, but cannot change records.
    // (Paying is of course still allowed: /api/subscription/ starts a checkout.)
    const readOnly = req.method === 'GET' || req.method === 'HEAD';
    const exempt = req.originalUrl.startsWith('/api/auth/') || req.originalUrl.startsWith('/api/subscription/');
    if (req.subscription.status === 'lapsed' && !readOnly && !exempt) {
      return res.status(402).json({
        error: 'This account is read-only because its trial or paid period has ended.',
        code: 'subscription_lapsed'
      });
    }
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired.' });
    }
    return res.status(401).json({ error: 'Invalid token.' });
  }
}

/**
 * Require a specific role.
 * @param {...string} roles
 */
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Unauthenticated.' });
    if (!roles.includes(req.user.role) && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Insufficient permissions.' });
    }
    next();
  };
}

/**
 * Require permission on a resource.
 * @param {string} resource   e.g. 'invoices'
 * @param {string} access     'r' | 'rw'
 */
export function requirePermission(resource, access = 'r') {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Unauthenticated.' });
    if (req.user.role === 'admin') return next();

    const perms = req.user.permissions;
    const perm  = perms[resource];
    if (!perm) return res.status(403).json({ error: 'Access denied.' });
    if (access === 'rw' && perm !== 'rw') {
      return res.status(403).json({ error: 'Write access denied.' });
    }
    next();
  };
}

export { JWT_SECRET };
