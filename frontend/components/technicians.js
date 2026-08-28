/**
 * RepairPro - Technicians View
 */
import { api, formatCurrency, toast, openModal, closeModal, pluralTerm, terms } from '../app.js';

export async function render(container) {
  container.innerHTML = `<div class="loading-state"><div class="spinner"></div></div>`;

  async function loadAndRender() {
    const { data: techs } = await api('/technicians').catch(e => ({ data: [] }));

    container.innerHTML = `
      <div class="page-header">
        <div><h2>${pluralTerm('technician')}</h2><p>${techs.length} active technician${techs.length !== 1 ? 's' : ''}</p></div>
        <button class="btn btn-primary" id="add-tech-btn">+ Add ${terms.technician}</button>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px;">
        ${techs.length === 0
          ? `<div class="card card-body"><div class="empty-state"><div class="empty-state-icon">🔧</div><h3>No technicians yet</h3></div></div>`
          : techs.map(t => {
              const specs = JSON.parse(t.specializations || '[]');
              return `
                <div class="card">
                  <div class="card-body">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:12px;">
                      <div style="display:flex;gap:10px;align-items:center;">
                        <div style="width:44px;height:44px;background:var(--blue-600);border-radius:50%;display:flex;align-items:center;justify-content:center;color:white;font-size:18px;font-weight:700;">
                          ${t.first_name[0]}${t.last_name[0]}
                        </div>
                        <div>
                          <div style="font-weight:600;font-size:15px;">${t.first_name} ${t.last_name}</div>
                          <div style="font-size:12px;color:var(--gray-500);">${t.email || '—'}</div>
                        </div>
                      </div>
                      <button class="btn btn-secondary btn-xs edit-tech-btn" data-id="${t.id}">Edit</button>
                    </div>

                    <div style="display:flex;gap:16px;margin-bottom:12px;">
                      <div><div style="font-size:11px;color:var(--gray-400);text-transform:uppercase;letter-spacing:.5px;">Jobs</div>
                        <div style="font-family:var(--font-mono);font-weight:700;font-size:18px;">${t.total_jobs || 0}</div></div>
                      <div><div style="font-size:11px;color:var(--gray-400);text-transform:uppercase;letter-spacing:.5px;">Done</div>
                        <div style="font-family:var(--font-mono);font-weight:700;font-size:18px;color:var(--green-600);">${t.completed_jobs || 0}</div></div>
                      <div><div style="font-size:11px;color:var(--gray-400);text-transform:uppercase;letter-spacing:.5px;">Active</div>
                        <div style="font-family:var(--font-mono);font-weight:700;font-size:18px;color:var(--blue-600);">${t.active_jobs || 0}</div></div>
                    </div>

                    <div style="display:flex;flex-wrap:wrap;gap:4px;">
                      ${specs.map(s => `<span class="badge badge-blue">${s}</span>`).join('')}
                    </div>
                  </div>
                </div>`;
            }).join('')
        }
      </div>
    `;

    container.querySelector('#add-tech-btn').addEventListener('click', () => openTechForm());
    container.querySelectorAll('.edit-tech-btn').forEach(b => {
      b.addEventListener('click', () => openTechForm(techs.find(t => t.id == b.dataset.id)));
    });
  }

  function openTechForm(tech = null) {
    const isEdit = !!tech;
    const specs  = isEdit ? JSON.parse(tech.specializations || '[]') : [];
    const allSpecs = ['Refrigerator','Washing Machine','Dryer','Air Conditioner','Microwave','Stove / Range','Television','Dishwasher','Small Appliance'];

    const body = openModal(isEdit ? `Edit ${terms.technician}` : `New ${terms.technician}`, `
      <div class="form-grid-2">
        <div class="form-group"><label class="form-label">First Name *</label>
          <input class="form-input" id="tf-first" value="${tech?.first_name || ''}"></div>
        <div class="form-group"><label class="form-label">Last Name *</label>
          <input class="form-input" id="tf-last" value="${tech?.last_name || ''}"></div>
        <div class="form-group"><label class="form-label">Email</label>
          <input class="form-input" type="email" id="tf-email" value="${tech?.email || ''}"></div>
        <div class="form-group"><label class="form-label">Phone</label>
          <input class="form-input" id="tf-phone" value="${tech?.phone || ''}"></div>
        <div class="form-group"><label class="form-label">Commission Rate (%)</label>
          <input class="form-input" type="number" id="tf-commission" value="${((tech?.commission_rate || 0)*100).toFixed(0)}" min="0" max="100"></div>
      </div>
      <div class="form-group">
        <label class="form-label">Specializations</label>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          ${allSpecs.map(s => `
            <label style="display:flex;align-items:center;gap:5px;font-size:13px;cursor:pointer;">
              <input type="checkbox" class="spec-check" value="${s}" ${specs.includes(s)?'checked':''}> ${s}
            </label>`).join('')}
        </div>
      </div>
      <div class="form-group"><label class="form-label">Notes</label>
        <textarea class="form-textarea" id="tf-notes">${tech?.notes || ''}</textarea></div>
      <div class="modal-footer" style="margin:0 -24px -24px;padding:16px 24px;">
        <button class="btn btn-secondary" id="tf-cancel">Cancel</button>
        <button class="btn btn-primary" id="tf-save">${isEdit ? 'Save' : 'Create'}</button>
      </div>
    `);

    body.querySelector('#tf-cancel').addEventListener('click', closeModal);
    body.querySelector('#tf-save').addEventListener('click', async () => {
      const payload = {
        first_name:      body.querySelector('#tf-first').value.trim(),
        last_name:       body.querySelector('#tf-last').value.trim(),
        email:           body.querySelector('#tf-email').value.trim() || null,
        phone:           body.querySelector('#tf-phone').value.trim() || null,
        commission_rate: (parseFloat(body.querySelector('#tf-commission').value) || 0) / 100,
        specializations: [...body.querySelectorAll('.spec-check:checked')].map(c => c.value),
        notes:           body.querySelector('#tf-notes').value.trim() || null,
      };
      if (!payload.first_name || !payload.last_name) { toast('Name required.', 'error'); return; }
      try {
        if (isEdit) await api(`/technicians/${tech.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        else        await api('/technicians', { method: 'POST', body: JSON.stringify(payload) });
        toast(isEdit ? 'Technician updated.' : 'Technician created.');
        closeModal(); loadAndRender();
      } catch (err) { toast(err.message, 'error'); }
    });
  }

  await loadAndRender();
}
