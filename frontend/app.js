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

// ── Auth State ─────────────────────────────────────────────────────────────────
let currentUser  = null;
let accessToken  = localStorage.getItem('rp_access_token');
let refreshToken = localStorage.getItem('rp_refresh_token');

// ── API Client ─────────────────────────────────────────────────────────────────
async function authedFetch(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`;

  let res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  // Token expired → try refresh
  if (res.status === 401 && refreshToken) {
    try {
      const refreshRes = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken })
      });
      if (refreshRes.ok) {
        const data = await refreshRes.json();
        accessToken = data.accessToken;
        localStorage.setItem('rp_access_token', accessToken);
        headers['Authorization'] = `Bearer ${accessToken}`;
        res = await fetch(`${API_BASE}${path}`, { ...options, headers });
      } else {
        logout();
        return null;
      }
    } catch {
      logout();
      return null;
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
export function openModal(title, bodyHTML, options = {}) {
  document.getElementById('modal-title').textContent = title;
  const body = document.getElementById('modal-body');
  body.innerHTML = bodyHTML;

  const modal = document.getElementById('modal');
  modal.className = `modal${options.size === 'lg' ? ' modal-lg' : options.size === 'sm' ? ' modal-sm' : ''}`;

  document.getElementById('modal-overlay').style.display = 'flex';
  return body;
}

export function closeModal() {
  document.getElementById('modal-overlay').style.display = 'none';
  document.getElementById('modal-body').innerHTML = '';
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
  return data.user;
}

function logout() {
  accessToken  = null;
  refreshToken = null;
  currentUser  = null;
  localStorage.removeItem('rp_access_token');
  localStorage.removeItem('rp_refresh_token');
  showLoginScreen();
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
    terms = { ...terms, ...cfg.terminology };
  } catch {
    // Keep defaults — nav already shows correct English labels for appliance_repair.
  }
  await loadLocale(cfg?.language);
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

export async function navigateTo(viewName) {
  if (!viewMeta[viewName]) return;

  // Update nav
  document.querySelectorAll('.nav-item').forEach(item => {
    item.classList.toggle('active', item.getAttribute('data-view') === viewName);
  });

  currentView = viewName;
  document.getElementById('page-title').textContent = viewMeta[viewName].title;

  const content = document.getElementById('main-content');
  content.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>${t('common.loading')}</p></div>`;

  try {
    const module = await import(viewMeta[viewName].module);
    if (typeof module.render === 'function') {
      await module.render(content);
    }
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

export function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

const HTML_ESCAPE_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => HTML_ESCAPE_MAP[ch]);
}

export function statusBadge(statusKey) {
  const classMap = {
    received: 'badge-blue', diagnosed: 'badge-purple', waiting_parts: 'badge-yellow',
    in_repair: 'badge-cyan', ready: 'badge-green', delivered: 'badge-gray', cancelled: 'badge-red',
    draft: 'badge-gray', sent: 'badge-blue', paid: 'badge-green', partial: 'badge-yellow',
    overdue: 'badge-red', void: 'badge-gray',
  };
  const dictKey = `status.${statusKey}`;
  const translated = resolveKey(dict, dictKey) !== undefined || resolveKey(enDict, dictKey) !== undefined;
  const label = translated ? t(dictKey) : statusKey;
  const cls = classMap[statusKey] || 'badge-gray';
  return `<span class="badge ${cls}">${label}</span>`;
}

export function priorityBadge(p) {
  const map = { urgent: 'priority-urgent', high: 'priority-high', normal: 'priority-normal', low: 'priority-low' };
  return `<span class="${map[p] || ''}">${p ? t(`common.priority.${p}`) : '—'}</span>`;
}

// ── Screens ────────────────────────────────────────────────────────────────────
const SCREENS = ['login-screen', 'signup-screen', 'forgot-screen', 'reset-screen', 'app-shell'];

function showScreen(id) {
  for (const screen of SCREENS) {
    document.getElementById(screen).style.display = screen === id ? 'flex' : 'none';
  }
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

  loadVerticalConfig();
  navigateTo('dashboard');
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
      <div class="modal-footer" style="margin:0 -24px -24px;padding:16px 24px;">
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

  // ── Modal close ──────────────────────────────────────────────────────────────
  document.getElementById('modal-close').addEventListener('click', closeModal);
  document.getElementById('modal-overlay').addEventListener('click', (e) => {
    if (e.target === document.getElementById('modal-overlay')) closeModal();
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

  // ── Check existing session ────────────────────────────────────────────────────
  if (accessToken) {
    try {
      const user = await api('/auth/me');
      currentUser = user;
      // Reconstruct companyName from settings call
      try {
        const s = await api('/settings');
        currentUser.companyName = s.company?.name || 'RepairPro';
      } catch { currentUser.companyName = 'RepairPro'; }
      showAppShell(currentUser);
    } catch {
      showLoginScreen();
    }
  } else {
    showLoginScreen();
  }
});
