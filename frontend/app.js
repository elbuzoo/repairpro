/**
 * RepairPro - Main Application Controller
 * SPA router, auth state, API client, global utilities
 */

// ── API Base URL ───────────────────────────────────────────────────────────────
// Relative, not hardcoded to a host/port: server.js serves this frontend and
// the API from the same Express app/origin, in every environment (dev or
// otherwise), so a same-origin relative path is always correct and needs no
// per-environment configuration.
const API_BASE = '/api';

// ── i18n (language dictionary) ────────────────────────────────────────────────
// English is loaded synchronously at module init (top-level await) so it's the
// permanent fallback dictionary and the immediate default for every string —
// no blank/undefined text is possible even before a locale switch resolves.
const enDict = await (await fetch('./i18n/en.json')).json();
let dict = enDict;
export let locale = 'en';

function resolveKey(source, key) {
  return key.split('.').reduce((o, k) => (o && o[k] !== undefined) ? o[k] : undefined, source);
}

export function t(key, vars) {
  let str = resolveKey(dict, key);
  if (str === undefined) str = resolveKey(enDict, key);
  if (str === undefined) return key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) str = str.replaceAll(`{{${k}}}`, v);
  }
  return str;
}

async function loadLocale(lang) {
  if (!lang || lang === 'en') {
    dict = enDict;
    locale = 'en';
  } else {
    try {
      const res = await fetch(`./i18n/${lang}.json`);
      if (!res.ok) throw new Error('locale not found');
      dict = await res.json();
      locale = lang;
    } catch {
      dict = enDict;
      locale = 'en';
    }
  }
  document.documentElement.setAttribute('lang', locale);
  document.documentElement.setAttribute('dir', RTL_LOCALES.includes(locale) ? 'rtl' : 'ltr');
  localStorage.setItem('rp_lang', locale);
  applyStaticI18n();
}

// Locales that read right-to-left. Flexbox layouts (e.g. the sidebar +
// main-content .app-shell row) already reverse automatically under
// dir="rtl", and the handful of directional CSS declarations in styles.css
// use logical properties (margin-inline-start, text-align:start, etc.) so
// they flip too -- no separate [dir="rtl"] override stylesheet needed.
const RTL_LOCALES = ['ar'];

// Applies data-i18n[-placeholder|-title] attributes found in static HTML
// (login/signup screens, sidebar chrome not driven by vertical terminology).
// Component views build their own markup fresh on every render and call t()
// directly inline, so they never need this walk.
function applyStaticI18n(root = document) {
  root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.getAttribute('data-i18n')); });
  root.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder'))); });
  root.querySelectorAll('[data-i18n-title]').forEach(el => { el.setAttribute('title', t(el.getAttribute('data-i18n-title'))); });
}

const SUPPORTED_LOCALES = ['en', 'es', 'pt', 'fr', 'zh', 'de', 'it', 'ja', 'ko', 'ru', 'pl', 'nl', 'vi', 'tr', 'th', 'hi', 'id', 'uk', 'sv', 'ro', 'ar'];

function detectPreAuthLocale() {
  const saved = localStorage.getItem('rp_lang');
  if (saved) return saved;
  const nav = (navigator.language || 'en').toLowerCase();
  return SUPPORTED_LOCALES.find(l => nav.startsWith(l)) || 'en';
}

// ── Theme ──────────────────────────────────────────────────────────────────────
// Light is the default; dark is a per-browser choice made with the sidebar toggle.
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
}
function savedTheme() {
  return localStorage.getItem('rp_theme') === 'dark' ? 'dark' : 'light';
}
applyTheme(savedTheme());

// ── Auth State ─────────────────────────────────────────────────────────────────
let currentUser  = null;
let accessToken  = localStorage.getItem('rp_access_token');
let refreshToken = localStorage.getItem('rp_refresh_token');

// ── Connection state (PWA stage 1) ─────────────────────────────────────────────
// "Offline" means the server can't be reached, whatever the cause: no signal,
// or a router still on battery while the internet line is down (there
// navigator.onLine stays true, so a failed request is the real signal).
// Nothing from /api is cached in this stage: offline, views show the
// "can't load" notice instead of possibly stale prices or stock.
export class OfflineError extends Error {
  constructor(message) {
    super(message);
    this.name = 'OfflineError';
    this.offline = true;
  }
}

let offline = navigator.onLine === false;
let probeTimer = null;
const PROBE_INTERVAL_MS = 15_000;

export function isOffline() { return offline; }

function renderConnectionState() {
  const banner = document.getElementById('connection-banner');
  const pill   = document.getElementById('offline-pill');
  if (banner) banner.hidden = !offline;
  if (pill)   pill.hidden   = !offline;
}

function setOffline(next) {
  if (next === offline) return;
  offline = next;
  renderConnectionState();
  if (offline) {
    clearInterval(probeTimer);
    probeTimer = setInterval(probeServer, PROBE_INTERVAL_MS);
  } else {
    clearInterval(probeTimer);
    probeTimer = null;
    onBackOnline();
  }
}

// Any HTTP answer at all (even a 503) proves the network is back.
async function probeServer() {
  try {
    await fetch(`${API_BASE}/health`, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    setOffline(false);
    return true;
  } catch {
    setOffline(true);
    return false;
  }
}

async function serverReachable() {
  if (navigator.onLine === false) { setOffline(true); return false; }
  return offline ? probeServer() : true;
}

async function netFetch(url, options) {
  try {
    const res = await fetch(url, options);
    setOffline(false);
    return res;
  } catch (err) {
    if (err.name !== 'AbortError') setOffline(true);
    throw err;
  }
}

const NEEDS_NETWORK_PATHS = ['/auth/login', '/auth/signup', '/auth/forgot-password', '/auth/reset-password'];

// interrupted: the request may have reached the server before the connection
// dropped, so whether a write was saved is unknown -- say so, rather than
// invite a retry that could record the same payment twice.
function offlineMessage(path, isWrite, interrupted) {
  if (NEEDS_NETWORK_PATHS.includes(path)) return t('pwa.needsNetwork');
  if (!isWrite) return t('pwa.cannotLoad');
  return interrupted ? t('pwa.saveInterrupted') : t('pwa.cannotSave');
}

// ── API Client ─────────────────────────────────────────────────────────────────
async function authedFetch(path, options = {}) {
  const method  = (options.method || 'GET').toUpperCase();
  const isWrite = method !== 'GET' && method !== 'HEAD';

  // A write is only sent when the server looks reachable, so "not saved" is a
  // certainty rather than a guess. (Stage 2 will queue it instead.)
  if (isWrite && !(await serverReachable())) {
    throw new OfflineError(offlineMessage(path, isWrite, false));
  }

  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`;

  const send = async () => {
    try {
      return await netFetch(`${API_BASE}${path}`, { ...options, headers });
    } catch (err) {
      if (err.name === 'AbortError') throw err;
      throw new OfflineError(offlineMessage(path, isWrite, true));
    }
  };

  let res = await send();

  // Token expired → try refresh
  if (res.status === 401 && refreshToken) {
    let refreshRes;
    try {
      refreshRes = await netFetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken })
      });
    } catch {
      // The network dropped while renewing. That says nothing about the
      // session, so it is kept; the request itself was refused (401), so
      // nothing was saved.
      throw new OfflineError(offlineMessage(path, isWrite, false));
    }
    if (refreshRes.ok) {
      const data = await refreshRes.json();
      accessToken = data.accessToken;
      localStorage.setItem('rp_access_token', accessToken);
      headers['Authorization'] = `Bearer ${accessToken}`;
      res = await send();
    } else if ([400, 401, 403].includes(refreshRes.status)) {
      // Only the server's verdict on the refresh token ends the session.
      logout();
      return null;
    } else {
      // A 5xx while renewing is server trouble, not a rejected session.
      throw new Error(t('pwa.serverUnavailable'));
    }
  }

  return res;
}

export async function api(path, options = {}) {
  const res = await authedFetch(path, options);
  if (!res) return null;

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || 'Request failed');
  }

  if (res.status === 204) return null;
  return res.json();
}

// For binary responses (e.g. a PDF) that need the same auth/token-refresh
// handling as api() but can't be parsed as JSON.
export async function apiBlob(path) {
  const res = await authedFetch(path);
  if (!res) return null;

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || 'Request failed');
  }

  return res.blob();
}

// ── Toast Notifications ────────────────────────────────────────────────────────
export function toast(message, type = 'success', duration = 3500) {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.animation = 'toast-in 0.25s ease reverse';
    setTimeout(() => el.remove(), 250);
  }, duration);
}

// ── Modal ──────────────────────────────────────────────────────────────────────
const MODAL_CLOSE_MS = 110; // matches --fast in styles.css
let modalCloseTimer = null;
let modalReturnFocus = null;

export function openModal(title, bodyHTML, options = {}) {
  const overlay = document.getElementById('modal-overlay');
  const wasOpen = overlay.style.display !== 'none' && !overlay.classList.contains('is-closing');

  // A close still animating out is cancelled, not left to hide the new dialog.
  clearTimeout(modalCloseTimer);
  overlay.classList.remove('is-closing');

  document.getElementById('modal-title').textContent = title;
  const body = document.getElementById('modal-body');
  body.innerHTML = bodyHTML;

  const modal = document.getElementById('modal');
  modal.className = `modal${options.size === 'lg' ? ' modal-lg' : options.size === 'sm' ? ' modal-sm' : ''}`;

  overlay.style.display = 'flex';
  if (!wasOpen) {
    if (!modalReturnFocus) modalReturnFocus = document.activeElement;
    modal.focus();
  }
  return body;
}

export function closeModal() {
  const overlay = document.getElementById('modal-overlay');
  if (overlay.style.display === 'none') return;

  const finish = () => {
    overlay.style.display = 'none';
    overlay.classList.remove('is-closing');
    document.getElementById('modal-body').innerHTML = '';
  };
  clearTimeout(modalCloseTimer);
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    finish();
  } else {
    overlay.classList.add('is-closing');
    modalCloseTimer = setTimeout(finish, MODAL_CLOSE_MS);
  }

  if (modalReturnFocus?.isConnected) modalReturnFocus.focus();
  modalReturnFocus = null;
}

function isModalOpen() {
  const overlay = document.getElementById('modal-overlay');
  return overlay.style.display !== 'none' && !overlay.classList.contains('is-closing');
}

// Keeps Tab inside the open dialog.
function trapModalFocus(e) {
  const modal = document.getElementById('modal');
  const focusable = [...modal.querySelectorAll('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter(el => !el.disabled && el.offsetParent !== null);
  if (focusable.length === 0) { e.preventDefault(); return; }
  const first = focusable[0];
  const last  = focusable[focusable.length - 1];
  if (!modal.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && (document.activeElement === first || document.activeElement === modal)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

// ── Icons ──────────────────────────────────────────────────────────────────────
// Line icons for view markup, drawn in the same style as the sidebar's.
const ICON_PATHS = {
  plus:    '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  search:  '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  users:   '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  wrench:  '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  file:    '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
  card:    '<rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/>',
  package: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>',
  alert:   '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  check:   '<polyline points="20 6 9 17 4 12"/>'
};

export function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`;
}

// ── Auth ───────────────────────────────────────────────────────────────────────
async function login(email, password) {
  const data = await api('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  });
  accessToken  = data.accessToken;
  refreshToken = data.refreshToken;
  currentUser  = data.user;
  localStorage.setItem('rp_access_token',  accessToken);
  localStorage.setItem('rp_refresh_token', refreshToken);
  saveProfile(data.user);
  return data.user;
}

async function signup(payload) {
  const data = await api('/auth/signup', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
  accessToken  = data.accessToken;
  refreshToken = data.refreshToken;
  currentUser  = data.user;
  localStorage.setItem('rp_access_token',  accessToken);
  localStorage.setItem('rp_refresh_token', refreshToken);
  saveProfile(data.user);
  return data.user;
}

function logout() {
  accessToken  = null;
  refreshToken = null;
  currentUser  = null;
  localStorage.removeItem('rp_access_token');
  localStorage.removeItem('rp_refresh_token');
  localStorage.removeItem(PROFILE_KEY);
  localStorage.removeItem(UI_CONFIG_KEY);
  showLoginScreen();
}

// ── Offline session ────────────────────────────────────────────────────────────
// Enough to draw the app shell without the network: who is signed in (name,
// role, permissions, company name) and the company's labels and language.
// No business data. Cleared on logout. Offline the tokens are never checked,
// which is harmless: the shell holds no data, and the first request after the
// network returns is checked by the server (refreshing or ending the session).
const PROFILE_KEY   = 'rp_profile';
const UI_CONFIG_KEY = 'rp_ui_config';

function saveProfile(user) {
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify(user)); } catch { /* storage full or blocked */ }
}
function readStored(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

// ── Vertical Terminology ──────────────────────────────────────────────────────
// Maps semantic concepts (customer, workOrder, technician, ...) to the active
// vertical's display labels. Defaults below match appliance_repair so the UI is
// correct even before /verticals/config loads (or if it fails).
export let terms = { customer: 'Customer', workOrder: 'Work Order', technician: 'Technician', invoice: 'Invoice', payment: 'Payment', appliance: 'Appliance', category: 'Appliance Category', inventoryItem: 'Part' };

// null until /verticals/config resolves — components should treat null as
// "show everything" (same fail-open default as applyEnabledModules below).
export let enabledModules = null;

function pluralize(label) {
  return label.endsWith('s') ? label : `${label}s`;
}

export function pluralTerm(key) {
  return pluralize(terms[key]);
}

export async function loadVerticalConfig() {
  let cfg = null;
  try {
    cfg = await api('/verticals/config');
    if (cfg) {
      const { language, terminology, enabledModules: modules } = cfg;
      localStorage.setItem(UI_CONFIG_KEY, JSON.stringify({ language, terminology, enabledModules: modules }));
    }
  } catch (err) {
    // Offline: the labels and language last seen for this company. Otherwise
    // keep defaults — nav already shows correct English labels for appliance_repair.
    if (err.offline) cfg = readStored(UI_CONFIG_KEY);
  }
  if (cfg?.terminology) terms = { ...terms, ...cfg.terminology };
  // Offline with nothing saved: keep the language already on screen rather than drop to English.
  await loadLocale(cfg ? cfg.language : (offline ? detectPreAuthLocale() : undefined));
  applyTerminology();
  applyEnabledModules(cfg?.enabledModules);
}

// Maps a vertical config's enabledModules entries to sidebar `data-view` values.
// Not every module has a standalone nav item (e.g. "appliances" is managed
// inline within customers/work orders), so entries with no match are ignored.
const MODULE_TO_VIEW = {
  customers: 'customers', technicians: 'technicians', workOrders: 'workorders',
  inventory: 'inventory', invoices: 'invoices', payments: 'payments',
  reports: 'reports', settings: 'settings'
};

function applyEnabledModules(modules) {
  if (!Array.isArray(modules)) return; // no data yet — leave everything visible
  enabledModules = modules;

  const enabledViews = new Set(
    Object.entries(MODULE_TO_VIEW)
      .filter(([module]) => enabledModules.includes(module))
      .map(([, view]) => view)
  );

  document.querySelectorAll('.nav-item[data-view]').forEach(item => {
    const view = item.getAttribute('data-view');
    if (view === 'dashboard') return; // always available, not a togglable module
    item.style.display = enabledViews.has(view) ? '' : 'none';
  });

  if (currentView && currentView !== 'dashboard' && !enabledViews.has(currentView)) {
    navigateTo('dashboard');
  }
}

function applyTerminology() {
  const labelMap = {
    'nav-label-customers':   pluralize(terms.customer),
    'nav-label-workorders':  pluralize(terms.workOrder),
    'nav-label-technicians': pluralize(terms.technician),
    'nav-label-invoices':    pluralize(terms.invoice),
    'nav-label-payments':    pluralize(terms.payment)
  };
  for (const [id, label] of Object.entries(labelMap)) {
    const el = document.getElementById(id);
    if (el) el.textContent = label;
  }

  viewMeta.customers.title   = labelMap['nav-label-customers'];
  viewMeta.workorders.title  = labelMap['nav-label-workorders'];
  viewMeta.technicians.title = labelMap['nav-label-technicians'];
  viewMeta.invoices.title    = labelMap['nav-label-invoices'];
  viewMeta.payments.title    = labelMap['nav-label-payments'];

  // Non-terminology-concept views (dashboard/inventory/reports/settings) are
  // language-driven, not vertical-driven — refresh their titles from the
  // dictionary here too, since this runs whenever the locale may have changed.
  viewMeta.dashboard.title = t('nav.dashboard');
  viewMeta.inventory.title = t('nav.inventory');
  viewMeta.reports.title   = t('nav.reports');
  viewMeta.settings.title  = t('nav.settings');

  if (currentView && viewMeta[currentView]) {
    document.getElementById('page-title').textContent = viewMeta[currentView].title;
  }

  // The collapsed sidebar shows icons only, so each item also carries its label as a tooltip.
  document.querySelectorAll('.nav-item[data-view]').forEach(item => {
    item.title = viewMeta[item.getAttribute('data-view')]?.title || '';
  });
}

// ── View Registry ──────────────────────────────────────────────────────────────
const viewMeta = {
  dashboard:   { title: t('nav.dashboard'),    module: './components/dashboard.js'   },
  customers:   { title: 'Customers',    module: './components/customers.js'   },
  workorders:  { title: 'Work Orders',  module: './components/workorders.js'  },
  technicians: { title: 'Technicians',  module: './components/technicians.js' },
  inventory:   { title: t('nav.inventory'),    module: './components/inventory.js'   },
  invoices:    { title: 'Invoices',     module: './components/invoices.js'    },
  payments:    { title: 'Payments',     module: './components/payments.js'    },
  reports:     { title: t('nav.reports'),      module: './components/reports.js'     },
  settings:    { title: t('nav.settings'),    module: './components/settings.js'    }
};

let currentView = null;

// params: optional starting filters for the view, e.g. { search: 'INV-2026-0004' }.
export async function navigateTo(viewName, params = {}) {
  if (!viewMeta[viewName]) return;

  // Update nav
  document.querySelectorAll('.nav-item').forEach(item => {
    const active = item.getAttribute('data-view') === viewName;
    item.classList.toggle('active', active);
    if (active) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  });
  document.getElementById('sidebar').classList.remove('mobile-open');

  currentView = viewName;
  document.getElementById('page-title').textContent = viewMeta[viewName].title;

  const content = document.getElementById('main-content');
  content.classList.remove('view-enter');
  content.scrollTop = 0;
  content.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>${t('common.loading')}</p></div>`;

  try {
    const module = await import(viewMeta[viewName].module);
    if (typeof module.render === 'function') {
      await module.render(content, params);
    }
    // Fade the finished view in once per navigation (not on in-view refreshes).
    if (currentView === viewName) content.classList.add('view-enter');
  } catch (err) {
    console.error('View load error:', err);
    content.innerHTML = `
      <div class="card">
        <div class="card-body">
          <div class="alert alert-danger">${t('common.failedToLoadView', { message: escapeHtml(err.message) })}</div>
        </div>
      </div>`;
  }
}

export function getCurrentUser() { return currentUser; }

// ── Formatting Helpers (exported for reuse across views) ───────────────────────
export function formatCurrency(n) {
  return '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// The API sends calendar dates (issue, due, intake, payment dates) as UTC
// midnight. Those are shown as that calendar day; formatting them in the
// viewer's timezone would show the day before anywhere west of Greenwich.
// Real timestamps (created_at and the like) are shown in local time.
const isCalendarDate = (d) => typeof d === 'string' && d.endsWith('T00:00:00.000Z');

// Dates follow the interface language ("8 dic 2026" in Spanish), but always
// with the Gregorian calendar and Latin digits, like amounts: Thai would
// otherwise show the Buddhist year and Arabic its own digits.
function dateLocale() {
  try {
    return new Intl.Locale(locale, { calendar: 'gregory', numberingSystem: 'latn' }).toString();
  } catch {
    return 'en-US';
  }
}

export function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString(dateLocale(), {
    month: 'short', day: 'numeric', year: 'numeric', ...(isCalendarDate(d) ? { timeZone: 'UTC' } : {})
  });
}

// A real timestamp as "2 hours ago" / "hace 2 horas", in the interface language.
export function formatTimeAgo(d) {
  if (!d) return '—';
  const seconds = (new Date(d).getTime() - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(dateLocale(), { numeric: 'auto' });
  const abs = Math.abs(seconds);
  if (abs < 3600)  return rtf.format(Math.round(seconds / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), 'hour');
  return rtf.format(Math.round(seconds / 86400), 'day');
}

// Today (or the given moment) as YYYY-MM-DD in the viewer's own timezone, for date inputs.
export function localIsoDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const HTML_ESCAPE_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => HTML_ESCAPE_MAP[ch]);
}

// A void (or cancelled) invoice keeps its amount_due as history, but nobody
// owes it: show a muted dash instead of a balance, as the PDF does.
export function invoiceBalanceCell(inv) {
  if (inv.status === 'void' || inv.status === 'cancelled') {
    return `<td class="td-mono" style="color:var(--gray-400);">—</td>`;
  }
  return `<td class="td-mono ${inv.amount_due > 0 ? 'priority-urgent' : ''}">${formatCurrency(inv.amount_due)}</td>`;
}

// fallbackLabel: shown when the key has no dictionary entry (a status a company named itself).
export function statusBadge(statusKey, fallbackLabel) {
  const classMap = {
    received: 'badge-blue', diagnosed: 'badge-purple', waiting_parts: 'badge-yellow',
    in_repair: 'badge-cyan', ready: 'badge-green', delivered: 'badge-gray', cancelled: 'badge-red',
    draft: 'badge-gray', sent: 'badge-blue', paid: 'badge-green', partial: 'badge-yellow',
    overdue: 'badge-red', void: 'badge-gray',
  };
  const dictKey = `status.${statusKey}`;
  const translated = resolveKey(dict, dictKey) !== undefined || resolveKey(enDict, dictKey) !== undefined;
  const label = translated ? t(dictKey) : escapeHtml(fallbackLabel ?? statusKey);
  const cls = classMap[statusKey] || 'badge-gray';
  return `<span class="badge ${cls}">${label}</span>`;
}

// Saves rows as a CSV file. Text that a spreadsheet would run as a formula
// (leading = + - @) is prefixed with an apostrophe; real numbers are left alone.
export function downloadCsv(filename, headers, rows) {
  const cell = (v) => {
    let s = String(v ?? '');
    if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers, ...rows].map(row => row.map(cell).join(',')).join('\r\n');
  // The BOM makes Excel read the file as UTF-8.
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// A date from the API as YYYY-MM-DD (for CSV cells).
export function isoDate(d) {
  if (!d) return '';
  return isCalendarDate(d) ? d.slice(0, 10) : localIsoDate(new Date(d));
}

// Payment methods are stored as snake_case enum values.
export function paymentMethodLabel(method) {
  if (method === 'other') return t('invoices.itemTypes.other');
  const key = `invoices.methods.${String(method || '').replace(/_(\w)/g, (_, c) => c.toUpperCase())}`;
  const label = t(key);
  return label === key ? String(method || '').replace(/_/g, ' ') : label;
}

// List views rebuild their whole markup when a search runs, which would drop
// focus out of the search box mid-typing. Call before re-rendering, then call
// the returned function afterwards to put focus (and anything typed) back.
export function holdInputFocus(id) {
  const el = document.activeElement;
  if (!el || el.id !== id) return () => {};
  const value = el.value;
  return (container) => {
    const next = container.querySelector(`#${id}`);
    if (!next) return;
    next.value = value;
    next.focus();
    next.setSelectionRange?.(value.length, value.length);
  };
}

export function priorityBadge(p) {
  const map = { urgent: 'priority-urgent', high: 'priority-high', normal: 'priority-normal', low: 'priority-low' };
  return `<span class="${map[p] || ''}">${p ? t(`common.priority.${p}`) : '—'}</span>`;
}

// ── Screens ────────────────────────────────────────────────────────────────────
const SCREENS = ['login-screen', 'signup-screen', 'forgot-screen', 'reset-screen', 'app-shell'];

let currentScreen = null;

function showScreen(id) {
  for (const screen of SCREENS) {
    document.getElementById(screen).style.display = screen === id ? 'flex' : 'none';
  }
  currentScreen = id;
  document.body.dataset.screen = id;
}

function showLoginScreen() {
  showScreen('login-screen');
}

function showSignupScreen() {
  showScreen('signup-screen');
}

// Token from an emailed reset link (#reset=<token>), held in memory only.
let pendingResetToken = null;

function showAppShell(user) {
  showScreen('app-shell');

  // Populate user info in sidebar
  const initials = `${user.firstName?.[0] || ''}${user.lastName?.[0] || ''}`.toUpperCase();
  document.getElementById('user-avatar').textContent      = initials;
  document.getElementById('user-name').textContent        = `${user.firstName} ${user.lastName}`;
  document.getElementById('user-role').textContent        = user.role.charAt(0).toUpperCase() + user.role.slice(1);
  document.getElementById('topbar-company').textContent   = user.companyName || 'RepairPro';

  // The banner's text is translated, so it waits for the company's language.
  loadVerticalConfig().then(loadSubscription);
  navigateTo('dashboard');
}

// ── Subscription banner ────────────────────────────────────────────────────────
// Everyone sees a lapsed account's read-only notice; only an admin is told
// that a trial is about to end.
const TRIAL_WARNING_DAYS = 7;

async function loadSubscription() {
  const banner = document.getElementById('subscription-banner');
  banner.hidden = true;
  let sub;
  try {
    sub = await api('/subscription');
  } catch { return; }
  if (!sub) return;

  let message = '';
  if (sub.status === 'lapsed') {
    message = t('billing.lapsedBanner');
  } else if (sub.status === 'trial' && sub.daysLeft <= TRIAL_WARNING_DAYS && currentUser?.role === 'admin') {
    message = t('billing.trialBanner', { days: sub.daysLeft });
  }
  if (!message) return;

  // With card payments on, an admin is pointed at Settings; otherwise at whom to contact.
  const canPay = sub.cardPayments && currentUser?.role === 'admin';
  if (!canPay && sub.contactEmail) message += ` ${t('billing.contact', { email: sub.contactEmail })}`;
  banner.textContent = message;
  if (canPay) {
    const link = document.createElement('button');
    link.type = 'button';
    link.className = 'banner-link';
    link.textContent = t('billing.subscribe');
    link.addEventListener('click', () => navigateTo('settings'));
    banner.append(' ', link);
  }
  banner.classList.toggle('is-lapsed', sub.status === 'lapsed');
  banner.hidden = false;
}

// ── Session restore and reconnection ───────────────────────────────────────────
async function restoreSession() {
  try {
    const user = await api('/auth/me');
    if (!user) return; // the server rejected the session; logout() showed sign-in
    currentUser = user;
    // Reconstruct companyName from settings call
    try {
      const s = await api('/settings');
      currentUser.companyName = s.company?.name || 'RepairPro';
    } catch { currentUser.companyName = readStored(PROFILE_KEY)?.companyName || 'RepairPro'; }
    saveProfile(currentUser);
    showAppShell(currentUser);
  } catch (err) {
    // Offline: open the app from the profile saved at the last sign-in. With
    // none saved, the sign-in screen waits; onBackOnline() retries.
    const profile = err.offline ? readStored(PROFILE_KEY) : null;
    if (profile) {
      currentUser = profile;
      showAppShell(profile);
    } else {
      showLoginScreen();
    }
  }
}

// The first answer from the server after an outage. This is where a token
// that expired while offline is dealt with: /auth/me gets a 401, the refresh
// token (30 days) renews it, or the server refuses and the user signs in.
async function onBackOnline() {
  toast(t('pwa.backOnline'));
  checkForUpdate();

  if (currentScreen === 'login-screen' && accessToken) {
    await restoreSession();
    return;
  }
  if (currentScreen !== 'app-shell' || !currentUser) return;

  try {
    const me = await api('/auth/me');
    if (!me) return; // session ended; sign-in screen is showing
    currentUser = { ...currentUser, ...me };
    saveProfile(currentUser);
  } catch { return; }
  await loadVerticalConfig();
  loadSubscription();
  // Reload the view that showed "can't load", unless a dialog is open:
  // re-rendering behind it would not lose its input, but would surprise.
  if (currentView && !isModalOpen()) navigateTo(currentView);
}

// ── Service worker (app shell) ─────────────────────────────────────────────────
// A new version installs in the background and waits; this page keeps
// running on its own version until the user chooses to update, so a lazily
// imported component is never newer than the app.js that imports it.
let swRegistration = null;
let waitingWorker  = null;
let updateRequested = false;
const UPDATE_CHECK_MS = 30 * 60 * 1000;

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  // Without a controller at load, the first controllerchange is the very
  // first install taking over this page, not an update.
  let hadController = !!sw.controller;

  sw.addEventListener('controllerchange', () => {
    if (updateRequested) { location.reload(); return; }
    if (hadController) {
      // Another tab applied the update; this one is still running old code.
      waitingWorker = null;
      document.getElementById('update-banner').hidden = false;
    }
    hadController = true;
  });

  sw.register('/sw.js', { updateViaCache: 'none' }).then(reg => {
    swRegistration = reg;
    if (reg.waiting && sw.controller) offerUpdate(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed' && sw.controller) offerUpdate(worker);
      });
    });
    // A single-page app rarely navigates, so it asks for updates itself.
    setInterval(checkForUpdate, UPDATE_CHECK_MS);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') checkForUpdate();
    });
  }).catch(err => console.warn('Service worker registration failed:', err));
}

function checkForUpdate() {
  if (swRegistration && !offline) swRegistration.update().catch(() => {});
}

function offerUpdate(worker) {
  waitingWorker = worker;
  // Nothing typed on the sign-in screen yet: nothing to lose, update now.
  if (currentScreen === 'login-screen' && !document.getElementById('login-password').value) {
    applyUpdate();
    return;
  }
  document.getElementById('update-banner').hidden = false;
}

function applyUpdate() {
  if (!waitingWorker) { location.reload(); return; }
  updateRequested = true;
  waitingWorker.postMessage('skip-waiting');
}

// ── Bootstrap ──────────────────────────────────────────────────────────────────
// Registering a plain 'DOMContentLoaded' listener here is unsafe: this module
// has a top-level `await` (the en.json dictionary fetch above), so by the time
// execution resumes here, the DOM may already be fully parsed and the event
// may have already fired — a listener attached after the fact never runs,
// silently breaking the entire app (login/signup wiring included). Run
// immediately if the document is already past 'loading', otherwise wait.
function onDomReady(cb) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', cb);
  } else {
    cb();
  }
}

onDomReady(async () => {

  // Pre-auth screens have no company yet, so language comes from a saved
  // preference (set once a user has logged into a company with a language)
  // or the browser's own locale — same fail-open-to-English pattern as
  // everywhere else once a company's real language is known.
  await loadLocale(detectPreAuthLocale());

  // ── Connection state and app-shell updates ───────────────────────────────────
  renderConnectionState();
  if (offline) probeTimer = setInterval(probeServer, PROBE_INTERVAL_MS);
  window.addEventListener('offline', () => setOffline(true));
  window.addEventListener('online', probeServer);
  document.getElementById('update-now-btn').addEventListener('click', applyUpdate);
  registerServiceWorker();

  // ── Login form ───────────────────────────────────────────────────────────────
  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('login-btn');
    const err = document.getElementById('login-error');
    err.style.display = 'none';
    document.getElementById('login-info').style.display = 'none';
    btn.textContent = t('auth.signingIn');
    btn.disabled = true;
    try {
      const user = await login(
        document.getElementById('login-email').value,
        document.getElementById('login-password').value
      );
      showAppShell(user);
    } catch (e) {
      err.textContent  = e.message || t('auth.loginFailed');
      err.style.display = 'block';
    } finally {
      btn.textContent = t('auth.signIn');
      btn.disabled    = false;
    }
  });

  // ── Signup form ──────────────────────────────────────────────────────────────
  document.getElementById('signup-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('signup-btn');
    const err = document.getElementById('signup-error');
    err.style.display = 'none';
    btn.textContent = t('auth.creatingAccount');
    btn.disabled = true;
    try {
      const user = await signup({
        company_name:  document.getElementById('signup-company-name').value,
        first_name:    document.getElementById('signup-first-name').value,
        last_name:     document.getElementById('signup-last-name').value,
        email:         document.getElementById('signup-email').value,
        password:      document.getElementById('signup-password').value,
        business_type: document.getElementById('signup-business-type').value,
        language:      document.getElementById('signup-language').value
      });
      showAppShell(user);
    } catch (e) {
      err.textContent  = e.message || t('auth.signupFailed');
      err.style.display = 'block';
    } finally {
      btn.textContent = t('auth.createAccount');
      btn.disabled    = false;
    }
  });

  // ── Login/signup screen toggle ───────────────────────────────────────────────
  document.getElementById('show-signup-link').addEventListener('click', (e) => {
    e.preventDefault();
    showSignupScreen();
  });
  document.getElementById('show-login-link').addEventListener('click', (e) => {
    e.preventDefault();
    showLoginScreen();
  });
  document.getElementById('show-forgot-link').addEventListener('click', (e) => {
    e.preventDefault();
    document.getElementById('forgot-email').value = document.getElementById('login-email').value;
    document.getElementById('forgot-info').style.display  = 'none';
    document.getElementById('forgot-error').style.display = 'none';
    showScreen('forgot-screen');
  });
  document.querySelectorAll('.back-to-login-link').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      pendingResetToken = null;
      showLoginScreen();
    });
  });

  // ── Forgot password form ─────────────────────────────────────────────────────
  document.getElementById('forgot-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn  = document.getElementById('forgot-btn');
    const info = document.getElementById('forgot-info');
    const err  = document.getElementById('forgot-error');
    info.style.display = 'none';
    err.style.display  = 'none';
    btn.disabled = true;
    try {
      await api('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: document.getElementById('forgot-email').value })
      });
      info.textContent   = t('auth.resetLinkSent');
      info.style.display = 'block';
    } catch (e) {
      err.textContent   = e.message;
      err.style.display = 'block';
    } finally {
      btn.disabled = false;
    }
  });

  // ── Reset password form ──────────────────────────────────────────────────────
  document.getElementById('reset-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('reset-btn');
    const err = document.getElementById('reset-error');
    const password = document.getElementById('reset-password').value;
    err.style.display = 'none';
    if (password !== document.getElementById('reset-password-confirm').value) {
      err.textContent   = t('auth.passwordsDontMatch');
      err.style.display = 'block';
      return;
    }
    btn.disabled = true;
    try {
      await api('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: pendingResetToken, password })
      });
      pendingResetToken = null;
      e.target.reset();
      document.getElementById('login-password').value = '';
      const info = document.getElementById('login-info');
      info.textContent   = t('auth.passwordUpdated');
      info.style.display = 'block';
      showLoginScreen();
    } catch (e) {
      err.textContent   = e.message;
      err.style.display = 'block';
    } finally {
      btn.disabled = false;
    }
  });

  // ── Logout ───────────────────────────────────────────────────────────────────
  document.getElementById('logout-btn').addEventListener('click', () => {
    api('/auth/logout', { method: 'POST' }).catch(() => {});
    logout();
  });

  // ── Change password (sidebar user block) ─────────────────────────────────────
  // Lives here rather than in Settings because every role can reach the
  // sidebar, while Settings needs a permission most staff roles don't have.
  function openChangePasswordForm() {
    const body = openModal(t('auth.changePassword'), `
      <div class="form-group"><label class="form-label">${t('auth.currentPassword')}</label>
        <input class="form-input" type="password" id="cp-current" autocomplete="current-password"></div>
      <div class="form-group"><label class="form-label">${t('auth.newPassword')}</label>
        <input class="form-input" type="password" id="cp-new" autocomplete="new-password">
        <div class="form-hint">${t('auth.passwordHint')}</div></div>
      <div class="form-group"><label class="form-label">${t('auth.confirmPassword')}</label>
        <input class="form-input" type="password" id="cp-confirm" autocomplete="new-password"></div>
      <div class="modal-footer">
        <button class="btn btn-secondary" id="cp-cancel">${t('common.cancel')}</button>
        <button class="btn btn-primary" id="cp-save">${t('common.save')}</button>
      </div>
    `, { size: 'sm' });

    body.querySelector('#cp-cancel').addEventListener('click', closeModal);
    body.querySelector('#cp-save').addEventListener('click', async () => {
      const current  = body.querySelector('#cp-current').value;
      const next     = body.querySelector('#cp-new').value;
      if (next !== body.querySelector('#cp-confirm').value) { toast(t('auth.passwordsDontMatch'), 'error'); return; }
      try {
        const data = await api('/auth/change-password', {
          method: 'POST',
          body: JSON.stringify({ current_password: current, new_password: next })
        });
        // The server rotated this session's tokens along with the password.
        accessToken  = data.accessToken;
        refreshToken = data.refreshToken;
        localStorage.setItem('rp_access_token',  accessToken);
        localStorage.setItem('rp_refresh_token', refreshToken);
        toast(t('auth.passwordChanged'));
        closeModal();
      } catch (err) { toast(err.message, 'error'); }
    });
  }
  const sidebarUser = document.getElementById('sidebar-user');
  sidebarUser.addEventListener('click', openChangePasswordForm);
  sidebarUser.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openChangePasswordForm(); }
  });

  document.getElementById('theme-toggle').addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    localStorage.setItem('rp_theme', next);
    applyTheme(next);
  });

  // ── Sidebar nav ──────────────────────────────────────────────────────────────
  document.querySelectorAll('.nav-item[data-view]').forEach(item => {
    item.addEventListener('click', (e) => {
      e.preventDefault();
      navigateTo(item.getAttribute('data-view'));
    });
  });

  // ── Sidebar toggle ───────────────────────────────────────────────────────────
  document.getElementById('sidebar-toggle').addEventListener('click', () => {
    const sidebar = document.getElementById('sidebar');
    if (window.innerWidth <= 768) {
      sidebar.classList.toggle('mobile-open');
    } else {
      sidebar.classList.toggle('collapsed');
    }
  });

  // ── Global search (title bar) ────────────────────────────────────────────────
  // Runs the three list endpoints' own search in parallel, so results respect
  // the caller's permissions and company exactly as those views do.
  {
    const box   = document.getElementById('global-search');
    const input = document.getElementById('global-search-input');
    const panel = document.getElementById('global-search-results');
    let timer, requestId = 0, results = [], active = -1;

    const close = () => { panel.hidden = true; results = []; active = -1; };
    const setActive = (i) => {
      active = i;
      panel.querySelectorAll('.search-result').forEach((el, n) => el.classList.toggle('active', n === i));
    };
    const pick = (i) => {
      const hit = results[i];
      if (!hit) return;
      input.value = '';
      close();
      input.blur();
      navigateTo(hit.view, { search: hit.search });
    };

    async function run(q) {
      const mine = ++requestId;
      const on   = (module) => !enabledModules || enabledModules.includes(module);
      const list = (url) => api(url).then(r => r?.data || []).catch(() => []);
      const e    = encodeURIComponent(q);
      const [customers, orders, invoices] = await Promise.all([
        on('customers')  ? list(`/customers?search=${e}&limit=5`)   : [],
        on('workOrders') ? list(`/work-orders?search=${e}&limit=5`) : [],
        on('invoices')   ? list(`/invoices?search=${e}&limit=5`)    : []
      ]);
      if (mine !== requestId) return; // a newer search is already under way
      if (offline) {
        results = [];
        panel.innerHTML = `<div class="search-empty">${escapeHtml(t('pwa.cannotLoad'))}</div>`;
        panel.hidden = false;
        return;
      }

      const groups = [
        [pluralTerm('customer'),  customers.map(c => ({ view: 'customers',  search: c.last_name,      primary: `${c.first_name} ${c.last_name}`, secondary: c.phone || c.email || '' }))],
        [pluralTerm('workOrder'), orders.map(o    => ({ view: 'workorders', search: o.order_number,   primary: o.order_number,   secondary: o.customer_name }))],
        [pluralTerm('invoice'),   invoices.map(i  => ({ view: 'invoices',   search: i.invoice_number, primary: i.invoice_number, secondary: i.customer_name }))]
      ].filter(([, hits]) => hits.length);

      results = groups.flatMap(([, hits]) => hits);
      let n = 0;
      panel.innerHTML = results.length === 0
        ? `<div class="search-empty">${t('nav.noResults')}</div>`
        : groups.map(([label, hits]) => `
            <div class="search-group">${escapeHtml(label)}</div>
            ${hits.map(hit => `
              <button type="button" class="search-result" data-index="${n++}">
                <span class="search-result-primary">${escapeHtml(hit.primary)}</span>
                <span class="search-result-secondary">${escapeHtml(hit.secondary)}</span>
              </button>`).join('')}`).join('');
      panel.hidden = false;
      active = -1;
    }

    input.addEventListener('input', () => {
      clearTimeout(timer);
      const q = input.value.trim();
      if (q.length < 2) { requestId++; close(); return; }
      timer = setTimeout(() => run(q), 250);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' && results.length) { e.preventDefault(); setActive((active + 1) % results.length); }
      else if (e.key === 'ArrowUp' && results.length) { e.preventDefault(); setActive((active - 1 + results.length) % results.length); }
      else if (e.key === 'Enter') { e.preventDefault(); pick(active >= 0 ? active : 0); }
      else if (e.key === 'Escape') { e.stopPropagation(); input.value = ''; requestId++; close(); input.blur(); }
    });
    panel.addEventListener('click', (e) => {
      const hit = e.target.closest('.search-result');
      if (hit) pick(Number(hit.dataset.index));
    });
    document.addEventListener('click', (e) => { if (!box.contains(e.target)) close(); });
    // Ctrl+K (or Cmd+K) jumps to the search box from anywhere in the app.
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && document.getElementById('app-shell').style.display !== 'none') {
        e.preventDefault();
        input.focus();
        input.select();
      }
    });
  }

  document.getElementById('sidebar-scrim').addEventListener('click', () => {
    document.getElementById('sidebar').classList.remove('mobile-open');
  });

  // ── Modal close ──────────────────────────────────────────────────────────────
  document.getElementById('modal-close').addEventListener('click', closeModal);
  document.getElementById('modal-overlay').addEventListener('click', (e) => {
    if (e.target === document.getElementById('modal-overlay')) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (isModalOpen()) closeModal();
      else document.getElementById('sidebar').classList.remove('mobile-open');
    } else if (e.key === 'Tab' && isModalOpen()) {
      trapModalFocus(e);
    }
  });

  // ── Emailed reset link ────────────────────────────────────────────────────────
  // Takes priority over any existing session. The token is lifted out of the
  // URL straight away so it doesn't linger in the address bar or history.
  function openResetLink() {
    const resetMatch = location.hash.match(/^#reset=(.+)$/);
    if (!resetMatch) return false;
    pendingResetToken = resetMatch[1];
    history.replaceState(null, '', location.pathname + location.search);
    showScreen('reset-screen');
    return true;
  }
  // Opening the link in a tab that already has the app loaded only changes
  // the fragment -- no page load, so the bootstrap check below never runs.
  window.addEventListener('hashchange', openResetLink);
  if (openResetLink()) return;

  // The pricing page's "Start free trial" link lands here.
  const wantsSignup = location.hash === '#signup';
  if (wantsSignup) history.replaceState(null, '', location.pathname + location.search);

  // ── Check existing session ────────────────────────────────────────────────────
  if (accessToken && !wantsSignup) {
    await restoreSession();
  } else if (wantsSignup) {
    showSignupScreen();
  } else {
    showLoginScreen();
  }
});
