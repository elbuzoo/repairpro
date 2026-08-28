/**
 * RepairPro - Reports View
 */
import { api, formatCurrency } from '../app.js';

export async function render(container) {
  container.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>Loading reports…</p></div>`;

  let [salesData, techData] = [null, null];
  try {
    [salesData, techData] = await Promise.all([
      api('/reports/sales'),
      api('/reports/technicians')
    ]);
  } catch (err) {
    container.innerHTML = `<div class="alert alert-danger">${err.message}</div>`; return;
  }

  const sales = salesData.data || [];
  const techs = techData.data || [];
  const totalRevenue = sales.reduce((s, m) => s + Number(m.collected), 0);
  const totalInvoiced = sales.reduce((s, m) => s + Number(m.gross), 0);
  const maxCollected = Math.max(...sales.map(m => m.collected), 1);

  container.innerHTML = `
    <div class="page-header">
      <div><h2>Reports & Analytics</h2><p>${new Date().getFullYear()} performance overview</p></div>
    </div>

    <!-- Summary KPIs -->
    <div class="kpi-grid" style="margin-bottom:24px;">
      <div class="kpi-card">
        <div class="kpi-label">Total Invoiced (YTD)</div>
        <div class="kpi-value">${formatCurrency(totalInvoiced)}</div>
        <div class="kpi-footer">Gross billed amount</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Revenue Collected (YTD)</div>
        <div class="kpi-value green">${formatCurrency(totalRevenue)}</div>
        <div class="kpi-footer">Actual payments received</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Collection Rate</div>
        <div class="kpi-value blue">${totalInvoiced > 0 ? Math.round((totalRevenue / totalInvoiced) * 100) : 0}%</div>
        <div class="kpi-footer">Invoiced → collected</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Outstanding</div>
        <div class="kpi-value ${(totalInvoiced - totalRevenue) > 0 ? 'red' : ''}">${formatCurrency(totalInvoiced - totalRevenue)}</div>
        <div class="kpi-footer">Not yet collected</div>
      </div>
    </div>

    <div class="dash-grid" style="margin-bottom:24px;">
      <!-- Monthly Sales Chart -->
      <div class="card">
        <div class="card-header">
          <div class="card-title">Monthly Sales — ${new Date().getFullYear()}</div>
        </div>
        <div class="card-body">
          ${sales.length === 0
            ? `<div class="empty-state"><p>No sales data yet.</p></div>`
            : `<div class="bar-chart">
                ${sales.map(m => {
                  const pct = Math.round((Number(m.collected) / maxCollected) * 100);
                  return `
                    <div class="bar-col">
                      <div class="bar" style="height:${pct}%;background:var(--blue-500);" title="${formatCurrency(m.collected)}"></div>
                      <div class="bar-label">${m.month}</div>
                    </div>`;
                }).join('')}
              </div>
              <div class="table-wrapper" style="margin-top:16px;">
                <table>
                  <thead><tr><th>Month</th><th>Invoices</th><th>Gross</th><th>Collected</th><th>Outstanding</th></tr></thead>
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
          <div class="card-title">Technician Performance</div>
        </div>
        <div class="card-body">
          ${techs.length === 0
            ? `<div class="empty-state"><p>No technician data yet.</p></div>`
            : techs.map(t => `
                <div style="padding:12px 0;border-bottom:1px solid var(--gray-100);">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                    <div style="font-weight:600;">${t.technician}</div>
                    <span class="badge badge-green">${t.completed || 0} done</span>
                  </div>
                  <div style="display:flex;gap:16px;font-size:12px;color:var(--gray-500);">
                    <span>Total jobs: <strong style="color:var(--gray-800);">${t.total_jobs || 0}</strong></span>
                    <span>Avg value: <strong style="color:var(--gray-800);">${formatCurrency(t.avg_job_value || 0)}</strong></span>
                  </div>
                  <div style="margin-top:8px;height:6px;background:var(--gray-100);border-radius:3px;overflow:hidden;">
                    <div style="height:100%;background:var(--blue-500);border-radius:3px;width:${t.total_jobs > 0 ? Math.round((t.completed/t.total_jobs)*100) : 0}%;transition:width .4s;"></div>
                  </div>
                  <div style="font-size:11px;color:var(--gray-400);margin-top:3px;">
                    ${t.total_jobs > 0 ? Math.round((t.completed/t.total_jobs)*100) : 0}% completion rate
                  </div>
                </div>`).join('')
          }
        </div>
      </div>
    </div>
  `;
}
