/**
 * RepairPro - Inventory View
 */
import { api, formatCurrency, toast, openModal, closeModal, terms, escapeHtml, icon, holdInputFocus, t } from '../app.js';

export async function render(container, params = {}) {
  container.innerHTML = `<div class="loading-state"><div class="spinner"></div></div>`;
  let search = '', lowStock = !!params.lowStock;

  async function loadAndRender() {
    const params = new URLSearchParams();
    if (search)  params.append('search', search);
    if (lowStock) params.append('low_stock', 'true');

    // A failed load must not look like an empty inventory.
    let items;
    try {
      ({ data: items } = await api(`/inventory?${params}`));
    } catch (err) {
      container.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
      return;
    }
    const lowCount = items.filter(i => i.quantity_on_hand <= i.reorder_level).length;
    const restoreFocus = holdInputFocus('inv-search');

    container.innerHTML = `
      <div class="toolbar">
        <div class="toolbar-left">
          <div class="search-input-wrap">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input type="text" class="form-input" id="inv-search" placeholder="${t('inventory.searchPlaceholder')}" aria-label="${t('inventory.searchPlaceholder')}" value="${escapeHtml(search)}">
          </div>
          <label class="check-label">
            <input type="checkbox" id="low-stock-filter" ${lowStock ? 'checked' : ''}> ${t('inventory.lowStockOnly')}
          </label>
        </div>
        <div class="toolbar-right">
          <span class="toolbar-status">${(items.length === 1 ? t('inventory.countOne', { count: items.length }) : t('inventory.countOther', { count: items.length }))}${lowCount > 0 ? `<span class="is-alert">${t('inventory.lowStockSuffix', { count: lowCount })}</span>` : ''}</span>
          <button class="btn btn-primary" id="add-part-btn">${icon('plus')} ${t('common.add')} ${terms.inventoryItem}</button>
        </div>
      </div>

      <div class="card">
        <div class="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>${t('inventory.skuHeader')}</th><th>${t('inventory.nameHeader', { term: terms.inventoryItem })}</th><th>${t('inventory.categoryHeader')}</th><th>${t('inventory.brandHeader')}</th>
                <th>${t('inventory.costHeader')}</th><th>${t('inventory.sellPriceHeader')}</th><th>${t('inventory.inStockHeader')}</th><th>${t('inventory.reorderAtHeader')}</th><th>${t('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              ${items.length === 0
                ? `<tr><td colspan="9"><div class="empty-state"><div class="empty-state-icon">${icon('package')}</div><h3>${t('inventory.emptyTitle')}</h3><p>${t('inventory.emptyDesc')}</p></div></td></tr>`
                : items.map(item => {
                    const isLow = item.quantity_on_hand <= item.reorder_level;
                    return `
                      <tr>
                        <td class="td-mono" style="color:var(--gray-500);">${escapeHtml(item.sku) || '—'}</td>
                        <td class="td-primary">${escapeHtml(item.name)}</td>
                        <td style="color:var(--gray-600);">${escapeHtml(item.category) || '—'}</td>
                        <td style="color:var(--gray-600);">${escapeHtml(item.brand) || '—'}</td>
                        <td class="td-mono">${formatCurrency(item.unit_cost)}</td>
                        <td class="td-mono">${formatCurrency(item.sell_price)}</td>
                        <td>
                          <span style="font-weight:600;color:${isLow ? 'var(--red-600)' : 'var(--green-700)'};">
                            ${item.quantity_on_hand}${isLow ? ` ${icon('alert')}` : ''}
                          </span>
                        </td>
                        <td class="td-mono" style="color:var(--gray-400);">${item.reorder_level}</td>
                        <td>
                          <div class="row-actions">
                            <button class="btn btn-secondary btn-xs edit-part-btn" data-id="${item.id}">${t('common.edit')}</button>
                            <button class="btn btn-secondary btn-xs adjust-btn" data-id="${item.id}" data-name="${escapeHtml(item.name)}">${t('inventory.adjustBtn')}</button>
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

    restoreFocus(container);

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
    const body = openModal(isEdit ? `${t('common.edit')} ${terms.inventoryItem}` : `${t('common.add')} ${terms.inventoryItem}`, `
      <div class="form-grid-2">
        <div class="form-group"><label class="form-label">${t('inventory.skuHeader')}</label>
          <input class="form-input" id="pf-sku" value="${escapeHtml(part?.sku)}"></div>
        <div class="form-group"><label class="form-label">${t('common.category')}</label>
          <input class="form-input" id="pf-cat" value="${escapeHtml(part?.category)}"></div>
      </div>
      <div class="form-group"><label class="form-label">${t('inventory.nameHeader', { term: terms.inventoryItem })} *</label>
        <input class="form-input" id="pf-name" value="${escapeHtml(part?.name)}"></div>
      <div class="form-grid-2">
        <div class="form-group"><label class="form-label">${t('inventory.brandHeader')}</label>
          <input class="form-input" id="pf-brand" value="${escapeHtml(part?.brand)}"></div>
        <div class="form-group"><label class="form-label">${t('inventory.supplierLabel')}</label>
          <input class="form-input" id="pf-supplier" value="${escapeHtml(part?.supplier)}"></div>
        <div class="form-group"><label class="form-label">${t('inventory.unitCostLabel')}</label>
          <input class="form-input" type="number" id="pf-cost" value="${part?.unit_cost || 0}" step="0.01" min="0"></div>
        <div class="form-group"><label class="form-label">${t('inventory.sellPriceLabel')}</label>
          <input class="form-input" type="number" id="pf-price" value="${part?.sell_price || 0}" step="0.01" min="0"></div>
        <div class="form-group"><label class="form-label">${t('inventory.qtyOnHandLabel')}</label>
          <input class="form-input" type="number" id="pf-qty" value="${part?.quantity_on_hand || 0}" min="0"></div>
        <div class="form-group"><label class="form-label">${t('inventory.reorderLevelLabel')}</label>
          <input class="form-input" type="number" id="pf-reorder" value="${part?.reorder_level || 5}" min="0"></div>
      </div>
      <div class="form-group"><label class="form-label">${t('inventory.storageLocation')}</label>
        <input class="form-input" id="pf-location" value="${escapeHtml(part?.location)}"></div>
      <div class="modal-footer">
        <button class="btn btn-secondary" id="pf-cancel">${t('common.cancel')}</button>
        <button class="btn btn-primary" id="pf-save">${isEdit ? t('common.save') : `${t('common.add')} ${terms.inventoryItem}`}</button>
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
      if (!payload.name) { toast(t('inventory.nameRequired'), 'error'); return; }
      try {
        if (isEdit) await api(`/inventory/${part.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        else        await api('/inventory', { method: 'POST', body: JSON.stringify(payload) });
        toast(isEdit ? t('inventory.updatedToast') : t('inventory.addedToast'));
        closeModal(); loadAndRender();
      } catch (err) { toast(err.message, 'error'); }
    });
  }

  function openAdjustModal(partId, partName) {
    const body = openModal(t('inventory.adjustTitle', { name: partName }), `
      <div class="form-group">
        <label class="form-label">${t('inventory.adjustmentType')}</label>
        <select class="form-select" id="adj-type">
          <option value="in">${t('inventory.stockIn')}</option>
          <option value="out">${t('inventory.stockOut')}</option>
          <option value="adjustment">${t('inventory.setExactQty')}</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">${t('inventory.quantity')}</label>
        <input class="form-input" type="number" id="adj-qty" min="1" value="1">
      </div>
      <div class="form-group">
        <label class="form-label">${t('common.notes')}</label>
        <input class="form-input" id="adj-notes" placeholder="${t('inventory.adjustNotesPlaceholder')}">
      </div>
      <div class="modal-footer">
        <button class="btn btn-secondary" id="adj-cancel">${t('common.cancel')}</button>
        <button class="btn btn-primary" id="adj-save">${t('common.apply')}</button>
      </div>
    `, { size: 'sm' });

    body.querySelector('#adj-cancel').addEventListener('click', closeModal);
    body.querySelector('#adj-save').addEventListener('click', async () => {
      const qty  = parseInt(body.querySelector('#adj-qty').value);
      const type = body.querySelector('#adj-type').value;
      if (!qty || qty <= 0) { toast(t('inventory.invalidQtyToast'), 'error'); return; }
      try {
        await api(`/inventory/${partId}/adjust`, {
          method: 'POST',
          body: JSON.stringify({ movement_type: type, quantity: qty, notes: body.querySelector('#adj-notes').value.trim() })
        });
        toast(t('inventory.adjustedToast'));
        closeModal(); loadAndRender();
      } catch (err) { toast(err.message, 'error'); }
    });
  }

  await loadAndRender();
}
