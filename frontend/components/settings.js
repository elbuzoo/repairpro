/**
 * RepairPro - Settings View
 */
import { api, toast, terms, escapeHtml, t, locale, loadVerticalConfig, navigateTo } from '../app.js';

export async function render(container) {
  container.innerHTML = `<div class="loading-state"><div class="spinner"></div></div>`;

  let data;
  try {
    data = await api('/settings');
  } catch (err) {
    container.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`; return;
  }

  const co = data.company || {};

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
}
