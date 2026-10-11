/**
 * RepairPro - Dashboard View
 */
import { api, formatCurrency, formatDate, statusBadge, escapeHtml, pluralTerm, enabledModules, navigateTo, t } from '../app.js';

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

  // Things someone should act on today; each row opens the matching filtered list.
  const on = (module) => !enabledModules || enabledModules.includes(module);
  const att = data.attention || {};
  const attention = [
    on('invoices') && att.overdueInvoices?.count > 0 && {
      view: 'invoices', params: { status: 'overdue' }, count: att.overdueInvoices.count,
      label: t('status.overdue'), detail: `${pluralTerm('invoice')}, ${formatCurrency(att.overdueInvoices.amount)}`
    },
    on('workOrders') && att.staleWorkOrders > 0 && {
      view: 'workorders', params: { stale: true }, count: att.staleWorkOrders,
      label: t('workOrders.openOver7Days'), detail: pluralTerm('workOrder')
    },
    on('inventory') && att.lowStock > 0 && {
      view: 'inventory', params: { lowStock: true }, count: att.lowStock,
      label: t('dashboard.attLowStock'), detail: pluralTerm('inventoryItem')
    }
  ].filter(Boolean);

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
    <div class="dash-grid">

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

      <div class="stack">
      <div class="card">
        <div class="card-header">
          <div class="card-title">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
            ${t('dashboard.needsAttention')}
          </div>
        </div>
        <div class="card-body attention-list">
          ${attention.length === 0
            ? `<p class="td-sub">${t('dashboard.allClear')}</p>`
            : attention.map((item, i) => `
                <button type="button" class="attention-row" data-index="${i}">
                  <span><span class="attention-label">${escapeHtml(item.label)}</span><span class="td-sub">${escapeHtml(item.detail)}</span></span>
                  <strong>${item.count}</strong>
                </button>`).join('')
          }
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
            ? `<p class="td-sub">${t('dashboard.noWorkOrdersYet')}</p>`
            : data.statusBreakdown.map(s => `
                <div class="list-row">
                  <span><span class="status-dot" style="background:${s.color};"></span>${s.status}</span>
                  <strong>${s.count}</strong>
                </div>`).join('')
          }
        </div>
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
                    <td>${statusBadge(wo.status.toLowerCase().replace(/ /g,'_'), wo.status)}</td>
                    <td class="td-mono">${formatCurrency(wo.total_cost)}</td>
                  </tr>`).join('')
            }
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelector('#view-all-orders')?.addEventListener('click', () => navigateTo('workorders'));
  container.querySelectorAll('.attention-row').forEach(row => {
    row.addEventListener('click', () => {
      const item = attention[Number(row.dataset.index)];
      navigateTo(item.view, item.params);
    });
  });
}
