/**
 * RepairPro - Main Application Controller
 * SPA router, auth state, API client, global utilities
 */

// ── API Base URL ───────────────────────────────────────────────────────────────
const API_BASE = 'http://localhost:3001/api';

// ── Auth State ─────────────────────────────────────────────────────────────────
let currentUser  = null;
let accessToken  = localStorage.getItem('rp_access_token');
let refreshToken = localStorage.getItem('rp_refresh_token');

// ── API Client ─────────────────────────────────────────────────────────────────
export async function api(path, options = {}) {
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
        return;
      }
    } catch {
      logout();
      return;
    }
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || 'Request failed');
  }

  if (res.status === 204) return null;
  return res.json();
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

async function loadVerticalConfig() {
  let cfg = null;
  try {
    cfg = await api('/verticals/config');
    terms = { ...terms, ...cfg.terminology };
  } catch {
    // Keep defaults — nav already shows correct English labels for appliance_repair.
  }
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

  if (currentView && viewMeta[currentView]) {
    document.getElementById('page-title').textContent = viewMeta[currentView].title;
  }
}

// ── View Registry ──────────────────────────────────────────────────────────────
const viewMeta = {
  dashboard:   { title: 'Dashboard',    module: './components/dashboard.js'   },
  customers:   { title: 'Customers',    module: './components/customers.js'   },
  workorders:  { title: 'Work Orders',  module: './components/workorders.js'  },
  technicians: { title: 'Technicians',  module: './components/technicians.js' },
  inventory:   { title: 'Inventory',    module: './components/inventory.js'   },
  invoices:    { title: 'Invoices',     module: './components/invoices.js'    },
  payments:    { title: 'Payments',     module: './components/payments.js'    },
  reports:     { title: 'Reports',      module: './components/reports.js'     },
  settings:    { title: 'Settings',     module: './components/settings.js'    }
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
  content.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>Loading…</p></div>`;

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
          <div class="alert alert-danger">Failed to load view: ${err.message}</div>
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

export function statusBadge(statusKey) {
  const map = {
    received:      ['badge-blue',   'Received'],
    diagnosed:     ['badge-purple', 'Diagnosed'],
    waiting_parts: ['badge-yellow', 'Waiting Parts'],
    in_repair:     ['badge-cyan',   'In Repair'],
    ready:         ['badge-green',  'Ready'],
    delivered:     ['badge-gray',   'Delivered'],
    cancelled:     ['badge-red',    'Cancelled'],
    draft:         ['badge-gray',   'Draft'],
    sent:          ['badge-blue',   'Sent'],
    paid:          ['badge-green',  'Paid'],
    partial:       ['badge-yellow', 'Partial'],
    overdue:       ['badge-red',    'Overdue'],
    void:          ['badge-gray',   'Void'],
  };
  const [cls, label] = map[statusKey] || ['badge-gray', statusKey];
  return `<span class="badge ${cls}">${label}</span>`;
}

export function priorityBadge(p) {
  const map = { urgent: 'priority-urgent', high: 'priority-high', normal: 'priority-normal', low: 'priority-low' };
  return `<span class="${map[p] || ''}">${p ? p.charAt(0).toUpperCase() + p.slice(1) : '—'}</span>`;
}

// ── Screens ────────────────────────────────────────────────────────────────────
function showLoginScreen() {
  document.getElementById('login-screen').style.display  = 'flex';
  document.getElementById('signup-screen').style.display = 'none';
  document.getElementById('app-shell').style.display     = 'none';
}

function showSignupScreen() {
  document.getElementById('login-screen').style.display  = 'none';
  document.getElementById('signup-screen').style.display = 'flex';
  document.getElementById('app-shell').style.display     = 'none';
}

function showAppShell(user) {
  document.getElementById('login-screen').style.display  = 'none';
  document.getElementById('app-shell').style.display     = 'flex';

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
document.addEventListener('DOMContentLoaded', async () => {

  // ── Login form ───────────────────────────────────────────────────────────────
  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('login-btn');
    const err = document.getElementById('login-error');
    err.style.display = 'none';
    btn.textContent = 'Signing in…';
    btn.disabled = true;
    try {
      const user = await login(
        document.getElementById('login-email').value,
        document.getElementById('login-password').value
      );
      showAppShell(user);
    } catch (e) {
      err.textContent  = e.message || 'Login failed.';
      err.style.display = 'block';
    } finally {
      btn.textContent = 'Sign In';
      btn.disabled    = false;
    }
  });

  // ── Signup form ──────────────────────────────────────────────────────────────
  document.getElementById('signup-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('signup-btn');
    const err = document.getElementById('signup-error');
    err.style.display = 'none';
    btn.textContent = 'Creating account…';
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
      err.textContent  = e.message || 'Signup failed.';
      err.style.display = 'block';
    } finally {
      btn.textContent = 'Create Account';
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

  // ── Logout ───────────────────────────────────────────────────────────────────
  document.getElementById('logout-btn').addEventListener('click', () => {
    api('/auth/logout', { method: 'POST' }).catch(() => {});
    logout();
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
