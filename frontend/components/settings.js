/**
 * RepairPro - Settings View
 */
import { api, toast, terms, escapeHtml, icon, t, locale, loadVerticalConfig, navigateTo, getCurrentUser, openModal, closeModal, formatDate } from '../app.js';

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
    <div class="toolbar">
      <span class="toolbar-status">${t('settings.subtitle')}</span>
    </div>

    <div class="page-narrow">
    <!-- Company Info -->
    <div class="card">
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
        <div class="form-group">
          <label class="form-label">${t('settings.logo')}</label>
          <div class="logo-row">
            <div class="logo-preview" id="logo-preview"></div>
            <input type="file" id="logo-file" accept="image/png,image/jpeg" hidden>
            <button class="btn btn-secondary btn-sm" id="logo-choose-btn">${t('settings.uploadLogo')}</button>
            <button class="btn btn-secondary btn-sm" id="logo-remove-btn">${t('settings.removeLogo')}</button>
          </div>
          <div class="form-hint">${t('settings.logoHint')}</div>
        </div>
        <div class="form-actions">
          <button class="btn btn-primary" id="save-company-btn">${t('settings.saveCompanyBtn')}</button>
        </div>
      </div>
    </div>

    <!-- Invoice Settings -->
    <div class="card">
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
        <div class="form-actions">
          <button class="btn btn-primary" id="save-invoice-btn">${t('settings.saveInvoiceBtn')}</button>
        </div>
      </div>
    </div>

    <!-- Team (the users API is admin-only) -->
    ${isAdmin ? `<div class="card" id="team-card"></div>` : ''}

    <!-- Subscription (only an admin deals with billing) -->
    ${isAdmin ? `<div class="card" id="subscription-card" hidden></div>` : ''}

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
            <div class="field-label">${t('settings.application')}</div>
            <div style="font-size:13.5px;color:var(--gray-700);">RepairPro v1.0.0</div>
          </div>
          <div>
            <div class="field-label">${t('settings.database')}</div>
            <div style="font-size:13.5px;color:var(--gray-700);">${t('settings.databaseValue')}</div>
          </div>
          <div>
            <div class="field-label">${t('settings.api')}</div>
            <div style="font-size:13.5px;color:var(--gray-700);">${t('settings.apiValue')}</div>
          </div>
        </div>
      </div>
    </div>
    </div>
  `;

  // ── Logo (stored as a small PNG/JPEG data URL, printed on invoice PDFs) ─────
  const LOGO_MAX_BYTES = 40 * 1024;
  const logoPreview = container.querySelector('#logo-preview');
  const logoRemove  = container.querySelector('#logo-remove-btn');
  const showLogo = (dataUrl) => {
    logoPreview.innerHTML = '';
    if (dataUrl) {
      const img = document.createElement('img');
      img.src = dataUrl;
      img.alt = '';
      logoPreview.appendChild(img);
    }
    logoRemove.hidden = !dataUrl;
  };
  const saveLogo = async (value) => {
    try {
      await api('/settings/logo', { method: 'PUT', body: JSON.stringify({ value }) });
      showLogo(value);
      toast(value ? t('settings.logoSavedToast') : t('settings.logoRemovedToast'));
    } catch (err) { toast(err.message, 'error'); }
  };
  showLogo(data.settings?.logo);
  container.querySelector('#logo-choose-btn').addEventListener('click', () => container.querySelector('#logo-file').click());
  logoRemove.addEventListener('click', () => saveLogo(''));
  container.querySelector('#logo-file').addEventListener('change', (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > LOGO_MAX_BYTES) {
      toast(t('settings.logoTooLarge'), 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => saveLogo(reader.result);
    reader.readAsDataURL(file);
  });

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

  if (isAdmin) {
    loadSubscriptionCard();
    await loadTeam();
  }

  async function loadSubscriptionCard() {
    const card = container.querySelector('#subscription-card');
    let sub;
    try {
      sub = await api('/subscription');
    } catch { return; }
    if (!sub) return;

    const price = new Intl.NumberFormat('en-US', { style: 'currency', currency: sub.plan.currency, maximumFractionDigits: 0 }).format(sub.plan.monthlyPrice);
    const statusLine = {
      trial:  () => t('billing.statusTrial', { date: formatDate(`${sub.trialEndsAt}T00:00:00.000Z`) }),
      lapsed: () => t('billing.statusLapsed'),
      active: () => sub.paidThrough ? t('billing.statusActive', { date: formatDate(`${sub.paidThrough}T00:00:00.000Z`) }) : t('billing.statusNoLimit')
    }[sub.status]();
    const badge = { trial: 'badge-blue', lapsed: 'badge-red', active: 'badge-green' }[sub.status];

    card.innerHTML = `
      <div class="card-header">
        <div class="card-title">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
          ${t('billing.title')}
        </div>
      </div>
      <div class="card-body">
        <div class="list-row"><span>${escapeHtml(t('billing.plan', { price }))}</span><span class="badge ${badge}">${escapeHtml(statusLine)}</span></div>
        ${sub.cardPayments ? `
          <div class="form-actions" style="margin-top:12px;align-items:center;">
            <span class="td-sub" style="margin-inline-end:auto;">${escapeHtml(t('billing.cardHint'))}</span>
            ${sub.hasCardSubscription ? `<button class="btn btn-secondary" id="billing-portal-btn">${t('billing.manage')}</button>` : ''}
            ${!sub.hasCardSubscription || sub.status === 'lapsed' ? `<button class="btn btn-primary" id="billing-subscribe-btn">${t('billing.subscribe')}</button>` : ''}
          </div>`
        : sub.contactEmail ? `<p class="td-sub" style="margin-top:8px;">${escapeHtml(t('billing.contact', { email: sub.contactEmail }))}</p>` : ''}
      </div>`;
    card.hidden = false;

    // Both buttons hand over to the payment provider's own pages; card details never pass through this app.
    const goTo = (endpoint) => async (e) => {
      e.target.disabled = true;
      try {
        const { url } = await api(endpoint, { method: 'POST' });
        window.location.assign(url);
      } catch (err) {
        toast(err.message, 'error');
        e.target.disabled = false;
      }
    };
    card.querySelector('#billing-subscribe-btn')?.addEventListener('click', goTo('/subscription/checkout'));
    card.querySelector('#billing-portal-btn')?.addEventListener('click', goTo('/subscription/portal'));
  }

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
        <button class="btn btn-primary btn-sm" id="add-user-btn">${icon('plus')} ${t('settings.addUser')}</button>
      </div>
      <div class="table-wrapper">
        <table>
          <thead><tr>
            <th>${t('common.name')}</th><th>${t('common.email')}</th><th>${t('settings.role')}</th>
            <th>${t('common.status')}</th><th>${t('settings.lastLogin')}</th><th>${t('common.actions')}</th>
          </tr></thead>
          <tbody>
            ${users.map(u => `
              <tr>
                <td class="td-primary">${escapeHtml(u.first_name)} ${escapeHtml(u.last_name)}${u.id === me.id ? ` <span class="badge badge-blue">${t('settings.you')}</span>` : ''}</td>
                <td>${escapeHtml(u.email)}</td>
                <td>${escapeHtml(u.role_display_name)}</td>
                <td><span class="badge ${u.is_active ? 'badge-green' : 'badge-gray'}">${u.is_active ? t('settings.active') : t('settings.inactive')}</span></td>
                <td>${u.last_login_at ? formatDate(u.last_login_at) : t('settings.never')}</td>
                <td><div class="row-actions">
                  <button class="btn btn-secondary btn-xs edit-user-btn" data-id="${u.id}">${t('common.edit')}</button>
                  ${!u.last_login_at && u.is_active && u.id !== me.id ? `<button class="btn btn-secondary btn-xs resend-invite-btn" data-id="${u.id}">${t('settings.resendInvite')}</button>` : ''}
                </div></td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    `;

    card.querySelector('#add-user-btn').addEventListener('click', () => openUserForm(roles));
    card.querySelectorAll('.resend-invite-btn').forEach(b => {
      b.addEventListener('click', async () => {
        b.disabled = true;
        try {
          await api(`/users/${b.dataset.id}/invite`, { method: 'POST' });
          toast(t('settings.inviteSentToast'));
        } catch (err) { toast(err.message, 'error'); }
        b.disabled = false;
      });
    });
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
          <label class="check-label">
            <input type="checkbox" id="uf-active" ${user.is_active ? 'checked' : ''} ${isSelf ? 'disabled' : ''}> ${t('settings.active')}
          </label>
        </div>` : `
        <div class="form-group"><label class="form-label">${t('settings.tempPassword')}</label>
          <input class="form-input" type="password" id="uf-password" autocomplete="new-password">
          <div class="form-hint">${t('settings.inviteHint')}</div></div>`}
      </div>
      <div class="modal-footer">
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
        (!isEdit && (!payload.email || (payload.password !== '' && payload.password.length < 8)));
      if (invalid) { toast(t('settings.userRequired'), 'error'); return; }

      try {
        let created;
        if (isEdit) await api(`/users/${user.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        else        created = await api('/users', { method: 'POST', body: JSON.stringify(payload) });
        if (created?.invited && !created.invitation_sent) toast(t('settings.inviteFailedToast'), 'error');
        else toast(isEdit ? t('settings.userUpdatedToast') : created?.invited ? t('settings.inviteSentToast') : t('settings.userCreatedToast'));
        closeModal(); loadTeam();
      } catch (err) { toast(err.message, 'error'); }
    });
  }
}
