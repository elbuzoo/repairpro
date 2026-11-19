/**
 * RepairPro - Technicians View
 */
import { api, toast, openModal, closeModal, terms, escapeHtml, icon, t } from '../app.js';

export async function render(container) {
  container.innerHTML = `<div class="loading-state"><div class="spinner"></div></div>`;

  async function loadAndRender() {
    // A failed load must not look like "no technicians yet".
    let techs;
    try {
      ({ data: techs } = await api('/technicians'));
    } catch (err) {
      container.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
      return;
    }

    container.innerHTML = `
      <div class="toolbar">
        <span class="toolbar-status">${techs.length === 1 ? t('technicians.activeCountOne', { count: techs.length }) : t('technicians.activeCountOther', { count: techs.length })}</span>
        <div class="toolbar-right">
          <button class="btn btn-primary" id="add-tech-btn">${icon('plus')} ${t('common.add')} ${terms.technician}</button>
        </div>
      </div>

      <div class="card-grid">
        ${techs.length === 0
          ? `<div class="card" style="grid-column:1/-1;"><div class="empty-state"><div class="empty-state-icon">${icon('wrench')}</div><h3>${t('technicians.emptyTitle')}</h3></div></div>`
          : techs.map(tech => {
              const specs = tech.specializations || [];
              return `
                <div class="card tech-card">
                  <div class="tech-card-head">
                    <div class="monogram">${escapeHtml(tech.first_name[0])}${escapeHtml(tech.last_name[0])}</div>
                    <div class="tech-card-id">
                      <div class="tech-name">${escapeHtml(tech.first_name)} ${escapeHtml(tech.last_name)}</div>
                      <div class="tech-email">${escapeHtml(tech.email) || '—'}</div>
                    </div>
                    <button class="btn btn-secondary btn-xs edit-tech-btn" data-id="${tech.id}">${t('common.edit')}</button>
                  </div>

                  <div class="stat-row">
                    <div><div class="stat-label">${t('technicians.jobsLabel')}</div>
                      <div class="stat-value">${tech.total_jobs || 0}</div></div>
                    <div><div class="stat-label">${t('technicians.doneLabel')}</div>
                      <div class="stat-value green">${tech.completed_jobs || 0}</div></div>
                    <div><div class="stat-label">${t('technicians.activeLabel')}</div>
                      <div class="stat-value blue">${tech.active_jobs || 0}</div></div>
                  </div>

                  <div class="tag-list">
                    ${specs.map(s => `<span class="badge badge-gray">${escapeHtml(s)}</span>`).join('')}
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
        <div class="check-list">
          ${allSpecs.map(s => `
            <label class="check-label">
              <input type="checkbox" class="spec-check" value="${s}" ${specs.includes(s)?'checked':''}> ${s}
            </label>`).join('')}
        </div>
      </div>
      <div class="form-group"><label class="form-label">${t('common.notes')}</label>
        <textarea class="form-textarea" id="tf-notes">${escapeHtml(tech?.notes)}</textarea></div>
      <div class="modal-footer">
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
