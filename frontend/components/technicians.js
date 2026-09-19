/**
 * RepairPro - Technicians View
 */
import { api, toast, openModal, closeModal, pluralTerm, terms, escapeHtml, t } from '../app.js';

export async function render(container) {
  container.innerHTML = `<div class="loading-state"><div class="spinner"></div></div>`;

  async function loadAndRender() {
    const { data: techs } = await api('/technicians').catch(() => ({ data: [] }));

    container.innerHTML = `
      <div class="page-header">
        <div><h2>${pluralTerm('technician')}</h2><p>${techs.length === 1 ? t('technicians.activeCountOne', { count: techs.length }) : t('technicians.activeCountOther', { count: techs.length })}</p></div>
        <button class="btn btn-primary" id="add-tech-btn">+ ${t('common.add')} ${terms.technician}</button>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px;">
        ${techs.length === 0
          ? `<div class="card card-body"><div class="empty-state"><div class="empty-state-icon">🔧</div><h3>${t('technicians.emptyTitle')}</h3></div></div>`
          : techs.map(tech => {
              const specs = tech.specializations || [];
              return `
                <div class="card">
                  <div class="card-body">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:12px;">
                      <div style="display:flex;gap:10px;align-items:center;">
                        <div style="width:44px;height:44px;background:var(--blue-600);border-radius:50%;display:flex;align-items:center;justify-content:center;color:white;font-size:18px;font-weight:700;">
                          ${escapeHtml(tech.first_name[0])}${escapeHtml(tech.last_name[0])}
                        </div>
                        <div>
                          <div style="font-weight:600;font-size:15px;">${escapeHtml(tech.first_name)} ${escapeHtml(tech.last_name)}</div>
                          <div style="font-size:12px;color:var(--gray-500);">${escapeHtml(tech.email) || '—'}</div>
                        </div>
                      </div>
                      <button class="btn btn-secondary btn-xs edit-tech-btn" data-id="${tech.id}">${t('common.edit')}</button>
                    </div>

                    <div style="display:flex;gap:16px;margin-bottom:12px;">
                      <div><div style="font-size:11px;color:var(--gray-400);text-transform:uppercase;letter-spacing:.5px;">${t('technicians.jobsLabel')}</div>
                        <div style="font-family:var(--font-mono);font-weight:700;font-size:18px;">${tech.total_jobs || 0}</div></div>
                      <div><div style="font-size:11px;color:var(--gray-400);text-transform:uppercase;letter-spacing:.5px;">${t('technicians.doneLabel')}</div>
                        <div style="font-family:var(--font-mono);font-weight:700;font-size:18px;color:var(--green-600);">${tech.completed_jobs || 0}</div></div>
                      <div><div style="font-size:11px;color:var(--gray-400);text-transform:uppercase;letter-spacing:.5px;">${t('technicians.activeLabel')}</div>
                        <div style="font-family:var(--font-mono);font-weight:700;font-size:18px;color:var(--blue-600);">${tech.active_jobs || 0}</div></div>
                    </div>

                    <div style="display:flex;flex-wrap:wrap;gap:4px;">
                      ${specs.map(s => `<span class="badge badge-blue">${escapeHtml(s)}</span>`).join('')}
                    </div>
                  </div>
                </div>`;
            }).join('')
        }
      </div>
    `;

    container.querySelector('#add-tech-btn').addEventListener('click', () => openTechForm());
    container.querySelectorAll('.edit-tech-btn').forEach(b => {
      b.addEventListener('click', () => openTechForm(techs.find(tc => tc.id == b.dataset.id)));
    });
  }

  function openTechForm(tech = null) {
    const isEdit = !!tech;
    const specs  = isEdit ? (tech.specializations || []) : [];
    const allSpecs = ['Refrigerator','Washing Machine','Dryer','Air Conditioner','Microwave','Stove / Range','Television','Dishwasher','Small Appliance'];

    const body = openModal(isEdit ? `${t('common.edit')} ${terms.technician}` : `${t('common.new')} ${terms.technician}`, `
      <div class="form-grid-2">
        <div class="form-group"><label class="form-label">${t('common.firstNameReq')}</label>
          <input class="form-input" id="tf-first" value="${escapeHtml(tech?.first_name)}"></div>
        <div class="form-group"><label class="form-label">${t('common.lastNameReq')}</label>
          <input class="form-input" id="tf-last" value="${escapeHtml(tech?.last_name)}"></div>
        <div class="form-group"><label class="form-label">${t('common.email')}</label>
          <input class="form-input" type="email" id="tf-email" value="${escapeHtml(tech?.email)}"></div>
        <div class="form-group"><label class="form-label">${t('common.phone')}</label>
          <input class="form-input" id="tf-phone" value="${escapeHtml(tech?.phone)}"></div>
        <div class="form-group"><label class="form-label">${t('technicians.commissionRate')}</label>
          <input class="form-input" type="number" id="tf-commission" value="${((tech?.commission_rate || 0)*100).toFixed(0)}" min="0" max="100"></div>
      </div>
      <div class="form-group">
        <label class="form-label">${t('technicians.specializations')}</label>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          ${allSpecs.map(s => `
            <label style="display:flex;align-items:center;gap:5px;font-size:13px;cursor:pointer;">
              <input type="checkbox" class="spec-check" value="${s}" ${specs.includes(s)?'checked':''}> ${s}
            </label>`).join('')}
        </div>
      </div>
      <div class="form-group"><label class="form-label">${t('common.notes')}</label>
        <textarea class="form-textarea" id="tf-notes">${escapeHtml(tech?.notes)}</textarea></div>
      <div class="modal-footer" style="margin:0 -24px -24px;padding:16px 24px;">
        <button class="btn btn-secondary" id="tf-cancel">${t('common.cancel')}</button>
        <button class="btn btn-primary" id="tf-save">${isEdit ? t('common.save') : t('common.create')}</button>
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
      if (!payload.first_name || !payload.last_name) { toast(t('technicians.nameRequired'), 'error'); return; }
      try {
        if (isEdit) await api(`/technicians/${tech.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        else        await api('/technicians', { method: 'POST', body: JSON.stringify(payload) });
        toast(isEdit ? t('technicians.updatedToast') : t('technicians.createdToast'));
        closeModal(); loadAndRender();
      } catch (err) { toast(err.message, 'error'); }
    });
  }

  await loadAndRender();
}
