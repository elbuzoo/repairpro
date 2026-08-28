/**
 * RepairPro — Rutas de Configuración
 *
 * GET /api/settings              → Datos de la empresa + mapa de settings
 * PUT /api/settings/company      → Actualizar perfil de empresa
 * PUT /api/settings/:key         → Guardar un setting individual (upsert)
 */

import { Router }                        from 'express';
import { query }                         from '../services/db.js';
import { authenticate, requirePermission } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

// ── GET /api/settings ───────────────────────────────────────────────────────
router.get('/', requirePermission('settings', 'r'), async (req, res, next) => {
  try {
    const cid = req.user.company_id;

    const [[company]] = await query(
      'SELECT * FROM companies WHERE id = ? LIMIT 1',
      [cid]
    );

    const [settingsRows] = await query(
      'SELECT setting_key, setting_value FROM settings WHERE company_id = ?',
      [cid]
    );

    // Convierte array a mapa { key: value }
    const settings = Object.fromEntries(
      settingsRows.map(s => [s.setting_key, s.setting_value])
    );

    res.json({ company: company || {}, settings });
  } catch (err) {
    next(err);
  }
});

// ── PUT /api/settings/company ───────────────────────────────────────────────
router.put('/company', requirePermission('settings', 'r'), async (req, res, next) => {
  try {
    const {
      name, address, city, state, zip,
      phone, email, website, tax_rate, tax_id,
    } = req.body;

    await query(
      `UPDATE companies SET
         name=?, address=?, city=?, state=?, zip=?,
         phone=?, email=?, website=?, tax_rate=?, tax_id=?
       WHERE id = ?`,
      [name, address || null, city || null, state || null, zip || null,
       phone || null, email || null, website || null,
       Number(tax_rate) || 0.08,
       tax_id || null,
       req.user.company_id]
    );

    res.json({ message: 'Configuración de empresa actualizada.' });
  } catch (err) {
    next(err);
  }
});

// ── PUT /api/settings/:key ──────────────────────────────────────────────────
router.put('/:key', requirePermission('settings', 'r'), async (req, res, next) => {
  try {
    const { value } = req.body;
    const key = req.params.key;

    await query(
      `INSERT INTO settings (company_id, setting_key, setting_value)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE setting_value = ?`,
      [req.user.company_id, key, value, value]
    );

    res.json({ key, value });
  } catch (err) {
    next(err);
  }
});

export default router;
