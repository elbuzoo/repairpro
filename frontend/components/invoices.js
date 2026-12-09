/**
 * RepairPro - Invoices View
 */
import { api, apiBlob, formatCurrency, formatDate, statusBadge, invoiceBalanceCell, paymentMethodLabel, toast, openModal, closeModal, terms, escapeHtml, icon, holdInputFocus, downloadCsv, isoDate, localIsoDate, formatTimeAgo, t } from '../app.js';

// The PDF endpoint requires the same Bearer-token auth as every other API
// call, so it can't be a plain <a href> navigation (which never carries an
// Authorization header) -- fetch it as an authenticated blob instead and
// open that in a new tab.
async function openInvoicePdf(invId) {
  try {
    const blob = await apiBlob(`/invoices/${invId}/pdf`);
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (err) {
    toast(err.message, 'error');
  }
}

// Stock leaves inventory when an invoice leaves draft (paid or emailed), so
// those responses carry the low/negative-stock warnings.
function showStockWarnings(warnings = []) {
  for (const w of warnings) {
    toast(t(w.kind === 'negative' ? 'invoices.stockNegativeToast' : 'invoices.stockLowToast',
      { name: w.name, count: w.quantity_on_hand, min: w.reorder_level }), 'warning', 8000);
  }
}

export async function render(container, params = {}) {
  container.innerHTML = `<div class="loading-state"><div class="spinner"></div></div>`;

  let filterStatus = params.status || '';
  let search = params.search || '';

  async function loadAndRender() {
    let data;
    try {
      const params = new URLSearchParams({ limit: 100 });
      if (filterStatus) params.append('status', filterStatus);
      if (search)       params.append('search', search);
      data = await api(`/invoices?${params}`);
    } catch (err) {
      container.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`; return;
    }

    const invoices = data.data || [];
    const totalAR  = invoices.filter(i => ['sent','overdue','partial'].includes(i.status))
                             .reduce((s,i) => s + Number(i.amount_due), 0);
    const restoreFocus = holdInputFocus('inv-search');

    container.innerHTML = `
      <div class="toolbar">
        <div class="toolbar-left">
          <div class="search-input-wrap">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input type="text" class="form-input" id="inv-search" placeholder="${t('invoices.searchPlaceholder')}" aria-label="${t('invoices.searchPlaceholder')}" value="${escapeHtml(search)}">
          </div>
          <select class="form-select" id="inv-status-filter" style="width:auto;" aria-label="${t('common.status')}">
            <option value="">${t('invoices.allStatuses')}</option>
            ${['draft','sent','paid','partial','overdue','void'].map(s =>
              `<option value="${s}" ${filterStatus===s?'selected':''}>${t(`status.${s}`)}</option>`
            ).join('')}
          </select>
        </div>
        <div class="toolbar-right">
          <span class="toolbar-status">${(invoices.length === 1 ? t('invoices.countOne', { count: invoices.length }) : t('invoices.countOther', { count: invoices.length }))}${t('invoices.arSuffix', { total: `<strong>${formatCurrency(totalAR)}</strong>` })}</span>
          <button class="btn btn-secondary" id="export-invoices-btn">${t('common.exportCsv')}</button>
          <button class="btn btn-primary" id="new-inv-btn">${icon('plus')} ${t('common.new')} ${terms.invoice}</button>
        </div>
      </div>

      <div class="card">
        <div class="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>${t('customers.invoiceNumberHeader')}</th>
                <th>${t('invoices.customerHeader')}</th>
                <th>${t('invoices.workOrderHeader')}</th>
                <th>${t('invoices.issueDateHeader')}</th>
                <th>${t('invoices.dueDateHeader')}</th>
                <th>${t('invoices.totalHeader')}</th>
                <th>${t('invoices.balanceHeader')}</th>
                <th>${t('common.status')}</th>
                <th>${t('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              ${invoices.length === 0
                ? `<tr><td colspan="9"><div class="empty-state">
                    <div class="empty-state-icon">${icon('file')}</div>
                    <h3>${t('invoices.emptyTitle')}</h3>
                    <p>${t('invoices.emptyDesc')}</p>
                   </div></td></tr>`
                : invoices.map(inv => `
                    <tr>
                      <td class="td-mono td-primary">${inv.invoice_number}</td>
                      <td>${escapeHtml(inv.customer_name)}</td>
                      <td class="td-mono" style="color:var(--gray-500);">${inv.order_number || '—'}</td>
                      <td style="color:var(--gray-500);">${formatDate(inv.issue_date)}</td>
                      <td style="color:${isoDate(inv.due_date) < localIsoDate() && !['paid', 'void'].includes(inv.status) ? 'var(--red-600)' : 'var(--gray-500)'};">${formatDate(inv.due_date)}</td>
                      <td class="td-mono">${formatCurrency(inv.total)}</td>
                      ${invoiceBalanceCell(inv)}
                      <td>${statusBadge(inv.status)}</td>
                      <td>
                        <div class="row-actions">
                          <button class="btn btn-secondary btn-xs view-inv-btn" data-id="${inv.id}">${t('common.view')}</button>
                          ${inv.status !== 'paid' && inv.status !== 'void' ? `<button class="btn btn-success btn-xs pay-inv-btn" data-id="${inv.id}">${t('invoices.payBtn')}</button>` : ''}
                          <button class="btn btn-secondary btn-xs view-pdf-btn" data-id="${inv.id}">${t('invoices.pdfLink')}</button>
                        </div>
                      </td>
                    </tr>`).join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    restoreFocus(container);

    // Events
    let st;
    container.querySelector('#inv-search').addEventListener('input', (e) => {
      clearTimeout(st); st = setTimeout(() => { search = e.target.value; loadAndRender(); }, 350);
    });
    container.querySelector('#inv-status-filter').addEventListener('change', (e) => {
      filterStatus = e.target.value; loadAndRender();
    });
    container.querySelector('#new-inv-btn').addEventListener('click', openNewInvoiceModal);
    container.querySelector('#export-invoices-btn').addEventListener('click', async () => {
      try {
        const all = new URLSearchParams({ limit: 100000 });
        if (filterStatus) all.append('status', filterStatus);
        if (search)       all.append('search', search);
        const rows = (await api(`/invoices?${all}`)).data;
        downloadCsv(`invoices-${isoDate(new Date())}.csv`,
          [t('customers.invoiceNumberHeader'), t('invoices.customerHeader'), t('invoices.workOrderHeader'),
           t('invoices.issueDateHeader'), t('invoices.dueDateHeader'), t('invoices.totalHeader'),
           t('invoices.paid'), t('invoices.balanceHeader'), t('common.status')],
          rows.map(i => [i.invoice_number, i.customer_name, i.order_number, isoDate(i.issue_date), isoDate(i.due_date),
                         Number(i.total), Number(i.amount_paid), Number(i.amount_due), t(`status.${i.status}`)]));
      } catch (err) { toast(err.message, 'error'); }
    });
    container.querySelectorAll('.view-inv-btn').forEach(b => b.addEventListener('click', () => openInvoiceDetail(b.dataset.id)));
    container.querySelectorAll('.pay-inv-btn').forEach(b => b.addEventListener('click', () => openPaymentModal(b.dataset.id)));
    container.querySelectorAll('.view-pdf-btn').forEach(b => b.addEventListener('click', () => openInvoicePdf(b.dataset.id)));
  }

  // ── New Invoice Modal ────────────────────────────────────────────────────────
  async function openNewInvoiceModal() {
    openModal(`${t('common.new')} ${terms.invoice}`, `<div class="loading-state"><div class="spinner"></div></div>`, { size: 'lg' });
    try {
      const [{ data: customers }, { data: workOrders }, { data: products }] = await Promise.all([
        api('/customers?limit=200'),
        api('/work-orders?limit=200'),
        // Roles without inventory access simply get no product picker.
        api('/inventory').catch(() => ({ data: [] }))
      ]);
      const productById = new Map(products.map(p => [String(p.id), p]));
      const rowClass = products.length ? 'line-item-row with-product' : 'line-item-row';

      const today = localIsoDate();
      const due14 = localIsoDate(new Date(Date.now() + 14*86400000));

      let lineItems = [{ description: t('invoices.defaultLaborDescription'), item_type: 'labor', quantity: 1, unit_price: 85.00 }];

      const body = document.getElementById('modal-body');

      function totalsHtml() {
        const sub = lineItems.reduce((s,i) => s + (i.quantity * i.unit_price), 0);
        const tax = sub * 0.08;
        return `
            <div class="inv-total-row" style="width:240px;"><span>${t('common.subtotal')}</span><span class="td-mono">${formatCurrency(sub)}</span></div>
            <div class="inv-total-row" style="width:240px;"><span>${t('common.tax')} (8%)</span><span class="td-mono">${formatCurrency(tax)}</span></div>
            <div class="inv-total-row grand" style="width:240px;"><span>${t('common.total')}</span><span class="td-mono">${formatCurrency(sub + tax)}</span></div>`;
      }

      // A line that picks a product which recently left stock by a manual
      // "out" with no invoice (the technician took it) asks whether it takes
      // the part out again. Unanswered (takes_stock === null) blocks creating
      // the invoice; with no such out nothing is shown and the line takes stock.
      function stockQuestionHtml(item, idx) {
        if (!item.inventory_id || !item.unbilled_outs?.length) return '';
        const outs = item.unbilled_outs.map(o => `<li>${escapeHtml(t('invoices.unbilledOutLine', { when: formatTimeAgo(o.created_at), count: o.quantity }))}${
          o.order_number ? ` · ${escapeHtml(o.order_number)}` : ''}${
          o.user_name ? ` · ${escapeHtml(o.user_name)}` : ''}${
          o.notes ? ` · “${escapeHtml(o.notes)}”` : ''}</li>`).join('');
        return `
          <fieldset class="alert alert-warning li-stock-check" data-idx="${idx}">
            <legend class="li-stock-title">${t('invoices.unbilledOutsTitle')}</legend>
            <ul>${outs}</ul>
            <div class="li-stock-question">${t('invoices.takeStockAgainQuestion')}</div>
            <label class="check-label"><input type="radio" name="ts-${idx}" value="0" data-idx="${idx}" class="ts-radio" ${item.takes_stock === false ? 'checked' : ''}> ${t('invoices.takesStockNo')}</label>
            <label class="check-label"><input type="radio" name="ts-${idx}" value="1" data-idx="${idx}" class="ts-radio" ${item.takes_stock === true ? 'checked' : ''}> ${t('invoices.takesStockYes')}</label>
          </fieldset>`;
      }

      // Asks the server for the product's recent unbilled manual outs. Only
      // the line that still holds the same product is updated, in case the
      // choice changed meanwhile. If the check fails the line keeps the
      // default (takes stock), as before this check existed.
      async function checkUnbilledOuts(item, productId) {
        try {
          const { data } = await api(`/inventory/${productId}/unbilled-outs`);
          if (item.inventory_id !== productId || !lineItems.includes(item) || !data.length) return;
          item.unbilled_outs = data;
          item.takes_stock = null;
          renderItems();
        } catch { /* keep the default */ }
      }

      function renderItems() {
        // Each field carries its own label: above the field on a phone, and
        // replaced by one row of column headings on a wider screen. Placeholders
        // alone left the fields unnamed once they held a value.
        const head = lineItems.length ? `
          <div class="${rowClass} line-item-head" aria-hidden="true">
            ${products.length ? `<span>${t('invoices.productLabel')}</span>` : ''}
            <span>${t('invoices.descriptionHeader')}</span>
            <span>${t('invoices.typeHeader')}</span>
            <span>${t('invoices.qtyHeader')}</span>
            <span>${t('invoices.unitPricePlaceholder')}</span>
            <span></span>
          </div>` : '';
        body.querySelector('#inv-items-body').innerHTML = head + lineItems.map((item, idx) => `
          <div class="${rowClass}">
            ${products.length ? `
            <label class="li-field li-product"><span class="li-label">${t('invoices.productLabel')}</span>
            <select class="form-select" aria-label="${t('invoices.productLabel')}" data-idx="${idx}" data-field="inventory_id">
              <option value="">${t('invoices.noProduct')}</option>
              ${products.map(p => `<option value="${p.id}" ${String(item.inventory_id) === String(p.id) ? 'selected' : ''}>${escapeHtml(p.name)}${p.sku ? ` (${escapeHtml(p.sku)})` : ''} · ${t('invoices.inStock', { count: p.quantity_on_hand })}</option>`).join('')}
            </select></label>` : ''}
            <label class="li-field li-desc"><span class="li-label">${t('invoices.descriptionHeader')}</span>
            <input class="form-input" placeholder="${t('invoices.descriptionHeader')}" aria-label="${t('invoices.descriptionHeader')}" value="${escapeHtml(item.description)}"
              data-idx="${idx}" data-field="description"></label>
            <label class="li-field li-type"><span class="li-label">${t('invoices.typeHeader')}</span>
            <select class="form-select" aria-label="${t('invoices.typeHeader')}" data-idx="${idx}" data-field="item_type">
              ${['part','labor','service','other'].map(it => `<option value="${it}" ${item.item_type===it?'selected':''}>${t(`invoices.itemTypes.${it}`)}</option>`).join('')}
            </select></label>
            <label class="li-field li-qty"><span class="li-label">${t('invoices.qtyHeader')}</span>
            <input class="form-input" type="number" min="${item.inventory_id ? 1 : 0.01}" step="${item.inventory_id ? 1 : 0.01}" placeholder="${t('invoices.qtyHeader')}" aria-label="${t('invoices.qtyHeader')}" value="${item.quantity}"
              data-idx="${idx}" data-field="quantity"></label>
            <label class="li-field li-price"><span class="li-label">${t('invoices.unitPricePlaceholder')}</span>
            <input class="form-input" type="number" min="0" step="0.01" placeholder="${t('invoices.unitPricePlaceholder')}" aria-label="${t('invoices.unitPricePlaceholder')}" value="${item.unit_price}"
              data-idx="${idx}" data-field="unit_price"></label>
            <button class="btn btn-danger btn-xs rm-item" data-idx="${idx}" aria-label="${t('invoices.removeLine')}" title="${t('invoices.removeLine')}">&times;</button>
          </div>
          ${stockQuestionHtml(item, idx)}
        `).join('') + `
          <hr class="divider" style="margin:12px 0;">
          <div id="inv-totals" style="display:flex;justify-content:flex-end;flex-direction:column;align-items:flex-end;gap:4px;">${totalsHtml()}</div>`;

        // Typing only updates the totals: rebuilding the rows on every
        // keystroke replaced the focused input, so only the first character
        // of anything typed survived. The rows are rebuilt when a select
        // changes, since a product choice rewrites the whole line.
        body.querySelectorAll('input[data-field]').forEach(el => {
          el.addEventListener('input', (e) => {
            const item = lineItems[parseInt(e.target.dataset.idx)];
            const field = e.target.dataset.field;
            item[field] = field === 'quantity' || field === 'unit_price' ? parseFloat(e.target.value) || 0 : e.target.value;
            body.querySelector('#inv-totals').innerHTML = totalsHtml();
          });
        });

        body.querySelectorAll('select[data-field]').forEach(el => {
          el.addEventListener('change', (e) => {
            const idx = parseInt(e.target.dataset.idx);
            const field = e.target.dataset.field;
            const item = lineItems[idx];
            if (field === 'inventory_id') {
              // Picking a product fills the line from it; stock is counted in
              // whole units, so the quantity is rounded up to one.
              const p = productById.get(e.target.value);
              item.inventory_id = p ? p.id : null;
              item.unbilled_outs = null;
              item.takes_stock = true;
              if (p) checkUnbilledOuts(item, p.id);
              if (p) {
                item.description = p.name;
                item.unit_price = Number(p.sell_price);
                item.item_type = 'part';
                item.quantity = Math.max(1, Math.round(item.quantity) || 1);
              }
            } else {
              item[field] = e.target.value;
            }
            renderItems();
          });
        });

        body.querySelectorAll('.ts-radio').forEach(el => {
          el.addEventListener('change', (e) => {
            lineItems[parseInt(e.target.dataset.idx)].takes_stock = e.target.value === '1';
            e.target.closest('.li-stock-check').classList.remove('needs-answer');
          });
        });

        body.querySelectorAll('.rm-item').forEach(btn => {
          btn.addEventListener('click', () => {
            lineItems.splice(parseInt(btn.dataset.idx), 1);
            renderItems();
          });
        });
      }

      body.innerHTML = `
        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">${t('invoices.customerLabel', { term: terms.customer })}</label>
            <select class="form-select" id="inv-customer" required>
              <option value="">${t('invoices.selectCustomer')}</option>
              ${customers.map(c => `<option value="${c.id}">${escapeHtml(c.first_name)} ${escapeHtml(c.last_name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">${t('invoices.workOrderOptional', { term: terms.workOrder })}</label>
            <select class="form-select" id="inv-wo">
              <option value="">${t('invoices.none')}</option>
              ${workOrders.map(w => `<option value="${w.id}">${w.order_number} — ${escapeHtml(w.customer_name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">${t('invoices.issueDate')}</label>
            <input type="date" class="form-input" id="inv-issue" value="${today}">
          </div>
          <div class="form-group">
            <label class="form-label">${t('invoices.dueDate')}</label>
            <input type="date" class="form-input" id="inv-due" value="${due14}">
          </div>
        </div>

        <div style="margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;">
          <div class="section-title" style="margin:0;">${t('invoices.lineItems')}</div>
          <button class="btn btn-secondary btn-sm" id="add-line-btn">${t('invoices.addLine')}</button>
        </div>
        <div id="inv-items-body"></div>

        <div class="form-group" style="margin-top:16px;">
          <label class="form-label">${t('invoices.notesLabel')}</label>
          <textarea class="form-textarea" id="inv-notes" rows="2"></textarea>
        </div>

        <div class="modal-footer">
          <button class="btn btn-secondary" id="inv-cancel">${t('common.cancel')}</button>
          <button class="btn btn-primary" id="inv-create">${t('common.create')} ${terms.invoice}</button>
        </div>
      `;

      renderItems();

      body.querySelector('#add-line-btn').addEventListener('click', () => {
        lineItems.push({ description: '', item_type: 'part', quantity: 1, unit_price: 0 });
        renderItems();
      });

      body.querySelector('#inv-cancel').addEventListener('click', closeModal);
      body.querySelector('#inv-create').addEventListener('click', async () => {
        const customerId = body.querySelector('#inv-customer').value;
        if (!customerId) { toast(t('invoices.selectCustomerToast'), 'error'); return; }
        if (lineItems.length === 0) { toast(t('invoices.addLineItemToast'), 'error'); return; }
        if (lineItems.some(i => i.inventory_id && (!Number.isInteger(i.quantity) || i.quantity < 1))) {
          toast(t('invoices.wholeQuantityToast'), 'error'); return;
        }
        const unanswered = lineItems.findIndex(i => i.inventory_id && i.takes_stock === null);
        if (unanswered !== -1) {
          const box = body.querySelector(`.li-stock-check[data-idx="${unanswered}"]`);
          box?.classList.add('needs-answer');
          box?.querySelector('input')?.focus();
          toast(t('invoices.answerStockQuestionToast'), 'error'); return;
        }

        try {
          await api('/invoices', {
            method: 'POST',
            body: JSON.stringify({
              customer_id:   customerId,
              work_order_id: body.querySelector('#inv-wo').value || null,
              issue_date:    body.querySelector('#inv-issue').value,
              due_date:      body.querySelector('#inv-due').value,
              // unbilled_outs is UI-only; takes_stock goes only on linked lines.
              items:         lineItems.map(({ unbilled_outs: _outs, takes_stock, ...i }) =>
                               i.inventory_id ? { ...i, takes_stock: takes_stock !== false } : i),
              notes:         body.querySelector('#inv-notes').value.trim()
            })
          });
          toast(t('invoices.createdToast'));
          closeModal();
          loadAndRender();
        } catch (err) { toast(err.message, 'error'); }
      });

    } catch (err) {
      document.getElementById('modal-body').innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
    }
  }

  // ── Invoice Detail ───────────────────────────────────────────────────────────
  async function openInvoiceDetail(invId) {
    openModal(terms.invoice, `<div class="loading-state"><div class="spinner"></div></div>`, { size: 'lg' });
    try {
      const inv = await api(`/invoices/${invId}`);
      document.getElementById('modal-title').textContent = inv.invoice_number;
      const body = document.getElementById('modal-body');

      body.innerHTML = `
        <div class="invoice-header">
          <div>
            <div style="font-size:13px;color:var(--gray-500);">${t('invoices.billTo')}</div>
            <div style="font-weight:700;font-size:16px;">${escapeHtml(inv.customer_name)}</div>
            <div style="font-size:13px;color:var(--gray-600);">${escapeHtml(inv.customer_phone)}</div>
            <div style="font-size:13px;color:var(--gray-600);">${escapeHtml(inv.customer_email)}</div>
          </div>
          <div>
            <div style="font-size:13px;color:var(--gray-500);">${t('invoices.invoiceNumberLabel')}</div>
            <div style="font-family:var(--font-mono);font-weight:700;">${inv.invoice_number}</div>
            <div style="font-size:13px;color:var(--gray-500);margin-top:4px;">${t('invoices.issueLabel', { date: formatDate(inv.issue_date) })}</div>
            <div style="font-size:13px;color:var(--gray-500);">${t('invoices.dueLabel', { date: formatDate(inv.due_date) })}</div>
            <div style="margin-top:6px;">${statusBadge(inv.status)}</div>
          </div>
        </div>

        <table style="margin-bottom:20px;">
          <thead><tr><th>${t('invoices.descriptionHeader')}</th><th>${t('invoices.typeHeader')}</th><th>${t('invoices.qtyHeader')}</th><th style="text-align:end;">${t('invoices.unitHeader')}</th><th style="text-align:end;">${t('common.total')}</th></tr></thead>
          <tbody>
            ${inv.items.map(item => `
              <tr>
                <td>${escapeHtml(item.description)}${item.inventory_id && !item.takes_stock ? `<div class="td-sub">${t('invoices.billedOnlyNote')}</div>` : ''}</td>
                <td><span class="badge badge-gray">${t(`invoices.itemTypes.${item.item_type}`)}</span></td>
                <td>${item.quantity}</td>
                <td class="td-mono" style="text-align:end;">${formatCurrency(item.unit_price)}</td>
                <td class="td-mono" style="text-align:end;">${formatCurrency(item.total)}</td>
              </tr>`).join('')}
          </tbody>
        </table>

        <div style="display:flex;justify-content:flex-end;margin-bottom:20px;">
          <div style="min-width:260px;">
            <div class="inv-total-row"><span>${t('common.subtotal')}</span><span class="td-mono">${formatCurrency(inv.subtotal)}</span></div>
            ${inv.discount_amount > 0 ? `<div class="inv-total-row"><span>${t('invoices.discount')}</span><span class="td-mono">-${formatCurrency(inv.discount_amount)}</span></div>` : ''}
            <div class="inv-total-row"><span>${t('common.tax')} (${(inv.tax_rate*100).toFixed(0)}%)</span><span class="td-mono">${formatCurrency(inv.tax_amount)}</span></div>
            <div class="inv-total-row grand"><span>${t('common.total')}</span><span class="td-mono">${formatCurrency(inv.total)}</span></div>
            <div class="inv-total-row"><span style="color:var(--gray-500);">${t('invoices.paid')}</span><span class="td-mono" style="color:var(--green-600);">-${formatCurrency(inv.amount_paid)}</span></div>
            ${inv.status === 'void' || inv.status === 'cancelled' ? `
            <div class="inv-total-row" style="color:var(--gray-500);">
              <span>${t(`status.${inv.status}`)}</span>
              <span class="td-mono">—</span>
            </div>` : `
            <div class="inv-total-row ${inv.amount_due > 0 ? 'balance-due' : ''}">
              <span>${inv.amount_due > 0 ? t('invoices.balanceDue') : t('invoices.paidInFull')}</span>
              <span class="td-mono">${inv.amount_due > 0 ? formatCurrency(inv.amount_due) : icon('check')}</span>
            </div>`}
          </div>
        </div>

        ${inv.payments.length ? `
          <div style="margin-bottom:20px;">
            <div class="section-title">${t('invoices.paymentHistory')}</div>
            ${inv.payments.map(p => `
              <div class="list-row">
                <span>${formatDate(p.payment_date)}, ${paymentMethodLabel(p.payment_method)}</span>
                <span class="td-mono" style="color:var(--green-700);font-weight:600;">${formatCurrency(p.amount)}</span>
              </div>`).join('')}
          </div>` : ''}

        <div class="modal-footer">
          <button class="btn btn-secondary" id="inv-detail-pdf-btn">
            ${t('invoices.downloadPdf')}
          </button>
          ${inv.status !== 'void' ? `
            <button class="btn btn-secondary" id="inv-email-btn" ${inv.customer_email ? '' : 'disabled'} title="${escapeHtml(inv.customer_email) || t('invoices.noCustomerEmail')}">${t('invoices.emailBtn')}</button>` : ''}
          ${inv.status !== 'void' ? `
            <button class="btn btn-danger" id="inv-void-btn">${t('invoices.voidBtn')}</button>` : ''}
          ${inv.status !== 'paid' && inv.status !== 'void' ? `
            <button class="btn btn-primary" id="inv-pay-btn">${t('invoices.recordPaymentBtn')}</button>` : ''}
          <button class="btn btn-secondary" id="inv-detail-close">${t('common.close')}</button>
        </div>
      `;

      body.querySelector('#inv-pay-btn')?.addEventListener('click', () => { closeModal(); openPaymentModal(invId); });
      body.querySelector('#inv-detail-close').addEventListener('click', closeModal);
      body.querySelector('#inv-void-btn')?.addEventListener('click', async (e) => {
        if (!window.confirm(t('invoices.voidConfirm', { number: inv.invoice_number }))) return;
        e.target.disabled = true;
        try {
          const result = await api(`/invoices/${invId}`, { method: 'DELETE' });
          const units = result.restocked.reduce((s, r) => s + r.quantity, 0);
          toast(units ? t('invoices.voidedRestockedToast', { count: units }) : t('invoices.voidedToast'));
          closeModal();
          loadAndRender();
        } catch (err) {
          toast(err.message, 'error');
          e.target.disabled = false;
        }
      });
      body.querySelector('#inv-detail-pdf-btn').addEventListener('click', () => openInvoicePdf(invId));
      body.querySelector('#inv-email-btn')?.addEventListener('click', async (e) => {
        e.target.disabled = true;
        try {
          const sent = await api(`/invoices/${invId}/send`, { method: 'POST' });
          toast(t('invoices.emailedToast', { email: sent.to }));
          showStockWarnings(sent.stock_warnings);
          closeModal();
          loadAndRender();
        } catch (err) {
          toast(err.message, 'error');
          e.target.disabled = false;
        }
      });
    } catch (err) {
      document.getElementById('modal-body').innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
    }
  }

  // ── Record Payment Modal ─────────────────────────────────────────────────────
  async function openPaymentModal(invId) {
    const inv = await api(`/invoices/${invId}`);
    const body = openModal(t('invoices.recordPaymentTitle', { term: terms.payment }), `
      <div class="form-group">
        <label class="form-label">${terms.invoice}</label>
        <div style="font-family:var(--font-mono);font-weight:700;">${t('invoices.balanceDueLine', { number: inv.invoice_number, amount: formatCurrency(inv.amount_due) })}</div>
      </div>
      <div class="form-grid-2">
        <div class="form-group">
          <label class="form-label">${t('invoices.methodLabel', { term: terms.payment })}</label>
          <select class="form-select" id="pm-method">
            <option value="cash">${t('invoices.methods.cash')}</option>
            <option value="credit_card">${t('invoices.methods.creditCard')}</option>
            <option value="debit_card">${t('invoices.methods.debitCard')}</option>
            <option value="bank_transfer">${t('invoices.methods.bankTransfer')}</option>
            <option value="check">${t('invoices.methods.check')}</option>
            <option value="mobile">${t('invoices.methods.mobile')}</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">${t('invoices.amountLabel')}</label>
          <input type="number" class="form-input" id="pm-amount" value="${Number(inv.amount_due).toFixed(2)}" step="0.01" min="0.01">
        </div>
        <div class="form-group">
          <label class="form-label">${t('invoices.dateLabel', { term: terms.payment })}</label>
          <input type="date" class="form-input" id="pm-date" value="${localIsoDate()}">
        </div>
        <div class="form-group">
          <label class="form-label">${t('invoices.referenceLabel')}</label>
          <input class="form-input" id="pm-ref" placeholder="${t('invoices.referencePlaceholder')}">
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-secondary" id="pm-cancel">${t('common.cancel')}</button>
        <button class="btn btn-success" id="pm-save">${t('invoices.recordPaymentBtn')}</button>
      </div>
    `, { size: 'sm' });

    body.querySelector('#pm-cancel').addEventListener('click', closeModal);
    body.querySelector('#pm-save').addEventListener('click', async () => {
      const amount = parseFloat(body.querySelector('#pm-amount').value);
      if (!amount || amount <= 0) { toast(t('invoices.invalidAmountToast'), 'error'); return; }
      try {
        const paid = await api('/payments', {
          method: 'POST',
          body: JSON.stringify({
            invoice_id:       invId,
            payment_method:   body.querySelector('#pm-method').value,
            amount,
            payment_date:     body.querySelector('#pm-date').value,
            reference_number: body.querySelector('#pm-ref').value.trim() || null
          })
        });
        toast(t('invoices.recordedToast'));
        showStockWarnings(paid.stock_warnings);
        closeModal();
        loadAndRender();
      } catch (err) { toast(err.message, 'error'); }
    });
  }

  await loadAndRender();
}
