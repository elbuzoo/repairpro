/**
 * RepairPro - Inventory View
 */
import { api, formatCurrency, toast, openModal, closeModal, terms, pluralTerm } from '../app.js';

export async function render(container) {
  container.innerHTML = `<div class="loading-state"><div class="spinner"></div></div>`;
  let search = '', lowStock = false;

  async function loadAndRender() {
    const params = new URLSearchParams();
    if (search)  params.append('search', search);
    if (lowStock) params.append('low_stock', 'true');

    const { data: items } = await api(`/inventory?${params}`).catch(e => ({ data: [] }));
    const lowCount = items.filter(i => i.quantity_on_hand <= i.reorder_level).length;

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h2>${pluralTerm('inventoryItem')}</h2>
          <p>${items.length} part${items.length !== 1 ? 's' : ''}${lowCount > 0 ? ` · <span style="color:var(--red-600);font-weight:600;">⚠ ${lowCount} low stock</span>` : ''}</p>
        </div>
        <button class="btn btn-primary" id="add-part-btn">+ Add ${terms.inventoryItem}</button>
      </div>

      <div class="toolbar">
        <div class="toolbar-left">
          <div class="search-input-wrap">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input type="text" class="form-input" id="inv-search" placeholder="Search parts, SKU, brand…" value="${search}">
          </div>
          <label style="display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;white-space:nowrap;">
            <input type="checkbox" id="low-stock-filter" ${lowStock ? 'checked' : ''}> Low stock only
          </label>
        </div>
      </div>

      <div class="card">
        <div class="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>SKU</th><th>${terms.inventoryItem} Name</th><th>Category</th><th>Brand</th>
                <th>Cost</th><th>Sell Price</th><th>In Stock</th><th>Reorder At</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${items.length === 0
                ? `<tr><td colspan="9"><div class="empty-state"><div class="empty-state-icon">📦</div><h3>No parts found</h3><p>Add parts to start tracking inventory.</p></div></td></tr>`
                : items.map(item => {
                    const isLow = item.quantity_on_hand <= item.reorder_level;
                    return `
                      <tr>
                        <td class="td-mono" style="color:var(--gray-500);">${item.sku || '—'}</td>
                        <td class="td-primary">${item.name}</td>
                        <td style="color:var(--gray-600);">${item.category || '—'}</td>
                        <td style="color:var(--gray-600);">${item.brand || '—'}</td>
                        <td class="td-mono">${formatCurrency(item.unit_cost)}</td>
                        <td class="td-mono">${formatCurrency(item.sell_price)}</td>
                        <td>
                          <span style="font-family:var(--font-mono);font-weight:700;color:${isLow ? 'var(--red-600)' : 'var(--green-600)'};">
                            ${item.quantity_on_hand}${isLow ? ' ⚠' : ''}
                          </span>
                        </td>
                        <td class="td-mono" style="color:var(--gray-400);">${item.reorder_level}</td>
                        <td>
                          <div style="display:flex;gap:6px;">
                            <button class="btn btn-secondary btn-xs edit-part-btn" data-id="${item.id}">Edit</button>
                            <button class="btn btn-secondary btn-xs adjust-btn" data-id="${item.id}" data-name="${item.name}">Adjust</button>
                          </div>
                        </td>
                      </tr>`;
                  }).join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    let st;
    container.querySelector('#inv-search').addEventListener('input', e => {
      clearTimeout(st); st = setTimeout(() => { search = e.target.value; loadAndRender(); }, 350);
    });
    container.querySelector('#low-stock-filter').addEventListener('change', e => {
      lowStock = e.target.checked; loadAndRender();
    });
    container.querySelector('#add-part-btn').addEventListener('click', () => openPartForm());
    container.querySelectorAll('.edit-part-btn').forEach(b =>
      b.addEventListener('click', () => openPartForm(items.find(i => i.id == b.dataset.id))));
    container.querySelectorAll('.adjust-btn').forEach(b =>
      b.addEventListener('click', () => openAdjustModal(b.dataset.id, b.dataset.name)));
  }

  function openPartForm(part = null) {
    const isEdit = !!part;
    const body = openModal(isEdit ? `Edit ${terms.inventoryItem}` : `Add ${terms.inventoryItem}`, `
      <div class="form-grid-2">
        <div class="form-group"><label class="form-label">SKU</label>
          <input class="form-input" id="pf-sku" value="${part?.sku || ''}"></div>
        <div class="form-group"><label class="form-label">Category</label>
          <input class="form-input" id="pf-cat" value="${part?.category || ''}"></div>
      </div>
      <div class="form-group"><label class="form-label">${terms.inventoryItem} Name *</label>
        <input class="form-input" id="pf-name" value="${part?.name || ''}"></div>
      <div class="form-grid-2">
        <div class="form-group"><label class="form-label">Brand</label>
          <input class="form-input" id="pf-brand" value="${part?.brand || ''}"></div>
        <div class="form-group"><label class="form-label">Supplier</label>
          <input class="form-input" id="pf-supplier" value="${part?.supplier || ''}"></div>
        <div class="form-group"><label class="form-label">Unit Cost ($)</label>
          <input class="form-input" type="number" id="pf-cost" value="${part?.unit_cost || 0}" step="0.01" min="0"></div>
        <div class="form-group"><label class="form-label">Sell Price ($)</label>
          <input class="form-input" type="number" id="pf-price" value="${part?.sell_price || 0}" step="0.01" min="0"></div>
        <div class="form-group"><label class="form-label">Qty on Hand</label>
          <input class="form-input" type="number" id="pf-qty" value="${part?.quantity_on_hand || 0}" min="0"></div>
        <div class="form-group"><label class="form-label">Reorder Level</label>
          <input class="form-input" type="number" id="pf-reorder" value="${part?.reorder_level || 5}" min="0"></div>
      </div>
      <div class="form-group"><label class="form-label">Storage Location</label>
        <input class="form-input" id="pf-location" value="${part?.location || ''}"></div>
      <div class="modal-footer" style="margin:0 -24px -24px;padding:16px 24px;">
        <button class="btn btn-secondary" id="pf-cancel">Cancel</button>
        <button class="btn btn-primary" id="pf-save">${isEdit ? 'Save' : `Add ${terms.inventoryItem}`}</button>
      </div>
    `);

    body.querySelector('#pf-cancel').addEventListener('click', closeModal);
    body.querySelector('#pf-save').addEventListener('click', async () => {
      const payload = {
        sku:              body.querySelector('#pf-sku').value.trim() || null,
        name:             body.querySelector('#pf-name').value.trim(),
        category:         body.querySelector('#pf-cat').value.trim() || null,
        brand:            body.querySelector('#pf-brand').value.trim() || null,
        supplier:         body.querySelector('#pf-supplier').value.trim() || null,
        unit_cost:        parseFloat(body.querySelector('#pf-cost').value) || 0,
        sell_price:       parseFloat(body.querySelector('#pf-price').value) || 0,
        quantity_on_hand: parseInt(body.querySelector('#pf-qty').value) || 0,
        reorder_level:    parseInt(body.querySelector('#pf-reorder').value) || 5,
        location:         body.querySelector('#pf-location').value.trim() || null,
      };
      if (!payload.name) { toast('Part name is required.', 'error'); return; }
      try {
        if (isEdit) await api(`/inventory/${part.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        else        await api('/inventory', { method: 'POST', body: JSON.stringify(payload) });
        toast(isEdit ? 'Part updated.' : 'Part added.');
        closeModal(); loadAndRender();
      } catch (err) { toast(err.message, 'error'); }
    });
  }

  function openAdjustModal(partId, partName) {
    const body = openModal(`Adjust Stock — ${partName}`, `
      <div class="form-group">
        <label class="form-label">Adjustment Type</label>
        <select class="form-select" id="adj-type">
          <option value="in">Stock In (received parts)</option>
          <option value="out">Stock Out (used in repair)</option>
          <option value="adjustment">Set Exact Quantity</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">Quantity</label>
        <input class="form-input" type="number" id="adj-qty" min="1" value="1">
      </div>
      <div class="form-group">
        <label class="form-label">Notes</label>
        <input class="form-input" id="adj-notes" placeholder="Reason for adjustment…">
      </div>
      <div class="modal-footer" style="margin:0 -24px -24px;padding:16px 24px;">
        <button class="btn btn-secondary" id="adj-cancel">Cancel</button>
        <button class="btn btn-primary" id="adj-save">Apply</button>
      </div>
    `, { size: 'sm' });

    body.querySelector('#adj-cancel').addEventListener('click', closeModal);
    body.querySelector('#adj-save').addEventListener('click', async () => {
      const qty  = parseInt(body.querySelector('#adj-qty').value);
      const type = body.querySelector('#adj-type').value;
      if (!qty || qty <= 0) { toast('Enter a valid quantity.', 'error'); return; }
      try {
        await api(`/inventory/${partId}/adjust`, {
          method: 'POST',
          body: JSON.stringify({ movement_type: type, quantity: qty, notes: body.querySelector('#adj-notes').value.trim() })
        });
        toast('Stock adjusted.');
        closeModal(); loadAndRender();
      } catch (err) { toast(err.message, 'error'); }
    });
  }

  await loadAndRender();
}
