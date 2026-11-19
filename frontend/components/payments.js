/**
 * RepairPro - Payments View
 */
import { api, formatCurrency, formatDate, paymentMethodLabel, escapeHtml, icon, downloadCsv, isoDate, toast, t } from '../app.js';

export async function render(container) {
  container.innerHTML = `<div class="loading-state"><div class="spinner"></div></div>`;

  // A failed load must not look like "no payments yet".
  let payments;
  try {
    ({ data: payments } = await api('/payments?limit=100'));
  } catch (err) {
    container.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
    return;
  }
  const total = payments.reduce((s, p) => s + Number(p.amount), 0);

  container.innerHTML = `
    <div class="toolbar">
      <div class="toolbar-right">
      <span class="toolbar-status">${(payments.length === 1 ? t('payments.countOne', { count: payments.length }) : t('payments.countOther', { count: payments.length }))}${t('payments.totalSuffix', { total: `<strong>${formatCurrency(total)}</strong>` })}</span>
      <button class="btn btn-secondary" id="export-payments-btn">${t('common.exportCsv')}</button>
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
                  <div class="empty-state-icon">${icon('card')}</div>
                  <h3>${t('payments.emptyTitle')}</h3>
                  <p>${t('payments.emptyDesc')}</p>
                 </div></td></tr>`
              : payments.map(p => `
                <tr>
                  <td style="color:var(--gray-600);">${formatDate(p.payment_date)}</td>
                  <td class="td-mono td-primary">${p.invoice_number}</td>
                  <td>${escapeHtml(p.customer_name)}</td>
                  <td><span class="badge badge-gray">${paymentMethodLabel(p.payment_method)}</span></td>
                  <td class="td-mono" style="color:var(--gray-400);">${escapeHtml(p.reference_number) || '—'}</td>
                  <td class="td-mono" style="color:var(--green-700);font-weight:600;">${formatCurrency(p.amount)}</td>
                </tr>`).join('')
            }
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelector('#export-payments-btn').addEventListener('click', async () => {
    try {
      const all = await api('/payments?limit=100000');
      downloadCsv(`payments-${isoDate(new Date())}.csv`,
        [t('payments.dateHeader'), t('payments.invoiceHeader'), t('payments.customerHeader'),
         t('payments.methodHeader'), t('payments.referenceHeader'), t('payments.amountHeader')],
        all.data.map(p => [isoDate(p.payment_date), p.invoice_number, p.customer_name,
                           paymentMethodLabel(p.payment_method), p.reference_number, Number(p.amount)]));
    } catch (err) { toast(err.message, 'error'); }
  });
}
