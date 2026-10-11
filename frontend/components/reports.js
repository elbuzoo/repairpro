/**
 * RepairPro - Reports View
 */
import { api, formatCurrency, escapeHtml, t } from '../app.js';

export async function render(container) {
  container.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>${t('reports.loadingReports')}</p></div>`;

  let salesData, techData;
  try {
    [salesData, techData] = await Promise.all([
      api('/reports/sales'),
      api('/reports/technicians')
    ]);
  } catch (err) {
    container.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`; return;
  }

  const sales = salesData.data || [];
  const techs = techData.data || [];
  const totalRevenue = sales.reduce((s, m) => s + Number(m.collected), 0);
  const totalInvoiced = sales.reduce((s, m) => s + Number(m.gross), 0);
  const maxCollected = Math.max(...sales.map(m => m.collected), 1);

  container.innerHTML = `
    <div class="toolbar">
      <span class="toolbar-status">${t('reports.subtitle', { year: new Date().getFullYear() })}</span>
    </div>

    <!-- Summary KPIs -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">${t('reports.totalInvoiced')}</div>
        <div class="kpi-value">${formatCurrency(totalInvoiced)}</div>
        <div class="kpi-footer">${t('reports.grossBilled')}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${t('reports.revenueCollected')}</div>
        <div class="kpi-value green">${formatCurrency(totalRevenue)}</div>
        <div class="kpi-footer">${t('reports.actualPayments')}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${t('reports.collectionRate')}</div>
        <div class="kpi-value blue">${totalInvoiced > 0 ? Math.round((totalRevenue / totalInvoiced) * 100) : 0}%</div>
        <div class="kpi-footer">${t('reports.invoicedToCollected')}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${t('reports.outstanding')}</div>
        <div class="kpi-value ${(totalInvoiced - totalRevenue) > 0 ? 'red' : ''}">${formatCurrency(totalInvoiced - totalRevenue)}</div>
        <div class="kpi-footer">${t('reports.notYetCollected')}</div>
      </div>
    </div>

    <div class="dash-grid">
      <!-- Monthly Sales Chart -->
      <div class="card">
        <div class="card-header">
          <div class="card-title">${t('reports.monthlySales', { year: new Date().getFullYear() })}</div>
        </div>
        <div class="card-body">
          ${sales.length === 0
            ? `<div class="empty-state"><p>${t('reports.noSalesData')}</p></div>`
            : `<div class="bar-chart">
                ${sales.map(m => {
                  const pct = Math.round((Number(m.collected) / maxCollected) * 100);
                  return `
                    <div class="bar-col">
                      <div class="bar" style="height:${pct}%;" title="${formatCurrency(m.collected)}"></div>
                      <div class="bar-label">${m.month}</div>
                    </div>`;
                }).join('')}
              </div>
              <div class="table-wrapper" style="margin-top:16px;">
                <table>
                  <thead><tr><th>${t('reports.monthHeader')}</th><th>${t('reports.invoicesHeader')}</th><th>${t('reports.grossHeader')}</th><th>${t('reports.collectedHeader')}</th><th>${t('reports.outstandingHeader')}</th></tr></thead>
                  <tbody>
                    ${sales.map(m => `
                      <tr>
                        <td style="font-weight:500;">${m.month}</td>
                        <td class="td-mono">${m.invoice_count}</td>
                        <td class="td-mono">${formatCurrency(m.gross)}</td>
                        <td class="td-mono" style="color:var(--green-700);">${formatCurrency(m.collected)}</td>
                        <td class="td-mono" style="color:${m.outstanding > 0 ? 'var(--red-600)' : 'var(--gray-400)'};">${formatCurrency(m.outstanding)}</td>
                      </tr>`).join('')}
                  </tbody>
                </table>
              </div>`
          }
        </div>
      </div>

      <!-- Technician Performance -->
      <div class="card">
        <div class="card-header">
          <div class="card-title">${t('reports.technicianPerformance')}</div>
        </div>
        <div class="card-body">
          ${techs.length === 0
            ? `<div class="empty-state"><p>${t('reports.noTechnicianData')}</p></div>`
            : techs.map(tc => `
                <div style="padding:10px 0;border-bottom:1px solid var(--gray-100);">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                    <div style="font-weight:600;">${escapeHtml(tc.technician)}</div>
                    <span class="badge badge-green">${t('reports.doneBadge', { count: tc.completed || 0 })}</span>
                  </div>
                  <div style="display:flex;gap:16px;font-size:12px;color:var(--gray-500);">
                    <span>${t('reports.totalJobs', { count: `<strong style="color:var(--gray-800);">${tc.total_jobs || 0}</strong>` })}</span>
                    <span>${t('reports.avgValue', { amount: `<strong style="color:var(--gray-800);">${formatCurrency(tc.avg_job_value || 0)}</strong>` })}</span>
                  </div>
                  <div class="meter" style="margin-top:8px;">
                    <span style="width:${tc.total_jobs > 0 ? Math.round((tc.completed/tc.total_jobs)*100) : 0}%;"></span>
                  </div>
                  <div class="td-sub" style="margin-top:3px;">
                    ${t('reports.completionRate', { percent: tc.total_jobs > 0 ? Math.round((tc.completed/tc.total_jobs)*100) : 0 })}
                  </div>
                </div>`).join('')
          }
        </div>
      </div>
    </div>
  `;
}
