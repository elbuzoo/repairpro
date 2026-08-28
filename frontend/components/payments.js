/**
 * RepairPro - Payments View
 */
import { api, formatCurrency, formatDate, toast, openModal, closeModal, pluralTerm } from '../app.js';

export async function render(container) {
  container.innerHTML = `<div class="loading-state"><div class="spinner"></div></div>`;

  const { data: payments } = await api('/payments?limit=100').catch(() => ({ data: [] }));
  const total = payments.reduce((s, p) => s + Number(p.amount), 0);

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2>${pluralTerm('payment')}</h2>
        <p>${payments.length} payment${payments.length !== 1 ? 's' : ''} · Total: <strong>${formatCurrency(total)}</strong></p>
      </div>
    </div>

    <div class="card">
      <div class="table-wrapper">
        <table>
          <thead>
            <tr><th>Date</th><th>Invoice #</th><th>Customer</th><th>Method</th><th>Reference</th><th>Amount</th></tr>
          </thead>
          <tbody>
            ${payments.length === 0
              ? `<tr><td colspan="6"><div class="empty-state">
                  <div class="empty-state-icon">💳</div>
                  <h3>No payments recorded</h3>
                  <p>Payments will appear here once invoices are paid.</p>
                 </div></td></tr>`
              : payments.map(p => `
                <tr>
                  <td style="color:var(--gray-600);">${formatDate(p.payment_date)}</td>
                  <td class="td-mono td-primary">${p.invoice_number}</td>
                  <td>${p.customer_name}</td>
                  <td><span class="badge badge-blue">${p.payment_method.replace('_',' ')}</span></td>
                  <td class="td-mono" style="color:var(--gray-400);">${p.reference_number || '—'}</td>
                  <td class="td-mono" style="color:var(--green-700);font-weight:700;">${formatCurrency(p.amount)}</td>
                </tr>`).join('')
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}
