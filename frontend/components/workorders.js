/**
 * RepairPro - Work Orders View
 */
import { api, formatCurrency, formatDate, statusBadge, priorityBadge, toast, openModal, closeModal, pluralTerm, terms, enabledModules, escapeHtml, t } from '../app.js';

export async function render(container) {
  container.innerHTML = `<div class="loading-state"><div class="spinner"></div></div>`;

  let filterStatus = '';
  let search = '';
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
      data = await api(`/work-orders?${params}`);
    } catch (err) {
      container.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
      return;
    }

    const orders = data.data || [];
    const showTechnicians = !enabledModules || enabledModules.includes('technicians');
    const colCount = showTechnicians ? 9 : 8;

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h2>${pluralTerm('workOrder')}</h2>
          <p>${orders.length === 1 ? t('workOrders.foundOne', { count: orders.length }) : t('workOrders.foundOther', { count: orders.length })}</p>
        </div>
        <button class="btn btn-primary" id="new-wo-btn">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          ${t('common.new')} ${terms.workOrder}
        </button>
      </div>

      <div class="toolbar">
        <div class="toolbar-left">
          <div class="search-input-wrap">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input type="text" class="form-input" id="wo-search" placeholder="${t('workOrders.searchPlaceholder')}" value="${search}">
          </div>
          <select class="form-select" id="wo-status-filter" style="width:auto;">
            <option value="">${t('workOrders.allStatuses')}</option>
            ${STATUSES.map(s => `<option value="${s.key}" ${filterStatus===s.key?'selected':''}>${s.label}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="card">
        <div class="table-wrapper">
          <table>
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
                    <div class="empty-state-icon">🔧</div>
                    <h3>${t('workOrders.emptyTitle')}</h3>
                    <p>${t('workOrders.emptyDesc')}</p>
                   </div></td></tr>`
                : orders.map(wo => `
                  <tr data-id="${wo.id}">
                    <td class="td-mono td-primary">${wo.order_number}</td>
                    <td>
                      <div style="font-weight:500;">${escapeHtml(wo.customer_name)}</div>
                      <div style="font-size:12px;color:var(--gray-400);">${escapeHtml(wo.customer_phone)}</div>
                    </td>
                    <td style="color:var(--gray-600);">
                      ${wo.appliance_brand ? `${escapeHtml(wo.appliance_brand)} ${escapeHtml(wo.appliance_model)}` : '—'}
                      ${wo.appliance_category ? `<div style="font-size:11px;color:var(--gray-400);">${escapeHtml(wo.appliance_category)}</div>` : ''}
                    </td>
                    ${showTechnicians ? `<td style="color:var(--gray-600);">${escapeHtml(wo.technician_name) || '—'}</td>` : ''}
                    <td>${priorityBadge(wo.priority)}</td>
                    <td>${statusBadge(wo.status_key)}</td>
                    <td style="color:var(--gray-500);">${formatDate(wo.intake_date)}</td>
                    <td class="td-mono">${formatCurrency(wo.total_cost)}</td>
                    <td>
                      <button class="btn btn-secondary btn-xs open-wo-btn" data-id="${wo.id}">${t('workOrders.open')}</button>
                    </td>
                  </tr>`).join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    // Events
    let st;
    container.querySelector('#wo-search').addEventListener('input', (e) => {
      clearTimeout(st);
      st = setTimeout(() => { search = e.target.value; loadAndRender(); }, 350);
    });

    container.querySelector('#wo-status-filter').addEventListener('change', (e) => {
      filterStatus = e.target.value; loadAndRender();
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
            <input type="date" class="form-input" id="nw-intake" value="${new Date().toISOString().split('T')[0]}">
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
        <div class="modal-footer" style="margin:0 -24px -24px;padding:16px 24px;">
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
            <div style="font-size:13px;color:var(--gray-500);margin-bottom:2px;">${terms.customer}</div>
            <div style="font-weight:600;font-size:15px;">${escapeHtml(wo.customer_name)}</div>
            <div style="font-size:13px;color:var(--gray-500);">${escapeHtml(wo.customer_phone)} ${wo.customer_email ? '· '+escapeHtml(wo.customer_email) : ''}</div>
          </div>
          <div>
            <div style="font-size:13px;color:var(--gray-500);margin-bottom:2px;">${terms.appliance}</div>
            <div style="font-weight:600;">${wo.brand ? `${escapeHtml(wo.brand)} ${escapeHtml(wo.model)}` : '—'}</div>
            <div style="font-size:13px;color:var(--gray-500);">${escapeHtml(wo.appliance_category)}</div>
          </div>
          <div>
            <div style="font-size:13px;color:var(--gray-500);margin-bottom:2px;">${t('common.status')}</div>
            ${statusBadge(wo.status_key)}
          </div>
          <div>
            <div style="font-size:13px;color:var(--gray-500);margin-bottom:2px;">${t('workOrders.priorityHeader')}</div>
            ${priorityBadge(wo.priority)}
          </div>
          <div>
            <div style="font-size:13px;color:var(--gray-500);margin-bottom:2px;">${t('workOrders.intakeDate')}</div>
            <div style="font-weight:500;">${formatDate(wo.intake_date)}</div>
          </div>
        </div>

        <!-- Problem & Diagnosis -->
        <div class="form-grid-2" style="margin-bottom:16px;">
          <div>
            <div class="form-label" style="margin-bottom:4px;">${t('workOrders.problemReported')}</div>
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
        <div style="background:var(--blue-50);border:1px solid var(--blue-100);border-radius:8px;padding:12px 16px;display:flex;gap:24px;margin-bottom:20px;flex-wrap:wrap;">
          <div>
            <div style="font-size:11px;color:var(--blue-600);font-weight:500;text-transform:uppercase;letter-spacing:.5px;">${t('workOrders.laborTotal')}</div>
            <div class="td-mono" id="tot-labor" style="font-size:16px;font-weight:700;color:var(--gray-900);">${formatCurrency(wo.labor_cost)}</div>
          </div>
          <div>
            <div style="font-size:11px;color:var(--blue-600);font-weight:500;text-transform:uppercase;letter-spacing:.5px;">${t('workOrders.partsTotal')}</div>
            <div class="td-mono" id="tot-parts" style="font-size:16px;font-weight:700;color:var(--gray-900);">${formatCurrency(wo.parts_cost)}</div>
          </div>
          <div>
            <div style="font-size:11px;color:var(--blue-600);font-weight:500;text-transform:uppercase;letter-spacing:.5px;">${t('common.total')}</div>
            <div class="td-mono" id="tot-total" style="font-size:16px;font-weight:700;color:var(--blue-700);">${formatCurrency(wo.total_cost)}</div>
          </div>
        </div>

        <!-- Activity Notes -->
        <div style="margin-bottom:16px;">
          <div style="font-weight:600;font-size:14px;margin-bottom:10px;">${t('workOrders.activityLog')}</div>
          <div id="notes-list">
            ${(wo.notes || []).map(n => `
              <div class="note-item">
                <div class="note-avatar">${escapeHtml((n.author || 'S').charAt(0))}</div>
                <div class="note-content">
                  <div class="note-meta">${n.author ? escapeHtml(n.author) : t('workOrders.systemAuthor')} · ${formatDate(n.created_at)}</div>
                  <div class="note-text">${escapeHtml(n.note)}</div>
                </div>
              </div>`).join('')}
          </div>
          <div style="display:flex;gap:8px;margin-top:12px;">
            <input class="form-input" id="new-note" placeholder="${t('workOrders.addNotePlaceholder')}" style="flex:1;">
            <button class="btn btn-secondary" id="add-note-btn">${t('workOrders.addNoteBtn')}</button>
          </div>
        </div>

        <div class="modal-footer" style="margin:0 -24px -24px;padding:16px 24px;">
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

      body.querySelector('#add-note-btn').addEventListener('click', async () => {
        const noteInput = body.querySelector('#new-note');
        const noteText  = noteInput.value.trim();
        if (!noteText) return;
        try {
          await api(`/work-orders/${woId}/notes`, {
            method: 'POST',
            body: JSON.stringify({ note: noteText })
          });
          noteInput.value = '';
          // Refresh notes
          const fresh = await api(`/work-orders/${woId}`);
          body.querySelector('#notes-list').innerHTML = (fresh.notes || []).map(n => `
            <div class="note-item">
              <div class="note-avatar">${escapeHtml((n.author || 'S').charAt(0))}</div>
              <div class="note-content">
                <div class="note-meta">${n.author ? escapeHtml(n.author) : t('workOrders.systemAuthor')} · ${formatDate(n.created_at)}</div>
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
