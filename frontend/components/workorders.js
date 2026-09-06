/**
 * RepairPro - Work Orders View
 */
import { api, formatCurrency, formatDate, statusBadge, priorityBadge, toast, openModal, closeModal, pluralTerm, terms, enabledModules } from '../app.js';

export async function render(container) {
  container.innerHTML = `<div class="loading-state"><div class="spinner"></div></div>`;

  let filterStatus = '';
  let search = '';
  let STATUSES = [];
  try {
    ({ data: STATUSES } = await api('/work-orders/statuses'));
  } catch (err) {
    container.innerHTML = `<div class="alert alert-danger">${err.message}</div>`;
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
      container.innerHTML = `<div class="alert alert-danger">${err.message}</div>`;
      return;
    }

    const orders = data.data || [];

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h2>${pluralTerm('workOrder')}</h2>
          <p>${orders.length} order${orders.length !== 1 ? 's' : ''} found</p>
        </div>
        <button class="btn btn-primary" id="new-wo-btn">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          New ${terms.workOrder}
        </button>
      </div>

      <div class="toolbar">
        <div class="toolbar-left">
          <div class="search-input-wrap">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input type="text" class="form-input" id="wo-search" placeholder="Search order #, customer…" value="${search}">
          </div>
          <select class="form-select" id="wo-status-filter" style="width:auto;">
            <option value="">All Statuses</option>
            ${STATUSES.map(s => `<option value="${s.key}" ${filterStatus===s.key?'selected':''}>${s.label}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="card">
        <div class="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Order #</th>
                <th>Customer</th>
                <th>Appliance</th>
                <th>Technician</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Date</th>
                <th>Total</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${orders.length === 0
                ? `<tr><td colspan="9"><div class="empty-state">
                    <div class="empty-state-icon">🔧</div>
                    <h3>No work orders</h3>
                    <p>Create your first work order to get started.</p>
                   </div></td></tr>`
                : orders.map(wo => `
                  <tr data-id="${wo.id}">
                    <td class="td-mono td-primary">${wo.order_number}</td>
                    <td>
                      <div style="font-weight:500;">${wo.customer_name}</div>
                      <div style="font-size:12px;color:var(--gray-400);">${wo.customer_phone || ''}</div>
                    </td>
                    <td style="color:var(--gray-600);">
                      ${wo.appliance_brand ? `${wo.appliance_brand} ${wo.appliance_model || ''}` : '—'}
                      ${wo.appliance_category ? `<div style="font-size:11px;color:var(--gray-400);">${wo.appliance_category}</div>` : ''}
                    </td>
                    <td style="color:var(--gray-600);">${wo.technician_name || '—'}</td>
                    <td>${priorityBadge(wo.priority)}</td>
                    <td>${statusBadge(wo.status_key)}</td>
                    <td style="color:var(--gray-500);">${formatDate(wo.intake_date)}</td>
                    <td class="td-mono">${formatCurrency(wo.total_cost)}</td>
                    <td>
                      <button class="btn btn-secondary btn-xs open-wo-btn" data-id="${wo.id}">Open</button>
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
    openModal(`New ${terms.workOrder}`, `<div class="loading-state"><div class="spinner"></div></div>`, { size: 'lg' });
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
              <option value="">Select customer…</option>
              ${customers.map(c => `<option value="${c.id}">${c.first_name} ${c.last_name}</option>`).join('')}
            </select>
          </div>
          ${(!enabledModules || enabledModules.includes('appliances')) ? `
          <div class="form-group">
            <label class="form-label">${terms.category}</label>
            <select class="form-select" id="nw-category">
              <option value="">Select category…</option>
              ${categories.map(c => `<option value="${c.id}">${c.name}</option>`).join('')}
            </select>
          </div>` : ''}
          <div class="form-group">
            <label class="form-label">${terms.technician}</label>
            <select class="form-select" id="nw-tech">
              <option value="">Unassigned</option>
              ${technicians.map(t => `<option value="${t.id}">${t.first_name} ${t.last_name}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Priority</label>
            <select class="form-select" id="nw-priority">
              <option value="low">Low</option>
              <option value="normal" selected>Normal</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Intake Date</label>
            <input type="date" class="form-input" id="nw-intake" value="${new Date().toISOString().split('T')[0]}">
          </div>
          <div class="form-group">
            <label class="form-label">Est. Completion</label>
            <input type="date" class="form-input" id="nw-est-complete">
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Problem Description *</label>
          <textarea class="form-textarea" id="nw-problem" rows="3" placeholder="Describe the issue the customer reported…"></textarea>
        </div>
        <div class="form-group">
          <label class="form-label">${terms.customer} Notes</label>
          <textarea class="form-textarea" id="nw-customer-notes" rows="2" placeholder="Any notes visible to customer…"></textarea>
        </div>
        ${(!enabledModules || enabledModules.includes('appliances')) ? `
        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">${terms.appliance} Brand</label>
            <input class="form-input" id="nw-brand" placeholder="e.g. Samsung">
          </div>
          <div class="form-group">
            <label class="form-label">${terms.appliance} Model</label>
            <input class="form-input" id="nw-model" placeholder="e.g. RF28R7201SR">
          </div>
        </div>` : ''}
        <div class="modal-footer" style="margin:0 -24px -24px;padding:16px 24px;">
          <button class="btn btn-secondary" id="nw-cancel">Cancel</button>
          <button class="btn btn-primary" id="nw-save">Create ${terms.workOrder}</button>
        </div>
      `;

      body.querySelector('#nw-cancel').addEventListener('click', closeModal);
      body.querySelector('#nw-save').addEventListener('click', async () => {
        const customerId = body.querySelector('#nw-customer').value;
        const problem    = body.querySelector('#nw-problem').value.trim();
        if (!customerId || !problem) {
          toast('Customer and problem description are required.', 'error'); return;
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
          } catch (e) { /* non-fatal */ }
        }

        try {
          await api('/work-orders', {
            method: 'POST',
            body: JSON.stringify({
              customer_id:          customerId,
              technician_id:        body.querySelector('#nw-tech').value || null,
              appliance_id:         applianceId,
              problem_description:  problem,
              priority:             body.querySelector('#nw-priority').value,
              intake_date:          body.querySelector('#nw-intake').value,
              estimated_completion: body.querySelector('#nw-est-complete').value || null,
              customer_notes:       body.querySelector('#nw-customer-notes').value.trim() || null
            })
          });
          toast('Work order created.');
          closeModal();
          loadAndRender();
        } catch (err) { toast(err.message, 'error'); }
      });
    } catch (err) {
      document.getElementById('modal-body').innerHTML = `<div class="alert alert-danger">${err.message}</div>`;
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
            <div style="font-size:13px;color:var(--gray-500);margin-bottom:2px;">Customer</div>
            <div style="font-weight:600;font-size:15px;">${wo.customer_name}</div>
            <div style="font-size:13px;color:var(--gray-500);">${wo.customer_phone || ''} ${wo.customer_email ? '· '+wo.customer_email : ''}</div>
          </div>
          <div>
            <div style="font-size:13px;color:var(--gray-500);margin-bottom:2px;">Appliance</div>
            <div style="font-weight:600;">${wo.brand ? `${wo.brand} ${wo.model || ''}` : '—'}</div>
            <div style="font-size:13px;color:var(--gray-500);">${wo.appliance_category || ''}</div>
          </div>
          <div>
            <div style="font-size:13px;color:var(--gray-500);margin-bottom:2px;">Status</div>
            ${statusBadge(wo.status_key)}
          </div>
          <div>
            <div style="font-size:13px;color:var(--gray-500);margin-bottom:2px;">Priority</div>
            ${priorityBadge(wo.priority)}
          </div>
          <div>
            <div style="font-size:13px;color:var(--gray-500);margin-bottom:2px;">Intake Date</div>
            <div style="font-weight:500;">${formatDate(wo.intake_date)}</div>
          </div>
        </div>

        <!-- Problem & Diagnosis -->
        <div class="form-grid-2" style="margin-bottom:16px;">
          <div>
            <div class="form-label" style="margin-bottom:4px;">Problem Reported</div>
            <div style="font-size:13.5px;color:var(--gray-700);line-height:1.5;">${wo.problem_description}</div>
          </div>
          <div class="form-group">
            <label class="form-label">Diagnosis / Notes</label>
            <textarea class="form-textarea" id="wo-diagnosis" rows="3">${wo.diagnosis || ''}</textarea>
          </div>
        </div>

        <!-- Cost + Technician -->
        <div class="form-grid-3" style="margin-bottom:16px;">
          <div class="form-group">
            <label class="form-label">${terms.technician}</label>
            <select class="form-select" id="wo-tech">
              <option value="">Unassigned</option>
              ${technicians.map(t => `<option value="${t.id}" ${wo.technician_id==t.id?'selected':''}>${t.first_name} ${t.last_name}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Labor Cost ($)</label>
            <input class="form-input" type="number" id="wo-labor" value="${wo.labor_cost}" step="0.01" min="0">
          </div>
          <div class="form-group">
            <label class="form-label">Parts Cost ($)</label>
            <input class="form-input" type="number" id="wo-parts" value="${wo.parts_cost}" step="0.01" min="0">
          </div>
        </div>

        <!-- Status update -->
        <div class="form-grid-2" style="margin-bottom:20px;">
          <div class="form-group">
            <label class="form-label">Update Status</label>
            <select class="form-select" id="wo-status">
              ${STATUSES.map(s => `<option value="${s.id}" ${wo.status_id==s.id?'selected':''}>${s.label}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Priority</label>
            <select class="form-select" id="wo-priority">
              ${['low','normal','high','urgent'].map(p => `<option value="${p}" ${wo.priority===p?'selected':''}>${p.charAt(0).toUpperCase()+p.slice(1)}</option>`).join('')}
            </select>
          </div>
        </div>

        <!-- Total preview -->
        <div style="background:var(--blue-50);border:1px solid var(--blue-100);border-radius:8px;padding:12px 16px;display:flex;gap:24px;margin-bottom:20px;flex-wrap:wrap;">
          <div>
            <div style="font-size:11px;color:var(--blue-600);font-weight:500;text-transform:uppercase;letter-spacing:.5px;">Labor</div>
            <div class="td-mono" id="tot-labor" style="font-size:16px;font-weight:700;color:var(--gray-900);">${formatCurrency(wo.labor_cost)}</div>
          </div>
          <div>
            <div style="font-size:11px;color:var(--blue-600);font-weight:500;text-transform:uppercase;letter-spacing:.5px;">Parts</div>
            <div class="td-mono" id="tot-parts" style="font-size:16px;font-weight:700;color:var(--gray-900);">${formatCurrency(wo.parts_cost)}</div>
          </div>
          <div>
            <div style="font-size:11px;color:var(--blue-600);font-weight:500;text-transform:uppercase;letter-spacing:.5px;">Total</div>
            <div class="td-mono" id="tot-total" style="font-size:16px;font-weight:700;color:var(--blue-700);">${formatCurrency(wo.total_cost)}</div>
          </div>
        </div>

        <!-- Activity Notes -->
        <div style="margin-bottom:16px;">
          <div style="font-weight:600;font-size:14px;margin-bottom:10px;">Activity Log</div>
          <div id="notes-list">
            ${(wo.notes || []).map(n => `
              <div class="note-item">
                <div class="note-avatar">${(n.author || 'S').charAt(0)}</div>
                <div class="note-content">
                  <div class="note-meta">${n.author || 'System'} · ${formatDate(n.created_at)}</div>
                  <div class="note-text">${n.note}</div>
                </div>
              </div>`).join('')}
          </div>
          <div style="display:flex;gap:8px;margin-top:12px;">
            <input class="form-input" id="new-note" placeholder="Add a note…" style="flex:1;">
            <button class="btn btn-secondary" id="add-note-btn">Add</button>
          </div>
        </div>

        <div class="modal-footer" style="margin:0 -24px -24px;padding:16px 24px;">
          <button class="btn btn-secondary" id="wo-cancel">Close</button>
          <button class="btn btn-primary" id="wo-save">Save Changes</button>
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
              technician_id:  body.querySelector('#wo-tech').value || null,
              status_id:      body.querySelector('#wo-status').value,
              diagnosis:      body.querySelector('#wo-diagnosis').value.trim(),
              labor_cost:     parseFloat(body.querySelector('#wo-labor').value) || 0,
              parts_cost:     parseFloat(body.querySelector('#wo-parts').value) || 0,
              priority:       body.querySelector('#wo-priority').value,
            })
          });
          toast('Work order updated.');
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
              <div class="note-avatar">${(n.author || 'S').charAt(0)}</div>
              <div class="note-content">
                <div class="note-meta">${n.author || 'System'} · ${formatDate(n.created_at)}</div>
                <div class="note-text">${n.note}</div>
              </div>
            </div>`).join('');
        } catch (err) { toast(err.message, 'error'); }
      });

    } catch (err) {
      document.getElementById('modal-body').innerHTML = `<div class="alert alert-danger">${err.message}</div>`;
    }
  }

  await loadAndRender();
}
