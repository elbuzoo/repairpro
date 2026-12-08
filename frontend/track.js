/**
 * RepairPro - Customer-facing order status page (track.html)
 *
 * Standalone: no login and none of app.js. The link's token is the last path
 * segment; GET /api/public/track/:token returns only what a customer may see.
 * Text follows the shop's own display language, falling back to English.
 */

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, ch => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
));

const RTL_LOCALES = ['ar'];

async function loadDictionary(lang) {
  const load = async (code) => {
    const res = await fetch(`/i18n/${code}.json`);
    if (!res.ok) throw new Error('locale not found');
    return (await res.json()).track || {};
  };
  const en = await load('en').catch(() => ({}));
  const local = lang && lang !== 'en' ? await load(lang).catch(() => ({})) : {};
  return (key, vars = {}) => {
    let text = local[key] ?? en[key] ?? key;
    for (const [k, v] of Object.entries(vars)) text = text.replaceAll(`{{${k}}}`, v);
    return text;
  };
}

async function main() {
  const body  = document.getElementById('track-body');
  const token = location.pathname.split('/').filter(Boolean).pop();

  let order = null;
  try {
    const res = await fetch(`/api/public/track/${encodeURIComponent(token)}`);
    if (res.ok) order = await res.json();
  } catch { /* shown as "not found" below */ }

  const lang = order?.company.language || (navigator.language || 'en').slice(0, 2).toLowerCase();
  const t = await loadDictionary(lang);
  document.documentElement.lang = lang;
  document.documentElement.dir = RTL_LOCALES.includes(lang) ? 'rtl' : 'ltr';
  document.title = t('title');

  if (!order) {
    body.innerHTML = `<div class="alert alert-warning" style="margin:0;">${escapeHtml(t('notFound'))}</div>`;
    return;
  }

  // Calendar dates arrive as UTC midnight and are shown as that day; timestamps use local time.
  // Gregorian calendar and Latin digits in every language, as in the app.
  let dateLocale = 'en-US';
  try { dateLocale = new Intl.Locale(lang, { calendar: 'gregory', numberingSystem: 'latn' }).toString(); } catch { /* unknown tag */ }
  const date = (d) => new Date(d).toLocaleDateString(dateLocale, {
    year: 'numeric', month: 'long', day: 'numeric', ...(String(d).endsWith('T00:00:00.000Z') ? { timeZone: 'UTC' } : {})
  });
  const contact = [order.company.phone, order.company.email].filter(Boolean).map(escapeHtml).join(' · ');

  document.getElementById('track-company').textContent = order.company.name;
  document.title = `${order.orderNumber} · ${order.company.name}`;

  body.innerHTML = `
    <div class="track-meta">${escapeHtml(t('hello', { name: order.customerFirstName }))}</div>
    <div class="track-order" style="margin-top:12px;">${escapeHtml(order.orderNumber)}</div>
    <h1 class="track-status">${escapeHtml(order.status.label)}</h1>
    <div class="track-meta">
      ${[order.item, order.category].filter(Boolean).map(escapeHtml).join(', ')}
      <div>${escapeHtml(t('received', { date: date(order.intakeDate) }))}</div>
      ${order.estimatedCompletion ? `<div>${escapeHtml(t('estimated', { date: date(order.estimatedCompletion) }))}</div>` : ''}
    </div>

    <ol class="track-steps">
      ${order.steps.map(step => `
        <li class="is-${step.state}"${step.state === 'current' ? ' aria-current="step"' : ''}>${escapeHtml(step.label)}</li>`).join('')}
    </ol>

    ${order.updates.length ? `
      <div class="track-updates">
        <div class="section-title">${escapeHtml(t('updates'))}</div>
        ${order.updates.map(u => `
          <div class="track-update">
            <div class="td-sub">${date(u.date)}</div>
            ${escapeHtml(u.note)}
          </div>`).join('')}
      </div>` : ''}

    <div class="track-contact">
      ${escapeHtml(t('questions', { company: order.company.name }))}${contact ? `<br>${contact}` : ''}
    </div>
  `;
}

main();
