/**
 * RepairPro - Reports Routes
 */
import { Router } from 'express';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { query } from '../services/db.js';

const router = Router();
router.use(authenticate);

// Dashboard KPIs
router.get('/dashboard', requirePermission('reports', 'r'), async (req, res, next) => {
  try {
    const cid = req.user.company_id;

    const [[rev]]  = await query(
      `SELECT COALESCE(SUM(amount_paid),0) AS month_revenue
       FROM invoices WHERE company_id=? AND MONTH(issue_date)=MONTH(NOW()) AND YEAR(issue_date)=YEAR(NOW())`,
      [cid]
    );
    const [[ar]]   = await query(
      `SELECT COALESCE(SUM(amount_due),0) AS total_ar FROM invoices
       WHERE company_id=? AND status IN ('sent','overdue','partial')`,
      [cid]
    );
    const [[woOpen]] = await query(
      `SELECT COUNT(*) AS open_orders FROM work_orders wo
       JOIN repair_statuses rs ON rs.id=wo.status_id
       WHERE wo.company_id=? AND rs.name NOT IN ('delivered','cancelled')`,
      [cid]
    );
    const [[custCount]] = await query(
      'SELECT COUNT(*) AS total_customers FROM customers WHERE company_id=? AND is_active=1',
      [cid]
    );
    const [recentOrders] = await query(
      `SELECT wo.order_number, wo.intake_date, rs.display_name AS status, rs.color AS status_color,
              CONCAT(c.first_name,' ',c.last_name) AS customer, wo.total_cost
       FROM work_orders wo
       JOIN repair_statuses rs ON rs.id=wo.status_id
       JOIN customers c ON c.id=wo.customer_id
       WHERE wo.company_id=? ORDER BY wo.created_at DESC LIMIT 5`,
      [cid]
    );
    const [monthlyRev] = await query(
      `SELECT DATE_FORMAT(issue_date,'%b') AS month, MONTH(issue_date) AS month_num,
              COALESCE(SUM(amount_paid),0) AS revenue
       FROM invoices WHERE company_id=? AND YEAR(issue_date)=YEAR(NOW())
       GROUP BY MONTH(issue_date), DATE_FORMAT(issue_date,'%b') ORDER BY month_num`,
      [cid]
    );
    const [statusBreakdown] = await query(
      `SELECT rs.display_name AS status, rs.color, COUNT(*) AS count
       FROM work_orders wo JOIN repair_statuses rs ON rs.id=wo.status_id
       WHERE wo.company_id=? GROUP BY rs.id, rs.display_name, rs.color`,
      [cid]
    );

    const [[overdue]] = await query(
      `SELECT COUNT(*) AS count, COALESCE(SUM(amount_due),0) AS amount FROM invoices
       WHERE company_id=? AND (status='overdue' OR (status IN ('sent','partial') AND due_date < CURDATE()))`,
      [cid]
    );
    const [[lowStock]] = await query(
      'SELECT COUNT(*) AS count FROM inventory WHERE company_id=? AND is_active=1 AND quantity_on_hand <= reorder_level',
      [cid]
    );
    const [[stale]] = await query(
      `SELECT COUNT(*) AS count FROM work_orders wo
       JOIN repair_statuses rs ON rs.id=wo.status_id
       WHERE wo.company_id=? AND rs.name NOT IN ('delivered','cancelled')
         AND wo.intake_date < CURDATE() - INTERVAL 7 DAY`,
      [cid]
    );

    res.json({
      attention: {
        overdueInvoices: { count: overdue.count, amount: Number(overdue.amount) },
        lowStock:        lowStock.count,
        staleWorkOrders: stale.count
      },
      monthRevenue:    rev.month_revenue,
      totalAR:         ar.total_ar,
      openWorkOrders:  woOpen.open_orders,
      totalCustomers:  custCount.total_customers,
      recentOrders,
      monthlyRevenue:  monthlyRev,
      statusBreakdown
    });
  } catch (err) { next(err); }
});

// Monthly sales report
router.get('/sales', requirePermission('reports', 'r'), async (req, res, next) => {
  try {
    const { year = new Date().getFullYear() } = req.query;
    const [rows] = await query(
      `SELECT DATE_FORMAT(issue_date,'%b') AS month, MONTH(issue_date) AS month_num,
              COUNT(*) AS invoice_count,
              SUM(total) AS gross, SUM(amount_paid) AS collected,
              SUM(amount_due) AS outstanding
       FROM invoices WHERE company_id=? AND YEAR(issue_date)=? AND status != 'void'
       GROUP BY MONTH(issue_date), DATE_FORMAT(issue_date,'%b') ORDER BY month_num`,
      [req.user.company_id, year]
    );
    res.json({ data: rows });
  } catch (err) { next(err); }
});

// Technician performance
router.get('/technicians', requirePermission('reports', 'r'), async (req, res, next) => {
  try {
    const [rows] = await query(
      `SELECT CONCAT(t.first_name,' ',t.last_name) AS technician,
              COUNT(wo.id) AS total_jobs,
              SUM(CASE WHEN rs.name='delivered' THEN 1 ELSE 0 END) AS completed,
              AVG(wo.total_cost) AS avg_job_value,
              SUM(wo.labor_cost) AS total_labor,
              SUM(wo.parts_cost) AS total_parts
       FROM technicians t
       LEFT JOIN work_orders wo ON wo.technician_id=t.id AND wo.company_id=?
       LEFT JOIN repair_statuses rs ON rs.id=wo.status_id
       WHERE t.company_id=?
       GROUP BY t.id ORDER BY completed DESC`,
      [req.user.company_id, req.user.company_id]
    );
    res.json({ data: rows });
  } catch (err) { next(err); }
});

export default router;
