/**
 * RepairPro - Settings View
 */
import { api, toast, terms, escapeHtml, t, locale, loadVerticalConfig, navigateTo, getCurrentUser, openModal, closeModal, formatDate } from '../app.js';

export async function render(container) {
  container.innerHTML = `<div class="loading-state"><div class="spinner"></div></div>`;

  let data;
  try {
    data = await api('/settings');
  } catch (err) {
    container.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`; return;
  }

  const co = data.company || {};
  const me = getCurrentUser();
  const isAdmin = me?.role === 'admin';

  container.innerHTML = `
    <div class="page-header">
      <div><h2>${t('settings.title')}</h2><p>${t('settings.subtitle')}</p></div>
    </div>

    <!-- Company Info -->
    <div class="card" style="margin-bottom:20px;">
      <div class="card-header">
        <div class="card-title">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
          ${t('settings.companyInfo')}
        </div>
      </div>
      <div class="card-body">
        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">${t('settings.companyNameReq')}</label>
            <input class="form-input" id="co-name" value="${escapeHtml(co.name)}">
          </div>
          <div class="form-group">
            <label class="form-label">${t('common.phone')}</label>
            <input class="form-input" id="co-phone" value="${escapeHtml(co.phone)}">
          </div>
          <div class="form-group">
            <label class="form-label">${t('common.email')}</label>
            <input class="form-input" type="email" id="co-email" value="${escapeHtml(co.email)}">
          </div>
          <div class="form-group">
            <label class="form-label">${t('settings.website')}</label>
            <input class="form-input" id="co-website" value="${escapeHtml(co.website)}">
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">${t('common.address')}</label>
          <input class="form-input" id="co-address" value="${escapeHtml(co.address)}">
        </div>
        <div class="form-grid-3">
          <div class="form-group"><label class="form-label">${t('common.city')}</label>
            <input class="form-input" id="co-city" value="${escapeHtml(co.city)}"></div>
          <div class="form-group"><label class="form-label">${t('common.state')}</label>
            <input class="form-input" id="co-state" value="${escapeHtml(co.state)}"></div>
          <div class="form-group"><label class="form-label">${t('common.zip')}</label>
            <input class="form-input" id="co-zip" value="${escapeHtml(co.zip)}"></div>
        </div>
        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">${t('settings.taxRate')}</label>
            <input class="form-input" type="number" id="co-tax" value="${((co.tax_rate || 0.08)*100).toFixed(2)}" step="0.01" min="0" max="100">
            <div class="form-hint">${t('settings.taxRateHint')}</div>
          </div>
          <div class="form-group">
            <label class="form-label">${t('settings.taxId')}</label>
            <input class="form-input" id="co-taxid" value="${escapeHtml(co.tax_id)}">
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">${t('settings.displayLanguage')}</label>
          <select class="form-select" id="co-language">
            <option value="en" ${(co.language || 'en') === 'en' ? 'selected' : ''}>${t('auth.languages.en')}</option>
            <option value="es" ${co.language === 'es' ? 'selected' : ''}>${t('auth.languages.es')}</option>
            <option value="pt" ${co.language === 'pt' ? 'selected' : ''}>${t('auth.languages.pt')}</option>
            <option value="fr" ${co.language === 'fr' ? 'selected' : ''}>${t('auth.languages.fr')}</option>
            <option value="zh" ${co.language === 'zh' ? 'selected' : ''}>${t('auth.languages.zh')}</option>
            <option value="de" ${co.language === 'de' ? 'selected' : ''}>${t('auth.languages.de')}</option>
            <option value="it" ${co.language === 'it' ? 'selected' : ''}>${t('auth.languages.it')}</option>
            <option value="ja" ${co.language === 'ja' ? 'selected' : ''}>${t('auth.languages.ja')}</option>
            <option value="ko" ${co.language === 'ko' ? 'selected' : ''}>${t('auth.languages.ko')}</option>
            <option value="ru" ${co.language === 'ru' ? 'selected' : ''}>${t('auth.languages.ru')}</option>
            <option value="pl" ${co.language === 'pl' ? 'selected' : ''}>${t('auth.languages.pl')}</option>
            <option value="nl" ${co.language === 'nl' ? 'selected' : ''}>${t('auth.languages.nl')}</option>
            <option value="vi" ${co.language === 'vi' ? 'selected' : ''}>${t('auth.languages.vi')}</option>
            <option value="tr" ${co.language === 'tr' ? 'selected' : ''}>${t('auth.languages.tr')}</option>
            <option value="th" ${co.language === 'th' ? 'selected' : ''}>${t('auth.languages.th')}</option>
            <option value="hi" ${co.language === 'hi' ? 'selected' : ''}>${t('auth.languages.hi')}</option>
            <option value="id" ${co.language === 'id' ? 'selected' : ''}>${t('auth.languages.id')}</option>
            <option value="uk" ${co.language === 'uk' ? 'selected' : ''}>${t('auth.languages.uk')}</option>
            <option value="sv" ${co.language === 'sv' ? 'selected' : ''}>${t('auth.languages.sv')}</option>
            <option value="ro" ${co.language === 'ro' ? 'selected' : ''}>${t('auth.languages.ro')}</option>
            <option value="ar" ${co.language === 'ar' ? 'selected' : ''}>${t('auth.languages.ar')}</option>
          </select>
        </div>
        <div style="display:flex;justify-content:flex-end;">
          <button class="btn btn-primary" id="save-company-btn">${t('settings.saveCompanyBtn')}</button>
        </div>
      </div>
    </div>

    <!-- Invoice Settings -->
    <div class="card" style="margin-bottom:20px;">
      <div class="card-header">
        <div class="card-title">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>
          ${t('settings.invoiceDefaults')}
        </div>
      </div>
      <div class="card-body">
        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">${t('settings.defaultPaymentTerms', { term: terms.payment })}</label>
            <input class="form-input" type="number" id="inv-terms" value="${data.settings?.invoice_terms || 14}" min="0">
          </div>
          <div class="form-group">
            <label class="form-label">${t('settings.defaultInvoiceNotes', { term: terms.invoice })}</label>
            <textarea class="form-textarea" id="inv-notes" rows="2">${data.settings?.invoice_notes ? escapeHtml(data.settings.invoice_notes) : t('settings.defaultInvoiceNotesValue')}</textarea>
          </div>
        </div>
        <div style="display:flex;justify-content:flex-end;">
          <button class="btn btn-primary" id="save-invoice-btn">${t('settings.saveInvoiceBtn')}</button>
        </div>
      </div>
    </div>

    <!-- Team (the users API is admin-only) -->
    ${isAdmin ? `<div class="card" id="team-card" style="margin-bottom:20px;"></div>` : ''}

    <!-- System Info -->
    <div class="card">
      <div class="card-header">
        <div class="card-title">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
          ${t('settings.systemInfo')}
        </div>
      </div>
      <div class="card-body">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div>
            <div class="form-label" style="margin-bottom:3px;">${t('settings.application')}</div>
            <div style="font-size:13.5px;color:var(--gray-700);">RepairPro v1.0.0</div>
          </div>
          <div>
            <div class="form-label" style="margin-bottom:3px;">${t('settings.database')}</div>
            <div style="font-size:13.5px;color:var(--gray-700);">${t('settings.databaseValue')}</div>
          </div>
          <div>
            <div class="form-label" style="margin-bottom:3px;">${t('settings.api')}</div>
            <div style="font-size:13.5px;color:var(--gray-700);">${t('settings.apiValue')}</div>
          </div>
          <div>
            <div class="form-label" style="margin-bottom:3px;">${t('settings.defaultDemoLogin')}</div>
            <div style="font-size:13px;font-family:var(--font-mono);color:var(--gray-600);">admin@repairpro.com / Admin123!</div>
          </div>
        </div>
      </div>
    </div>
  `;

  container.querySelector('#save-company-btn').addEventListener('click', async () => {
    try {
      await api('/settings/company', {
        method: 'PUT',
        body: JSON.stringify({
          name:     container.querySelector('#co-name').value.trim(),
          phone:    container.querySelector('#co-phone').value.trim(),
          email:    container.querySelector('#co-email').value.trim(),
          website:  container.querySelector('#co-website').value.trim(),
          address:  container.querySelector('#co-address').value.trim(),
          city:     container.querySelector('#co-city').value.trim(),
          state:    container.querySelector('#co-state').value.trim(),
          zip:      container.querySelector('#co-zip').value.trim(),
          tax_rate: (parseFloat(container.querySelector('#co-tax').value) || 8) / 100,
          tax_id:   container.querySelector('#co-taxid').value.trim(),
          language: container.querySelector('#co-language').value,
        })
      });
      const languageChanged = container.querySelector('#co-language').value !== locale;
      toast(t('settings.companySavedToast'));
      if (languageChanged) {
        await loadVerticalConfig();
        navigateTo('settings');
      }
    } catch (err) { toast(err.message, 'error'); }
  });

  container.querySelector('#save-invoice-btn').addEventListener('click', async () => {
    try {
      await Promise.all([
        api('/settings/invoice_terms',  { method: 'PUT', body: JSON.stringify({ value: container.querySelector('#inv-terms').value }) }),
        api('/settings/invoice_notes',  { method: 'PUT', body: JSON.stringify({ value: container.querySelector('#inv-notes').value.trim() }) }),
      ]);
      toast(t('settings.invoiceSavedToast'));
    } catch (err) { toast(err.message, 'error'); }
  });

  if (isAdmin) await loadTeam();

  async function loadTeam() {
    const card = container.querySelector('#team-card');
    let users, roles;
    try {
      [{ data: users }, { data: roles }] = await Promise.all([api('/users'), api('/users/roles')]);
    } catch (err) {
      card.innerHTML = `<div class="card-body"><div class="alert alert-danger">${escapeHtml(err.message)}</div></div>`;
      return;
    }

    card.innerHTML = `
      <div class="card-header">
        <div class="card-title">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
          ${t('settings.team')}
        </div>
        <button class="btn btn-primary btn-sm" id="add-user-btn">+ ${t('settings.addUser')}</button>
      </div>
      <div class="table-wrapper">
        <table>
          <thead><tr>
            <th>${t('common.name')}</th><th>${t('common.email')}</th><th>${t('settings.role')}</th>
            <th>${t('common.status')}</th><th>${t('settings.lastLogin')}</th><th></th>
          </tr></thead>
          <tbody>
            ${users.map(u => `
              <tr>
                <td>${escapeHtml(u.first_name)} ${escapeHtml(u.last_name)}${u.id === me.id ? ` <span class="badge badge-blue">${t('settings.you')}</span>` : ''}</td>
                <td>${escapeHtml(u.email)}</td>
                <td>${escapeHtml(u.role_display_name)}</td>
                <td><span class="badge ${u.is_active ? 'badge-green' : 'badge-gray'}">${u.is_active ? t('settings.active') : t('settings.inactive')}</span></td>
                <td>${u.last_login_at ? formatDate(u.last_login_at) : t('settings.never')}</td>
                <td style="text-align:end;"><button class="btn btn-secondary btn-sm edit-user-btn" data-id="${u.id}">${t('common.edit')}</button></td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    `;

    card.querySelector('#add-user-btn').addEventListener('click', () => openUserForm(roles));
    card.querySelectorAll('.edit-user-btn').forEach(b => {
      b.addEventListener('click', () => openUserForm(roles, users.find(u => u.id == b.dataset.id)));
    });
  }

  function openUserForm(roles, user = null) {
    const isEdit = !!user;
    const isSelf = isEdit && user.id === me.id;
    const defaultRole = roles.find(r => r.name === 'technician')?.id;

    const body = openModal(isEdit ? t('settings.editUser') : t('settings.addUser'), `
      <div class="form-grid-2">
        <div class="form-group"><label class="form-label">${t('common.firstNameReq')}</label>
          <input class="form-input" id="uf-first" value="${escapeHtml(user?.first_name)}"></div>
        <div class="form-group"><label class="form-label">${t('common.lastNameReq')}</label>
          <input class="form-input" id="uf-last" value="${escapeHtml(user?.last_name)}"></div>
        <div class="form-group"><label class="form-label">${t('common.email')}</label>
          <input class="form-input" type="email" id="uf-email" value="${escapeHtml(user?.email)}" ${isEdit ? 'disabled' : ''}></div>
        <div class="form-group"><label class="form-label">${t('settings.role')}</label>
          <select class="form-select" id="uf-role" ${isSelf ? 'disabled' : ''}>
            ${roles.map(r => `<option value="${r.id}" ${(isEdit ? user.role_id : defaultRole) === r.id ? 'selected' : ''}>${escapeHtml(r.display_name)}</option>`).join('')}
          </select></div>
        ${isEdit ? `
        <div class="form-group">
          <label style="display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;">
            <input type="checkbox" id="uf-active" ${user.is_active ? 'checked' : ''} ${isSelf ? 'disabled' : ''}> ${t('settings.active')}
          </label>
        </div>` : `
        <div class="form-group"><label class="form-label">${t('settings.tempPassword')}</label>
          <input class="form-input" type="password" id="uf-password" autocomplete="new-password">
          <div class="form-hint">${t('auth.passwordHint')}</div></div>`}
      </div>
      <div class="modal-footer" style="margin:0 -24px -24px;padding:16px 24px;">
        <button class="btn btn-secondary" id="uf-cancel">${t('common.cancel')}</button>
        <button class="btn btn-primary" id="uf-save">${isEdit ? t('common.save') : t('common.create')}</button>
      </div>
    `);

    body.querySelector('#uf-cancel').addEventListener('click', closeModal);
    body.querySelector('#uf-save').addEventListener('click', async () => {
      const payload = {
        first_name: body.querySelector('#uf-first').value.trim(),
        last_name:  body.querySelector('#uf-last').value.trim(),
      };
      if (!isSelf) payload.role_id = Number(body.querySelector('#uf-role').value);

      if (isEdit) {
        if (!isSelf) payload.is_active = body.querySelector('#uf-active').checked;
      } else {
        payload.email    = body.querySelector('#uf-email').value.trim();
        payload.password = body.querySelector('#uf-password').value;
      }

      const invalid = !payload.first_name || !payload.last_name ||
        (!isEdit && (!payload.email || payload.password.length < 8));
      if (invalid) { toast(t('settings.userRequired'), 'error'); return; }

      try {
        if (isEdit) await api(`/users/${user.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        else        await api('/users', { method: 'POST', body: JSON.stringify(payload) });
        toast(isEdit ? t('settings.userUpdatedToast') : t('settings.userCreatedToast'));
        closeModal(); loadTeam();
      } catch (err) { toast(err.message, 'error'); }
    });
  }
}
