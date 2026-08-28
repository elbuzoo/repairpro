/**
 * RepairPro — Rutas de Reportes y KPIs
 *
 * GET /api/reports/dashboard       → KPIs principales del panel
 * GET /api/reports/sales           → Ventas mensuales del año
 * GET /api/reports/technicians     → Rendimiento por técnico
 * GET /api/reports/outstanding     → Facturas pendientes con aging
 * GET /api/reports/inventory       → Uso y margen de inventario
 * GET /api/reports/export/csv/:type → Exportar CSV
 */

import { Router }                        from 'express';
import { query }                         from '../services/db.js';
import { authenticate, requirePermission } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

// ── GET /api/reports/dashboard ──────────────────────────────────────────────
router.get('/dashboard', requirePermission('reports', 'r'), async (req, res, next) => {
  try {
    const cid = req.user.company_id;

    const [[rev]] = await query(
      `SELECT COALESCE(SUM(amount_paid), 0) AS month_revenue
       FROM invoices
       WHERE company_id = ?
         AND MONTH(issue_date) = MONTH(NOW())
         AND YEAR(issue_date)  = YEAR(NOW())`,
      [cid]
    );

    const [[prevRev]] = await query(
      `SELECT COALESCE(SUM(amount_paid), 0) AS prev_revenue
       FROM invoices
       WHERE company_id = ?
         AND MONTH(issue_date) = MONTH(NOW() - INTERVAL 1 MONTH)
         AND YEAR(issue_date)  = YEAR(NOW()  - INTERVAL 1 MONTH)`,
      [cid]
    );

    const [[ar]] = await query(
      `SELECT COALESCE(SUM(amount_due), 0) AS total_ar
       FROM invoices
       WHERE company_id = ? AND status IN ('sent','overdue','partial')`,
      [cid]
    );

    const [[woOpen]] = await query(
      `SELECT COUNT(*) AS open_orders
       FROM work_orders wo
       JOIN repair_statuses rs ON rs.id = wo.status_id
       WHERE wo.company_id = ? AND rs.name NOT IN ('delivered','cancelled')`,
      [cid]
    );

    const [[custCount]] = await query(
      `SELECT COUNT(*) AS total_customers
       FROM customers WHERE company_id = ? AND is_active = 1`,
      [cid]
    );

    const [[apptToday]] = await query(
      `SELECT COUNT(*) AS today_appointments
       FROM appointments
       WHERE company_id = ?
         AND DATE(scheduled_at) = CURDATE()
         AND status IN ('scheduled','confirmed')`,
      [cid]
    ).catch(() => [[{ today_appointments: 0 }]]);

    const [[lowStock]] = await query(
      `SELECT COUNT(*) AS count
       FROM inventory
       WHERE company_id = ? AND quantity_on_hand <= reorder_level AND is_active = 1`,
      [cid]
    );

    const [[overdueInv]] = await query(
      `SELECT COUNT(*) AS count
       FROM invoices
       WHERE company_id = ?
         AND due_date < CURDATE()
         AND status IN ('sent','partial')`,
      [cid]
    );

    const [recentOrders] = await query(
      `SELECT
         wo.order_number, wo.intake_date, wo.total_cost,
         rs.display_name AS status,
         rs.color        AS status_color,
         CONCAT(c.first_name,' ',c.last_name) AS customer
       FROM work_orders wo
       JOIN repair_statuses rs ON rs.id = wo.status_id
       JOIN customers       c  ON c.id  = wo.customer_id
       WHERE wo.company_id = ?
       ORDER BY wo.created_at DESC
       LIMIT 5`,
      [cid]
    );

    const [monthlyRevenue] = await query(
      `SELECT
         DATE_FORMAT(issue_date,'%b') AS month,
         MONTH(issue_date)            AS month_num,
         COALESCE(SUM(amount_paid),0) AS revenue,
         COUNT(*)                     AS invoice_count
       FROM invoices
       WHERE company_id = ?
         AND YEAR(issue_date) = YEAR(NOW())
         AND status != 'void'
       GROUP BY MONTH(issue_date)
       ORDER BY month_num`,
      [cid]
    );

    const [statusBreakdown] = await query(
      `SELECT
         rs.display_name AS status,
         rs.color,
         COUNT(*) AS count
       FROM work_orders wo
       JOIN repair_statuses rs ON rs.id = wo.status_id
       WHERE wo.company_id = ?
       GROUP BY wo.status_id
       ORDER BY rs.sort_order`,
      [cid]
    );

    const prevRevNum  = Number(prevRev.prev_revenue);
    const monthRevNum = Number(rev.month_revenue);
    const revenueChange = prevRevNum > 0
      ? ((monthRevNum - prevRevNum) / prevRevNum * 100).toFixed(1)
      : null;

    res.json({
      monthRevenue:      monthRevNum,
      prevMonthRevenue:  prevRevNum,
      revenueChange,
      totalAR:           Number(ar.total_ar),
      openWorkOrders:    Number(woOpen.open_orders),
      totalCustomers:    Number(custCount.total_customers),
      todayAppointments: Number(apptToday.today_appointments),
      lowStockCount:     Number(lowStock.count),
      overdueInvoices:   Number(overdueInv.count),
      recentOrders,
      monthlyRevenue,
      statusBreakdown,
    });
  } catch (err) {
    next(err);
  }
});

// ── GET /api/reports/sales ──────────────────────────────────────────────────
router.get('/sales', requirePermission('reports', 'r'), async (req, res, next) => {
  try {
    const { year = new Date().getFullYear() } = req.query;

    const [rows] = await query(
      `SELECT
         DATE_FORMAT(issue_date,'%b') AS month,
         MONTH(issue_date)            AS month_num,
         COUNT(*)                     AS invoice_count,
         COALESCE(SUM(subtotal),0)    AS gross,
         COALESCE(SUM(amount_paid),0) AS collected,
         COALESCE(SUM(amount_due),0)  AS outstanding,
         COALESCE(SUM(tax_amount),0)      AS total_tax,
         COALESCE(SUM(discount_amount),0) AS total_discounts
       FROM invoices
       WHERE company_id = ? AND YEAR(issue_date) = ? AND status != 'void'
       GROUP BY MONTH(issue_date)
       ORDER BY month_num`,
      [req.user.company_id, Number(year)]
    );

    res.json({ data: rows, year: Number(year) });
  } catch (err) {
    next(err);
  }
});

// ── GET /api/reports/technicians ────────────────────────────────────────────
router.get('/technicians', requirePermission('reports', 'r'), async (req, res, next) => {
  try {
    const { start_date, end_date } = req.query;
    const params = [req.user.company_id, req.user.company_id];
    let dateFilter = '';

    if (start_date) { dateFilter += ' AND wo.intake_date >= ?'; params.push(start_date); }
    if (end_date)   { dateFilter += ' AND wo.intake_date <= ?'; params.push(end_date); }

    const [rows] = await query(
      `SELECT
         CONCAT(t.first_name,' ',t.last_name)             AS technician,
         t.id                                              AS technician_id,
         COUNT(wo.id)                                      AS total_jobs,
         SUM(CASE WHEN rs.name='delivered'  THEN 1 ELSE 0 END) AS completed,
         SUM(CASE WHEN rs.name NOT IN ('delivered','cancelled') THEN 1 ELSE 0 END) AS active,
         COALESCE(AVG(wo.total_cost), 0)                  AS avg_job_value,
         COALESCE(SUM(wo.labor_cost), 0)                  AS total_labor,
         COALESCE(SUM(wo.parts_cost), 0)                  AS total_parts,
         COALESCE(SUM(wo.total_cost), 0)                  AS total_revenue
       FROM technicians t
       LEFT JOIN work_orders     wo ON wo.technician_id = t.id AND wo.company_id = ? ${dateFilter}
       LEFT JOIN repair_statuses rs ON rs.id = wo.status_id
       WHERE t.company_id = ?
       GROUP BY t.id
       ORDER BY total_revenue DESC`,
      params
    );

    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

// ── GET /api/reports/outstanding ────────────────────────────────────────────
router.get('/outstanding', requirePermission('reports', 'r'), async (req, res, next) => {
  try {
    const [rows] = await query(
      `SELECT
         inv.invoice_number, inv.issue_date, inv.due_date,
         inv.total, inv.amount_paid, inv.amount_due, inv.status,
         DATEDIFF(CURDATE(), inv.due_date)            AS days_overdue,
         CONCAT(c.first_name,' ',c.last_name)         AS customer_name,
         c.phone AS customer_phone,
         c.email AS customer_email
       FROM invoices inv
       JOIN customers c ON c.id = inv.customer_id
       WHERE inv.company_id = ? AND inv.status IN ('sent','partial','overdue')
       ORDER BY inv.due_date ASC`,
      [req.user.company_id]
    );

    // Calcular buckets de aging
    const aging = { current: 0, days_1_30: 0, days_31_60: 0, days_61_90: 0, over_90: 0 };
    rows.forEach(r => {
      const d   = Number(r.days_overdue);
      const due = Number(r.amount_due);
      if (d <= 0)       aging.current    += due;
      else if (d <= 30) aging.days_1_30  += due;
      else if (d <= 60) aging.days_31_60 += due;
      else if (d <= 90) aging.days_61_90 += due;
      else              aging.over_90    += due;
    });

    res.json({ data: rows, aging });
  } catch (err) {
    next(err);
  }
});

// ── GET /api/reports/inventory ──────────────────────────────────────────────
router.get('/inventory', requirePermission('reports', 'r'), async (req, res, next) => {
  try {
    const [rows] = await query(
      `SELECT
         i.sku, i.name, i.category, i.brand,
         i.quantity_on_hand, i.reorder_level,
         i.unit_cost, i.sell_price,
         COALESCE(SUM(CASE WHEN im.movement_type='out' THEN im.quantity ELSE 0 END), 0) AS total_used,
         COALESCE(SUM(CASE WHEN im.movement_type='in'  THEN im.quantity ELSE 0 END), 0) AS total_received,
         (i.sell_price - i.unit_cost)  AS margin_per_unit,
         COALESCE(SUM(CASE WHEN im.movement_type='out'
           THEN im.quantity * (i.sell_price - i.unit_cost) ELSE 0 END), 0) AS total_margin
       FROM inventory i
       LEFT JOIN inventory_movements im ON im.inventory_id = i.id
       WHERE i.company_id = ? AND i.is_active = 1
       GROUP BY i.id
       ORDER BY total_used DESC`,
      [req.user.company_id]
    );

    res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

// ── GET /api/reports/export/csv/:type ──────────────────────────────────────
router.get('/export/csv/:type', requirePermission('reports', 'r'), async (req, res, next) => {
  try {
    const { type } = req.params;
    const cid = req.user.company_id;
    let rows = [], headers = [], filename = 'export.csv';

    const escape = (v) => {
      const s = String(v === null || v === undefined ? '' : v);
      return s.includes(',') || s.includes('"') || s.includes('\n')
        ? `"${s.replace(/"/g, '""')}"`
        : s;
    };

    switch (type) {
      case 'customers':
        [rows] = await query(
          `SELECT c.first_name, c.last_name, c.email, c.phone,
                  c.address, c.city, c.state, c.zip,
                  COUNT(DISTINCT wo.id) AS total_orders,
                  COALESCE(SUM(CASE WHEN inv.status IN ('sent','overdue','partial')
                    THEN inv.amount_due ELSE 0 END), 0) AS balance_due
           FROM customers c
           LEFT JOIN work_orders wo  ON wo.customer_id  = c.id
           LEFT JOIN invoices    inv ON inv.customer_id = c.id
           WHERE c.company_id = ? AND c.is_active = 1
           GROUP BY c.id ORDER BY c.last_name`,
          [cid]
        );
        headers  = ['Nombre','Apellido','Email','Teléfono','Dirección','Ciudad','Estado','ZIP','Órdenes','Saldo'];
        filename = 'clientes.csv';
        break;

      case 'invoices':
        [rows] = await query(
          `SELECT inv.invoice_number,
                  CONCAT(c.first_name,' ',c.last_name) AS cliente,
                  inv.issue_date, inv.due_date,
                  inv.subtotal, inv.tax_amount, inv.discount_amount,
                  inv.total, inv.amount_paid, inv.amount_due, inv.status
           FROM invoices inv
           JOIN customers c ON c.id = inv.customer_id
           WHERE inv.company_id = ? AND inv.status != 'void'
           ORDER BY inv.issue_date DESC`,
          [cid]
        );
        headers  = ['Factura #','Cliente','Emisión','Vence','Subtotal','Impuesto','Descuento','Total','Pagado','Saldo','Estado'];
        filename = 'facturas.csv';
        break;

      case 'workorders':
        [rows] = await query(
          `SELECT
             wo.order_number,
             CONCAT(c.first_name,' ',c.last_name) AS cliente,
             CONCAT(t.first_name,' ',t.last_name) AS tecnico,
             rs.display_name AS estado, wo.priority,
             wo.intake_date, wo.completed_date,
             wo.labor_cost, wo.parts_cost, wo.total_cost
           FROM work_orders wo
           JOIN customers       c  ON c.id  = wo.customer_id
           JOIN repair_statuses rs ON rs.id = wo.status_id
           LEFT JOIN technicians t  ON t.id  = wo.technician_id
           WHERE wo.company_id = ?
           ORDER BY wo.intake_date DESC`,
          [cid]
        );
        headers  = ['Orden #','Cliente','Técnico','Estado','Prioridad','Ingreso','Completado','Labor','Partes','Total'];
        filename = 'ordenes.csv';
        break;

      case 'payments':
        [rows] = await query(
          `SELECT
             p.payment_date, inv.invoice_number,
             CONCAT(c.first_name,' ',c.last_name) AS cliente,
             p.payment_method, p.amount, p.reference_number
           FROM payments p
           JOIN invoices  inv ON inv.id = p.invoice_id
           JOIN customers c   ON c.id  = inv.customer_id
           WHERE p.company_id = ?
           ORDER BY p.payment_date DESC`,
          [cid]
        );
        headers  = ['Fecha','Factura #','Cliente','Método','Monto','Referencia'];
        filename = 'pagos.csv';
        break;

      default:
        return res.status(400).json({ error: `Tipo de exportación inválido: ${type}` });
    }

    const csv = [
      headers.join(','),
      ...rows.map(row => Object.values(row).map(escape).join(',')),
    ].join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send('\uFEFF' + csv); // BOM para Excel en español
  } catch (err) {
    next(err);
  }
});

export default router;
