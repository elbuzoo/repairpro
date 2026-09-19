/**
 * RepairPro - Payments View
 */
import { api, formatCurrency, formatDate, pluralTerm, escapeHtml, t } from '../app.js';

export async function render(container) {
  container.innerHTML = `<div class="loading-state"><div class="spinner"></div></div>`;

  const { data: payments } = await api('/payments?limit=100').catch(() => ({ data: [] }));
  const total = payments.reduce((s, p) => s + Number(p.amount), 0);

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2>${pluralTerm('payment')}</h2>
        <p>${(payments.length === 1 ? t('payments.countOne', { count: payments.length }) : t('payments.countOther', { count: payments.length }))}${t('payments.totalSuffix', { total: `<strong>${formatCurrency(total)}</strong>` })}</p>
      </div>
    </div>

    <div class="card">
      <div class="table-wrapper">
        <table>
          <thead>
            <tr><th>${t('payments.dateHeader')}</th><th>${t('payments.invoiceHeader')}</th><th>${t('payments.customerHeader')}</th><th>${t('payments.methodHeader')}</th><th>${t('payments.referenceHeader')}</th><th>${t('payments.amountHeader')}</th></tr>
          </thead>
          <tbody>
            ${payments.length === 0
              ? `<tr><td colspan="6"><div class="empty-state">
                  <div class="empty-state-icon">💳</div>
                  <h3>${t('payments.emptyTitle')}</h3>
                  <p>${t('payments.emptyDesc')}</p>
                 </div></td></tr>`
              : payments.map(p => `
                <tr>
                  <td style="color:var(--gray-600);">${formatDate(p.payment_date)}</td>
                  <td class="td-mono td-primary">${p.invoice_number}</td>
                  <td>${escapeHtml(p.customer_name)}</td>
                  <td><span class="badge badge-blue">${p.payment_method.replace('_',' ')}</span></td>
                  <td class="td-mono" style="color:var(--gray-400);">${escapeHtml(p.reference_number) || '—'}</td>
                  <td class="td-mono" style="color:var(--green-700);font-weight:700;">${formatCurrency(p.amount)}</td>
                </tr>`).join('')
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}
