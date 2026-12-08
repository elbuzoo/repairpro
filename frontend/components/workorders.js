/**
 * RepairPro - Work Orders View
 */
import { api, formatCurrency, formatDate, statusBadge, priorityBadge, toast, openModal, closeModal, terms, enabledModules, escapeHtml, icon, holdInputFocus, getCurrentUser, localIsoDate, t } from '../app.js';

export async function render(container, params = {}) {
  container.innerHTML = `<div class="loading-state"><div class="spinner"></div></div>`;

  let filterStatus = '';
  let search = params.search || '';
  let staleOnly = !!params.stale;
  let STATUSES = [];
  try {
    ({ data: STATUSES } = await api('/work-orders/statuses'));
  } catch (err) {
    container.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
    return;
  }

  async function loadAndRender() {
    let data;
    try {
      const params = new URLSearchParams({ limit: 100 });
      if (filterStatus) params.append('status', filterStatus);
      if (search)       params.append('search', search);
      if (staleOnly)    params.append('stale', 'true');
      data = await api(`/work-orders?${params}`);
    } catch (err) {
      container.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
      return;
    }

    const orders = data.data || [];
    const showTechnicians = !enabledModules || enabledModules.includes('technicians');
    const colCount = showTechnicians ? 9 : 8;
    const restoreFocus = holdInputFocus('wo-search');

    container.innerHTML = `
      <div class="toolbar">
        <div class="toolbar-left">
          <div class="search-input-wrap">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input type="text" class="form-input" id="wo-search" placeholder="${t('workOrders.searchPlaceholder')}" aria-label="${t('workOrders.searchPlaceholder')}" value="${escapeHtml(search)}">
          </div>
          <select class="form-select" id="wo-status-filter" style="width:auto;" aria-label="${t('common.status')}">
            <option value="">${t('workOrders.allStatuses')}</option>
            ${STATUSES.map(s => `<option value="${s.key}" ${filterStatus===s.key?'selected':''}>${s.label}</option>`).join('')}
          </select>
          <label class="check-label">
            <input type="checkbox" id="wo-stale-filter" ${staleOnly ? 'checked' : ''}> ${t('workOrders.openOver7Days')}
          </label>
        </div>
        <div class="toolbar-right">
          <span class="toolbar-status">${orders.length === 1 ? t('workOrders.foundOne', { count: orders.length }) : t('workOrders.foundOther', { count: orders.length })}</span>
          <button class="btn btn-primary" id="new-wo-btn">${icon('plus')} ${t('common.new')} ${terms.workOrder}</button>
        </div>
      </div>

      <div class="card">
        <div class="table-wrapper">
          <table class="wo-table">
            <thead>
              <tr>
                <th>${t('common.orderNumber')}</th>
                <th>${t('workOrders.customerHeader')}</th>
                <th>${t('workOrders.applianceHeader')}</th>
                ${showTechnicians ? `<th>${t('workOrders.technicianHeader')}</th>` : ''}
                <th>${t('workOrders.priorityHeader')}</th>
                <th>${t('common.status')}</th>
                <th>${t('workOrders.dateHeader')}</th>
                <th>${t('workOrders.totalHeader')}</th>
                <th>${t('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              ${orders.length === 0
                ? `<tr><td colspan="${colCount}"><div class="empty-state">
                    <div class="empty-state-icon">${icon('wrench')}</div>
                    <h3>${t('workOrders.emptyTitle')}</h3>
                    <p>${t('workOrders.emptyDesc')}</p>
                   </div></td></tr>`
                : orders.map(wo => `
                  <tr data-id="${wo.id}">
                    <td class="td-mono td-primary wo-number">${wo.order_number}</td>
                    <td class="wo-customer">
                      <div style="font-weight:500;">${escapeHtml(wo.customer_name)}</div>
                      <div class="td-sub">${escapeHtml(wo.customer_phone)}</div>
                    </td>
                    <td class="wo-appliance${wo.appliance_brand || wo.appliance_category ? '' : ' is-empty'}" style="color:var(--gray-600);">
                      ${wo.appliance_brand ? `${escapeHtml(wo.appliance_brand)} ${escapeHtml(wo.appliance_model)}` : '—'}
                      ${wo.appliance_category ? `<div class="td-sub">${escapeHtml(wo.appliance_category)}</div>` : ''}
                    </td>
                    ${showTechnicians ? `<td class="wo-tech" data-label="${escapeHtml(t('workOrders.technicianHeader'))}" style="color:var(--gray-600);">${escapeHtml(wo.technician_name) || '—'}</td>` : ''}
                    <td class="wo-priority">${priorityBadge(wo.priority)}</td>
                    <td class="wo-status">${statusBadge(wo.status_key)}</td>
                    <td class="wo-date" style="color:var(--gray-500);">${formatDate(wo.intake_date)}</td>
                    <td class="td-mono wo-total">${formatCurrency(wo.total_cost)}</td>
                    <td class="wo-actions">
                      <button class="btn btn-secondary btn-xs open-wo-btn" data-id="${wo.id}" aria-label="${escapeHtml(t('workOrders.open'))} ${wo.order_number}">${t('workOrders.open')}</button>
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
    container.querySelector('#wo-search').addEventListener('input', (e) => {
      clearTimeout(st);
      st = setTimeout(() => { search = e.target.value; loadAndRender(); }, 350);
    });

    container.querySelector('#wo-status-filter').addEventListener('change', (e) => {
      filterStatus = e.target.value; loadAndRender();
    });

    container.querySelector('#wo-stale-filter').addEventListener('change', (e) => {
      staleOnly = e.target.checked; loadAndRender();
    });

    container.querySelector('#new-wo-btn').addEventListener('click', () => openNewWOModal());

    container.querySelectorAll('.open-wo-btn').forEach(btn => {
      btn.addEventListener('click', () => openWODetail(btn.dataset.id));
    });
  }

  // ── New Work Order ───────────────────────────────────────────────────────────
  async function openNewWOModal() {
    openModal(`${t('common.new')} ${terms.workOrder}`, `<div class="loading-state"><div class="spinner"></div></div>`, { size: 'lg' });
    try {
      const [{ data: customers }, { data: technicians }, { data: categories }] = await Promise.all([
        api('/customers?limit=200'),
        api('/technicians'),
        api('/appliances/categories')
      ]);

      const body = document.getElementById('modal-body');
      body.innerHTML = `
        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">${terms.customer} *</label>
            <select class="form-select" id="nw-customer" required>
              <option value="">${t('workOrders.selectCustomer')}</option>
              ${customers.map(c => `<option value="${c.id}">${escapeHtml(c.first_name)} ${escapeHtml(c.last_name)}</option>`).join('')}
            </select>
          </div>
          ${(!enabledModules || enabledModules.includes('appliances')) ? `
          <div class="form-group">
            <label class="form-label">${terms.category}</label>
            <select class="form-select" id="nw-category">
              <option value="">${t('workOrders.selectCategory')}</option>
              ${categories.map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('')}
            </select>
          </div>` : ''}
          ${(!enabledModules || enabledModules.includes('technicians')) ? `
          <div class="form-group">
            <label class="form-label">${terms.technician}</label>
            <select class="form-select" id="nw-tech">
              <option value="">${t('common.unassigned')}</option>
              ${technicians.map(tc => `<option value="${tc.id}">${escapeHtml(tc.first_name)} ${escapeHtml(tc.last_name)}</option>`).join('')}
            </select>
          </div>` : ''}
          <div class="form-group">
            <label class="form-label">${t('workOrders.priorityHeader')}</label>
            <select class="form-select" id="nw-priority">
              <option value="low">${t('common.priority.low')}</option>
              <option value="normal" selected>${t('common.priority.normal')}</option>
              <option value="high">${t('common.priority.high')}</option>
              <option value="urgent">${t('common.priority.urgent')}</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">${t('workOrders.intakeDate')}</label>
            <input type="date" class="form-input" id="nw-intake" value="${localIsoDate()}">
          </div>
          <div class="form-group">
            <label class="form-label">${t('workOrders.estCompletion')}</label>
            <input type="date" class="form-input" id="nw-est-complete">
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">${t('workOrders.problemDescriptionLabel')}</label>
          <textarea class="form-textarea" id="nw-problem" rows="3" placeholder="${t('workOrders.problemPlaceholder')}"></textarea>
        </div>
        <div class="form-group">
          <label class="form-label">${t('workOrders.customerNotesLabel', { term: terms.customer })}</label>
          <textarea class="form-textarea" id="nw-customer-notes" rows="2" placeholder="${t('workOrders.customerNotesPlaceholder')}"></textarea>
        </div>
        ${(!enabledModules || enabledModules.includes('appliances')) ? `
        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">${t('workOrders.brandLabel', { term: terms.appliance })}</label>
            <input class="form-input" id="nw-brand" placeholder="${t('workOrders.brandPlaceholder')}">
          </div>
          <div class="form-group">
            <label class="form-label">${t('workOrders.modelLabel', { term: terms.appliance })}</label>
            <input class="form-input" id="nw-model" placeholder="${t('workOrders.modelPlaceholder')}">
          </div>
        </div>` : ''}
        <div class="modal-footer">
          <button class="btn btn-secondary" id="nw-cancel">${t('common.cancel')}</button>
          <button class="btn btn-primary" id="nw-save">${t('common.create')} ${terms.workOrder}</button>
        </div>
      `;

      body.querySelector('#nw-cancel').addEventListener('click', closeModal);
      body.querySelector('#nw-save').addEventListener('click', async () => {
        const customerId = body.querySelector('#nw-customer').value;
        const problem    = body.querySelector('#nw-problem').value.trim();
        if (!customerId || !problem) {
          toast(t('workOrders.requiredToast'), 'error'); return;
        }

        // If brand specified, create appliance first (fields only present when the vertical enables the appliances module)
        let applianceId = null;
        const brand      = body.querySelector('#nw-brand')?.value.trim();
        const categoryId = body.querySelector('#nw-category')?.value;
        if (brand && categoryId) {
          try {
            const ap = await api('/appliances', {
              method: 'POST',
              body: JSON.stringify({ customer_id: customerId, category_id: categoryId,
                brand, model: body.querySelector('#nw-model').value.trim() })
            });
            applianceId = ap.id;
          } catch { /* non-fatal */ }
        }

        try {
          await api('/work-orders', {
            method: 'POST',
            body: JSON.stringify({
              customer_id:          customerId,
              technician_id:        body.querySelector('#nw-tech')?.value || null,
              appliance_id:         applianceId,
              problem_description:  problem,
              priority:             body.querySelector('#nw-priority').value,
              intake_date:          body.querySelector('#nw-intake').value,
              estimated_completion: body.querySelector('#nw-est-complete').value || null,
              customer_notes:       body.querySelector('#nw-customer-notes').value.trim() || null
            })
          });
          toast(t('workOrders.createdToast'));
          closeModal();
          loadAndRender();
        } catch (err) { toast(err.message, 'error'); }
      });
    } catch (err) {
      document.getElementById('modal-body').innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
    }
  }

  // ── Work Order Detail ─────────────────────────────────────────────────────
  async function openWODetail(woId) {
    openModal(terms.workOrder, `<div class="loading-state"><div class="spinner"></div></div>`, { size: 'lg' });
    try {
      const [wo, { data: technicians }] = await Promise.all([
        api(`/work-orders/${woId}`),
        api('/technicians')
      ]);

      document.getElementById('modal-title').textContent = `${wo.order_number}`;
      const body = document.getElementById('modal-body');

      body.innerHTML = `
        <!-- Header info -->
        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:20px;padding-bottom:16px;border-bottom:1px solid var(--gray-200);">
          <div>
            <div class="field-label">${terms.customer}</div>
            <div style="font-weight:600;font-size:15px;">${escapeHtml(wo.customer_name)}</div>
            <div style="font-size:13px;color:var(--gray-500);">${escapeHtml(wo.customer_phone)} ${wo.customer_email ? '· '+escapeHtml(wo.customer_email) : ''}</div>
          </div>
          <div>
            <div class="field-label">${terms.appliance}</div>
            <div style="font-weight:600;">${wo.brand ? `${escapeHtml(wo.brand)} ${escapeHtml(wo.model)}` : '—'}</div>
            <div style="font-size:13px;color:var(--gray-500);">${escapeHtml(wo.appliance_category)}</div>
          </div>
          <div>
            <div class="field-label">${t('common.status')}</div>
            ${statusBadge(wo.status_key)}
          </div>
          <div>
            <div class="field-label">${t('workOrders.priorityHeader')}</div>
            ${priorityBadge(wo.priority)}
          </div>
          <div>
            <div class="field-label">${t('workOrders.intakeDate')}</div>
            <div style="font-weight:500;">${formatDate(wo.intake_date)}</div>
          </div>
        </div>

        <div class="inline-actions">
          <button class="btn btn-secondary btn-sm" id="wo-print-btn">${t('workOrders.printTicket')}</button>
          <button class="btn btn-secondary btn-sm" id="wo-copy-link-btn">${t('workOrders.copyTrackingLink')}</button>
          <button class="btn btn-secondary btn-sm" id="wo-email-link-btn" ${wo.customer_email ? '' : 'disabled'} title="${escapeHtml(wo.customer_email) || t('invoices.noCustomerEmail')}">${t('workOrders.emailTrackingLink')}</button>
        </div>

        <!-- Problem & Diagnosis -->
        <div class="form-grid-2" style="margin-bottom:16px;">
          <div>
            <div class="field-label">${t('workOrders.problemReported')}</div>
            <div style="font-size:13.5px;color:var(--gray-700);line-height:1.5;">${escapeHtml(wo.problem_description)}</div>
          </div>
          <div class="form-group">
            <label class="form-label">${t('workOrders.diagnosisLabel')}</label>
            <textarea class="form-textarea" id="wo-diagnosis" rows="3">${escapeHtml(wo.diagnosis)}</textarea>
          </div>
        </div>

        <!-- Cost + Technician -->
        <div class="form-grid-3" style="margin-bottom:16px;">
          ${(!enabledModules || enabledModules.includes('technicians')) ? `
          <div class="form-group">
            <label class="form-label">${terms.technician}</label>
            <select class="form-select" id="wo-tech">
              <option value="">${t('common.unassigned')}</option>
              ${technicians.map(tc => `<option value="${tc.id}" ${wo.technician_id==tc.id?'selected':''}>${escapeHtml(tc.first_name)} ${escapeHtml(tc.last_name)}</option>`).join('')}
            </select>
          </div>` : ''}
          <div class="form-group">
            <label class="form-label">${t('workOrders.laborCost')}</label>
            <input class="form-input" type="number" id="wo-labor" value="${wo.labor_cost}" step="0.01" min="0">
          </div>
          <div class="form-group">
            <label class="form-label">${t('workOrders.partsCost')}</label>
            <input class="form-input" type="number" id="wo-parts" value="${wo.parts_cost}" step="0.01" min="0">
          </div>
        </div>

        <!-- Status update -->
        <div class="form-grid-2" style="margin-bottom:20px;">
          <div class="form-group">
            <label class="form-label">${t('workOrders.updateStatus')}</label>
            <select class="form-select" id="wo-status">
              ${STATUSES.map(s => `<option value="${s.id}" ${wo.status_id==s.id?'selected':''}>${s.label}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">${t('workOrders.priorityHeader')}</label>
            <select class="form-select" id="wo-priority">
              ${['low','normal','high','urgent'].map(p => `<option value="${p}" ${wo.priority===p?'selected':''}>${t(`common.priority.${p}`)}</option>`).join('')}
            </select>
          </div>
        </div>

        <!-- Total preview -->
        <div class="stat-row is-boxed">
          <div>
            <div class="stat-label">${t('workOrders.laborTotal')}</div>
            <div class="stat-value" id="tot-labor">${formatCurrency(wo.labor_cost)}</div>
          </div>
          <div>
            <div class="stat-label">${t('workOrders.partsTotal')}</div>
            <div class="stat-value" id="tot-parts">${formatCurrency(wo.parts_cost)}</div>
          </div>
          <div>
            <div class="stat-label">${t('common.total')}</div>
            <div class="stat-value blue" id="tot-total">${formatCurrency(wo.total_cost)}</div>
          </div>
        </div>

        <!-- Activity Notes -->
        <div style="margin-bottom:16px;">
          <div class="section-title">${t('workOrders.activityLog')}</div>
          <div id="notes-list">
            ${(wo.notes || []).map(n => `
              <div class="note-item">
                <div class="note-avatar">${escapeHtml((n.author || 'S').charAt(0))}</div>
                <div class="note-content">
                  <div class="note-meta">${n.author ? escapeHtml(n.author) : t('workOrders.systemAuthor')} · ${formatDate(n.created_at)}${n.is_customer_visible ? ` <span class="badge badge-blue">${t('workOrders.visibleToCustomer')}</span>` : ''}</div>
                  <div class="note-text">${escapeHtml(n.note)}</div>
                </div>
              </div>`).join('')}
          </div>
          <div class="inline-form">
            <input class="form-input" id="new-note" placeholder="${t('workOrders.addNotePlaceholder')}" aria-label="${t('workOrders.addNotePlaceholder')}">
            <button class="btn btn-secondary" id="add-note-btn">${t('workOrders.addNoteBtn')}</button>
          </div>
          <label class="check-label" style="margin-top:8px;">
            <input type="checkbox" id="new-note-visible"> ${t('workOrders.visibleToCustomer')}
          </label>
        </div>

        <div class="modal-footer">
          <button class="btn btn-secondary" id="wo-cancel">${t('common.close')}</button>
          <button class="btn btn-primary" id="wo-save">${t('common.saveChanges')}</button>
        </div>
      `;

      // Live total preview
      const laborInput = body.querySelector('#wo-labor');
      const partsInput = body.querySelector('#wo-parts');
      const updateTotals = () => {
        const l = parseFloat(laborInput.value) || 0;
        const p = parseFloat(partsInput.value) || 0;
        body.querySelector('#tot-labor').textContent = formatCurrency(l);
        body.querySelector('#tot-parts').textContent = formatCurrency(p);
        body.querySelector('#tot-total').textContent = formatCurrency(l + p);
      };
      laborInput.addEventListener('input', updateTotals);
      partsInput.addEventListener('input', updateTotals);

      body.querySelector('#wo-cancel').addEventListener('click', closeModal);

      const trackingUrl = `${location.origin}${wo.tracking_path}`;
      body.querySelector('#wo-copy-link-btn').addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(trackingUrl);
        } catch {
          // Clipboard access can be refused (permissions, non-HTTPS): fall back to a selection copy.
          const field = document.createElement('input');
          field.value = trackingUrl;
          body.appendChild(field);
          field.select();
          document.execCommand('copy');
          field.remove();
        }
        toast(t('workOrders.trackingLinkCopied'));
      });
      body.querySelector('#wo-email-link-btn').addEventListener('click', async (e) => {
        e.target.disabled = true;
        try {
          const sent = await api(`/work-orders/${woId}/send-tracking`, { method: 'POST' });
          toast(t('workOrders.trackingLinkEmailed', { email: sent.to }));
        } catch (err) { toast(err.message, 'error'); }
        e.target.disabled = false;
      });
      body.querySelector('#wo-print-btn').addEventListener('click', () => printTicket(wo, trackingUrl));

      body.querySelector('#wo-save').addEventListener('click', async () => {
        try {
          await api(`/work-orders/${woId}`, {
            method: 'PUT',
            body: JSON.stringify({
              technician_id:  body.querySelector('#wo-tech')?.value || null,
              status_id:      body.querySelector('#wo-status').value,
              diagnosis:      body.querySelector('#wo-diagnosis').value.trim(),
              labor_cost:     parseFloat(body.querySelector('#wo-labor').value) || 0,
              parts_cost:     parseFloat(body.querySelector('#wo-parts').value) || 0,
              priority:       body.querySelector('#wo-priority').value,
            })
          });
          toast(t('workOrders.updatedToast'));
          closeModal();
          loadAndRender();
        } catch (err) { toast(err.message, 'error'); }
      });

      body.querySelector('#new-note').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); body.querySelector('#add-note-btn').click(); }
      });

      body.querySelector('#add-note-btn').addEventListener('click', async () => {
        const noteInput = body.querySelector('#new-note');
        const noteText  = noteInput.value.trim();
        if (!noteText) return;
        try {
          await api(`/work-orders/${woId}/notes`, {
            method: 'POST',
            body: JSON.stringify({ note: noteText, is_customer_visible: body.querySelector('#new-note-visible').checked })
          });
          noteInput.value = '';
          // Refresh notes
          const fresh = await api(`/work-orders/${woId}`);
          body.querySelector('#notes-list').innerHTML = (fresh.notes || []).map(n => `
            <div class="note-item">
              <div class="note-avatar">${escapeHtml((n.author || 'S').charAt(0))}</div>
              <div class="note-content">
                <div class="note-meta">${n.author ? escapeHtml(n.author) : t('workOrders.systemAuthor')} · ${formatDate(n.created_at)}${n.is_customer_visible ? ` <span class="badge badge-blue">${t('workOrders.visibleToCustomer')}</span>` : ''}</div>
                <div class="note-text">${escapeHtml(n.note)}</div>
              </div>
            </div>`).join('');
        } catch (err) { toast(err.message, 'error'); }
      });

    } catch (err) {
      document.getElementById('modal-body').innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
    }
  }

  await loadAndRender();
}

// Drop-off ticket: fills #print-area and prints it. styles.css hides everything
// else while body.printing-ticket is set, so no new window is needed.
function printTicket(wo, trackingUrl) {
  const row = (label, value) => value ? `<tr><th>${label}</th><td>${value}</td></tr>` : '';
  const area = document.getElementById('print-area');
  area.innerHTML = `
    <div class="ticket">
      <div class="ticket-head">
        <div>
          <div class="ticket-company">${escapeHtml(getCurrentUser()?.companyName || '')}</div>
          <div>${t('workOrders.ticketTitle')}</div>
        </div>
        <div class="ticket-number">${escapeHtml(wo.order_number)}</div>
      </div>
      <table class="ticket-table">
        ${row(terms.customer, escapeHtml(wo.customer_name))}
        ${row(t('common.phone'), escapeHtml(wo.customer_phone))}
        ${row(terms.appliance, [wo.brand, wo.model].filter(Boolean).map(escapeHtml).join(' '))}
        ${row(t('customers.serialHeader'), escapeHtml(wo.serial_number))}
        ${row(t('workOrders.intakeDate'), formatDate(wo.intake_date))}
        ${row(t('workOrders.estCompletion'), wo.estimated_completion ? formatDate(wo.estimated_completion) : '')}
        ${row(t('workOrders.problemReported'), escapeHtml(wo.problem_description))}
      </table>
      <p class="ticket-track">${t('workOrders.trackOnline')}<br><strong>${escapeHtml(trackingUrl)}</strong></p>
      <div class="ticket-sign"><span>${t('workOrders.signature')}</span><span>${t('common.date')}</span></div>
    </div>`;
  document.body.classList.add('printing-ticket');
  const done = () => {
    document.body.classList.remove('printing-ticket');
    area.innerHTML = '';
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  window.print();
}
