/**
 * RepairPro - Auth Routes
 * POST /api/auth/login
 * POST /api/auth/refresh
 * GET  /api/auth/me
 * POST /api/auth/logout
 * POST /api/auth/forgot-password
 * POST /api/auth/reset-password
 * POST /api/auth/change-password
 */

import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { query, transaction } from '../services/db.js';
import { authenticate, JWT_SECRET } from '../middleware/auth.js';
import { sendMail } from '../services/mailer.js';
import { TARGET_BUSINESS_TYPES, getVerticalConfig } from '../config/verticals/index.js';

const router = Router();

const ALLOWED_BUSINESS_TYPES = TARGET_BUSINESS_TYPES;
const ALLOWED_LANGUAGES = ['en', 'es', 'pt', 'fr', 'zh', 'de', 'it', 'ja', 'ko', 'ru', 'pl', 'nl', 'vi', 'tr', 'th', 'hi', 'id', 'uk', 'sv', 'ro', 'ar'];

const isString = (v) => typeof v === 'string';

// SHA-256, not bcrypt: bcrypt only reads the first 72 bytes, and a JWT's
// first 72 bytes are the same for every token issued to a given user.
const hashRefreshToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

async function issueTokens(user) {
  const payload = { userId: user.id, companyId: user.company_id, role: user.role, type: 'access' };
  const accessToken  = jwt.sign(payload, JWT_SECRET, { expiresIn: '8h' });
  // jti makes every refresh token unique, even two issued in the same second.
  const refreshToken = jwt.sign(
    { userId: user.id, type: 'refresh', jti: crypto.randomUUID() },
    JWT_SECRET,
    { expiresIn: '30d' }
  );

  await query('UPDATE users SET refresh_token_hash = ? WHERE id = ?', [hashRefreshToken(refreshToken), user.id]);
  return { accessToken, refreshToken };
}

// ── Signup ─────────────────────────────────────────────────────────────────────
router.post('/signup', async (req, res, next) => {
  try {
    const {
      company_name, first_name, last_name, email, password,
      business_type = 'appliance_repair', language = 'en',
      currency = 'USD', timezone = 'America/New_York'
    } = req.body;

    if (![company_name, first_name, last_name, email, password].every(v => v && isString(v))) {
      return res.status(400).json({ error: 'Company name, first name, last name, email, and password are required.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }
    if (!ALLOWED_BUSINESS_TYPES.includes(business_type)) {
      return res.status(400).json({ error: 'Invalid business type.' });
    }
    if (!ALLOWED_LANGUAGES.includes(language)) {
      return res.status(400).json({ error: 'Invalid language.' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const [existing] = await query('SELECT id FROM users WHERE email = ?', [normalizedEmail]);
    if (existing.length) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const [adminRoleRows] = await query('SELECT id FROM roles WHERE name = ?', ['admin']);
    if (!adminRoleRows.length) {
      return res.status(500).json({ error: 'Admin role is not configured.' });
    }
    const adminRoleId = adminRoleRows[0].id;

    const passwordHash = await bcrypt.hash(password, 10);

    const userId = await transaction(async (conn) => {
      const [companyResult] = await conn.execute(
        `INSERT INTO companies (name, currency, timezone, business_type, language)
         VALUES (?, ?, ?, ?, ?)`,
        [company_name, currency, timezone, business_type, language]
      );
      const companyId = companyResult.insertId;

      const [userResult] = await conn.execute(
        `INSERT INTO users (company_id, role_id, first_name, last_name, email, password_hash)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [companyId, adminRoleId, first_name, last_name, normalizedEmail, passwordHash]
      );

      const vertical = getVerticalConfig(business_type);
      for (const c of vertical.defaultSeed.categories) {
        await conn.execute(
          'INSERT INTO appliance_categories (company_id, name, icon) VALUES (?, ?, ?)',
          [companyId, c.name, c.icon || null]
        );
      }
      for (const s of vertical.defaultSeed.statuses) {
        await conn.execute(
          'INSERT INTO repair_statuses (company_id, name, display_name, color, sort_order) VALUES (?, ?, ?, ?, ?)',
          [companyId, s.name, s.displayName, s.color || null, s.sortOrder || 0]
        );
      }

      return userResult.insertId;
    });

    const [rows] = await query(
      `SELECT u.id, u.company_id, u.first_name, u.last_name, u.email,
              r.name AS role, r.permissions,
              c.name AS company_name
       FROM users u
       JOIN roles r ON r.id = u.role_id
       JOIN companies c ON c.id = u.company_id
       WHERE u.id = ?`,
      [userId]
    );
    const user = rows[0];

    const { accessToken, refreshToken } = await issueTokens(user);

    res.status(201).json({
      accessToken,
      refreshToken,
      user: {
        id:          user.id,
        firstName:   user.first_name,
        lastName:    user.last_name,
        email:       user.email,
        role:        user.role,
        permissions: user.permissions,
        companyId:   user.company_id,
        companyName: user.company_name
      }
    });
  } catch (err) { next(err); }
});

// ── Login ──────────────────────────────────────────────────────────────────────
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password || !isString(email) || !isString(password)) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const [rows] = await query(
      `SELECT u.id, u.company_id, u.first_name, u.last_name, u.email,
              u.password_hash, u.is_active,
              r.name AS role, r.permissions,
              c.name AS company_name
       FROM users u
       JOIN roles r ON r.id = u.role_id
       JOIN companies c ON c.id = u.company_id
       WHERE u.email = ?`,
      [email.toLowerCase().trim()]
    );

    const user = rows[0];
    if (!user || !user.is_active) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    // Update last_login_at
    await query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);

    const { accessToken, refreshToken } = await issueTokens(user);

    res.json({
      accessToken,
      refreshToken,
      user: {
        id:          user.id,
        firstName:   user.first_name,
        lastName:    user.last_name,
        email:       user.email,
        role:        user.role,
        permissions: user.permissions,
        companyId:   user.company_id,
        companyName: user.company_name
      }
    });
  } catch (err) { next(err); }
});

// ── Refresh Token ──────────────────────────────────────────────────────────────
router.post('/refresh', async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) return res.status(400).json({ error: 'Refresh token required.' });

    const decoded = jwt.verify(refreshToken, JWT_SECRET);
    if (decoded.type !== 'refresh') {
      return res.status(401).json({ error: 'Invalid or expired refresh token.' });
    }

    const [rows] = await query(
      'SELECT id, refresh_token_hash, is_active FROM users WHERE id = ?',
      [decoded.userId]
    );
    const user = rows[0];
    if (!user || !user.is_active) return res.status(401).json({ error: 'Invalid token.' });

    const stored = Buffer.from(user.refresh_token_hash || '');
    const given  = Buffer.from(hashRefreshToken(refreshToken));
    const valid  = stored.length === given.length && crypto.timingSafeEqual(stored, given);
    if (!valid) return res.status(401).json({ error: 'Invalid refresh token.' });

    const [fullRows] = await query(
      `SELECT u.id, u.company_id, r.name AS role FROM users u
       JOIN roles r ON r.id = u.role_id WHERE u.id = ?`,
      [user.id]
    );
    const payload = { userId: fullRows[0].id, companyId: fullRows[0].company_id, role: fullRows[0].role, type: 'access' };
    const accessToken = jwt.sign(payload, JWT_SECRET, { expiresIn: '8h' });
    res.json({ accessToken });
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Invalid or expired refresh token.' });
    }
    next(err);
  }
});

// ── Password reset ─────────────────────────────────────────────────────────────
// The reset token is a JWT signed with JWT_SECRET + the user's current
// password hash, so it stops verifying the moment the password changes
// (single use) without needing a token column on `users`.
const resetSecret = (user) => JWT_SECRET + user.password_hash;

const RESET_INVALID = 'This reset link is invalid or has expired.';

router.post('/forgot-password', async (req, res, next) => {
  try {
    const { email } = req.body;
    if (!email || !isString(email)) {
      return res.status(400).json({ error: 'Email is required.' });
    }

    const [rows] = await query(
      'SELECT id, email, password_hash FROM users WHERE email = ? AND is_active = 1',
      [email.toLowerCase().trim()]
    );
    const user = rows[0];

    if (user) {
      const token = jwt.sign({ userId: user.id, type: 'reset' }, resetSecret(user), { expiresIn: '1h' });
      // In the URL fragment, not the query string: a fragment is never sent
      // to the server, so the token stays out of access logs and Referer.
      const appUrl = process.env.APP_URL || `http://localhost:${process.env.PORT || 3001}`;
      const link = `${appUrl}/#reset=${token}`;

      if (process.env.NODE_ENV === 'development') {
        console.log(`[auth] Password reset link for ${user.email}: ${link}`);
      }
      // Not awaited: the response must not take longer for a real account.
      sendMail({
        to: user.email,
        subject: 'Reset your RepairPro password',
        text: `We received a request to reset the password for your RepairPro account.\n\n` +
              `Open this link to choose a new password (valid for 1 hour):\n${link}\n\n` +
              `If you did not request this, you can ignore this email.`
      }).catch(err => console.error('[auth] Failed to send reset email:', err.message));
    }

    // Same response whether or not the account exists.
    res.json({ message: 'If an account exists for that email, a reset link has been sent.' });
  } catch (err) { next(err); }
});

router.post('/reset-password', async (req, res, next) => {
  try {
    const { token, password } = req.body;
    if (!token || !isString(token) || !isString(password)) {
      return res.status(400).json({ error: 'Token and password are required.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }

    const claims = jwt.decode(token);
    if (!claims || !Number.isInteger(claims.userId)) {
      return res.status(400).json({ error: RESET_INVALID });
    }

    const [rows] = await query(
      'SELECT id, password_hash FROM users WHERE id = ? AND is_active = 1',
      [claims.userId]
    );
    const user = rows[0];
    if (!user) return res.status(400).json({ error: RESET_INVALID });

    let verified;
    try {
      verified = jwt.verify(token, resetSecret(user));
    } catch {
      return res.status(400).json({ error: RESET_INVALID });
    }
    if (verified.type !== 'reset') return res.status(400).json({ error: RESET_INVALID });

    const passwordHash = await bcrypt.hash(password, 10);
    // Clearing the refresh hash signs out every existing session.
    await query(
      'UPDATE users SET password_hash = ?, refresh_token_hash = NULL WHERE id = ?',
      [passwordHash, user.id]
    );

    res.json({ message: 'Password updated.' });
  } catch (err) { next(err); }
});

// ── Change password (logged in) ───────────────────────────────────────────────
router.post('/change-password', authenticate, async (req, res, next) => {
  try {
    const { current_password, new_password } = req.body;
    if (!isString(current_password) || !isString(new_password) || !current_password) {
      return res.status(400).json({ error: 'Current and new password are required.' });
    }
    if (new_password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }

    const [rows] = await query(
      'SELECT password_hash FROM users WHERE id = ? AND company_id = ?',
      [req.user.id, req.user.company_id]
    );
    const valid = rows.length && await bcrypt.compare(current_password, rows[0].password_hash);
    if (!valid) return res.status(400).json({ error: 'Current password is incorrect.' });

    const passwordHash = await bcrypt.hash(new_password, 10);
    await query('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, req.user.id]);

    // Issuing a fresh pair replaces the stored refresh hash, which signs out
    // every other session; the caller carries on with the new tokens.
    const tokens = await issueTokens({ id: req.user.id, company_id: req.user.company_id, role: req.user.role });
    res.json({ message: 'Password changed.', ...tokens });
  } catch (err) { next(err); }
});

// ── Get current user ───────────────────────────────────────────────────────────
router.get('/me', authenticate, (req, res) => {
  const { id, company_id, first_name, last_name, email, role, permissions } = req.user;
  res.json({ id, companyId: company_id, firstName: first_name, lastName: last_name, email, role, permissions });
});

// ── Logout ─────────────────────────────────────────────────────────────────────
router.post('/logout', authenticate, async (req, res, next) => {
  try {
    await query('UPDATE users SET refresh_token_hash = NULL WHERE id = ?', [req.user.id]);
    res.json({ message: 'Logged out successfully.' });
  } catch (err) { next(err); }
});

export default router;
