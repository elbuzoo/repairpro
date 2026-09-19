/**
 * RepairPro - Customers View
 */
import { api, formatCurrency, formatDate, toast, openModal, closeModal, pluralTerm, terms, enabledModules, escapeHtml, t } from '../app.js';

export async function render(container) {
  container.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>${t('customers.loadingCustomers')}</p></div>`;

  let search = '';

  async function loadAndRender() {
    let data;
    try {
      data = await api(`/customers?search=${encodeURIComponent(search)}&limit=50`);
    } catch (err) {
      container.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
      return;
    }

    const rows = data.data || [];

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h2>${pluralTerm('customer')}</h2>
          <p>${t('customers.registeredCount', { count: data.total ?? rows.length })}</p>
        </div>
        <button class="btn btn-primary" id="add-customer-btn">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          ${t('common.add')} ${terms.customer}
        </button>
      </div>

      <div class="toolbar">
        <div class="toolbar-left">
          <div class="search-input-wrap">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input type="text" class="form-input" id="customer-search" placeholder="${t('customers.searchPlaceholder')}" value="${search}">
          </div>
        </div>
      </div>

      <div class="card">
        <div class="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>${t('common.name')}</th>
                <th>${t('common.phone')}</th>
                <th>${t('common.email')}</th>
                <th>${t('common.city')}</th>
                <th>${t('customers.ordersHeader')}</th>
                <th>${t('customers.balanceDue')}</th>
                <th>${t('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              ${rows.length === 0
                ? `<tr><td colspan="7"><div class="empty-state">
                    <div class="empty-state-icon">👥</div>
                    <h3>${t('customers.emptyTitle')}</h3>
                    <p>${t('customers.emptyDesc')}</p>
                   </div></td></tr>`
                : rows.map(c => `
                  <tr>
                    <td>
                      <div class="td-primary">${escapeHtml(c.first_name)} ${escapeHtml(c.last_name)}</div>
                    </td>
                    <td style="color:var(--gray-600);">${escapeHtml(c.phone) || '—'}</td>
                    <td style="color:var(--gray-600);">${escapeHtml(c.email) || '—'}</td>
                    <td style="color:var(--gray-500);">${escapeHtml(c.city) || '—'}</td>
                    <td class="td-mono" style="text-align:center;">${c.total_orders || 0}</td>
                    <td class="td-mono ${c.balance_due > 0 ? 'priority-urgent' : ''}">${formatCurrency(c.balance_due)}</td>
                    <td>
                      <div style="display:flex;gap:6px;">
                        <button class="btn btn-secondary btn-xs view-customer-btn" data-id="${c.id}">${t('common.view')}</button>
                        <button class="btn btn-secondary btn-xs edit-customer-btn" data-id="${c.id}"
                          data-first="${escapeHtml(c.first_name)}" data-last="${escapeHtml(c.last_name)}"
                          data-email="${escapeHtml(c.email)}" data-phone="${escapeHtml(c.phone)}"
                          data-address="${escapeHtml(c.address)}" data-city="${escapeHtml(c.city)}"
                          data-state="${escapeHtml(c.state)}" data-zip="${escapeHtml(c.zip)}">
                          ${t('common.edit')}
                        </button>
                      </div>
                    </td>
                  </tr>`).join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    // ── Event Listeners ──────────────────────────────────────────────────────
    let searchTimeout;
    container.querySelector('#customer-search').addEventListener('input', (e) => {
      clearTimeout(searchTimeout);
      searchTimeout = setTimeout(() => { search = e.target.value; loadAndRender(); }, 350);
    });

    container.querySelector('#add-customer-btn').addEventListener('click', () => openCustomerForm());

    container.querySelectorAll('.view-customer-btn').forEach(btn => {
      btn.addEventListener('click', () => openCustomerHistory(btn.dataset.id));
    });

    container.querySelectorAll('.edit-customer-btn').forEach(btn => {
      btn.addEventListener('click', () => openCustomerForm(btn.dataset));
    });
  }

  // ── Add / Edit Customer Modal ──────────────────────────────────────────────
  function openCustomerForm(data = null) {
    const isEdit = !!data?.id;
    const body = openModal(isEdit ? `${t('common.edit')} ${terms.customer}` : `${t('common.new')} ${terms.customer}`, `
      <div class="form-grid-2">
        <div class="form-group">
          <label class="form-label">${t('common.firstNameReq')}</label>
          <input class="form-input" id="cf-first" value="${escapeHtml(data?.first || data?.['data-first'])}" required>
        </div>
        <div class="form-group">
          <label class="form-label">${t('common.lastNameReq')}</label>
          <input class="form-input" id="cf-last" value="${escapeHtml(data?.last || data?.['data-last'])}" required>
        </div>
        <div class="form-group">
          <label class="form-label">${t('common.phone')}</label>
          <input class="form-input" id="cf-phone" value="${escapeHtml(data?.phone || data?.['data-phone'])}">
        </div>
        <div class="form-group">
          <label class="form-label">${t('common.email')}</label>
          <input class="form-input" type="email" id="cf-email" value="${escapeHtml(data?.email || data?.['data-email'])}">
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">${t('common.address')}</label>
        <input class="form-input" id="cf-address" value="${escapeHtml(data?.address || data?.['data-address'])}">
      </div>
      <div class="form-grid-3">
        <div class="form-group">
          <label class="form-label">${t('common.city')}</label>
          <input class="form-input" id="cf-city" value="${escapeHtml(data?.city || data?.['data-city'])}">
        </div>
        <div class="form-group">
          <label class="form-label">${t('common.state')}</label>
          <input class="form-input" id="cf-state" value="${escapeHtml(data?.state || data?.['data-state'])}">
        </div>
        <div class="form-group">
          <label class="form-label">${t('common.zip')}</label>
          <input class="form-input" id="cf-zip" value="${escapeHtml(data?.zip || data?.['data-zip'])}">
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">${t('common.notes')}</label>
        <textarea class="form-textarea" id="cf-notes"></textarea>
      </div>
      <div class="modal-footer" style="margin:0 -24px -24px;padding:16px 24px;">
        <button class="btn btn-secondary" id="cf-cancel">${t('common.cancel')}</button>
        <button class="btn btn-primary" id="cf-save">${isEdit ? t('common.saveChanges') : `${t('common.create')} ${terms.customer}`}</button>
      </div>
    `);

    body.querySelector('#cf-cancel').addEventListener('click', closeModal);
    body.querySelector('#cf-save').addEventListener('click', async () => {
      const payload = {
        first_name: body.querySelector('#cf-first').value.trim(),
        last_name:  body.querySelector('#cf-last').value.trim(),
        phone:      body.querySelector('#cf-phone').value.trim(),
        email:      body.querySelector('#cf-email').value.trim(),
        address:    body.querySelector('#cf-address').value.trim(),
        city:       body.querySelector('#cf-city').value.trim(),
        state:      body.querySelector('#cf-state').value.trim(),
        zip:        body.querySelector('#cf-zip').value.trim(),
        notes:      body.querySelector('#cf-notes').value.trim(),
      };
      if (!payload.first_name || !payload.last_name) {
        toast(t('customers.nameRequired'), 'error'); return;
      }
      try {
        if (isEdit) {
          await api(`/customers/${data.id}`, { method: 'PUT', body: JSON.stringify(payload) });
          toast(t('customers.updatedToast'));
        } else {
          await api('/customers', { method: 'POST', body: JSON.stringify(payload) });
          toast(t('customers.createdToast'));
        }
        closeModal();
        loadAndRender();
      } catch (err) { toast(err.message, 'error'); }
    });
  }

  // ── Customer History Modal ─────────────────────────────────────────────────
  async function openCustomerHistory(customerId) {
    openModal(t('customers.historyTitle', { term: terms.customer }), `<div class="loading-state"><div class="spinner"></div></div>`, { size: 'lg' });
    try {
      const [cust, history] = await Promise.all([
        api(`/customers/${customerId}`),
        api(`/customers/${customerId}/history`)
      ]);

      document.getElementById('modal-title').textContent = `${cust.first_name} ${cust.last_name}`;
      const body = document.getElementById('modal-body');

      body.innerHTML = `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:20px;">
          <div>
            <div class="form-label" style="margin-bottom:4px;">${t('customers.contactLabel')}</div>
            <div style="font-size:13.5px;color:var(--gray-700);">${escapeHtml(cust.phone) || '—'}</div>
            <div style="font-size:13.5px;color:var(--gray-700);">${escapeHtml(cust.email) || '—'}</div>
          </div>
          <div>
            <div class="form-label" style="margin-bottom:4px;">${t('customers.addressLabel')}</div>
            <div style="font-size:13.5px;color:var(--gray-700);">
              ${[cust.address, cust.city, cust.state, cust.zip].filter(Boolean).map(escapeHtml).join(', ') || '—'}
            </div>
          </div>
        </div>

        <div class="tabs">
          <div class="tab active" data-tab="orders">${pluralTerm('workOrder')} (${history.workOrders.length})</div>
          <div class="tab" data-tab="invoices">${pluralTerm('invoice')} (${history.invoices.length})</div>
          ${(!enabledModules || enabledModules.includes('appliances')) ? `
          <div class="tab" data-tab="appliances">${pluralTerm('appliance')} (${history.appliances.length})</div>` : ''}
        </div>

        <div id="history-tab-content">
          ${renderOrdersTab(history.workOrders)}
        </div>
      `;

      body.querySelectorAll('.tab').forEach(tab => {
        tab.addEventListener('click', () => {
          body.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
          tab.classList.add('active');
          const tabContent = body.querySelector('#history-tab-content');
          switch(tab.dataset.tab) {
            case 'orders':    tabContent.innerHTML = renderOrdersTab(history.workOrders);    break;
            case 'invoices':  tabContent.innerHTML = renderInvoicesTab(history.invoices);    break;
            case 'appliances':tabContent.innerHTML = renderAppliancesTab(history.appliances);break;
          }
        });
      });
    } catch (err) {
      document.getElementById('modal-body').innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
    }
  }

  function renderOrdersTab(orders) {
    if (!orders.length) return `<div class="empty-state"><p>${t('customers.noOrdersYet')}</p></div>`;
    return `<table><thead><tr><th>${t('common.orderNumber')}</th><th>${t('customers.applianceHeader')}</th><th>${t('common.status')}</th><th>${t('common.date')}</th><th>${t('common.value')}</th></tr></thead>
    <tbody>${orders.map(o => `<tr>
      <td class="td-mono td-primary">${o.order_number}</td>
      <td>${escapeHtml(o.appliance) || '—'}</td>
      <td><span class="badge badge-blue">${o.status}</span></td>
      <td style="color:var(--gray-500);">${formatDate(o.intake_date)}</td>
      <td class="td-mono">${formatCurrency(o.total_cost)}</td>
    </tr>`).join('')}</tbody></table>`;
  }

  function renderInvoicesTab(invoices) {
    if (!invoices.length) return `<div class="empty-state"><p>${t('customers.noInvoicesYet')}</p></div>`;
    return `<table><thead><tr><th>${t('customers.invoiceNumberHeader')}</th><th>${t('common.date')}</th><th>${t('common.total')}</th><th>${t('customers.balanceHeader')}</th><th>${t('common.status')}</th></tr></thead>
    <tbody>${invoices.map(i => `<tr>
      <td class="td-mono td-primary">${i.invoice_number}</td>
      <td style="color:var(--gray-500);">${formatDate(i.issue_date)}</td>
      <td class="td-mono">${formatCurrency(i.total)}</td>
      <td class="td-mono ${i.amount_due > 0 ? 'priority-urgent' : ''}">${formatCurrency(i.amount_due)}</td>
      <td><span class="badge badge-blue">${i.status}</span></td>
    </tr>`).join('')}</tbody></table>`;
  }

  function renderAppliancesTab(appliances) {
    if (!appliances.length) return `<div class="empty-state"><p>${t('customers.noAppliancesYet')}</p></div>`;
    return `<table><thead><tr><th>${t('common.category')}</th><th>${t('customers.brandModelHeader')}</th><th>${t('customers.serialHeader')}</th><th>${t('customers.warrantyHeader')}</th></tr></thead>
    <tbody>${appliances.map(a => `<tr>
      <td>${escapeHtml(a.category_name)}</td>
      <td class="td-primary">${escapeHtml(a.brand)} ${escapeHtml(a.model)}</td>
      <td class="td-mono">${escapeHtml(a.serial_number) || '—'}</td>
      <td style="color:var(--gray-500);">${a.warranty_expires ? formatDate(a.warranty_expires) : '—'}</td>
    </tr>`).join('')}</tbody></table>`;
  }

  await loadAndRender();
}
