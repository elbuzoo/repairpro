/**
 * RepairPro — Middleware de Autenticación y Autorización
 *
 * Exporta:
 *  - authenticate          → valida el JWT e inyecta req.user
 *  - requireRole(...roles) → restringe por nombre de rol
 *  - requirePermission(resource, access) → restringe por permiso granular
 */

import jwt from 'jsonwebtoken';
import { query } from '../services/db.js';

const JWT_SECRET = process.env.JWT_SECRET || 'repairpro_dev_secret';

// ── authenticate ────────────────────────────────────────────────────────────
/**
 * Verifica el token Bearer del header Authorization.
 * Si es válido, carga el usuario completo (con rol y permisos)
 * desde la base de datos y lo adjunta a `req.user`.
 */
export async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers['authorization'] || req.headers['Authorization'];

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Token de acceso requerido.' });
    }

    const token = authHeader.split(' ')[1];

    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (jwtErr) {
      if (jwtErr.name === 'TokenExpiredError') {
        return res.status(401).json({ error: 'Token expirado.' });
      }
      return res.status(401).json({ error: 'Token inválido.' });
    }

    // Carga el usuario desde DB para obtener datos actualizados
    const [rows] = await query(
      `SELECT
         u.id,
         u.company_id,
         u.first_name,
         u.last_name,
         u.email,
         u.is_active,
         r.name        AS role,
         r.permissions AS permissions_json
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.id = ? AND u.is_active = 1
       LIMIT 1`,
      [decoded.userId]
    );

    if (!rows.length) {
      return res.status(401).json({ error: 'Usuario no encontrado o inactivo.' });
    }

    const user = rows[0];

    // Parsea permisos: pueden venir como string JSON o como objeto ya parseado
    let permissions = {};
    try {
      permissions = typeof user.permissions_json === 'string'
        ? JSON.parse(user.permissions_json)
        : (user.permissions_json || {});
    } catch {
      permissions = {};
    }

    req.user = {
      id:         user.id,
      company_id: user.company_id,
      firstName:  user.first_name,
      lastName:   user.last_name,
      email:      user.email,
      role:       user.role,
      permissions,
    };

    next();
  } catch (err) {
    next(err);
  }
}

// ── requireRole ─────────────────────────────────────────────────────────────
/**
 * Middleware que restringe el acceso a uno o más roles específicos.
 * El rol 'admin' siempre pasa sin importar qué roles se listen.
 *
 * @param {...string} roles - Roles permitidos (ej: 'admin', 'manager')
 *
 * @example
 * router.delete('/:id', authenticate, requireRole('admin'), handler);
 */
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'No autenticado.' });
    }
    if (req.user.role === 'admin' || roles.includes(req.user.role)) {
      return next();
    }
    return res.status(403).json({
      error: `Acceso restringido. Roles permitidos: ${roles.join(', ')}.`,
    });
  };
}

// ── requirePermission ────────────────────────────────────────────────────────
/**
 * Middleware que verifica permisos granulares por recurso.
 * El rol 'admin' siempre tiene acceso completo.
 *
 * @param {string} resource - Nombre del recurso (ej: 'customers', 'invoices')
 * @param {string} access   - 'r' para lectura, 'rw' para escritura
 *
 * @example
 * router.get('/',    authenticate, requirePermission('customers', 'r'),  listHandler);
 * router.post('/',   authenticate, requirePermission('customers', 'rw'), createHandler);
 */
export function requirePermission(resource, access = 'r') {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'No autenticado.' });
    }

    // Admin tiene acceso total
    if (req.user.role === 'admin') {
      return next();
    }

    const perms = req.user.permissions || {};

    // Permiso global "all"
    if (perms.all === true) {
      return next();
    }

    const perm = perms[resource];

    if (!perm) {
      return res.status(403).json({
        error: `Sin permiso de acceso al recurso '${resource}'.`,
      });
    }

    // Si se requiere escritura, el permiso debe ser exactamente 'rw'
    if (access === 'rw' && perm !== 'rw') {
      return res.status(403).json({
        error: `Permiso de escritura denegado para '${resource}'.`,
      });
    }

    next();
  };
}

// Exporta JWT_SECRET para uso en auth.js de rutas
export { JWT_SECRET };
