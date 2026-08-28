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

router.put('/company', requirePermission('settings', 'r'), async (req, res, next) => {
  try {
    const { name, address, city, state, zip, phone, email, website, tax_rate } = req.body;
    await query(
      `UPDATE companies SET name=?, address=?, city=?, state=?, zip=?, phone=?, email=?, website=?, tax_rate=?
       WHERE id=?`,
      [name, address, city, state, zip, phone, email, website, tax_rate, req.user.company_id]
    );
    res.json({ message: 'Company settings updated.' });
  } catch (err) { next(err); }
});

router.put('/:key', requirePermission('settings', 'r'), async (req, res, next) => {
  try {
    const { value } = req.body;
    await query(
      `INSERT INTO settings (company_id, setting_key, setting_value) VALUES (?,?,?)
       ON DUPLICATE KEY UPDATE setting_value=?`,
      [req.user.company_id, req.params.key, value, value]
    );
    res.json({ key: req.params.key, value });
  } catch (err) { next(err); }
});

export default router;
