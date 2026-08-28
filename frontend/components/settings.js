/**
 * RepairPro - Settings View
 */
import { api, toast, terms } from '../app.js';

export async function render(container) {
  container.innerHTML = `<div class="loading-state"><div class="spinner"></div></div>`;

  let data;
  try {
    data = await api('/settings');
  } catch (err) {
    container.innerHTML = `<div class="alert alert-danger">${err.message}</div>`; return;
  }

  const co = data.company || {};

  container.innerHTML = `
    <div class="page-header">
      <div><h2>Settings</h2><p>Company profile and system preferences</p></div>
    </div>

    <!-- Company Info -->
    <div class="card" style="margin-bottom:20px;">
      <div class="card-header">
        <div class="card-title">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
          Company Information
        </div>
      </div>
      <div class="card-body">
        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">Company Name *</label>
            <input class="form-input" id="co-name" value="${co.name || ''}">
          </div>
          <div class="form-group">
            <label class="form-label">Phone</label>
            <input class="form-input" id="co-phone" value="${co.phone || ''}">
          </div>
          <div class="form-group">
            <label class="form-label">Email</label>
            <input class="form-input" type="email" id="co-email" value="${co.email || ''}">
          </div>
          <div class="form-group">
            <label class="form-label">Website</label>
            <input class="form-input" id="co-website" value="${co.website || ''}">
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Street Address</label>
          <input class="form-input" id="co-address" value="${co.address || ''}">
        </div>
        <div class="form-grid-3">
          <div class="form-group"><label class="form-label">City</label>
            <input class="form-input" id="co-city" value="${co.city || ''}"></div>
          <div class="form-group"><label class="form-label">State</label>
            <input class="form-input" id="co-state" value="${co.state || ''}"></div>
          <div class="form-group"><label class="form-label">ZIP</label>
            <input class="form-input" id="co-zip" value="${co.zip || ''}"></div>
        </div>
        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">Default Tax Rate (%)</label>
            <input class="form-input" type="number" id="co-tax" value="${((co.tax_rate || 0.08)*100).toFixed(2)}" step="0.01" min="0" max="100">
            <div class="form-hint">Applied to new invoices by default</div>
          </div>
          <div class="form-group">
            <label class="form-label">Tax ID / EIN</label>
            <input class="form-input" id="co-taxid" value="${co.tax_id || ''}">
          </div>
        </div>
        <div style="display:flex;justify-content:flex-end;">
          <button class="btn btn-primary" id="save-company-btn">Save Company Settings</button>
        </div>
      </div>
    </div>

    <!-- Invoice Settings -->
    <div class="card" style="margin-bottom:20px;">
      <div class="card-header">
        <div class="card-title">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>
          Invoice Defaults
        </div>
      </div>
      <div class="card-body">
        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">Default ${terms.payment} Terms (days)</label>
            <input class="form-input" type="number" id="inv-terms" value="${data.settings?.invoice_terms || 14}" min="0">
          </div>
          <div class="form-group">
            <label class="form-label">Default ${terms.invoice} Notes</label>
            <textarea class="form-textarea" id="inv-notes" rows="2">${data.settings?.invoice_notes || 'Thank you for your business!'}</textarea>
          </div>
        </div>
        <div style="display:flex;justify-content:flex-end;">
          <button class="btn btn-primary" id="save-invoice-btn">Save Invoice Settings</button>
        </div>
      </div>
    </div>

    <!-- System Info -->
    <div class="card">
      <div class="card-header">
        <div class="card-title">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
          System Info
        </div>
      </div>
      <div class="card-body">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div>
            <div class="form-label" style="margin-bottom:3px;">Application</div>
            <div style="font-size:13.5px;color:var(--gray-700);">RepairPro v1.0.0</div>
          </div>
          <div>
            <div class="form-label" style="margin-bottom:3px;">Database</div>
            <div style="font-size:13.5px;color:var(--gray-700);">MySQL (connected)</div>
          </div>
          <div>
            <div class="form-label" style="margin-bottom:3px;">API</div>
            <div style="font-size:13.5px;color:var(--gray-700);">Node.js + Express</div>
          </div>
          <div>
            <div class="form-label" style="margin-bottom:3px;">Default Demo Login</div>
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
        })
      });
      toast('Company settings saved.');
    } catch (err) { toast(err.message, 'error'); }
  });

  container.querySelector('#save-invoice-btn').addEventListener('click', async () => {
    try {
      await Promise.all([
        api('/settings/invoice_terms',  { method: 'PUT', body: JSON.stringify({ value: container.querySelector('#inv-terms').value }) }),
        api('/settings/invoice_notes',  { method: 'PUT', body: JSON.stringify({ value: container.querySelector('#inv-notes').value.trim() }) }),
      ]);
      toast('Invoice settings saved.');
    } catch (err) { toast(err.message, 'error'); }
  });
}
