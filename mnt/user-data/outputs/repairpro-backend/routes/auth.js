/**
 * RepairPro — Rutas de Autenticación
 *
 * POST   /api/auth/login    → Iniciar sesión (devuelve accessToken + refreshToken)
 * POST   /api/auth/refresh  → Renovar accessToken con refreshToken
 * GET    /api/auth/me       → Datos del usuario autenticado
 * POST   /api/auth/logout   → Cerrar sesión (invalida el refreshToken)
 */

import { Router }   from 'express';
import bcrypt        from 'bcrypt';
import jwt           from 'jsonwebtoken';
import { query }     from '../services/db.js';
import { authenticate, JWT_SECRET } from '../middleware/auth.js';

const router = Router();

// ── POST /api/auth/login ────────────────────────────────────────────────────
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email y contraseña son requeridos.' });
    }

    const [rows] = await query(
      `SELECT
         u.id,
         u.company_id,
         u.first_name,
         u.last_name,
         u.email,
         u.password_hash,
         u.is_active,
         r.name        AS role,
         r.permissions AS permissions_json,
         c.name        AS company_name
       FROM users u
       JOIN roles r    ON r.id = u.role_id
       JOIN companies c ON c.id = u.company_id
       WHERE u.email = ?
       LIMIT 1`,
      [email.toLowerCase().trim()]
    );

    const user = rows[0];

    if (!user || !user.is_active) {
      return res.status(401).json({ error: 'Credenciales incorrectas.' });
    }

    const passwordValid = await bcrypt.compare(password, user.password_hash);
    if (!passwordValid) {
      return res.status(401).json({ error: 'Credenciales incorrectas.' });
    }

    // Actualiza fecha de último login
    await query(
      'UPDATE users SET last_login_at = NOW() WHERE id = ?',
      [user.id]
    );

    const tokenPayload = {
      userId:    user.id,
      companyId: user.company_id,
      role:      user.role,
    };

    const accessToken = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: '8h' });
    const refreshToken = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: '30d' });

    // Guarda hash del refreshToken para poder invalidarlo
    const refreshHash = await bcrypt.hash(refreshToken, 10);
    await query(
      'UPDATE users SET refresh_token_hash = ? WHERE id = ?',
      [refreshHash, user.id]
    );

    // Parsea permisos
    let permissions = {};
    try {
      permissions = typeof user.permissions_json === 'string'
        ? JSON.parse(user.permissions_json)
        : (user.permissions_json || {});
    } catch {
      permissions = {};
    }

    res.json({
      accessToken,
      refreshToken,
      user: {
        id:          user.id,
        firstName:   user.first_name,
        lastName:    user.last_name,
        email:       user.email,
        role:        user.role,
        permissions,
        companyId:   user.company_id,
        companyName: user.company_name,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ── POST /api/auth/refresh ──────────────────────────────────────────────────
router.post('/refresh', async (req, res, next) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({ error: 'refreshToken requerido.' });
    }

    let decoded;
    try {
      decoded = jwt.verify(refreshToken, JWT_SECRET);
    } catch {
      return res.status(401).json({ error: 'refreshToken inválido o expirado.' });
    }

    const [rows] = await query(
      `SELECT u.id, u.company_id, u.is_active, u.refresh_token_hash, r.name AS role
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.id = ?
       LIMIT 1`,
      [decoded.userId]
    );

    const user = rows[0];
    if (!user || !user.is_active) {
      return res.status(401).json({ error: 'Usuario no encontrado o inactivo.' });
    }

    if (!user.refresh_token_hash) {
      return res.status(401).json({ error: 'Sesión cerrada. Inicia sesión de nuevo.' });
    }

    const tokenValid = await bcrypt.compare(refreshToken, user.refresh_token_hash);
    if (!tokenValid) {
      return res.status(401).json({ error: 'refreshToken no coincide.' });
    }

    const accessToken = jwt.sign(
      { userId: user.id, companyId: user.company_id, role: user.role },
      JWT_SECRET,
      { expiresIn: '8h' }
    );

    res.json({ accessToken });
  } catch (err) {
    next(err);
  }
});

// ── GET /api/auth/me ────────────────────────────────────────────────────────
router.get('/me', authenticate, (req, res) => {
  const { id, company_id, firstName, lastName, email, role, permissions } = req.user;
  res.json({ id, companyId: company_id, firstName, lastName, email, role, permissions });
});

// ── POST /api/auth/logout ───────────────────────────────────────────────────
router.post('/logout', authenticate, async (req, res, next) => {
  try {
    await query(
      'UPDATE users SET refresh_token_hash = NULL WHERE id = ?',
      [req.user.id]
    );
    res.json({ message: 'Sesión cerrada correctamente.' });
  } catch (err) {
    next(err);
  }
});

export default router;
