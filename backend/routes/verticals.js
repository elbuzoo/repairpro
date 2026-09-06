/**
 * RepairPro - Vertical Configuration Routes
 * GET /api/verticals/config
 */
import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { query } from '../services/db.js';
import { getVerticalConfig } from '../config/verticals/index.js';

const router = Router();
router.use(authenticate);

router.get('/config', async (req, res, next) => {
  try {
    const [rows] = await query(
      'SELECT business_type, language FROM companies WHERE id = ?',
      [req.user.company_id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Company not found.' });

    const vertical = getVerticalConfig(rows[0].business_type);
    res.json({
      businessType:   vertical.key,
      terminology:    vertical.terminology,
      enabledModules: vertical.enabledModules,
      language:       rows[0].language
    });
  } catch (err) { next(err); }
});

export default router;
