/**
 * RepairPro - Dashboard View
 */
import { api, formatCurrency, formatDate, statusBadge, escapeHtml, t } from '../app.js';

export async function render(container) {
  container.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>${t('dashboard.loadingDashboard')}</p></div>`;

  let data;
  try {
    data = await api('/reports/dashboard');
  } catch (err) {
    container.innerHTML = `<div class="alert alert-danger">${t('dashboard.failedToLoad', { message: escapeHtml(err.message) })}</div>`;
    return;
  }

  const maxRev = Math.max(...(data.monthlyRevenue.map(m => m.revenue)), 1);

  container.innerHTML = `
    <!-- KPI Cards -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">${t('dashboard.monthRevenue')}</div>
        <div class="kpi-value green">${formatCurrency(data.monthRevenue)}</div>
        <div class="kpi-footer">${t('dashboard.collectedPayments')}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${t('dashboard.accountsReceivable')}</div>
        <div class="kpi-value ${data.totalAR > 0 ? 'red' : 'green'}">${formatCurrency(data.totalAR)}</div>
        <div class="kpi-footer">${t('dashboard.outstandingInvoices')}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${t('dashboard.openWorkOrders')}</div>
        <div class="kpi-value blue">${data.openWorkOrders}</div>
        <div class="kpi-footer">${t('dashboard.activeRepairs')}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${t('dashboard.totalCustomers')}</div>
        <div class="kpi-value">${data.totalCustomers}</div>
        <div class="kpi-footer">${t('dashboard.registeredClients')}</div>
      </div>
    </div>

    <!-- Charts + Status -->
    <div class="dash-grid" style="margin-bottom:16px;">

      <!-- Monthly Revenue Bar Chart -->
      <div class="card">
        <div class="card-header">
          <div class="card-title">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
            ${t('dashboard.monthlyRevenue', { year: new Date().getFullYear() })}
          </div>
        </div>
        <div class="card-body">
          <div class="bar-chart" id="revenue-chart">
            ${data.monthlyRevenue.length === 0
              ? `<div class="empty-state" style="width:100%;"><p>${t('dashboard.noRevenueData')}</p></div>`
              : data.monthlyRevenue.map(m => {
                  const pct = Math.round((m.revenue / maxRev) * 100);
                  return `
                    <div class="bar-col">
                      <div class="bar" style="height:${pct}%;" title="${formatCurrency(m.revenue)}"></div>
                      <div class="bar-label">${m.month}</div>
                    </div>`;
                }).join('')
            }
          </div>
        </div>
      </div>

      <!-- Work Order Status Breakdown -->
      <div class="card">
        <div class="card-header">
          <div class="card-title">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            ${t('dashboard.orderStatus')}
          </div>
        </div>
        <div class="card-body">
          ${data.statusBreakdown.length === 0
            ? `<p style="color:var(--gray-400);font-size:13px;">${t('dashboard.noWorkOrdersYet')}</p>`
            : data.statusBreakdown.map(s => `
                <div style="display:flex;align-items:center;justify-content:space-between;padding:7px 0;border-bottom:1px solid var(--gray-100);">
                  <div style="display:flex;align-items:center;gap:8px;">
                    <span class="status-dot" style="background:${s.color};"></span>
                    <span style="font-size:13px;color:var(--gray-700);">${s.status}</span>
                  </div>
                  <span style="font-family:var(--font-mono);font-weight:600;font-size:14px;color:var(--gray-900);">${s.count}</span>
                </div>`).join('')
          }
        </div>
      </div>
    </div>

    <!-- Recent Work Orders -->
    <div class="card">
      <div class="card-header">
        <div class="card-title">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
          ${t('dashboard.recentWorkOrders')}
        </div>
        <button class="btn btn-secondary btn-sm" id="view-all-orders">${t('common.viewAll')}</button>
      </div>
      <div class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>${t('common.orderNumber')}</th>
              <th>${t('common.customer')}</th>
              <th>${t('common.date')}</th>
              <th>${t('common.status')}</th>
              <th>${t('common.value')}</th>
            </tr>
          </thead>
          <tbody>
            ${data.recentOrders.length === 0
              ? `<tr><td colspan="5"><div class="empty-state"><p>${t('dashboard.noWorkOrdersYet')}</p></div></td></tr>`
              : data.recentOrders.map(wo => `
                  <tr>
                    <td class="td-mono td-primary">${wo.order_number}</td>
                    <td>${escapeHtml(wo.customer)}</td>
                    <td style="color:var(--gray-500);">${formatDate(wo.intake_date)}</td>
                    <td>${statusBadge(wo.status.toLowerCase().replace(/ /g,'_'))}</td>
                    <td class="td-mono">${formatCurrency(wo.total_cost)}</td>
                  </tr>`).join('')
            }
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelector('#view-all-orders')?.addEventListener('click', () => {
    import('../app.js').then(m => m.navigateTo('workorders'));
  });
}
