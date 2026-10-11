import { Router } from 'express';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { query } from '../services/db.js';

const router = Router();
router.use(authenticate);

router.get('/', requirePermission('settings', 'r'), async (req, res, next) => {
  try {
    const [company] = await query('SELECT * FROM companies WHERE id=?', [req.user.company_id]);
    const [settings] = await query('SELECT setting_key, setting_value FROM settings WHERE company_id=?', [req.user.company_id]);
    const settingsMap = Object.fromEntries(settings.map(s => [s.setting_key, s.setting_value]));
    res.json({ company: company[0], settings: settingsMap });
  } catch (err) { next(err); }
});

router.put('/company', requirePermission('settings', 'rw'), async (req, res, next) => {
  try {
    const { name, address, city, state, zip, phone, email, website, tax_rate, language } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'Company name is required.' });
    }
    const [existingRows] = await query('SELECT * FROM companies WHERE id=?', [req.user.company_id]);
    const existing = existingRows[0];
    if (!existing) return res.status(404).json({ error: 'Company not found.' });

    const ALLOWED_LANGUAGES = ['en', 'es', 'pt', 'fr', 'zh', 'de', 'it', 'ja', 'ko', 'ru', 'pl', 'nl', 'vi', 'tr', 'th', 'hi', 'id', 'uk', 'sv', 'ro', 'ar'];
    const params = [
      name,
      address !== undefined ? address : existing.address,
      city !== undefined ? city : existing.city,
      state !== undefined ? state : existing.state,
      zip !== undefined ? zip : existing.zip,
      phone !== undefined ? phone : existing.phone,
      email !== undefined ? email : existing.email,
      website !== undefined ? website : existing.website,
      tax_rate !== undefined ? tax_rate : existing.tax_rate
    ];
    let sql = `UPDATE companies SET name=?, address=?, city=?, state=?, zip=?, phone=?, email=?, website=?, tax_rate=?`;
    if (language !== undefined) {
      if (!ALLOWED_LANGUAGES.includes(language)) {
        return res.status(400).json({ error: 'Invalid language.' });
      }
      sql += `, language=?`;
      params.push(language);
    }
    sql += ` WHERE id=?`;
    params.push(req.user.company_id);
    await query(sql, params);
    res.json({ message: 'Company settings updated.' });
  } catch (err) { next(err); }
});

router.put('/:key', requirePermission('settings', 'rw'), async (req, res, next) => {
  try {
    const { value } = req.body;
    if (req.params.key === 'logo' && value) {
      // Stored as a data URL in a TEXT column and embedded in invoice PDFs.
      if (typeof value !== 'string' || !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(value)) {
        return res.status(400).json({ error: 'The logo must be a PNG or JPEG image.' });
      }
      if (value.length > 60000) {
        return res.status(400).json({ error: 'The logo must be 40 KB or smaller.' });
      }
    }
    await query(
      `INSERT INTO settings (company_id, setting_key, setting_value) VALUES (?,?,?)
       ON DUPLICATE KEY UPDATE setting_value=?`,
      [req.user.company_id, req.params.key, value, value]
    );
    res.json({ key: req.params.key, value });
  } catch (err) { next(err); }
});

export default router;
