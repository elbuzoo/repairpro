/**
 * RepairPro - Staff User Routes
 * GET  /api/users
 * GET  /api/users/roles
 * POST /api/users
 * PUT  /api/users/:id
 *
 * No seeded role other than admin carries a `users` permission, so these
 * are admin-only unless a role is explicitly granted `users: 'r'|'rw'`.
 */

import { Router } from 'express';
import bcrypt from 'bcrypt';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { query } from '../services/db.js';

const router = Router();
router.use(authenticate);

const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;

const USER_SELECT = `
  SELECT u.id, u.first_name, u.last_name, u.email, u.is_active,
         u.last_login_at, u.created_at,
         r.id AS role_id, r.name AS role, r.display_name AS role_display_name
  FROM users u
  JOIN roles r ON r.id = u.role_id`;

async function getUser(id, companyId) {
  const [rows] = await query(`${USER_SELECT} WHERE u.id = ? AND u.company_id = ?`, [id, companyId]);
  return rows[0];
}

// Roles are a global table, not tenant-owned.
async function getRole(roleId) {
  const [rows] = await query('SELECT id, name FROM roles WHERE id = ?', [roleId]);
  return rows[0];
}

router.get('/', requirePermission('users', 'r'), async (req, res, next) => {
  try {
    const [rows] = await query(
      `${USER_SELECT} WHERE u.company_id = ? ORDER BY u.first_name, u.last_name`,
      [req.user.company_id]
    );
    res.json({ data: rows });
  } catch (err) { next(err); }
});

router.get('/roles', requirePermission('users', 'r'), async (req, res, next) => {
  try {
    const [rows] = await query('SELECT id, name, display_name FROM roles ORDER BY id');
    res.json({ data: rows });
  } catch (err) { next(err); }
});

router.post('/', requirePermission('users', 'rw'), async (req, res, next) => {
  try {
    const { first_name, last_name, email, password, role_id } = req.body;

    if (![first_name, last_name, email].every(isNonEmptyString) || typeof password !== 'string') {
      return res.status(400).json({ error: 'First name, last name, email, and password are required.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }

    const role = Number.isInteger(role_id) ? await getRole(role_id) : null;
    if (!role) return res.status(400).json({ error: 'Invalid role.' });
    if (role.name === 'admin' && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only an administrator can assign the administrator role.' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const [existing] = await query('SELECT id FROM users WHERE email = ?', [normalizedEmail]);
    if (existing.length) {
      return res.status(409).json({ error: 'A user with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const [result] = await query(
      `INSERT INTO users (company_id, role_id, first_name, last_name, email, password_hash)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [req.user.company_id, role.id, first_name.trim(), last_name.trim(), normalizedEmail, passwordHash]
    );

    res.status(201).json(await getUser(result.insertId, req.user.company_id));
  } catch (err) { next(err); }
});

router.put('/:id', requirePermission('users', 'rw'), async (req, res, next) => {
  try {
    const existing = await getUser(req.params.id, req.user.company_id);
    if (!existing) return res.status(404).json({ error: 'User not found.' });

    const { first_name, last_name, role_id, is_active } = req.body;

    if ((first_name !== undefined && !isNonEmptyString(first_name)) ||
        (last_name  !== undefined && !isNonEmptyString(last_name))) {
      return res.status(400).json({ error: 'First and last name cannot be empty.' });
    }
    if (is_active !== undefined && typeof is_active !== 'boolean') {
      return res.status(400).json({ error: 'is_active must be true or false.' });
    }

    let roleId = existing.role_id;
    if (role_id !== undefined && role_id !== existing.role_id) {
      const role = Number.isInteger(role_id) ? await getRole(role_id) : null;
      if (!role) return res.status(400).json({ error: 'Invalid role.' });
      if (role.name === 'admin' && req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Only an administrator can assign the administrator role.' });
      }
      roleId = role.id;
    }
    const isActive = is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active;

    if (existing.role === 'admin' && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only an administrator can edit an administrator.' });
    }
    // Keeps every company with at least one active admin: the caller can
    // demote or deactivate anyone except themselves.
    if (existing.id === req.user.id && (roleId !== existing.role_id || isActive !== existing.is_active)) {
      return res.status(400).json({ error: 'You cannot change your own role or deactivate your own account.' });
    }

    await query(
      `UPDATE users SET first_name = ?, last_name = ?, role_id = ?, is_active = ?,
              refresh_token_hash = IF(? = 1, refresh_token_hash, NULL)
       WHERE id = ? AND company_id = ?`,
      [
        first_name !== undefined ? first_name.trim() : existing.first_name,
        last_name  !== undefined ? last_name.trim()  : existing.last_name,
        roleId, isActive, isActive,
        existing.id, req.user.company_id
      ]
    );

    res.json(await getUser(existing.id, req.user.company_id));
  } catch (err) { next(err); }
});

export default router;
