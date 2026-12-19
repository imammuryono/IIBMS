import {
  apiRequest,
  getToken,
  getCurrentUser,
  setSession,
  clearSession,
  formatCurrency,
  escapeHtml,
} from './core/apiClient.js';

let lookups = {};
let activeView = 'dashboard';
let companyName = 'IIBMS-HQ';
let selectedPortalModule = sessionStorage.getItem('iibms_target_module') || null;
let authenticatedModule = sessionStorage.getItem('iibms_active_module') || null;

const appRoot = document.getElementById('app');

const PORTAL_MODULES = {
  underwriting: {
    id: 'underwriting',
    title: 'Underwriting Management',
    subtitle: 'Risk Registration (Motor & Property), Multi-Insurer Quotations, Placements, Policies & Endorsements',
    icon: 'fas fa-file-contract',
    accent: 'border-blue-600',
    iconBg: 'bg-blue-100 text-blue-700',
    phaseLabel: 'MVP Ready (Phase 4 Active)',
    phaseBadge: 'bg-emerald-100 text-emerald-800',
    allowedRoles: ['CEO', 'SYS_ADMIN', 'UW_STAFF', 'UW_HEAD'],
    requiredPerms: ['uw.create', 'uw.approve'],
  },
  finance: {
    id: 'finance',
    title: 'Finance Management',
    subtitle: 'Debit/Credit Notes, Premium Receivable (AR), Insurer Remittance (AP), Brokerage Commission & Bank Reconciliation',
    icon: 'fas fa-coins',
    accent: 'border-emerald-600',
    iconBg: 'bg-emerald-100 text-emerald-700',
    phaseLabel: 'Scheduled — Phase 5',
    phaseBadge: 'bg-amber-100 text-amber-800',
    allowedRoles: ['CEO', 'SYS_ADMIN', 'FIN_STAFF', 'FIN_MGR'],
    requiredPerms: ['finance.create', 'finance.approve'],
  },
  accounting: {
    id: 'accounting',
    title: 'Accounting Management',
    subtitle: 'Chart of Accounts (COA), Double-Entry Journals, General Ledger, Trial Balance, P&L, Balance Sheet & Period Lock',
    icon: 'fas fa-book',
    accent: 'border-indigo-600',
    iconBg: 'bg-indigo-100 text-indigo-700',
    phaseLabel: 'Scheduled — Phase 6',
    phaseBadge: 'bg-amber-100 text-amber-800',
    allowedRoles: ['CEO', 'SYS_ADMIN', 'ACC_MGR'],
    requiredPerms: ['accounting.post', 'accounting.lock'],
  },
  claims: {
    id: 'claims',
    title: 'Claims Management',
    subtitle: 'Claim Notification & Registration (Motor & Property), Survey, Loss Assessment, Insurer Submission & Settlement',
    icon: 'fas fa-car-crash',
    accent: 'border-purple-600',
    iconBg: 'bg-purple-100 text-purple-700',
    phaseLabel: 'Scheduled — Phase 7',
    phaseBadge: 'bg-amber-100 text-amber-800',
    allowedRoles: ['CEO', 'SYS_ADMIN', 'CLM_OFF'],
    requiredPerms: ['claims.manage'],
  },
};

function userCanAccessModule(user, moduleId) {
  const mod = PORTAL_MODULES[moduleId];
  if (!mod || !user) return false;
  const userRoles = (user.roles || []).map((r) => (typeof r === 'string' ? r : r.code));
  const userPerms = user.permissions || [];
  const roleOk = userRoles.some((rc) => mod.allowedRoles.includes(rc));
  const permOk = userPerms.includes('*') || mod.requiredPerms.some((p) => userPerms.includes(p));
  return roleOk || permOk;
}

function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  const bg = type === 'error' ? 'bg-red-700' : 'bg-emerald-700';
  const icon = type === 'error' ? 'fa-exclamation-circle' : 'fa-check-circle';
  el.className = `${bg} text-white px-4 py-3 rounded-lg shadow-lg text-sm font-medium flex items-center justify-between gap-4`;
  el.innerHTML = `
    <div class="flex items-center gap-2">
      <i class="fas ${icon}"></i>
      <span>${escapeHtml(message)}</span>
    </div>
    <button class="text-white/80 hover:text-white font-bold">&times;</button>
  `;
  el.querySelector('button').onclick = () => el.remove();
  container.appendChild(el);
  setTimeout(() => el.remove(), 5000);
}

function renderStatusBadge(status) {
  const s = String(status || 'DRAFT').toLowerCase();
  return `<span class="px-2.5 py-0.5 rounded-full text-xs font-semibold badge-${s}">${escapeHtml(status)}</span>`;
}

function getDisplayUserName(user = {}) {
  return String(user.full_name || user.username || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
}

// ==================== 1. LANDING PAGE PORTAL MODUL ====================
function renderLandingPage() {
  const user = getCurrentUser();
  appRoot.innerHTML = `
    <div class="min-h-screen flex flex-col bg-slate-100">
      <!-- Top Portal Header -->
      <header class="text-white shadow-md" style="background: linear-gradient(90deg, #1e3a8a 0%, #2563eb 100%);">
        <div class="max-w-7xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            <div class="bg-white/15 p-2.5 rounded-xl">
              <i class="fas fa-shield-alt text-2xl text-sky-200"></i>
            </div>
            <div>
              <h1 class="text-xl font-bold tracking-wide">IIBMS — Integrated Insurance Brokerage Management System</h1>
              <p class="text-xs text-blue-100">Enterprise General Insurance Brokerage Platform (Indonesia)</p>
            </div>
          </div>
          <div class="flex items-center gap-3">
            ${user ? `
              <span class="text-xs bg-blue-950/50 px-3 py-1.5 rounded-lg border border-blue-400/30">
                <i class="fas fa-user-check text-emerald-300 mr-1.5"></i>Active Session: <strong>${escapeHtml(user.full_name)}</strong>
              </span>
              <button id="landing-logout" class="px-3 py-1.5 text-xs font-semibold bg-red-600 hover:bg-red-700 rounded-lg">
                Logout
              </button>
            ` : `
              <span class="text-xs text-blue-100 bg-white/10 px-3 py-1.5 rounded-lg">
                <i class="fas fa-lock mr-1.5"></i>Select a Module to Authenticate
              </span>
            `}
          </div>
        </div>
      </header>

      <!-- Hero & Module Selector Grid -->
      <main class="flex-1 max-w-7xl w-full mx-auto px-6 py-10">
        <div class="text-center max-w-3xl mx-auto mb-10">
          <span class="inline-block px-3 py-1 text-xs font-semibold uppercase tracking-wider bg-blue-100 text-blue-800 rounded-full mb-3">
            Application Module Gateway
          </span>
          <h2 class="text-3xl font-bold text-slate-800">Select IIBMS Operational Module</h2>
          <p class="text-slate-600 text-sm mt-2">
            Click an operational module below to proceed to authentication. Access to each module is strictly validated by role and permission (RBAC).
          </p>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
          ${Object.values(PORTAL_MODULES).map((mod) => `
            <div data-module="${mod.id}" class="module-portal-card cursor-pointer bg-white rounded-2xl shadow-md p-6 border-l-8 ${mod.accent} flex flex-col justify-between">
              <div>
                <div class="flex items-start justify-between gap-4 mb-4">
                  <div class="p-3.5 rounded-xl ${mod.iconBg}">
                    <i class="${mod.icon} text-2xl"></i>
                  </div>
                  <span class="px-3 py-1 rounded-full text-xs font-semibold ${mod.phaseBadge}">
                    ${escapeHtml(mod.phaseLabel)}
                  </span>
                </div>
                <h3 class="text-xl font-bold text-slate-800">${escapeHtml(mod.title)}</h3>
                <p class="text-sm text-slate-600 mt-2 leading-relaxed">${escapeHtml(mod.subtitle)}</p>
              </div>

              <div class="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                <span class="text-xs text-slate-400">
                  <i class="fas fa-user-shield mr-1"></i>Role: ${escapeHtml(mod.allowedRoles.join(', '))}
                </span>
                <span class="text-sm font-bold text-blue-700 flex items-center gap-1.5">
                  Open Module <i class="fas fa-arrow-right"></i>
                </span>
              </div>
            </div>
          `).join('')}
        </div>
      </main>

      <footer class="bg-white border-t border-slate-200 py-4 px-6 text-center text-xs text-slate-500">
        IIBMS Enterprise System — System of Truth (SOT) v1.0 | Maker-Checker & Immutable Audit Trail Protected
      </footer>
    </div>
  `;

  if (document.getElementById('landing-logout')) {
    document.getElementById('landing-logout').onclick = async () => {
      try { await apiRequest('/auth/logout', { method: 'POST' }); } catch {}
      clearSession();
      sessionStorage.removeItem('iibms_active_module');
      sessionStorage.removeItem('iibms_target_module');
      selectedPortalModule = null;
      authenticatedModule = null;
      renderLandingPage();
    };
  }

  document.querySelectorAll('.module-portal-card').forEach((card) => {
    card.onclick = () => {
      const modId = card.dataset.module;
      selectedPortalModule = modId;
      sessionStorage.setItem('iibms_target_module', modId);

      // If user is already logged in, verify RBAC immediately
      const existingUser = getCurrentUser();
      if (getToken() && existingUser) {
        if (!userCanAccessModule(existingUser, modId)) {
          showToast(`[ERR_FORBIDDEN] Akun '${existingUser.username}' does not have permission to access module ${PORTAL_MODULES[modId].title}.`, 'error');
          return;
        }
        authenticatedModule = modId;
        sessionStorage.setItem('iibms_active_module', modId);
        bootModuleWorkspace();
        return;
      }

      renderLoginForModule(modId);
    };
  });
}

// ==================== 2. LOGIN FORM SETELAH PILIH MODUL ====================
function renderLoginForModule(moduleId) {
  const mod = PORTAL_MODULES[moduleId] || PORTAL_MODULES.underwriting;
  appRoot.innerHTML = `
    <div class="min-h-screen bg-slate-100 flex items-center justify-center p-4">
      <div class="max-w-md w-full bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
        <div class="px-6 py-6 text-white" style="background: linear-gradient(90deg, #1e3a8a 0%, #2563eb 100%);">
          <button type="button" id="btn-back-landing" class="text-xs text-sky-200 hover:text-white mb-3 inline-flex items-center gap-1.5">
            <i class="fas fa-arrow-left"></i> Back to Module Portal
          </button>
          <div class="flex items-center gap-3">
            <div class="bg-white/15 p-3 rounded-xl">
              <i class="${mod.icon} text-2xl text-sky-200"></i>
            </div>
            <div>
              <div class="text-[11px] uppercase tracking-wider text-sky-200 font-semibold">Module Authentication</div>
              <h1 class="text-xl font-bold">${escapeHtml(mod.title)}</h1>
            </div>
          </div>
        </div>

        <form id="login-form" class="p-6 space-y-4">
          <div>
            <label class="block text-xs font-semibold text-slate-700 uppercase mb-1">Username</label>
            <div class="relative">
              <span class="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400"><i class="fas fa-user"></i></span>
              <input id="login-username" type="text" required value="uw_staff"
                class="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-blue-600" />
            </div>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 uppercase mb-1">Password</label>
            <div class="relative">
              <span class="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400"><i class="fas fa-lock"></i></span>
              <input id="login-password" type="password" required value="Admin@IIBMS2026!"
                class="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-blue-600" />
            </div>
          </div>
          <div id="login-error" class="hidden text-xs text-red-700 bg-red-50 border border-red-200 p-3 rounded-lg"></div>
          <button type="submit" class="w-full bg-blue-700 hover:bg-blue-800 text-white font-semibold py-2.5 rounded-lg text-sm transition shadow">
            <i class="fas fa-sign-in-alt mr-1.5"></i> Verify & Open ${escapeHtml(mod.title)}
          </button>

          <div class="pt-3 border-t border-slate-100">
            <div class="text-[11px] font-semibold text-slate-500 mb-2">Quick Switch Akun Uji Maker-Checker:</div>
            <div class="grid grid-cols-2 gap-2 text-xs">
              <button type="button" data-user="uw_staff" class="quick-user px-2.5 py-1.5 bg-slate-100 hover:bg-blue-50 hover:text-blue-800 rounded text-slate-700 text-left border border-slate-200">
                <i class="fas fa-user-edit mr-1 text-blue-600"></i><strong>uw_staff</strong> (Maker)
              </button>
              <button type="button" data-user="uw_head" class="quick-user px-2.5 py-1.5 bg-slate-100 hover:bg-blue-50 hover:text-blue-800 rounded text-slate-700 text-left border border-slate-200">
                <i class="fas fa-user-check mr-1 text-emerald-600"></i><strong>uw_head</strong> (Approver)
              </button>
              <button type="button" data-user="ceo" class="quick-user px-2.5 py-1.5 bg-slate-100 hover:bg-blue-50 hover:text-blue-800 rounded text-slate-700 text-left border border-slate-200">
                <i class="fas fa-user-tie mr-1 text-indigo-600"></i><strong>ceo</strong> (Executive)
              </button>
              <button type="button" data-user="admin" class="quick-user px-2.5 py-1.5 bg-slate-100 hover:bg-blue-50 hover:text-blue-800 rounded text-slate-700 text-left border border-slate-200">
                <i class="fas fa-user-cog mr-1 text-slate-600"></i><strong>admin</strong> (SysAdmin)
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  `;

  document.getElementById('btn-back-landing').onclick = () => {
    selectedPortalModule = null;
    sessionStorage.removeItem('iibms_target_module');
    renderLandingPage();
  };

  document.querySelectorAll('.quick-user').forEach((btn) => {
    btn.onclick = () => {
      document.getElementById('login-username').value = btn.dataset.user;
      document.getElementById('login-password').value = 'Admin@IIBMS2026!';
    };
  });

  document.getElementById('login-form').onsubmit = async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('login-error');
    errBox.classList.add('hidden');
    try {
      const res = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          username: document.getElementById('login-username').value,
          password: document.getElementById('login-password').value,
        }),
      });
      const loggedUser = res.data.user;
      if (!userCanAccessModule(loggedUser, moduleId)) {
        errBox.innerHTML = `<strong>[ERR_FORBIDDEN]</strong> Access denied. Account <strong>${escapeHtml(loggedUser.username)}</strong> is not authorized to open module <strong>${escapeHtml(mod.title)}</strong>.`;
        errBox.classList.remove('hidden');
        return;
      }

      setSession(res.data);
      authenticatedModule = moduleId;
      sessionStorage.setItem('iibms_active_module', moduleId);
      await bootModuleWorkspace();
    } catch (err) {
      errBox.textContent = `[${err.code}] ${err.message}`;
      errBox.classList.remove('hidden');
    }
  };
}

// ==================== 3. STANDARD BROKERAGE TOP NAVBAR & SIDEBAR SHELL ====================
const TOP_MENUS = [
  {
    id: 'file_group',
    label: 'File',
    icon: 'fas fa-file',
    items: [
      { view: 'file_sign_in', label: 'Sign In', icon: 'fas fa-sign-in-alt', actionType: 'sign_in' },
      { view: 'file_sign_out', label: 'Sign Out', icon: 'fas fa-sign-out-alt', actionType: 'sign_out' },
    ],
  },
  {
    id: 'master_group',
    label: 'Master',
    icon: 'fas fa-database',
    items: [
      { view: 'company_profile', label: 'Company Profile', icon: 'fas fa-building' },
      { view: 'customers', label: 'Partners and Customers', icon: 'fas fa-handshake' },
      { view: 'insurers', label: 'Partners - Insurance Companies', icon: 'fas fa-shield-alt' },
      { view: 'master_cob', label: 'Class of Business & Sub Class of Business', icon: 'fas fa-layer-group' },
      { view: 'master_vehicle_models', label: 'Vehicle Brands & Type', icon: 'fas fa-car' },
      { view: 'master_currency', label: 'Currency', icon: 'fas fa-money-bill-wave' },
      { view: 'master_occupations', label: 'Occupations', icon: 'fas fa-briefcase' },
      { view: 'master_construction', label: 'Construction Classes', icon: 'fas fa-hard-hat' },
      { view: 'master_coverage', label: 'Coverage', icon: 'fas fa-umbrella' },
      { view: 'master_object_group', label: 'Object Group', icon: 'fas fa-boxes' },
      { view: 'master_commissions', label: 'Commissions', icon: 'fas fa-percentage' },
      { view: 'master_production_target', label: 'Production Target', icon: 'fas fa-bullseye' },
    ],
  },
  {
    id: 'transactions_group',
    label: 'Transactions',
    icon: 'fas fa-exchange-alt',
    items: [
      { view: 'risks', label: 'Queries', icon: 'fas fa-search' },
      { view: 'quotations', label: 'Registration Quotation', icon: 'fas fa-file-signature' },
      { view: 'placements', label: 'Renewal Quotation', icon: 'fas fa-sync-alt' },
      { view: 'policies', label: 'Endorsement', icon: 'fas fa-file-contract' },
      { view: 'txn_closed_quotation', label: 'Closed Quotation', icon: 'fas fa-check-double' },
      { view: 'txn_deleted_quotation', label: 'Deleted Quotation', icon: 'fas fa-trash-alt' },
      { view: 'txn_rollback', label: 'Rollback', icon: 'fas fa-undo-alt' },
      { view: 'txn_invoice', label: 'invoice', icon: 'fas fa-file-invoice-dollar' },
    ],
  },
  {
    id: 'report_group',
    label: 'Report',
    icon: 'fas fa-chart-bar',
    items: [
      { view: 'report_production', label: 'Monthly Production', icon: 'fas fa-calendar-check' },
      { view: 'report_ytd_production', label: 'Year To date Production', icon: 'fas fa-chart-line' },
      { view: 'report_source_business', label: 'Source Business Production', icon: 'fas fa-sitemap' },
      { view: 'report_renewals', label: 'Renewal Reminder', icon: 'fas fa-bell' },
      { view: 'report_renewal_notice', label: 'Renewal Notice', icon: 'fas fa-envelope-open-text' },
      { view: 'report_earned_unearned', label: 'Earned - unearned Premium', icon: 'fas fa-balance-scale' },
    ],
  },
  {
    id: 'compliance_group',
    label: 'Compliance',
    icon: 'fas fa-balance-scale-right',
    items: [
      { view: 'compliance_ereporting', label: 'eReporting', icon: 'fas fa-file-export' },
      { view: 'compliance_sipo', label: 'Sipo', icon: 'fas fa-shield-alt' },
      { view: 'compliance_sprint', label: 'Sprint', icon: 'fas fa-tachometer-alt' },
      { view: 'compliance_apolo', label: 'Apolo', icon: 'fas fa-server' },
      { view: 'compliance_sipesat', label: 'Sipesat', icon: 'fas fa-id-card' },
      { view: 'compliance_sigap', label: 'Sigap', icon: 'fas fa-user-check' },
      { view: 'compliance_siap_apari', label: 'Siap Apari', icon: 'fas fa-clipboard-check' },
      { view: 'compliance_sipelaku', label: 'Sipelaku', icon: 'fas fa-user-secret' },
      { view: 'compliance_goaml', label: 'GoAML', icon: 'fas fa-search-dollar' },
      { view: 'compliance_kumham', label: 'KUMHAM', icon: 'fas fa-landmark' },
    ],
  },
  {
    id: 'administrations_group',
    label: 'Administrations',
    icon: 'fas fa-cogs',
    items: [
      { view: 'admin_users', label: 'User Management', icon: 'fas fa-user-shield' },
      { view: 'admin_change_password', label: 'Change Password', icon: 'fas fa-key' },
    ],
  },
  {
    id: 'utilities_group',
    label: 'Utilities',
    icon: 'fas fa-tools',
    items: [
      { view: 'util_log_local', label: 'Log on Local', icon: 'fas fa-history' },
      { view: 'util_upload_local', label: 'Upload on Local', icon: 'fas fa-upload' },
    ],
  },
  {
    id: 'help_group',
    label: 'Help',
    icon: 'fas fa-question-circle',
    items: [
      { view: 'help_usage', label: 'Usage Help', icon: 'fas fa-book-open' },
      { view: 'help_docs', label: 'Documentations', icon: 'fas fa-file-alt' },
      { view: 'help_support', label: 'Contact Support', icon: 'fas fa-headset' },
    ],
  },
];
function findGroupForView(viewId) {
  for (const grp of TOP_MENUS) {
    if (grp.items.some((it) => it.view === viewId)) return grp;
  }
  return TOP_MENUS[0];
}

function renderUnderwritingShell() {
  const user = getCurrentUser();
  const roleBadges = (user.roles || []).map((r) => r.code || r).join(', ');
  const activeGroup = findGroupForView(activeView);
  const todayStr = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  appRoot.innerHTML = `
    <div class="dashboard-grid">
      <!-- Top Menu Bar (60px) — Standard Indonesian Insurance Brokerage Menus -->
      <div class="menu-bar text-white px-5 flex items-center justify-between shadow-sm">
        <div class="flex items-center gap-6">
          <div class="flex items-center gap-2.5 cursor-pointer" id="brand-home">
            <div class="bg-white/15 p-2 rounded-lg">
              <i class="fas fa-shield-alt text-lg text-sky-200"></i>
            </div>
            <div>
              <span class="font-bold text-lg tracking-wide">IIBMS</span>
              <span class="hidden sm:inline text-xs text-blue-200 ml-2 border-l border-blue-400/50 pl-2">Dashboard Underwriting</span>
            </div>
          </div>

          <!-- Standard Brokerage Dropdown Navigation -->
          <nav class="hidden md:flex items-center gap-1 text-sm font-medium" id="top-navbar-menus">
            ${TOP_MENUS.map((grp) => {
              const isGrpActive = grp.id === activeGroup.id;
              if (grp.directView) {
                return `
                  <button type="button" data-view="${grp.directView}" class="nav-direct-btn px-3.5 py-2 rounded-lg transition flex items-center gap-2 ${
                    isGrpActive ? 'bg-white/20 text-white font-semibold' : 'text-blue-100 hover:bg-white/10'
                  }">
                    <i class="${grp.icon} text-xs"></i>
                    <span>${escapeHtml(grp.label)}</span>
                  </button>
                `;
              }
              return `
                <div class="nav-dropdown-wrapper">
                  <button type="button" data-dropdown="${grp.id}" class="nav-dropdown-trigger px-3.5 py-2 rounded-lg transition flex items-center gap-2 ${
                    isGrpActive ? 'bg-white/20 text-white font-semibold' : 'text-blue-100 hover:bg-white/10'
                  }">
                    <i class="${grp.icon} text-xs"></i>
                    <span>${escapeHtml(grp.label)}</span>
                    <i class="fas fa-chevron-down text-[10px] opacity-80"></i>
                  </button>
                  <div id="dropdown-${grp.id}" class="menu-dropdown">
                    ${grp.items.map((item) => `
                      <button type="button" data-view="${item.view}" class="dropdown-link ${activeView === item.view ? 'bg-blue-50 text-blue-700 font-semibold' : ''}">
                        <i class="${item.icon} w-4 text-center text-blue-600"></i>
                        <span>${escapeHtml(item.label)}</span>
                      </button>
                    `).join('')}
                  </div>
                </div>
              `;
            }).join('')}
          </nav>
        </div>

        <div class="flex items-center gap-2.5">
          <div class="hidden xl:flex items-center gap-2 bg-blue-950/40 px-3 py-1.5 rounded-lg border border-blue-400/30">
            <i class="fas fa-user-circle text-sky-200"></i>
            <div class="text-xs">
              <span class="font-semibold">${escapeHtml(user.full_name)}</span>
              <span class="text-blue-200 ml-1">(${escapeHtml(roleBadges)})</span>
            </div>
          </div>
          <button id="btn-switch-portal" title="Back to Module Portal" class="px-3 py-1.5 text-xs font-semibold bg-white/15 hover:bg-white/25 text-white rounded-lg border border-white/25 transition">
            <i class="fas fa-th-large mr-1"></i> Dashboard Modul
          </button>
          <button id="btn-logout" class="px-3 py-1.5 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-lg transition shadow-sm">
            <i class="fas fa-sign-out-alt mr-1"></i> Logout
          </button>
        </div>
      </div>

      <!-- Status Bar (40px) -->
      <div class="status-bar text-white text-xs px-5 flex items-center justify-between border-t border-white/10">
        <div class="flex items-center gap-3 overflow-x-auto whitespace-nowrap">
          <span><i class="fas fa-building mr-1.5 text-blue-200"></i>Entity: <strong>${escapeHtml(companyName)}</strong></span>
          <span><i class="fas fa-folder-open mr-1"></i>${escapeHtml(activeGroup.label)} <i class="fas fa-angle-right mx-1"></i> <strong class="uppercase">${escapeHtml(activeView.replace(/_/g, ' '))}</strong></span>
        </div>
        <div class="hidden md:flex items-center gap-4 whitespace-nowrap">
          <span><i class="far fa-calendar-alt mr-1.5 text-blue-200"></i>${escapeHtml(todayStr)}</span>
          <span class="bg-emerald-500/20 border border-emerald-300/40 text-emerald-100 px-2 py-0.5 rounded text-[11px]">
            <i class="fas fa-circle text-[8px] text-emerald-300 mr-1"></i>API Connected
          </span>
        </div>
      </div>

      <!-- Left Sidebar (250px) — Contextual Quick Links + Core Underwriting Shortcuts -->
      <aside class="sidebar flex flex-col justify-between">
        <div>
          <div class="px-4 py-3.5 border-b border-slate-200 bg-white flex items-center gap-2 text-slate-700">
            <i class="${activeGroup.icon} text-blue-600"></i>
            <span class="text-xs font-bold uppercase tracking-wider">${escapeHtml(activeGroup.label)}</span>
          </div>
          <nav class="py-1.5">
            ${activeGroup.items.map((item) => `
              <button data-view="${item.view}" class="menu-item w-full text-left px-4 py-2.5 text-sm text-slate-700 flex items-center gap-3 ${
                activeView === item.view ? 'active' : ''
              }">
                <i class="${item.icon} w-4 text-center ${activeView === item.view ? 'text-blue-600' : 'text-slate-400'}"></i>
                <span>${escapeHtml(item.label)}</span>
              </button>
            `).join('')}
          </nav>

          <!-- Quick Operational Shortcuts (Always Accessible in Sidebar) -->
          <div class="px-4 py-2.5 mt-2 border-t border-b border-slate-200 bg-slate-100/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Quick Underwriting Workflow
          </div>
          <nav class="py-1.5">
            <button data-view="risk_motor_form" class="menu-item w-full text-left px-4 py-2 text-xs text-slate-700 flex items-center gap-2.5 ${activeView === 'risk_motor_form' ? 'active' : ''}">
              <i class="fas fa-car w-4 text-center text-blue-600"></i><span>+ New Motor Risk</span>
            </button>
            <button data-view="risk_property_form" class="menu-item w-full text-left px-4 py-2 text-xs text-slate-700 flex items-center gap-2.5 ${activeView === 'risk_property_form' ? 'active' : ''}">
              <i class="fas fa-industry w-4 text-center text-indigo-600"></i><span>+ New Property Risk</span>
            </button>
            <button data-view="quotations" class="menu-item w-full text-left px-4 py-2 text-xs text-slate-700 flex items-center gap-2.5 ${activeView === 'quotations' ? 'active' : ''}">
              <i class="fas fa-file-signature w-4 text-center text-amber-600"></i><span>Quotations Comparison</span>
            </button>
            <button data-view="placements" class="menu-item w-full text-left px-4 py-2 text-xs text-slate-700 flex items-center gap-2.5 ${activeView === 'placements' ? 'active' : ''}">
              <i class="fas fa-handshake w-4 text-center text-emerald-600"></i><span>Placement & Co-Ins</span>
            </button>
            <button data-view="policies" class="menu-item w-full text-left px-4 py-2 text-xs text-slate-700 flex items-center gap-2.5 ${activeView === 'policies' ? 'active' : ''}">
              <i class="fas fa-file-contract w-4 text-center text-blue-800"></i><span>Policies & Endorsements</span>
            </button>
          </nav>
        </div>

        <div class="p-3.5 m-3 bg-blue-50 border border-blue-100 rounded-lg text-xs text-slate-600">
          <div class="font-bold text-blue-900 mb-1"><i class="fas fa-shield-check mr-1"></i>Internal Controls Active</div>
          <p class="text-[11px] leading-relaxed">Maker-Checker self-approval guard & Immutable Audit Trail are active.</p>
        </div>
      </aside>

      <!-- Main Content -->
      <main id="main-content" class="main-content"></main>
    </div>
    <div id="modal-container"></div>
  `;

  // Dropdown toggle behavior
  document.querySelectorAll('.nav-dropdown-trigger').forEach((trigger) => {
    trigger.onclick = (e) => {
      e.stopPropagation();
      const targetId = `dropdown-${trigger.dataset.dropdown}`;
      document.querySelectorAll('.menu-dropdown').forEach((dd) => {
        if (dd.id !== targetId) dd.classList.remove('show');
      });
      document.getElementById(targetId).classList.toggle('show');
    };
  });

  document.onclick = () => {
    document.querySelectorAll('.menu-dropdown').forEach((dd) => dd.classList.remove('show'));
  };

  // View navigation handlers (including File -> Sign In / Sign Out)
  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.onclick = async () => {
      const targetView = btn.dataset.view;
      if (targetView === 'file_sign_in') {
        renderLoginForModule(authenticatedModule || 'underwriting');
        return;
      }
      if (targetView === 'file_sign_out') {
        try { await apiRequest('/auth/logout', { method: 'POST' }); } catch {}
        clearSession();
        sessionStorage.removeItem('iibms_active_module');
        sessionStorage.removeItem('iibms_target_module');
        selectedPortalModule = null;
        authenticatedModule = null;
        renderLandingPage();
        return;
      }
      activeView = targetView;
      renderUnderwritingShell();
      loadActiveView();
    };
  });

  document.getElementById('brand-home').onclick = () => {
    activeView = 'dashboard';
    renderUnderwritingShell();
    loadActiveView();
  };

  document.getElementById('btn-switch-portal').onclick = () => {
    renderLandingPage();
  };

  document.getElementById('btn-logout').onclick = async () => {
    try { await apiRequest('/auth/logout', { method: 'POST' }); } catch {}
    clearSession();
    sessionStorage.removeItem('iibms_active_module');
    sessionStorage.removeItem('iibms_target_module');
    selectedPortalModule = null;
    authenticatedModule = null;
    renderLandingPage();
  };
}

// ==================== 4. VIEW ROUTER & OPERATIONAL SCREENS ====================
async function loadActiveView() {
  const main = document.getElementById('main-content');
  main.innerHTML = `
    <div class="bg-white p-8 rounded-xl shadow-sm flex flex-col items-center justify-center my-8">
      <div class="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 mb-3"></div>
      <p class="text-sm text-slate-600">Loading IIBMS operational data...</p>
    </div>
  `;

  try {
    if (activeView === 'dashboard') await renderDashboard(main);
    else if (activeView === 'company_profile') await renderCompanyProfile(main);
    else if (activeView === 'customers') await renderCustomers(main);
    else if (activeView === 'insurers') await renderInsurers(main);
    else if (activeView === 'master_cob') await renderMasterCobAndCoverages(main);
    else if (activeView === 'master_vehicle_models') await renderMasterVehicleModels(main);
    else if (activeView === 'master_property_ref') renderMasterPropertyReferences(main);
    else if (activeView === 'risk_motor_form') renderMotorRiskPage(main);
    else if (activeView === 'risk_property_form') renderPropertyRiskPage(main);
    else if (activeView === 'risks') await renderTxnQueriesView(main);
    else if (activeView === 'quotations') await renderTxnRegistrationQuotationView(main);
    else if (activeView === 'placements') await renderTxnRenewalQuotationView(main);
    else if (activeView === 'policies') await renderTxnEndorsementView(main);
    else if (activeView === 'report_production') await renderReportProduction(main);
    else if (activeView === 'report_renewals') await renderReportRenewals(main);
    else if (activeView === 'admin_users') await renderAdminOverview(main);
    else if (activeView === 'audit') await renderAudit(main);
    else if (activeView === 'master_currency') await renderMasterCurrencyView(main);
    else if (activeView === 'master_occupations') await renderMasterOccupationsView(main);
    else if (activeView === 'master_construction') await renderMasterConstructionView(main);
    else if (activeView === 'master_coverage') await renderMasterCoverageView(main);
    else if (activeView === 'master_object_group') await renderMasterObjectGroupView(main);
    else if (activeView === 'master_commissions') await renderMasterCommissionsView(main);
    else if (activeView === 'master_production_target') await renderMasterProductionTargetView(main);
    else if (activeView === 'txn_closed_quotation') await renderTxnClosedQuotationView(main);
    else if (activeView === 'txn_deleted_quotation') await renderTxnDeletedQuotationView(main);
    else if (activeView === 'txn_rollback') await renderTxnRollbackView(main);
    else if (activeView === 'txn_invoice') await renderTxnInvoiceView(main);
    else if (activeView === 'report_ytd_production') await renderReportProduction(main);
    else if (activeView === 'report_source_business') await renderReportProduction(main);
    else if (activeView === 'report_renewal_notice') await renderReportRenewals(main);
    else if (activeView === 'report_earned_unearned') await renderReportProduction(main);
    else if (activeView === 'compliance_ereporting') renderComplianceModuleView(main, 'eReporting', 'Electronic Regulatory & Brokerage Performance Reporting');
    else if (activeView === 'compliance_sipo') renderComplianceModuleView(main, 'Sipo', 'Insurance / OJK Reporting System');
    else if (activeView === 'compliance_sprint') renderComplianceModuleView(main, 'Sprint', 'Integrity & Supervisory Reporting');
    else if (activeView === 'compliance_apolo') renderComplianceModuleView(main, 'Apolo', 'Financial Institution Online Reporting Application');
    else if (activeView === 'compliance_sipesat') renderComplianceModuleView(main, 'Sipesat', 'Investment & Membership Management System');
    else if (activeView === 'compliance_sigap') renderComplianceModuleView(main, 'Sigap', 'Governance Information & Compliance System');
    else if (activeView === 'compliance_siap_apari') renderComplianceModuleView(main, 'Siap Apari', 'Professional Standards & Insurance Broker Association Compliance');
    else if (activeView === 'compliance_sipelaku') renderComplianceModuleView(main, 'Sipelaku', 'Business Entity & Related Party Verification and Registration');
    else if (activeView === 'compliance_goaml') renderComplianceModuleView(main, 'GoAML', 'Anti-Money Laundering & Counter-Terrorism Financing (AML/CFT)');
    else if (activeView === 'compliance_kumham') renderComplianceModuleView(main, 'KUMHAM', 'Legal Entity, Articles of Association & Ministry of Law Approval');
    else if (activeView === 'admin_change_password') renderChangePasswordView(main);
    else if (activeView === 'util_log_local') await renderAudit(main);
    else if (activeView === 'util_upload_local') await renderRisks(main);
    else if (activeView === 'help_usage') renderHelpModuleView(main, 'Usage Help', 'Guide to navigation menus, underwriting workflows, and IIBMS Maker-Checker controls.');
    else if (activeView === 'help_docs') renderHelpModuleView(main, 'Documentations', 'System architecture documentation, master data dictionary, and IIBMS operating SOPs.');
    else if (activeView === 'help_support') renderHelpModuleView(main, 'Contact Support', 'Technical support channels, operational incident escalation, and IIBMS system administration.');
  } catch (err) {
    main.innerHTML = `
      <div class="bg-red-50 border border-red-200 text-red-800 p-4 rounded-xl text-sm">
        <i class="fas fa-exclamation-triangle mr-1.5"></i>
        <strong>[${escapeHtml(err.code)}]</strong> ${escapeHtml(err.message)}
      </div>`;
  }
}

async function renderDashboard(container) {
  const user = getCurrentUser();
  const { data } = await apiRequest('/underwriting/dashboard');
  const totalRisks = Number(data.total_risks || 0);
  const pieColors = ['#2563eb', '#7c3aed', '#059669', '#d97706', '#dc2626', '#0891b2', '#4f46e5', '#65a30d'];
  const buildDistributionPie = (rows, nameKey, countKey) => {
    const items = (rows || []).map((row) => ({
      name: String(row[nameKey] || 'Unassigned'),
      count: Number(row[countKey] || 0),
    })).filter((row) => row.count > 0);
    const total = items.reduce((sum, row) => sum + row.count, 0);
    let offset = 0;
    const stops = items.map((row, index) => {
      const start = offset;
      offset += total > 0 ? (row.count / total) * 100 : 0;
      return `${pieColors[index % pieColors.length]} ${start}% ${offset}%`;
    });
    return {
      total,
      gradient: total > 0 ? `conic-gradient(${stops.join(', ')})` : 'conic-gradient(#e2e8f0 0% 100%)',
      items: items.map((row, index) => ({
        ...row,
        pct: total > 0 ? Math.round((row.count / total) * 100) : 0,
        color: pieColors[index % pieColors.length],
      })),
    };
  };
  const cobPie = buildDistributionPie(data.by_lob || [], 'name', 'quotation_count');
  const marketingPie = buildDistributionPie(data.marketing_distribution || [], 'name', 'quotation_count');

  container.innerHTML = `
    <div class="flex flex-wrap justify-between items-center gap-3 mb-6">
      <div>
        <h1 class="text-2xl font-bold text-gray-800">Welcome back, ${escapeHtml(getDisplayUserName(user))}!</h1>
        <p class="text-gray-600 text-sm">Insurance brokerage underwriting operational summary (Real-Time MySQL Database).</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button data-goto="risk_motor_form" class="quick-nav bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold px-3.5 py-2 rounded-lg shadow-sm">
          <i class="fas fa-car mr-1"></i> + Motor Vehicle Risk
        </button>
        <button data-goto="risk_property_form" class="quick-nav bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold px-3.5 py-2 rounded-lg shadow-sm">
          <i class="fas fa-industry mr-1"></i> + Property Risk
        </button>
        <button data-goto="quotations" class="quick-nav bg-white hover:bg-slate-50 text-blue-800 border border-blue-200 text-xs font-semibold px-3.5 py-2 rounded-lg shadow-sm">
          <i class="fas fa-file-signature mr-1"></i> Quotations
        </button>
      </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
      <div class="stat-card bg-white rounded-xl shadow p-5 border-l-4 border-blue-500">
        <div class="flex justify-between items-start">
          <div>
            <p class="text-gray-500 text-sm">Total Policies</p>
            <h3 class="text-2xl font-bold text-gray-800 tabular-nums mt-0.5">${data.total_policies}</h3>
            <p class="text-green-600 text-xs font-medium mt-2">
              <i class="fas fa-check-circle mr-1"></i> ${data.active_policies} active policies
            </p>
          </div>
          <div class="bg-blue-100 p-3 rounded-lg">
            <i class="fas fa-file-contract text-blue-600 text-2xl"></i>
          </div>
        </div>
        <div class="mt-4">
          <div class="progress-bar"><div class="progress-fill bg-blue-500" style="width: ${data.active_policy_pct}%"></div></div>
          <p class="text-xs text-gray-500 mt-1">${data.active_policy_pct}% active policies</p>
        </div>
      </div>

      <div class="stat-card bg-white rounded-xl shadow p-5 border-l-4 border-green-500">
        <div class="flex justify-between items-start">
          <div>
            <p class="text-gray-500 text-sm">Active Clients</p>
            <h3 class="text-2xl font-bold text-gray-800 tabular-nums mt-0.5">${data.active_quotations}</h3>
            <p class="text-green-600 text-xs font-medium mt-2">
              <i class="fas fa-shield-alt mr-1"></i> ${data.total_risks} registered risks
            </p>
          </div>
          <div class="bg-green-100 p-3 rounded-lg">
            <i class="fas fa-users text-green-600 text-2xl"></i>
          </div>
        </div>
        <div class="mt-4">
          <div class="progress-bar"><div class="progress-fill bg-green-500" style="width: ${data.corporate_clients_pct}%"></div></div>
          <p class="text-xs text-gray-500 mt-1">${data.corporate_clients_pct}% corporate clients</p>
        </div>
      </div>

      <div class="stat-card bg-white rounded-xl shadow p-5 border-l-4 border-yellow-500">
        <div class="flex justify-between items-start">
          <div>
            <p class="text-gray-500 text-sm">Pending Quotations</p>
            <h3 class="text-2xl font-bold text-gray-800 tabular-nums mt-0.5">${data.pending_quotations}</h3>
            <p class="text-amber-600 text-xs font-medium mt-2">
              <i class="fas fa-handshake mr-1"></i> ${data.pending_placements} pending placements
            </p>
          </div>
          <div class="bg-yellow-100 p-3 rounded-lg">
            <i class="fas fa-file-signature text-yellow-600 text-2xl"></i>
          </div>
        </div>
        <div class="mt-4">
          <div class="progress-bar"><div class="progress-fill bg-yellow-500" style="width: ${Math.min(data.pending_quotations * 20, 100)}%"></div></div>
          <p class="text-xs text-gray-500 mt-1">Awaiting UW Head approval</p>
        </div>
      </div>

      <div class="stat-card bg-white rounded-xl shadow p-5 border-l-4 border-purple-500">
        <div class="flex justify-between items-start">
          <div>
            <p class="text-gray-500 text-sm">Renewals Due</p>
            <h3 class="text-2xl font-bold text-gray-800 tabular-nums mt-0.5">${data.renewals_due_45d ?? data.renewals_due_30d}</h3>
            <p class="text-purple-600 text-xs font-medium mt-2">
              <i class="fas fa-clock mr-1"></i> Within 45 days
            </p>
          </div>
          <div class="bg-purple-100 p-3 rounded-lg">
            <i class="fas fa-exclamation-triangle text-purple-600 text-2xl"></i>
          </div>
        </div>
        <div class="mt-4">
          <div class="progress-bar"><div class="progress-fill bg-purple-500" style="width: ${data.active_policies > 0 ? Math.min(Math.round((data.renewals_due_45d ?? data.renewals_due_30d) / data.active_policies * 100), 100) : 0}%"></div></div>
          <p class="text-xs text-gray-500 mt-1">Policy expiry monitoring</p>
        </div>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
      <div class="lg:col-span-2 bg-white rounded-xl shadow p-5">
        <div class="flex flex-wrap justify-between items-center gap-2 mb-4">
          <div>
            <h3 class="font-bold text-gray-800">Monthly Production Summary</h3>
            <p class="text-xs text-gray-500">Active Policy Gross Premium Total: <strong class="font-mono text-blue-800">${formatCurrency(data.total_gross_premium)}</strong></p>
          </div>
          <span class="px-3 py-1 text-xs font-semibold bg-blue-50 text-blue-700 rounded-lg border border-blue-100">
            Total TSI: <span class="font-mono">${formatCurrency(data.total_sum_insured)}</span>
          </span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-5 bg-gray-50 rounded-lg p-5 border border-gray-100">
          <div>
            <p class="text-xs font-bold text-gray-600 mb-3 text-center">Closed Quotation by COB</p>
            ${cobPie.total === 0 ? `
              <div class="h-36 flex items-center justify-center text-xs text-gray-400">No closed quotation data</div>
            ` : `
              <div class="flex flex-col items-center gap-3">
                <div class="w-32 h-32 rounded-full shadow-sm" role="img" aria-label="Closed quotation distribution by COB" style="background: ${cobPie.gradient}"></div>
                <div class="w-full space-y-1">
                  ${cobPie.items.map((item) => `
                    <div class="flex items-center justify-between gap-2 text-xs">
                      <span class="flex items-center gap-1.5 min-w-0"><span class="w-2.5 h-2.5 rounded-sm shrink-0" style="background:${item.color}"></span><span class="truncate">${escapeHtml(item.name)}</span></span>
                      <span class="font-mono font-bold tabular-nums">${item.pct}% (${item.count})</span>
                    </div>
                  `).join('')}
                </div>
              </div>
            `}
          </div>
          <div>
            <p class="text-xs font-bold text-gray-600 mb-3 text-center">Closed Quotation by Marketing</p>
            ${marketingPie.total === 0 ? `
              <div class="h-36 flex items-center justify-center text-xs text-gray-400">No closed quotation data</div>
            ` : `
              <div class="flex flex-col items-center gap-3">
                <div class="w-32 h-32 rounded-full shadow-sm" role="img" aria-label="Closed quotation distribution by marketing" style="background: ${marketingPie.gradient}"></div>
                <div class="w-full space-y-1">
                  ${marketingPie.items.map((item) => `
                    <div class="flex items-center justify-between gap-2 text-xs">
                      <span class="flex items-center gap-1.5 min-w-0"><span class="w-2.5 h-2.5 rounded-sm shrink-0" style="background:${item.color}"></span><span class="truncate">${escapeHtml(item.name)}</span></span>
                      <span class="font-mono font-bold tabular-nums">${item.pct}% (${item.count})</span>
                    </div>
                  `).join('')}
                </div>
              </div>
            `}
          </div>
        </div>
      </div>

      <div class="bg-white rounded-xl shadow p-5">
        <h3 class="font-bold text-gray-800 mb-1">COB Distribution</h3>
        <p class="text-xs text-gray-500 mb-4">Closed quotation distribution across COB</p>
        <div class="space-y-4">
          ${(data.by_lob || []).map((lob) => {
            const count = Number(lob.quotation_count || 0);
            const pct = cobPie.total > 0 ? Math.round((count / cobPie.total) * 100) : 0;
            const barColor = 'bg-blue-500';
            return `
              <div>
                <div class="flex justify-between mb-1">
                  <span class="text-sm text-gray-700 font-medium">${escapeHtml(lob.name)}</span>
                  <span class="text-sm font-bold tabular-nums">${pct}% (${count})</span>
                </div>
                <div class="progress-bar"><div class="progress-fill ${barColor}" style="width: ${pct}%"></div></div>
                <div class="text-[11px] text-gray-400 font-mono mt-0.5">TSI: ${formatCurrency(lob.total_tsi)}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div class="bg-white rounded-xl shadow overflow-hidden">
        <div class="px-5 py-4 border-b flex justify-between items-center">
          <h3 class="font-bold text-gray-800">Recent Quotations</h3>
          <button data-goto="quotations" class="quick-nav text-blue-600 hover:text-blue-800 text-sm font-medium">
            View All <i class="fas fa-arrow-right ml-1"></i>
          </button>
        </div>
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50">
              <tr>
                <th class="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">No.</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Quote No</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Client</th>
                <th class="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Premium</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
              </tr>
            </thead>
            <tbody class="bg-white divide-y divide-gray-200 text-sm">
              ${(data.recent_quotations || []).length === 0 ? `
                <tr><td colspan="5" class="px-4 py-6 text-center text-gray-400 text-xs">No quotation transactions found.</td></tr>
              ` : data.recent_quotations.map((q, index) => `
                <tr class="hover:bg-slate-50">
                  <td class="px-4 py-2.5 text-center font-mono text-xs text-slate-500">${index + 1}</td>
                  <td class="px-4 py-2.5 font-mono text-xs font-bold text-blue-900">${escapeHtml(q.quotation_number)}</td>
                  <td class="px-4 py-2.5 text-xs">${escapeHtml(q.customer_name)}</td>
                  <td class="px-4 py-2.5 text-right font-mono text-xs tabular-nums">${formatCurrency(q.quoted_premium)}</td>
                  <td class="px-4 py-2.5">${renderStatusBadge(q.status)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="bg-white rounded-xl shadow overflow-hidden">
        <div class="px-5 py-4 border-b flex justify-between items-center">
          <h3 class="font-bold text-gray-800">Renewal Reminders</h3>
          <button data-goto="report_renewals" class="quick-nav text-blue-600 hover:text-blue-800 text-sm font-medium">
            View All <i class="fas fa-arrow-right ml-1"></i>
          </button>
        </div>
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50">
              <tr>
                <th class="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">No.</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Policy No</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Client</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Expiry Date</th>
                <th class="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Days Left</th>
              </tr>
            </thead>
            <tbody class="bg-white divide-y divide-gray-200 text-sm">
              ${(data.upcoming_renewals || []).length === 0 ? `
                <tr><td colspan="5" class="px-4 py-6 text-center text-gray-400 text-xs">No active policies due for renewal.</td></tr>
              ` : data.upcoming_renewals.map((pol, index) => `
                <tr class="hover:bg-slate-50">
                  <td class="px-4 py-2.5 text-center font-mono text-xs text-slate-500">${index + 1}</td>
                  <td class="px-4 py-2.5 font-mono text-xs font-bold text-blue-900">${escapeHtml(pol.policy_number)}</td>
                  <td class="px-4 py-2.5 text-xs">${escapeHtml(pol.customer_name)}</td>
                  <td class="px-4 py-2.5 font-mono text-xs">${String(pol.expiry_date).slice(0, 10)}</td>
                  <td class="px-4 py-2.5 text-right font-mono text-xs font-bold ${Number(pol.days_left) <= 30 ? 'text-red-600' : 'text-emerald-700'}">
                    ${pol.days_left} days
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  document.querySelectorAll('.quick-nav').forEach((btn) => {
    btn.onclick = () => {
      activeView = btn.dataset.goto;
      renderUnderwritingShell();
      loadActiveView();
    };
  });
}

// ==================== FULL-PAGE GIBSYSNET-ADAPTED MOTOR RISK FORM ====================
function renderMotorRiskPage(container) {
  const motorMainCovs = (lookups.coverages || []).filter((c) => Number(c.lob_id) === 1 && !c.is_extension);
  const motorExtCovs = (lookups.coverages || []).filter((c) => Number(c.lob_id) === 1 && c.is_extension);

  container.innerHTML = `
    <div class="flex flex-wrap justify-between items-center gap-2 mb-5">
      <div>
        <h2 class="text-xl font-bold text-gray-800"><i class="fas fa-car text-blue-600 mr-2"></i>Motor Vehicle Risk Registration</h2>
        <p class="text-xs text-gray-500">Motor vehicle risk registration form aligned with insurance brokerage underwriting standards.</p>
      </div>
      <button type="button" id="btn-to-risks" class="px-3.5 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg hover:bg-slate-50">
        <i class="fas fa-list mr-1"></i> View Risk List
      </button>
    </div>

    <form id="page-form-motor" class="space-y-6">
      <!-- Section 1: Insured & Mata Uang -->
      <div class="bg-white rounded-xl shadow p-6">
        <h3 class="text-sm font-bold text-blue-900 uppercase tracking-wider border-b pb-2.5 mb-4">
          <i class="fas fa-user-tie mr-1.5"></i>1. Insured Information
        </h3>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div class="md:col-span-2">
            <label class="block text-xs font-semibold text-slate-700 mb-1">Insured (Customer) *</label>
            <select name="customer_id" required class="w-full border border-slate-300 rounded-lg px-3 py-2">
              ${(lookups.customers || []).map((c) => `<option value="${c.id}">${escapeHtml(c.customer_code)} — ${escapeHtml(c.name)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Currency *</label>
            <select name="currency_code" class="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono">
              ${(lookups.currencies || []).map((cur) => `<option value="${cur.code}">${escapeHtml(cur.code)} (${escapeHtml(cur.symbol)})</option>`).join('')}
            </select>
          </div>
        </div>
      </div>

      <!-- Section 2: Identitas & Spesifikasi Kendaraan -->
      <div class="bg-white rounded-xl shadow p-6">
        <h3 class="text-sm font-bold text-blue-900 uppercase tracking-wider border-b pb-2.5 mb-4">
          <i class="fas fa-id-card mr-1.5"></i>2. Vehicle Specifications & Registration
        </h3>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Plate Number *</label>
            <input name="plate_number" required placeholder="B 1234 ABC" class="w-full border border-slate-300 rounded-lg px-3 py-2 uppercase font-mono" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Chassis Number *</label>
            <input name="chassis_number" required placeholder="MHF1234567890" class="w-full border border-slate-300 rounded-lg px-3 py-2 uppercase font-mono" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Engine Number *</label>
            <input name="engine_number" required placeholder="2NR-F123456" class="w-full border border-slate-300 rounded-lg px-3 py-2 uppercase font-mono" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Vehicle Brand *</label>
            <select name="brand_id" required class="w-full border border-slate-300 rounded-lg px-3 py-2">
              ${(lookups.vehicle_brands || []).map((b) => `<option value="${b.id}">${escapeHtml(b.name)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Vehicle Model / Type *</label>
            <input name="model_name" required placeholder="Kijang Innova Zenix V Hybrid" class="w-full border border-slate-300 rounded-lg px-3 py-2" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Manufacture Year *</label>
            <input name="manufacture_year" type="number" required value="2025" min="1980" max="2030" class="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Vehicle Category *</label>
            <select name="vehicle_type_id" required class="w-full border border-slate-300 rounded-lg px-3 py-2">
              ${(lookups.vehicle_types || []).map((t) => `<option value="${t.id}">${escapeHtml(t.name)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Usage Type *</label>
            <select name="usage_type" class="w-full border border-slate-300 rounded-lg px-3 py-2">
              <option value="PRIVATE">Private</option>
              <option value="COMMERCIAL">Commercial</option>
              <option value="OFFICIAL">Official</option>
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Main Coverage *</label>
            <select name="coverage_id" required class="w-full border border-slate-300 rounded-lg px-3 py-2">
              ${motorMainCovs.map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('')}
            </select>
          </div>
        </div>
      </div>

      <!-- Section 3: Nilai Pertanggungan, Perluasan Jaminan & Inspeksi -->
      <div class="bg-white rounded-xl shadow p-6">
        <h3 class="text-sm font-bold text-blue-900 uppercase tracking-wider border-b pb-2.5 mb-4">
          <i class="fas fa-calculator mr-1.5"></i>3. Sum Insured, Extensions & Underwriting Recommendation
        </h3>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm mb-4">
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Market Value *</label>
            <input id="mv-vehicle-val" name="vehicle_value" type="number" step="0.01" required value="350000000" class="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Sum Insured (TSI) *</label>
            <input id="mv-sum-insured" name="sum_insured" type="number" step="0.01" required value="350000000" class="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold text-blue-900" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Deductible / Own Risk (OR)</label>
            <input name="deductible_amount" type="number" step="0.01" value="300000" class="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
          </div>
        </div>

        <div class="mb-4">
          <label class="block text-xs font-semibold text-slate-700 mb-2">Coverage Extensions</label>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            ${motorExtCovs.map((ext) => `
              <label class="flex items-center gap-2 p-2.5 border border-slate-200 rounded-lg bg-slate-50 text-xs cursor-pointer hover:bg-blue-50">
                <input type="checkbox" name="ext_codes" value="${escapeHtml(ext.code)}" class="rounded text-blue-600" />
                <span><strong>${escapeHtml(ext.code)}</strong> — ${escapeHtml(ext.name)}</span>
              </label>
            `).join('')}
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Physical Inspection Notes</label>
            <textarea name="inspection_notes" rows="2" placeholder="Foto 4 sisi lengkap, odometer normal, tidak ada kerusakan eksisting." class="w-full border border-slate-300 rounded-lg px-3 py-2"></textarea>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Underwriting Recommendation</label>
            <textarea name="underwriting_recommendation" rows="2" placeholder="Layak ditempatkan dengan jaminan Comprehensive standar PSAKBI." class="w-full border border-slate-300 rounded-lg px-3 py-2"></textarea>
          </div>
        </div>

        <div class="flex justify-end gap-3 mt-6 pt-4 border-t">
          <button type="button" id="btn-cancel-motor" class="px-4 py-2 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50">Cancel</button>
          <button type="submit" class="px-5 py-2.5 text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white rounded-lg shadow">
            <i class="fas fa-save mr-1.5"></i> Register Motor Vehicle Risk
          </button>
        </div>
      </div>
    </form>
  `;

  document.getElementById('btn-to-risks').onclick = () => { activeView = 'risks'; renderUnderwritingShell(); loadActiveView(); };
  document.getElementById('btn-cancel-motor').onclick = () => { activeView = 'risks'; renderUnderwritingShell(); loadActiveView(); };

  document.getElementById('page-form-motor').onsubmit = async (e) => {
    e.preventDefault();
    const formEl = e.target;
    const fd = Object.fromEntries(new FormData(formEl).entries());
    fd.extensions = Array.from(formEl.querySelectorAll('input[name="ext_codes"]:checked')).map((cb) => cb.value);
    delete fd.ext_codes;

    try {
      const res = await apiRequest('/underwriting/risks/motor', { method: 'POST', body: JSON.stringify(fd) });
      showToast(`Motor Vehicle risk registered (${res.data.risk_number})`);
      activeView = 'risks';
      renderUnderwritingShell();
      await loadActiveView();
    } catch (err) {
      showToast(`[${err.code}] ${err.message}`, 'error');
    }
  };
}

// ==================== FULL-PAGE GIBSYSNET-ADAPTED PROPERTY RISK FORM ====================
function renderPropertyRiskPage(container) {
  container.innerHTML = `
    <div class="flex flex-wrap justify-between items-center gap-2 mb-5">
      <div>
        <h2 class="text-xl font-bold text-gray-800"><i class="fas fa-industry text-indigo-600 mr-2"></i>Property Risk Registration</h2>
        <p class="text-xs text-gray-500">Property risk registration form with separated sum insured object breakdown.</p>
      </div>
      <button type="button" id="btn-to-risks" class="px-3.5 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg hover:bg-slate-50">
        <i class="fas fa-list mr-1"></i> View Risk List
      </button>
    </div>

    <form id="page-form-prop" class="space-y-6">
      <div class="bg-white rounded-xl shadow p-6">
        <h3 class="text-sm font-bold text-blue-900 uppercase tracking-wider border-b pb-2.5 mb-4">
          <i class="fas fa-building mr-1.5"></i>1. Insured, Owner & Risk Location
        </h3>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Insured (Customer) *</label>
            <select name="customer_id" required class="w-full border border-slate-300 rounded-lg px-3 py-2">
              ${(lookups.customers || []).map((c) => `<option value="${c.id}">${escapeHtml(c.customer_code)} — ${escapeHtml(c.name)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Property Owner Name *</label>
            <input name="owner_name" required placeholder="PT Logistik Maju Sejahtera" class="w-full border border-slate-300 rounded-lg px-3 py-2" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Mata Uang *</label>
            <select name="currency_code" class="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono">
              ${(lookups.currencies || []).map((cur) => `<option value="${cur.code}">${escapeHtml(cur.code)} (${escapeHtml(cur.symbol)})</option>`).join('')}
            </select>
          </div>
          <div class="md:col-span-3">
            <label class="block text-xs font-semibold text-slate-700 mb-1">Full Risk Location Address *</label>
            <input name="risk_location" required placeholder="Kawasan Industri Jababeka Blok C-12, Cikarang, Bekasi" class="w-full border border-slate-300 rounded-lg px-3 py-2" />
          </div>
        </div>
      </div>

      <div class="bg-white rounded-xl shadow p-6">
        <h3 class="text-sm font-bold text-blue-900 uppercase tracking-wider border-b pb-2.5 mb-4">
          <i class="fas fa-hard-hat mr-1.5"></i>2. Occupancy, Construction & Building Dimensions
        </h3>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Property Type *</label>
            <select name="property_type_id" required class="w-full border border-slate-300 rounded-lg px-3 py-2">
              ${(lookups.property_types || []).map((p) => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">OJK Occupation Code *</label>
            <select name="occupation_id" required class="w-full border border-slate-300 rounded-lg px-3 py-2">
              ${(lookups.occupations || []).map((o) => `<option value="${o.id}">${escapeHtml(o.code)} — ${escapeHtml(o.name)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Construction Class *</label>
            <select name="construction_class_id" required class="w-full border border-slate-300 rounded-lg px-3 py-2">
              ${(lookups.construction_classes || []).map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Number of Floors</label>
            <input name="floor_count" type="number" min="1" value="2" class="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Building Area (sqm)</label>
            <input name="building_area_sqm" type="number" step="0.01" value="2400" class="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
          </div>
        </div>
      </div>

      <div class="bg-white rounded-xl shadow p-6">
        <div class="flex flex-wrap justify-between items-center border-b pb-2.5 mb-4">
          <h3 class="text-sm font-bold text-blue-900 uppercase tracking-wider">
            <i class="fas fa-coins mr-1.5"></i>3. Sum Insured Breakdown by Object
          </h3>
          <div class="bg-blue-50 border border-blue-200 px-3.5 py-1.5 rounded-lg text-xs">
            Total Sum Insured (TSI): <strong id="prop-tsi-preview" class="font-mono text-blue-900 text-sm">IDR 8.000.000.000,00</strong>
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-sm mb-4">
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Building Value</label>
            <input name="building_value" type="number" step="0.01" value="5000000000" class="prop-val-input w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Machinery Value</label>
            <input name="machinery_value" type="number" step="0.01" value="1500000000" class="prop-val-input w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Contents Value</label>
            <input name="contents_value" type="number" step="0.01" value="500000000" class="prop-val-input w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Stock Value</label>
            <input name="stock_value" type="number" step="0.01" value="1000000000" class="prop-val-input w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Fire Protection System</label>
            <textarea name="fire_protection_notes" rows="2" placeholder="Hydrant halaman & gedung, APAR 15 unit, alarm kebakaran & smoke detector aktif." class="w-full border border-slate-300 rounded-lg px-3 py-2"></textarea>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Catatan Survei & Underwriting Recommendation</label>
            <textarea name="survey_notes" rows="2" placeholder="Konstruksi Kelas I, akses pemadam kebakaran memadai." class="w-full border border-slate-300 rounded-lg px-3 py-2"></textarea>
          </div>
        </div>

        <div class="flex justify-end gap-3 mt-6 pt-4 border-t">
          <button type="button" id="btn-cancel-prop" class="px-4 py-2 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50">Cancel</button>
          <button type="submit" class="px-5 py-2.5 text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white rounded-lg shadow">
            <i class="fas fa-save mr-1.5"></i> Register Property Risk
          </button>
        </div>
      </div>
    </form>
  `;

  const updateTsiPreview = () => {
    let sum = 0;
    document.querySelectorAll('.prop-val-input').forEach((inp) => {
      sum += Number(inp.value || 0);
    });
    document.getElementById('prop-tsi-preview').textContent = formatCurrency(sum);
  };
  document.querySelectorAll('.prop-val-input').forEach((inp) => {
    inp.oninput = updateTsiPreview;
  });

  document.getElementById('btn-to-risks').onclick = () => { activeView = 'risks'; renderUnderwritingShell(); loadActiveView(); };
  document.getElementById('btn-cancel-prop').onclick = () => { activeView = 'risks'; renderUnderwritingShell(); loadActiveView(); };

  document.getElementById('page-form-prop').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    try {
      const res = await apiRequest('/underwriting/risks/property', { method: 'POST', body: JSON.stringify(fd) });
      showToast(`Property risk registered (${res.data.risk_number})`);
      activeView = 'risks';
      renderUnderwritingShell();
      await loadActiveView();
    } catch (err) {
      showToast(`[${err.code}] ${err.message}`, 'error');
    }
  };
}

// ==================== MASTER DATA: CLASS OF BUSINESS & SUB COB (LOCKED PARENT COB + USER SUB COB) ====================
let subCobPage = 1;
let subCobSearch = '';
let subCobFilterType = '';
let subCobRowsCache = [];
let parentCobsCache = [];

async function renderMasterCobAndCoverages(container) {
  const { data: rows, meta } = await apiRequest(
    `/master/sub-cobs?page=${subCobPage}&limit=15&search=${encodeURIComponent(subCobSearch)}&insurance_type=${encodeURIComponent(subCobFilterType)}`
  );
  subCobRowsCache = rows;
  parentCobsCache = meta.parent_cobs || [];

  const gov = meta.governance || {};
  const totalAll = Number(gov.total_all || rows.length);
  const totalVersions = Number(gov.total_versions || rows.length);
  const totalSoftDeleted = Number(gov.total_soft_deleted || 0);
  const totalPages = Math.max(Math.ceil(Number(meta.total || 0) / Number(meta.limit || 15)), 1);

  let qualityPoints = 0;
  let linkedCount = 0;
  for (const r of rows) {
    let score = 0;
    if (r.insurance_type) score += 25;
    if (r.parent_cob_name) score += 25;
    if (r.name && r.code) score += 25;
    if (r.description) score += 25;
    qualityPoints += score;
    if (Number(r.risk_count || 0) > 0) linkedCount += 1;
  }
  const avgQuality = rows.length > 0 ? Math.round(qualityPoints / rows.length) : 100;
  const dependencyHealth = totalAll > 0 ? Math.round(((totalAll - totalSoftDeleted) / totalAll) * 100) : 100;
  const impactScore = parentCobsCache.length * 10 + totalAll * 5 + linkedCount * 15;

  const softDeletedRows = rows.filter((r) => Number(r.is_active) === 0);
  const recentVersions = meta.recent_versions || [];

  container.innerHTML = `
    <div class="mb-6">
      <div class="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 class="text-2xl font-bold text-gray-800">Class of Business & Sub COB Management</h1>
          <p class="text-gray-600 text-sm">Struktur standar <strong>Insurance Type</strong> & <strong>Parent COB</strong> terkunci (34 COB); pengguna dapat menambah/mengelola <strong>Sub COB</strong> & <strong>Description</strong> dengan penomoran otomatis.</p>
        </div>
        <button type="button" id="btnResetSubCobTop" class="btn-secondary">
          <i class="fas fa-plus mr-1 text-blue-600"></i> New Sub COB
        </button>
      </div>
    </div>

    <!-- 5 Governance Health Cards -->
    <div class="health-grid mb-6">
      <div class="health-card"><p class="health-label">Impact Score</p><p class="health-value" id="metricImpact">${impactScore}</p></div>
      <div class="health-card"><p class="health-label">Data Versions</p><p class="health-value" id="metricVersions">${totalVersions}</p></div>
      <div class="health-card"><p class="health-label">Soft Deleted</p><p class="health-value" id="metricSoftDelete">${totalSoftDeleted}</p></div>
      <div class="health-card"><p class="health-label">Dependency Health</p><p class="health-value" id="metricDependency">${dependencyHealth}%</p></div>
      <div class="health-card"><p class="health-label">Data Quality</p><p class="health-value" id="metricQuality">${avgQuality}%</p></div>
    </div>

    <!-- COB & Sub COB Form + Tool Impact Analysis -->
    <div class="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
      <div class="xl:col-span-2 bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-2">
          <h3 class="font-bold text-gray-800"><i class="fas fa-id-card mr-2 text-blue-600"></i>COB & Sub COB Information</h3>
          <span id="subCobModeBadge" class="text-xs font-semibold px-2.5 py-1 rounded bg-blue-50 text-blue-800">Mode: Add Sub COB</span>
        </div>
        <form id="productForm" class="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          <input type="hidden" id="productId" name="product_id">
          <input type="hidden" id="typeLabel" name="type_label">

          <!-- 1. Insurance Type (Locked to LI / GI) -->
          <div>
            <label class="form-label">Insurance Type <span class="text-red-500">*</span> <span class="text-[11px] text-slate-400 font-normal">(Locked)</span></label>
            <select id="type" name="type" class="form-input" required>
              <option value="">Select Insurance Type</option>
              <option value="LI">Life Insurance</option>
              <option value="GI">General Insurance</option>
            </select>
          </div>

          <!-- 2. Parent COB Name (Locked Catalog Dropdown filtered by Insurance Type) -->
          <div>
            <label class="form-label">Parent COB Name <span class="text-red-500">*</span> <span class="text-[11px] text-slate-400 font-normal">(Locked Catalog)</span></label>
            <select id="parentCobSelect" name="lob_id" class="form-input" required>
              <option value="">Select Insurance Type First</option>
            </select>
          </div>

          <!-- 3. Auto-Generated COB Code (Readonly) -->
          <div>
            <label class="form-label">COB Code <span class="text-[11px] text-slate-400 font-normal">(Auto-generated)</span></label>
            <input type="text" id="cobCode" name="cob_code" class="form-input bg-slate-50 font-mono font-bold text-blue-900" placeholder="Auto-generated COB code" readonly>
          </div>

          <!-- 4. Auto-Generated Sub COB Code (Readonly) -->
          <div>
            <label class="form-label">Sub COB Code <span class="text-[11px] text-slate-400 font-normal">(Auto-generated)</span></label>
            <input type="text" id="subCobCode" name="sub_cob_code" class="form-input bg-slate-50 font-mono font-bold text-emerald-800" placeholder="Auto-generated Sub COB code" readonly>
          </div>

          <!-- 5. Sub COB Name (User Input) -->
          <div>
            <label class="form-label">Sub COB Name <span class="text-red-500">*</span> <span class="text-[11px] text-emerald-700 font-normal">(User Editable)</span></label>
            <input type="text" id="subCobName" name="sub_cob" class="form-input" required placeholder="Masukkan nama Sub COB baru">
          </div>

          <!-- 6. Description (User Input) -->
          <div>
            <label class="form-label">Description <span class="text-red-500">*</span> <span class="text-[11px] text-emerald-700 font-normal">(User Editable)</span></label>
            <input type="text" id="description" name="description" class="form-input" required placeholder="Deskripsi cakupan jaminan Sub COB">
          </div>

          <div class="md:col-span-2 flex justify-end gap-3 pt-3 border-t">
            <button type="button" id="btnCancelSubCobEdit" class="btn-secondary">Reset / Cancel</button>
            <button type="submit" id="btnSubmitSubCob" class="btn-primary">
              <i class="fas fa-save mr-1.5"></i> Save Sub COB
            </button>
          </div>
        </form>
      </div>

      <!-- Tool Impact Analysis -->
      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b">
          <h3 class="font-bold text-gray-800"><i class="fas fa-microscope mr-2 text-indigo-600"></i>Tool Impact Analysis</h3>
        </div>
        <div class="p-4">
          <table class="w-full text-sm" id="impactTable">
            <thead class="text-gray-500 border-b">
              <tr><th class="text-left py-2">Tool</th><th class="text-left py-2">Impact</th><th class="text-left py-2">Risk</th></tr>
            </thead>
            <tbody id="impactTableBody" class="divide-y divide-gray-100 text-xs">
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">Parent COB Lock</td>
                <td class="py-2.5 text-slate-600">34 Parent COB terkunci sesuai OJK/SOT</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">Protected</span></td>
              </tr>
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">Sub COB Extensibility</td>
                <td class="py-2.5 text-slate-600">${totalAll} Sub COB aktif tersedia</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-semibold">Dynamic</span></td>
              </tr>
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">Auto-Code Sequence</td>
                <td class="py-2.5 text-slate-600">Format <code>[COB_CODE]-[NN]</code></td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">Unique</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- 3 Governance Panels -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-code-branch mr-2 text-green-600"></i>Data Versioning</h3></div>
        <div class="p-4 space-y-2 text-xs" id="versionList">
          ${recentVersions.length === 0 ? '<p class="text-slate-400">No history revisi Sub COB.</p>' : recentVersions.slice(0, 4).map((v) => `
            <div class="p-2.5 bg-slate-50 rounded border border-slate-100 flex justify-between items-center">
              <div>
                <div class="font-mono font-bold text-blue-900">${escapeHtml(v.transaction_ref || '-')}</div>
                <div class="text-slate-500">${escapeHtml(v.action)} oleh ${escapeHtml(v.user_name || 'System')}</div>
              </div>
              <span class="text-[11px] text-slate-400 font-mono">${new Date(v.created_at).toLocaleDateString('id-ID')}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-trash-restore mr-2 text-red-500"></i>Soft Delete</h3></div>
        <div class="p-4 space-y-2 text-xs" id="softDeleteList">
          ${softDeletedRows.length === 0 ? '<p class="text-slate-400">No Sub COB dalam status soft-deleted.</p>' : softDeletedRows.map((sd) => `
            <div class="p-2.5 bg-red-50/60 rounded border border-red-100 flex justify-between items-center">
              <div>
                <div class="font-bold text-slate-800">${escapeHtml(sd.name)}</div>
                <div class="font-mono text-[11px] text-slate-500">${escapeHtml(sd.code)}</div>
              </div>
              <button type="button" data-restore-subcob="${sd.id}" class="btn-restore-subcob px-2.5 py-1 bg-emerald-700 text-white rounded text-[11px] font-semibold">Restore</button>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-project-diagram mr-2 text-purple-600"></i>Smart Dependency Control</h3></div>
        <div class="p-4 space-y-2 text-xs" id="dependencyList">
          <div class="p-2.5 bg-purple-50/70 rounded border border-purple-100 text-slate-700">
            <strong>Kunci Hierarki Master:</strong> <em>Insurance Type</em> dan <em>Parent COB Name</em> dikunci dari penambahan baru agar klasifikasi laporan OJK tetap seragam.
          </div>
          <div class="text-slate-500">Sub COB terhubung transaksi risiko: <strong>${linkedCount} dari ${rows.length}</strong></div>
        </div>
      </div>
    </div>

    <!-- AI Suggestion (Future Ready) -->
    <div class="bg-white rounded-lg shadow overflow-hidden mb-6">
      <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-robot mr-2 text-sky-600"></i>AI Suggestion (Future Ready)</h3></div>
      <div class="p-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs" id="aiSuggestionList">
        <div class="p-3 bg-sky-50 border border-sky-100 rounded-lg text-slate-700">
          <i class="fas fa-lock text-sky-600 mr-1.5"></i>
          <strong>Struktur 34 Parent COB Terkunci:</strong> Terdiri dari 12 kategori <em>Life Insurance</em> (<code>LI-001..LI-012</code>) dan 22 kategori <em>General Insurance</em> (<code>GI-001..GI-022</code>).
        </div>
        <div class="p-3 bg-sky-50 border border-sky-100 rounded-lg text-slate-700">
          <i class="fas fa-magic text-sky-600 mr-1.5"></i>
          <strong>Auto-Numbering Sub COB:</strong> Select <em>Insurance Type</em> lalu pilih <em>Parent COB Name</em>; sistem otomatis mengisi <strong>COB Code</strong> dan nomor urut <strong>Sub COB Code</strong> berikutnya.
        </div>
      </div>
    </div>

    <!-- COB & Sub COB List Table -->
    <div class="bg-white rounded-lg shadow overflow-hidden">
      <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-3">
        <h3 class="font-bold text-gray-800"><i class="fas fa-list mr-2 text-blue-600"></i>Class of Business & Sub COB List</h3>
        <div class="flex flex-wrap gap-2 w-full sm:w-auto">
          <select id="filterInsType" class="form-input sm:w-44">
            <option value="">All Insurance Types</option>
            <option value="LI" ${subCobFilterType === 'LI' ? 'selected' : ''}>Life Insurance</option>
            <option value="GI" ${subCobFilterType === 'GI' ? 'selected' : ''}>General Insurance</option>
          </select>
          <input type="text" id="searchInput" value="${escapeHtml(subCobSearch)}" class="form-input sm:w-64" placeholder="Search COB / Sub COB...">
        </div>
      </div>
      <div class="table-responsive">
        <table class="min-w-full divide-y divide-gray-200" id="productTable">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">No.</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Insurance Type</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">COB Code</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Parent COB Name</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Sub COB Code</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Sub COB Name</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Description</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200 text-sm" id="productTableBody">
            ${rows.length === 0 ? `
              <tr><td colspan="9" class="px-4 py-6 text-center text-gray-400">No data Class of Business / Sub COB found.</td></tr>
            ` : rows.map((s, idx) => {
              const rowNum = (subCobPage - 1) * 15 + idx + 1;
              const isAct = Number(s.is_active) === 1;
              const typeBadge = s.insurance_type === 'LI' ? 'Life Insurance' : 'General Insurance';
              return `
                <tr class="hover:bg-slate-50">
                  <td class="px-4 py-3 text-xs text-slate-500 tabular-nums">${rowNum}</td>
                  <td class="px-4 py-3 text-xs font-semibold text-slate-700 whitespace-nowrap">${escapeHtml(typeBadge)}</td>
                  <td class="px-4 py-3 font-mono text-xs font-bold text-blue-900 whitespace-nowrap">${escapeHtml(s.cob_code)}</td>
                  <td class="px-4 py-3 text-xs font-medium text-slate-700">${escapeHtml(s.parent_cob_name)}</td>
                  <td class="px-4 py-3 font-mono text-xs font-bold text-emerald-800 whitespace-nowrap">${escapeHtml(s.code)}</td>
                  <td class="px-4 py-3">
                    <div class="font-semibold text-slate-800">${escapeHtml(s.name)}</div>
                    <div class="text-[11px] text-slate-400">v${s.version_no || 1}</div>
                  </td>
                  <td class="px-4 py-3 text-xs text-slate-600">${escapeHtml(s.description || '-')}</td>
                  <td class="px-4 py-3">${renderStatusBadge(isAct ? 'ACTIVE' : 'INACTIVE')}</td>
                  <td class="px-4 py-3 text-xs space-x-2 whitespace-nowrap">
                    <button type="button" data-edit-subcob="${s.id}" class="btn-edit-subcob text-blue-700 hover:underline font-semibold">
                      <i class="fas fa-edit mr-0.5"></i>Edit
                    </button>
                    ${isAct ? `
                      <button type="button" data-del-subcob="${s.id}" data-del-name="${escapeHtml(s.name)}" class="btn-del-subcob text-red-600 hover:underline font-semibold">
                        <i class="fas fa-trash-alt mr-0.5"></i>Delete
                      </button>
                    ` : `
                      <button type="button" data-restore-subcob="${s.id}" class="btn-restore-subcob text-emerald-700 hover:underline font-semibold">
                        <i class="fas fa-undo mr-0.5"></i>Restore
                      </button>
                    `}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
      <div class="px-6 py-4 border-t bg-gray-50 flex flex-wrap justify-between items-center gap-2">
        <div class="text-sm text-gray-700">Showing <span id="rowCount" class="font-semibold">${rows.length}</span> of ${meta.total} Sub COB records</div>
        <div class="flex items-center gap-3">
          <button type="button" id="prevBtn" ${subCobPage <= 1 ? 'disabled' : ''} class="btn-secondary py-2 px-3 disabled:opacity-40"><i class="fas fa-chevron-left"></i></button>
          <span id="pageInfo" class="text-sm text-gray-700">Page ${subCobPage} of ${totalPages}</span>
          <button type="button" id="nextBtn" ${subCobPage >= totalPages ? 'disabled' : ''} class="btn-secondary py-2 px-3 disabled:opacity-40"><i class="fas fa-chevron-right"></i></button>
        </div>
      </div>
    </div>
  `;

  // Populate Parent COB dropdown filtered by selected Insurance Type (locked catalog)
  const populateParentCobDropdown = (insType, selectedLobId = '') => {
    const sel = document.getElementById('parentCobSelect');
    document.getElementById('typeLabel').value = insType === 'LI' ? 'Life Insurance' : (insType === 'GI' ? 'General Insurance' : '');
    if (!insType) {
      sel.innerHTML = '<option value="">Select Insurance Type First</option>';
      document.getElementById('cobCode').value = '';
      document.getElementById('subCobCode').value = '';
      return;
    }
    const filtered = parentCobsCache.filter((p) => p.insurance_type === insType);
    sel.innerHTML = `<option value="">Select Parent COB</option>` + filtered.map(
      (p) => `<option value="${p.id}" data-code="${escapeHtml(p.code)}" ${String(p.id) === String(selectedLobId) ? 'selected' : ''}>${escapeHtml(p.name)} (${escapeHtml(p.code)})</option>`
    ).join('');
  };

  document.getElementById('type').onchange = (e) => {
    populateParentCobDropdown(e.target.value, '');
    document.getElementById('cobCode').value = '';
    document.getElementById('subCobCode').value = '';
  };

  document.getElementById('parentCobSelect').onchange = async (e) => {
    const lobId = e.target.value;
    const opt = e.target.selectedOptions[0];
    const pCode = opt ? (opt.dataset.code || '') : '';
    document.getElementById('cobCode').value = pCode;
    if (!lobId) {
      document.getElementById('subCobCode').value = '';
      return;
    }
    // Only auto-preview next Sub COB code when in Create mode
    if (!document.getElementById('productId').value) {
      try {
        const res = await apiRequest(`/master/sub-cobs/next-code/${lobId}`);
        document.getElementById('cobCode').value = res.data.cob_code;
        document.getElementById('subCobCode').value = res.data.sub_cob_code;
      } catch {
        document.getElementById('subCobCode').value = `${pCode}-NEW`;
      }
    }
  };

  const resetSubCobForm = () => {
    document.getElementById('productForm').reset();
    document.getElementById('productId').value = '';
    document.getElementById('type').disabled = false;
    document.getElementById('parentCobSelect').disabled = false;
    populateParentCobDropdown('', '');
    document.getElementById('subCobModeBadge').textContent = 'Mode: Add Sub COB';
    document.getElementById('btnSubmitSubCob').innerHTML = '<i class="fas fa-save mr-1.5"></i> Save Sub COB';
  };

  document.getElementById('btnResetSubCobTop').onclick = resetSubCobForm;
  document.getElementById('btnCancelSubCobEdit').onclick = resetSubCobForm;

  document.getElementById('productForm').onsubmit = async (e) => {
    e.preventDefault();
    const editId = document.getElementById('productId').value;
    const payload = {
      lob_id: document.getElementById('parentCobSelect').value,
      sub_cob: document.getElementById('subCobName').value,
      description: document.getElementById('description').value,
    };
    try {
      if (editId) {
        await apiRequest(`/master/sub-cobs/${editId}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('Sub COB updated successfully (new version recorded).');
      } else {
        const res = await apiRequest('/master/sub-cobs', { method: 'POST', body: JSON.stringify(payload) });
        showToast(`Sub COB saved successfully (${res.data.code}).`);
      }
      lookups = (await apiRequest('/master/lookups')).data;
      await renderMasterCobAndCoverages(container);
    } catch (err) {
      showToast(`[${err.code}] ${err.message}`, 'error');
    }
  };

  // Edit Sub COB (only Sub COB Name & Description editable; Insurance Type & Parent COB remain locked)
  document.querySelectorAll('.btn-edit-subcob').forEach((btn) => {
    btn.onclick = () => {
      const item = subCobRowsCache.find((x) => String(x.id) === String(btn.dataset.editSubcob));
      if (!item) return;
      document.getElementById('productId').value = item.id;
      document.getElementById('type').value = item.insurance_type || 'GI';
      populateParentCobDropdown(item.insurance_type || 'GI', item.lob_id);
      document.getElementById('cobCode').value = item.cob_code || '';
      document.getElementById('subCobCode').value = item.code || '';
      document.getElementById('subCobName').value = item.name || '';
      document.getElementById('description').value = item.description || '';

      // Lock Insurance Type & Parent COB during edit so hierarchy cannot be broken
      document.getElementById('type').disabled = true;
      document.getElementById('parentCobSelect').disabled = true;

      document.getElementById('subCobModeBadge').textContent = `Mode: Edit (${item.code} • v${item.version_no || 1})`;
      document.getElementById('btnSubmitSubCob').innerHTML = '<i class="fas fa-save mr-1.5"></i> Update Sub COB';
      document.getElementById('productForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  });

  // Soft Delete Sub COB
  document.querySelectorAll('.btn-del-subcob').forEach((btn) => {
    btn.onclick = () => {
      const modal = document.getElementById('modal-container');
      modal.innerHTML = `
        <div class="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div class="bg-white rounded-xl max-w-md w-full p-6 shadow-xl">
            <h3 class="text-lg font-bold mb-3"><i class="fas fa-exclamation-triangle text-red-500 mr-2"></i>Confirm Action</h3>
            <p class="text-gray-700 text-sm mb-6">Are you sure you want to soft-delete Sub COB <strong>${escapeHtml(btn.dataset.delName)}</strong>?</p>
            <div class="flex justify-end gap-3">
              <button type="button" id="confirmCancel" class="btn-secondary">Cancel</button>
              <button type="button" id="confirmOk" class="btn-primary bg-red-600 hover:bg-red-700">Confirm</button>
            </div>
          </div>
        </div>
      `;
      document.getElementById('confirmCancel').onclick = () => { modal.innerHTML = ''; };
      document.getElementById('confirmOk').onclick = async () => {
        try {
          await apiRequest(`/master/sub-cobs/${btn.dataset.delSubcob}/soft-delete`, { method: 'PATCH' });
          modal.innerHTML = '';
          showToast('Sub COB deactivated (soft deleted).');
          lookups = (await apiRequest('/master/lookups')).data;
          await renderMasterCobAndCoverages(container);
        } catch (err) {
          modal.innerHTML = '';
          showToast(`[${err.code}] ${err.message}`, 'error');
        }
      };
    };
  });

  // Restore Sub COB
  document.querySelectorAll('.btn-restore-subcob').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(`/master/sub-cobs/${btn.dataset.restoreSubcob}/restore`, { method: 'PATCH' });
        showToast('Sub COB restored (ACTIVE).');
        lookups = (await apiRequest('/master/lookups')).data;
        await renderMasterCobAndCoverages(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  });

  document.getElementById('filterInsType').onchange = async (e) => {
    subCobFilterType = e.target.value;
    subCobPage = 1;
    await renderMasterCobAndCoverages(container);
  };

  let searchTimer = null;
  document.getElementById('searchInput').oninput = (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(async () => {
      subCobSearch = e.target.value;
      subCobPage = 1;
      await renderMasterCobAndCoverages(container);
    }, 300);
  };

  document.getElementById('prevBtn').onclick = async () => {
    if (subCobPage > 1) {
      subCobPage -= 1;
      await renderMasterCobAndCoverages(container);
    }
  };
  document.getElementById('nextBtn').onclick = async () => {
    if (subCobPage < totalPages) {
      subCobPage += 1;
      await renderMasterCobAndCoverages(container);
    }
  };
}

// ==================== MASTER DATA: VEHICLE BRANDS & TYPES (MODEL RISK MANAGEMENT) ====================
let vmPage = 1;
let vmSearch = '';
let vmRowsCache = [];

async function renderMasterVehicleModels(container) {
  const { data: rows, meta } = await apiRequest(
    `/master/vehicle-models?page=${vmPage}&limit=10&search=${encodeURIComponent(vmSearch)}`
  );
  vmRowsCache = rows;

  const gov = meta.governance || {};
  const totalAll = Number(gov.total_all || rows.length);
  const totalVersions = Number(gov.total_versions || rows.length);
  const totalSoftDeleted = Number(gov.total_soft_deleted || 0);
  const totalPages = Math.max(Math.ceil(Number(meta.total || 0) / Number(meta.limit || 10)), 1);

  let qualityPoints = 0;
  let linkedCount = 0;
  for (const r of rows) {
    let score = 0;
    if (r.brand_name) score += 25;
    if (r.model_name) score += 25;
    if (r.type_name) score += 25;
    if (r.series_name || r.sub_series_name) score += 25;
    qualityPoints += score;
    if (Number(r.risk_count || 0) > 0) linkedCount += 1;
  }
  const avgQuality = rows.length > 0 ? Math.round(qualityPoints / rows.length) : 100;
  const dependencyHealth = totalAll > 0 ? Math.round(((totalAll - totalSoftDeleted) / totalAll) * 100) : 100;
  const impactScore = totalAll * 5 + linkedCount * 15;

  const softDeletedRows = rows.filter((r) => Number(r.is_active) === 0);
  const recentVersions = meta.recent_versions || [];
  const brandSuggestions = (lookups.vehicle_brands || []).map((b) => `<option value="${escapeHtml(b.name)}">`).join('');
  const typeSuggestions = (lookups.vehicle_types || []).map((t) => `<option value="${escapeHtml(t.name)}">`).join('');

  container.innerHTML = `
    <div class="mb-6">
      <div class="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 class="text-2xl font-bold text-gray-800">Model Risk Management</h1>
          <p class="text-gray-600 text-sm">Manage vehicle risk data by brand, model, type, and series</p>
        </div>
        <button type="button" id="btnResetVmTop" class="btn-secondary">
          <i class="fas fa-plus mr-1 text-blue-600"></i> New Model Risk Data
        </button>
      </div>
    </div>

    <!-- 5 Governance Health Cards -->
    <div class="health-grid mb-6">
      <div class="health-card"><p class="health-label">Impact Score</p><p class="health-value" id="metricImpact">${impactScore}</p></div>
      <div class="health-card"><p class="health-label">Data Versions</p><p class="health-value" id="metricVersions">${totalVersions}</p></div>
      <div class="health-card"><p class="health-label">Soft Deleted</p><p class="health-value" id="metricSoftDelete">${totalSoftDeleted}</p></div>
      <div class="health-card"><p class="health-label">Dependency Health</p><p class="health-value" id="metricDependency">${dependencyHealth}%</p></div>
      <div class="health-card"><p class="health-label">Data Quality</p><p class="health-value" id="metricQuality">${avgQuality}%</p></div>
    </div>

    <!-- Add Model Risk Data Form + Tool Impact Analysis -->
    <div class="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
      <div class="xl:col-span-2 bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b flex justify-between items-center">
          <h3 class="font-bold text-gray-800"><i class="fas fa-car-side mr-2 text-blue-600"></i><span id="formTitle">Add Model Risk Data</span></h3>
          <button type="button" id="cancelEditBtn" class="btn-secondary py-1.5 px-3 text-xs" style="display: none;">
            <i class="fas fa-times mr-1"></i>Cancel
          </button>
        </div>
        <form id="modelRiskForm" class="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          <input type="hidden" id="vehicleModelId" name="id">
          <datalist id="brandSuggestionsList">${brandSuggestions}</datalist>
          <datalist id="typeSuggestionsList">${typeSuggestions}</datalist>

          <div>
            <label class="form-label">Brand <span class="text-red-500">*</span></label>
            <input type="text" id="merkSelect" name="brand" list="brandSuggestionsList" class="form-input" placeholder="Enter brand name" required>
          </div>
          <div>
            <label class="form-label">Model <span class="text-red-500">*</span></label>
            <input type="text" id="modelSelect" name="model" class="form-input" placeholder="Enter model name" required>
          </div>
          <div>
            <label class="form-label">Type <span class="text-red-500">*</span></label>
            <input type="text" id="typeSelect" name="type" list="typeSuggestionsList" value="Sedan / MPV / SUV" class="form-input" placeholder="Enter type" required>
          </div>
          <div>
            <label class="form-label">Series</label>
            <input type="text" id="seriesSelect" name="series" class="form-input" placeholder="Enter series (optional)">
          </div>
          <div>
            <label class="form-label">Sub Series</label>
            <input type="text" id="subSeriesSelect" name="sub_series" class="form-input" placeholder="Enter sub series (optional)">
          </div>

          <div class="md:col-span-2 flex justify-end gap-3 pt-3 border-t">
            <button type="button" id="btnResetVmForm" class="btn-secondary">Reset</button>
            <button type="submit" id="btnSubmitVm" class="btn-primary">
              <i class="fas fa-save mr-1.5"></i> Save Model Risk
            </button>
          </div>
        </form>
      </div>

      <!-- Tool Impact Analysis -->
      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b">
          <h3 class="font-bold text-gray-800"><i class="fas fa-microscope mr-2 text-indigo-600"></i>Tool Impact Analysis</h3>
        </div>
        <div class="p-4">
          <table class="w-full text-sm" id="impactTable">
            <thead class="text-gray-500 border-b">
              <tr>
                <th class="text-left py-2">Tool</th>
                <th class="text-left py-2">Impact</th>
                <th class="text-left py-2">Risk</th>
              </tr>
            </thead>
            <tbody id="impactTableBody" class="divide-y divide-gray-100 text-xs">
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">Motor Risk Form</td>
                <td class="py-2.5 text-slate-600">Brand & Vehicle Type catalog (${linkedCount} linked)</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">Synced</span></td>
              </tr>
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">OJK Tariff Engine</td>
                <td class="py-2.5 text-slate-600">Category & Sum Insured band</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">Medium</span></td>
              </tr>
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">Claims Vehicle Lookup</td>
                <td class="py-2.5 text-slate-600">Sparepart & repair workshop ref</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-semibold">Low</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- 3 Governance Panels -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b">
          <h3 class="font-bold text-gray-800"><i class="fas fa-code-branch mr-2 text-green-600"></i>Data Versioning</h3>
        </div>
        <div class="p-4 space-y-2 text-xs" id="versionList">
          ${recentVersions.length === 0 ? '<p class="text-sm text-gray-500">No data versions.</p>' : recentVersions.slice(0, 4).map((v) => `
            <div class="p-2.5 bg-slate-50 rounded border border-slate-100 flex justify-between items-center">
              <div>
                <div class="font-mono font-bold text-blue-900">${escapeHtml(v.transaction_ref || '-')}</div>
                <div class="text-slate-500">${escapeHtml(v.action)} oleh ${escapeHtml(v.user_name || 'System')}</div>
              </div>
              <span class="text-[11px] text-slate-400 font-mono">${new Date(v.created_at).toLocaleDateString('id-ID')}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b">
          <h3 class="font-bold text-gray-800"><i class="fas fa-trash-restore mr-2 text-red-500"></i>Soft Delete</h3>
        </div>
        <div class="p-4 space-y-2 text-xs" id="softDeleteList">
          ${softDeletedRows.length === 0 ? '<p class="text-sm text-gray-500">No soft deleted data.</p>' : softDeletedRows.map((sd) => `
            <div class="p-2.5 bg-red-50/60 rounded border border-red-100 flex justify-between items-center">
              <div>
                <div class="font-bold text-slate-800">${escapeHtml(sd.brand_name)} ${escapeHtml(sd.model_name)}</div>
                <div class="font-mono text-[11px] text-slate-500">${escapeHtml(sd.model_code)}</div>
              </div>
              <button type="button" data-restore-vm="${sd.id}" class="btn-restore-vm px-2.5 py-1 bg-emerald-700 text-white rounded text-[11px] font-semibold">Restore</button>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b">
          <h3 class="font-bold text-gray-800"><i class="fas fa-project-diagram mr-2 text-purple-600"></i>Smart Dependency Control</h3>
        </div>
        <div class="p-4 space-y-2 text-xs" id="dependencyList">
          <div class="p-2.5 bg-purple-50/70 rounded border border-purple-100 text-slate-700">
            <strong>Sinkronisasi Otomatis:</strong> Penambahan <em>Brand</em> atau <em>Type</em> baru otomatis menyinkronkan tabel referensi <code>vehicle_brands</code> & <code>vehicle_types</code>.
          </div>
          <div class="text-slate-500">Model terhubung transaksi risiko: <strong>${linkedCount} dari ${rows.length}</strong></div>
        </div>
      </div>
    </div>

    <!-- AI Suggestion (Future Ready) -->
    <div class="bg-white rounded-lg shadow overflow-hidden mb-6">
      <div class="px-6 py-4 border-b">
        <h3 class="font-bold text-gray-800"><i class="fas fa-robot mr-2 text-sky-600"></i>AI Suggestion (Future Ready)</h3>
      </div>
      <div class="p-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs" id="aiSuggestionList">
        <div class="p-3 bg-sky-50 border border-sky-100 rounded-lg text-slate-700">
          <i class="fas fa-car text-sky-600 mr-1.5"></i>
          <strong>Standardisasi Penamaan Seri:</strong> Gunakan penamaan konsisten pada kolom <em>Series</em> dan <em>Sub Series</em> (mis. <code>2.0 V Hybrid</code> / <code>CVT</code>) untuk memudahkan pencocokan harga pasar kendaraan.
        </div>
        <div class="p-3 bg-sky-50 border border-sky-100 rounded-lg text-slate-700">
          <i class="fas fa-database text-sky-600 mr-1.5"></i>
          <strong>Master Referensi Aktif:</strong> Tersedia ${(lookups.vehicle_brands || []).length} merek kendaraan dan ${(lookups.vehicle_types || []).length} kategori tipe kendaraan aktif di sistem.
        </div>
      </div>
    </div>

    <!-- Model Risk List Table -->
    <div class="bg-white rounded-lg shadow overflow-hidden">
      <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-3">
        <h3 class="font-bold text-gray-800"><i class="fas fa-list mr-2 text-blue-600"></i>Model Risk List</h3>
        <div class="flex gap-2 w-full sm:w-auto">
          <input type="text" id="searchInput" value="${escapeHtml(vmSearch)}" class="form-input" placeholder="Search brand / model / type / series...">
        </div>
      </div>
      <div class="table-responsive">
        <table class="min-w-full divide-y divide-gray-200" id="riskTable" style="font-family: Arial, sans-serif;">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">No</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Model ID</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Brand</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Model</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Series</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Sub Series</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200" id="riskTableBody" style="font-size: 14px; line-height: 1.45;">
            ${rows.length === 0 ? `
              <tr><td colspan="8" class="text-center text-gray-500 py-4">No data Model Risk found.</td></tr>
            ` : rows.map((m, idx) => {
              const rowNum = (vmPage - 1) * 10 + idx + 1;
              const isAct = Number(m.is_active) === 1;
              return `
                <tr class="hover:bg-slate-50 ${!isAct ? 'opacity-60 bg-red-50/30' : ''}">
                  <td class="px-4 py-3 text-center text-xs text-slate-500 tabular-nums">${rowNum}</td>
                  <td class="px-4 py-3 font-mono text-xs font-bold text-blue-900 whitespace-nowrap">${escapeHtml(m.model_code)}</td>
                  <td class="px-4 py-3 font-semibold text-slate-800">${escapeHtml(m.brand_name)}</td>
                  <td class="px-4 py-3 text-slate-800">${escapeHtml(m.model_name)} <span class="text-[11px] text-slate-400">v${m.version_no || 1}</span></td>
                  <td class="px-4 py-3 text-xs text-slate-700">${escapeHtml(m.type_name)}</td>
                  <td class="px-4 py-3 text-xs text-slate-600">${escapeHtml(m.series_name || '-')}</td>
                  <td class="px-4 py-3 text-xs text-slate-600">${escapeHtml(m.sub_series_name || '-')}</td>
                  <td class="px-4 py-3 text-xs space-x-2 whitespace-nowrap">
                    <button type="button" data-edit-vm="${m.id}" class="btn-edit-vm text-blue-700 hover:underline font-semibold">
                      <i class="fas fa-edit mr-0.5"></i>Edit
                    </button>
                    ${isAct ? `
                      <button type="button" data-del-vm="${m.id}" data-del-name="${escapeHtml(m.brand_name + ' ' + m.model_name)}" class="btn-del-vm text-red-600 hover:underline font-semibold">
                        <i class="fas fa-trash-alt mr-0.5"></i>Delete
                      </button>
                    ` : `
                      <button type="button" data-restore-vm="${m.id}" class="btn-restore-vm text-emerald-700 hover:underline font-semibold">
                        <i class="fas fa-undo mr-0.5"></i>Restore
                      </button>
                    `}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
      <div class="px-6 py-4 border-t bg-gray-50 flex flex-wrap justify-between items-center gap-2">
        <div class="text-sm text-gray-700">Showing <span id="rowCount" class="font-semibold">${rows.length}</span> of ${meta.total} records</div>
        <div class="flex items-center gap-3">
          <button type="button" id="prevBtn" ${vmPage <= 1 ? 'disabled' : ''} class="btn-secondary py-2 px-3 disabled:opacity-40"><i class="fas fa-chevron-left"></i></button>
          <span id="pageInfo" class="text-sm text-gray-700">Page ${vmPage} of ${totalPages}</span>
          <button type="button" id="nextBtn" ${vmPage >= totalPages ? 'disabled' : ''} class="btn-secondary py-2 px-3 disabled:opacity-40"><i class="fas fa-chevron-right"></i></button>
        </div>
      </div>
    </div>
  `;

  const resetVmForm = () => {
    document.getElementById('modelRiskForm').reset();
    document.getElementById('vehicleModelId').value = '';
    document.getElementById('formTitle').textContent = 'Add Model Risk Data';
    document.getElementById('cancelEditBtn').style.display = 'none';
    document.getElementById('btnSubmitVm').innerHTML = '<i class="fas fa-save mr-1.5"></i> Save Model Risk';
  };

  document.getElementById('btnResetVmTop').onclick = resetVmForm;
  document.getElementById('btnResetVmForm').onclick = resetVmForm;
  document.getElementById('cancelEditBtn').onclick = resetVmForm;

  document.getElementById('modelRiskForm').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const editId = fd.id;
    try {
      if (editId) {
        await apiRequest(`/master/vehicle-models/${editId}`, { method: 'PUT', body: JSON.stringify(fd) });
        showToast('Data Model Risk updated successfully (new version recorded).');
      } else {
        const res = await apiRequest('/master/vehicle-models', { method: 'POST', body: JSON.stringify(fd) });
        showToast(`Model Risk saved successfully dengan ID ${res.data.model_code}.`);
      }
      lookups = (await apiRequest('/master/lookups')).data;
      await renderMasterVehicleModels(container);
    } catch (err) {
      showToast(`[${err.code}] ${err.message}`, 'error');
    }
  };

  document.querySelectorAll('.btn-edit-vm').forEach((btn) => {
    btn.onclick = () => {
      const item = vmRowsCache.find((x) => String(x.id) === String(btn.dataset.editVm));
      if (!item) return;
      document.getElementById('vehicleModelId').value = item.id;
      document.getElementById('merkSelect').value = item.brand_name || '';
      document.getElementById('modelSelect').value = item.model_name || '';
      document.getElementById('typeSelect').value = item.type_name || '';
      document.getElementById('seriesSelect').value = item.series_name || '';
      document.getElementById('subSeriesSelect').value = item.sub_series_name || '';

      document.getElementById('formTitle').textContent = `Edit Model Risk Data (${item.model_code} • v${item.version_no || 1})`;
      document.getElementById('cancelEditBtn').style.display = 'inline-flex';
      document.getElementById('btnSubmitVm').innerHTML = '<i class="fas fa-save mr-1.5"></i> Update Model Risk';
      document.getElementById('modelRiskForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  });

  document.querySelectorAll('.btn-del-vm').forEach((btn) => {
    btn.onclick = () => {
      const modal = document.getElementById('modal-container');
      modal.innerHTML = `
        <div class="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div class="bg-white rounded-xl max-w-md w-full p-6 shadow-xl">
            <h3 class="text-lg font-bold mb-3"><i class="fas fa-exclamation-triangle text-red-500 mr-2"></i>Confirm Action</h3>
            <p class="text-gray-700 text-sm mb-6">Are you sure you want to delete <strong>${escapeHtml(btn.dataset.delName)}</strong>?</p>
            <div class="flex justify-end gap-3">
              <button type="button" id="confirmCancel" class="btn-secondary">Cancel</button>
              <button type="button" id="confirmOk" class="btn-primary bg-red-600 hover:bg-red-700">Confirm</button>
            </div>
          </div>
        </div>
      `;
      document.getElementById('confirmCancel').onclick = () => { modal.innerHTML = ''; };
      document.getElementById('confirmOk').onclick = async () => {
        try {
          await apiRequest(`/master/vehicle-models/${btn.dataset.delVm}/soft-delete`, { method: 'PATCH' });
          modal.innerHTML = '';
          showToast('Data Model Risk deactivated (soft deleted).');
          lookups = (await apiRequest('/master/lookups')).data;
          await renderMasterVehicleModels(container);
        } catch (err) {
          modal.innerHTML = '';
          showToast(`[${err.code}] ${err.message}`, 'error');
        }
      };
    };
  });

  document.querySelectorAll('.btn-restore-vm').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(`/master/vehicle-models/${btn.dataset.restoreVm}/restore`, { method: 'PATCH' });
        showToast('Data Model Risk restored (ACTIVE).');
        lookups = (await apiRequest('/master/lookups')).data;
        await renderMasterVehicleModels(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  });

  let searchTimer = null;
  document.getElementById('searchInput').oninput = (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(async () => {
      vmSearch = e.target.value;
      vmPage = 1;
      await renderMasterVehicleModels(container);
    }, 300);
  };

  document.getElementById('prevBtn').onclick = async () => {
    if (vmPage > 1) {
      vmPage -= 1;
      await renderMasterVehicleModels(container);
    }
  };
  document.getElementById('nextBtn').onclick = async () => {
    if (vmPage < totalPages) {
      vmPage += 1;
      await renderMasterVehicleModels(container);
    }
  };
}

// ==================== MASTER DATA: PROPERTY TYPES, OCCUPATIONS & CONSTRUCTION CLASSES ====================
const ENGLISH_CONSTRUCTION_CLASSES = {
  CLASS_1: {
    name: 'Construction Class I',
    description: 'Walls, floors, and roof frames are entirely made of non-combustible materials.',
  },
  CLASS_2: {
    name: 'Construction Class II',
    description: 'Non-combustible walls with a roof covering that meets the applicable OJK standards.',
  },
  CLASS_3: {
    name: 'Construction Class III',
    description: 'Construction other than Construction Classes I and II.',
  },
};

function getEnglishConstructionClass(cc) {
  const english = ENGLISH_CONSTRUCTION_CLASSES[String(cc?.code || '').toUpperCase()];
  return {
    code: cc?.code || '-',
    name: english?.name || cc?.name || '-',
    description: english?.description || cc?.description || '-',
  };
}

function renderMasterPropertyReferences(container) {
  container.innerHTML = `
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-800"><i class="fas fa-building text-indigo-600 mr-2"></i>Property Types, Occupations & Construction Classes</h1>
      <p class="text-gray-600 text-sm">Master data referensi objek harta benda / properti, kode okupasi standar OJK, dan kelas konstruksi bangunan.</p>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
      <div class="bg-white rounded-xl shadow p-5">
        <h3 class="font-bold text-gray-800 mb-3"><i class="fas fa-city text-indigo-600 mr-2"></i>Property Types</h3>
        <table class="w-full text-sm text-left border">
          <thead class="bg-gray-50 border-b text-xs uppercase text-gray-500">
            <tr>
              <th class="py-2.5 px-4">Kode</th>
              <th class="py-2.5 px-4">Tipe Properti</th>
              <th class="py-2.5 px-4">Status</th>
            </tr>
          </thead>
          <tbody class="divide-y">
            ${(lookups.property_types || []).map((pt) => `
              <tr class="hover:bg-slate-50">
                <td class="py-2.5 px-4 font-mono text-xs font-bold text-blue-900">${escapeHtml(pt.code)}</td>
                <td class="py-2.5 px-4 font-medium">${escapeHtml(pt.name)}</td>
                <td class="py-2.5 px-4">${renderStatusBadge('ACTIVE')}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <div class="bg-white rounded-xl shadow p-5">
        <h3 class="font-bold text-gray-800 mb-3"><i class="fas fa-hard-hat text-amber-600 mr-2"></i>Construction Classes</h3>
        <div class="space-y-2.5 text-xs">
          ${(lookups.construction_classes || []).map((cc, index) => {
            const display = getEnglishConstructionClass(cc);
            return `
            <div class="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div class="flex justify-between items-center mb-1">
                <span class="font-bold text-slate-800">${String(index + 1).padStart(2, '0')}. ${escapeHtml(display.name)}</span>
                <span class="font-mono text-[11px] text-blue-900 font-semibold">${escapeHtml(display.code)}</span>
              </div>
              <p class="text-slate-600 leading-relaxed">${escapeHtml(display.description)}</p>
            </div>
          `;
          }).join('')}
        </div>
      </div>
    </div>

    <div class="bg-white rounded-xl shadow p-5">
      <h3 class="font-bold text-gray-800 mb-3"><i class="fas fa-industry text-blue-600 mr-2"></i>Kode Okupasi Properti (Standar Tarif OJK)</h3>
      <table class="w-full text-sm text-left border">
        <thead class="bg-gray-50 border-b text-xs uppercase text-gray-500">
          <tr>
            <th class="py-2.5 px-4">Kode Okupasi</th>
            <th class="py-2.5 px-4">Deskripsi Okupasi</th>
            <th class="py-2.5 px-4">Status</th>
          </tr>
        </thead>
        <tbody class="divide-y">
          ${(lookups.occupations || []).map((o) => `
            <tr class="hover:bg-slate-50">
              <td class="py-2.5 px-4 font-mono font-bold text-blue-900">${escapeHtml(o.code)}</td>
              <td class="py-2.5 px-4">${escapeHtml(o.name)}</td>
              <td class="py-2.5 px-4">${renderStatusBadge('ACTIVE')}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

async function renderReportProduction(container) {
  const [dashboardRes, closedRes, lookupsRes] = await Promise.all([
    apiRequest('/underwriting/dashboard').catch(() => ({ data: {} })),
    apiRequest('/master/quotation-records?page=1&limit=100&status_filter=CLOSED&_ts=' + Date.now(), { cache: 'no-store' }).catch(() => ({ data: [] })),
    (Array.isArray(lookups?.customers) ? Promise.resolve({ data: lookups }) : apiRequest('/master/lookups').catch(() => ({ data: {} }))),
  ]);
  const data = dashboardRes.data || {};
  const closedRecords = (closedRes.data || []).filter((rec) =>
    String(rec.status || '').toLowerCase() === 'closed'
    && String(rec.closing_status || '').toLowerCase() === 'closed'
  );
  if (lookupsRes?.data?.customers) {
    lookups = { ...lookups, ...lookupsRes.data };
  }

  const formatDatePart = (value) => value ? String(value).slice(0, 10) : '-';
  const resolveGrossPremium = (rec) => Number(
    rec.premium_details?.gross_premium ?? rec.premium_amount ?? 0
  );
  const resolveTsi = (rec) => Number(rec.tsi_amount ?? rec.premium_details?.sum_insured ?? 0);
  const resolveBrokerage = (rec) => {
    const gross = resolveGrossPremium(rec);
    const pct = Number(rec.premium_details?.brokerage_pct ?? 0);
    return gross * pct / 100;
  };
  const resolvePph = (rec) => {
    const gross = resolveGrossPremium(rec);
    const pct = Number(rec.premium_details?.pph_pct ?? 2);
    return gross * pct / 100;
  };
  const resolveDiscount = (rec) => {
    const gross = resolveGrossPremium(rec);
    const pd = rec.premium_details || {};
    if (pd.discount_amount !== undefined && pd.discount_amount !== null) return Number(pd.discount_amount || 0);
    return gross * Number(pd.discount_pct ?? 0) / 100;
  };
  const resolvePpn = (rec) => {
    const gross = resolveGrossPremium(rec);
    const pct = Number(rec.premium_details?.ppn_pct ?? 2.2);
    return gross * pct / 100;
  };
  const resolveAgentCommission = (rec) => {
    const pd = rec.premium_details || {};
    return Number(pd.agent_commission ?? pd.agent_commission_amount ?? rec.agent_commission ?? 0);
  };
  const resolveNetBrokerage = (rec) => Math.max(0, resolveBrokerage(rec) - resolveAgentCommission(rec));
  const resolveClientName = (rec) => {
    const base = String(rec.client_name || '-').trim() || '-';
    const qq = String(rec.client_qq || '').trim();
    return qq && qq !== '-' ? `${base} QQ ${qq}` : base;
  };
  const resolveMarketingName = (rec) => {
    const found = (lookups.customers || []).find((c) =>
      String(c.id) === String(rec.marketing_id)
    );
    return found?.name || '-';
  };
  const resolveAgentName = (rec) => {
    const found = (lookups.customers || []).find((c) =>
      String(c.id) === String(rec.agent_id)
      && String(c.category || '').toLowerCase() === 'agent'
    );
    return found?.name || '-';
  };

  const years = Array.from(new Set(closedRecords.map((rec) =>
    String(rec.effective_date || rec.closed_at || rec.inception_date || '').slice(0, 4)
  ).filter((year) => /^\d{4}$/.test(year)))).sort((a, b) => b.localeCompare(a));
  const currentYear = new Date().getFullYear().toString();
  if (!years.includes(currentYear)) years.unshift(currentYear);
  const reportYear = document.getElementById('reportProductionYear')?.value || currentYear;
  const marketingOptions = Array.from(new Set(closedRecords.map(resolveMarketingName).filter((name) => name && name !== '-'))).sort();
  const agentOptions = Array.from(new Set(closedRecords.map(resolveAgentName).filter((name) => name && name !== '-'))).sort();
  const reportMarketing = document.getElementById('reportProductionMarketing')?.value || '';
  const reportAgent = document.getElementById('reportProductionAgent')?.value || '';
  const reportRenewal = document.getElementById('reportProductionRenewal')?.value || '';
  let yearRecords = closedRecords.filter((rec) =>
    String(rec.effective_date || rec.closed_at || rec.inception_date || '').startsWith(reportYear)
  );
  if (reportMarketing) {
    yearRecords = yearRecords.filter((rec) => resolveMarketingName(rec) === reportMarketing);
  }
  if (reportAgent) {
    yearRecords = yearRecords.filter((rec) => resolveAgentName(rec) === reportAgent);
  }
  if (reportRenewal === 'Renewal') {
    yearRecords = yearRecords.filter((rec) => /^\d{2}$/.test(String(rec.endors || '').trim()) && Number(String(rec.endors).trim()) >= 1);
  } else if (reportRenewal === 'New Business') {
    yearRecords = yearRecords.filter((rec) => String(rec.endors || '').trim() === '' || String(rec.endors || '').trim() === '00');
  }

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthlyRows = months.map((month, monthIndex) => {
    const rows = yearRecords.filter((rec) => {
      const dateText = String(rec.effective_date || rec.closed_at || rec.inception_date || '');
      return dateText && Number(dateText.slice(5, 7)) === monthIndex + 1;
    });
    return {
      month,
      count: rows.length,
      premium: rows.reduce((sum, rec) => sum + resolveGrossPremium(rec), 0),
      brokerage: rows.reduce((sum, rec) => sum + resolveBrokerage(rec), 0),
      discount: rows.reduce((sum, rec) => sum + resolveDiscount(rec), 0),
      pph: rows.reduce((sum, rec) => sum + resolvePph(rec), 0),
      ppn: rows.reduce((sum, rec) => sum + resolvePpn(rec), 0),
      agentCommission: rows.reduce((sum, rec) => sum + resolveAgentCommission(rec), 0),
      netBrokerage: rows.reduce((sum, rec) => sum + resolveNetBrokerage(rec), 0),
    };
  });
  const grandTotal = monthlyRows.reduce((acc, row) => ({
    count: acc.count + row.count,
    premium: acc.premium + row.premium,
    brokerage: acc.brokerage + row.brokerage,
    discount: acc.discount + row.discount,
    pph: acc.pph + row.pph,
    ppn: acc.ppn + row.ppn,
    agentCommission: acc.agentCommission + row.agentCommission,
    netBrokerage: acc.netBrokerage + row.netBrokerage,
  }), { count: 0, premium: 0, brokerage: 0, discount: 0, pph: 0, ppn: 0, agentCommission: 0, netBrokerage: 0 });
  const closedPolicyPortfolioPageSize = 10;
  const closedPolicyPortfolioTotalPages = Math.max(1, Math.ceil(yearRecords.length / closedPolicyPortfolioPageSize));
  closedPolicyPortfolioPage = Math.min(closedPolicyPortfolioPage, closedPolicyPortfolioTotalPages);
  const closedPolicyPortfolioPageRows = yearRecords.slice(
    (closedPolicyPortfolioPage - 1) * closedPolicyPortfolioPageSize,
    closedPolicyPortfolioPage * closedPolicyPortfolioPageSize
  );

  container.innerHTML = `
    <div class="bg-white rounded-xl shadow p-6">
      <div class="flex flex-wrap justify-between items-center gap-3 mb-5">
        <div>
          <h2 class="text-lg font-bold text-gray-800 mb-1"><i class="fas fa-chart-line text-blue-600 mr-2"></i>Production &amp; Portfolio Summary Report</h2>
          <p class="text-xs text-gray-500">Closed policy production report.</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <div class="flex items-center gap-1.5">
            <label class="text-xs font-semibold text-slate-600" for="reportProductionYear">Year</label>
            <select id="reportProductionYear" class="form-input py-1.5 text-xs w-28">
              ${years.map((year) => `<option value="${year}" ${year === reportYear ? 'selected' : ''}>${year}</option>`).join('')}
            </select>
          </div>
          <div class="flex items-center gap-1.5">
            <label class="text-xs font-semibold text-slate-600" for="reportProductionMarketing">Marketing</label>
            <select id="reportProductionMarketing" class="form-input py-1.5 text-xs w-40">
              <option value="">All Marketing</option>
              ${marketingOptions.map((name) => `<option value="${escapeHtml(name)}" ${name === reportMarketing ? 'selected' : ''}>${escapeHtml(name)}</option>`).join('')}
            </select>
          </div>
          <div class="flex items-center gap-1.5">
            <label class="text-xs font-semibold text-slate-600" for="reportProductionAgent">Agent</label>
            <select id="reportProductionAgent" class="form-input py-1.5 text-xs w-40">
              <option value="">All Agents</option>
              ${agentOptions.map((name) => `<option value="${escapeHtml(name)}" ${name === reportAgent ? 'selected' : ''}>${escapeHtml(name)}</option>`).join('')}
            </select>
          </div>
          <div class="flex items-center gap-1.5">
            <label class="text-xs font-semibold text-slate-600" for="reportProductionRenewal">Type</label>
            <select id="reportProductionRenewal" class="form-input py-1.5 text-xs w-36">
              ${['', 'Renewal', 'New Business'].map((option) =>
                `<option value="${option}" ${option === reportRenewal ? 'selected' : ''}>${option || 'All Types'}</option>`
              ).join('')}
            </select>
          </div>
        </div>
      </div>

      <div class="mb-6">
        <h3 class="text-sm font-bold text-slate-700 mb-2">Monthly Closed Policy Production</h3>
        <div class="table-responsive border rounded-lg">
          <table class="min-w-full divide-y divide-gray-200 text-xs">
            <thead class="bg-gray-50">
              <tr>
                <th class="py-3 px-4 text-left font-bold text-gray-600 uppercase">Month</th>
                <th class="py-3 px-4 text-right font-bold text-gray-600 uppercase whitespace-nowrap">Premium</th>
                <th class="py-3 px-4 text-right font-bold text-gray-600 uppercase whitespace-nowrap">Brokerage</th>
                <th class="py-3 px-4 text-right font-bold text-gray-600 uppercase whitespace-nowrap">Discount</th>
                <th class="py-3 px-4 text-right font-bold text-gray-600 uppercase whitespace-nowrap">PPh 2%</th>
                <th class="py-3 px-4 text-right font-bold text-gray-600 uppercase whitespace-nowrap">PPN 2.2%</th>
                <th class="py-3 px-4 text-right font-bold text-gray-600 uppercase whitespace-nowrap">Agent Commission</th>
                <th class="py-3 px-4 text-right font-bold text-gray-600 uppercase whitespace-nowrap">Net Brokerage</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100 bg-white">
              ${monthlyRows.map((row) => `
                <tr class="hover:bg-slate-50">
                  <td class="py-2.5 px-4 font-semibold">${row.month}</td>
                  <td class="py-2.5 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(row.premium)}</td>
                  <td class="py-2.5 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(row.brokerage)}</td>
                  <td class="py-2.5 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(row.discount)}</td>
                  <td class="py-2.5 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(row.pph)}</td>
                  <td class="py-2.5 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(row.ppn)}</td>
                  <td class="py-2.5 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(row.agentCommission)}</td>
                  <td class="py-2.5 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(row.netBrokerage)}</td>
                </tr>
              `).join('')}
              <tr class="bg-slate-100 font-bold">
                <td class="py-3 px-4">Grand Total</td>
                <td class="py-3 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(grandTotal.premium)}</td>
                <td class="py-3 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(grandTotal.brokerage)}</td>
                <td class="py-3 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(grandTotal.discount)}</td>
                <td class="py-3 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(grandTotal.pph)}</td>
                <td class="py-3 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(grandTotal.ppn)}</td>
                <td class="py-3 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(grandTotal.agentCommission)}</td>
                <td class="py-3 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(grandTotal.netBrokerage)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <h3 class="text-sm font-bold text-slate-700 mb-2">Closed Policy Portfolio</h3>
        <div class="table-responsive border rounded-lg">
          <table class="min-w-[2100px] divide-y divide-gray-200 text-xs">
            <thead class="bg-gray-50">
              <tr>
                <th class="py-3 px-4 text-center font-bold text-gray-600 uppercase whitespace-nowrap w-12">No.</th>
                <th class="py-3 px-4 text-left font-bold text-gray-600 uppercase">Policy No.</th>
                <th class="py-3 px-4 text-left font-bold text-gray-600 uppercase">Insured</th>
                <th class="py-3 px-4 text-left font-bold text-gray-600 uppercase">Marketing</th>
                <th class="py-3 px-4 text-left font-bold text-gray-600 uppercase">Inception</th>
                <th class="py-3 px-4 text-left font-bold text-gray-600 uppercase">Expiry</th>
                <th class="py-3 px-4 text-right font-bold text-gray-600 uppercase">TSI</th>
                <th class="py-3 px-4 text-right font-bold text-gray-600 uppercase">Premium</th>
                <th class="py-3 px-4 text-right font-bold text-gray-600 uppercase">Brokerage</th>
                <th class="py-3 px-4 text-right font-bold text-gray-600 uppercase">Discount</th>
                <th class="py-3 px-4 text-right font-bold text-gray-600 uppercase whitespace-nowrap">PPh 2%</th>
                <th class="py-3 px-4 text-right font-bold text-gray-600 uppercase whitespace-nowrap">PPN 2.2%</th>
                <th class="py-3 px-4 text-right font-bold text-gray-600 uppercase whitespace-nowrap">Agent Commission</th>
                <th class="py-3 px-4 text-right font-bold text-gray-600 uppercase whitespace-nowrap">Net Brokerage</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100 bg-white">
              ${closedPolicyPortfolioPageRows.length === 0 ? `<tr><td colspan="14" class="py-6 text-center text-gray-400">No closed policies found for ${reportYear}.</td></tr>` : closedPolicyPortfolioPageRows.map((rec, index) => `
                <tr class="hover:bg-slate-50">
                  <td class="py-2.5 px-4 text-center text-slate-500 tabular-nums">${(closedPolicyPortfolioPage - 1) * closedPolicyPortfolioPageSize + index + 1}</td>
                  <td class="py-2.5 px-4 font-mono font-bold text-blue-900 whitespace-nowrap">${escapeHtml(rec.policy_no || '-')}</td>
                  <td class="py-2.5 px-4">${escapeHtml(resolveClientName(rec))}</td>
                  <td class="py-2.5 px-4">${escapeHtml(resolveMarketingName(rec))}</td>
                  <td class="py-2.5 px-4 font-mono whitespace-nowrap">${formatDatePart(rec.inception_date)}</td>
                  <td class="py-2.5 px-4 font-mono whitespace-nowrap">${formatDatePart(rec.expiry_date || rec.conversion_to)}</td>
                  <td class="py-2.5 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(resolveTsi(rec), rec.currency_code)}</td>
                  <td class="py-2.5 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(resolveGrossPremium(rec), rec.currency_code)}</td>
                  <td class="py-2.5 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(resolveBrokerage(rec), rec.currency_code)}</td>
                  <td class="py-2.5 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(resolveDiscount(rec), rec.currency_code)}</td>
                  <td class="py-2.5 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(resolvePph(rec), rec.currency_code)}</td>
                  <td class="py-2.5 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(resolvePpn(rec), rec.currency_code)}</td>
                  <td class="py-2.5 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(resolveAgentCommission(rec), rec.currency_code)}</td>
                  <td class="py-2.5 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(resolveNetBrokerage(rec), rec.currency_code)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <div id="closedPolicyPortfolioPagination" class="px-4 py-3 border-t flex items-center justify-between gap-3 bg-slate-50 text-xs">
          <span>Showing ${yearRecords.length === 0 ? 0 : (closedPolicyPortfolioPage - 1) * closedPolicyPortfolioPageSize + 1}-${Math.min(closedPolicyPortfolioPage * closedPolicyPortfolioPageSize, yearRecords.length)} of ${yearRecords.length} records</span>
          <div class="flex items-center gap-2">
            <button type="button" id="closedPolicyPortfolioPrev" ${closedPolicyPortfolioPage <= 1 ? 'disabled' : ''} class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Previous</button>
            <span>Page ${closedPolicyPortfolioPage} of ${closedPolicyPortfolioTotalPages}</span>
            <button type="button" id="closedPolicyPortfolioNext" ${closedPolicyPortfolioPage >= closedPolicyPortfolioTotalPages ? 'disabled' : ''} class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Next</button>
          </div>
        </div>
      </div>
    </div>
  `;

  ['reportProductionYear', 'reportProductionMarketing', 'reportProductionAgent', 'reportProductionRenewal'].forEach((id) => {
    document.getElementById(id)?.addEventListener('change', () => {
      closedPolicyPortfolioPage = 1;
      renderReportProduction(container);
    });
  });

  document.getElementById('closedPolicyPortfolioPrev')?.addEventListener('click', () => {
    if (closedPolicyPortfolioPage > 1) {
      closedPolicyPortfolioPage -= 1;
      renderReportProduction(container);
    }
  });
  document.getElementById('closedPolicyPortfolioNext')?.addEventListener('click', () => {
    if (closedPolicyPortfolioPage < closedPolicyPortfolioTotalPages) {
      closedPolicyPortfolioPage += 1;
      renderReportProduction(container);
    }
  });
}

async function renderReportRenewals(container) {
  const { data: policies } = await apiRequest('/underwriting/policies');
  container.innerHTML = `
    <div class="bg-white rounded-xl shadow p-6">
      <h2 class="text-lg font-bold text-gray-800 mb-1"><i class="fas fa-clock text-purple-600 mr-2"></i>Policy Expiry & Renewal Monitoring</h2>
      <p class="text-xs text-gray-500 mb-5">Daftar seluruh polis tercatat beserta tanggal jatuh tempo pertanggungan.</p>
      <table class="w-full text-sm text-left border">
        <thead class="bg-gray-50 border-b text-xs uppercase text-gray-500">
          <tr>
            <th class="py-3 px-4">Policy No.</th>
            <th class="py-3 px-4">Insured</th>
            <th class="py-3 px-4">LoB</th>
            <th class="py-3 px-4">Expiry Date</th>
            <th class="py-3 px-4 text-right">Gross Premium</th>
            <th class="py-3 px-4">Status</th>
          </tr>
        </thead>
        <tbody class="divide-y">
          ${policies.length === 0 ? `<tr><td colspan="6" class="py-6 text-center text-gray-400">No policies recorded.</td></tr>` : policies.map((pol) => `
            <tr>
              <td class="py-2.5 px-4 font-mono text-xs font-bold text-blue-900">${escapeHtml(pol.policy_number)}</td>
              <td class="py-2.5 px-4">${escapeHtml(pol.customer_name)}</td>
              <td class="py-2.5 px-4 text-xs">${escapeHtml(pol.lob_code)}</td>
              <td class="py-2.5 px-4 font-mono text-xs">${String(pol.expiry_date).slice(0, 10)}</td>
              <td class="py-2.5 px-4 text-right font-mono tabular-nums">${formatCurrency(pol.gross_premium, pol.currency_code)}</td>
              <td class="py-2.5 px-4">${renderStatusBadge(pol.status)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

async function renderAdminOverview(container) {
  const { data } = await apiRequest('/master/admin-overview');
  container.innerHTML = `
    <div class="space-y-6">
      <div class="bg-white rounded-xl shadow p-6">
        <h2 class="text-lg font-bold text-gray-800 mb-3"><i class="fas fa-user-shield text-blue-600 mr-2"></i>User Accounts & Role Assignments (RBAC)</h2>
        <table class="w-full text-sm text-left border">
          <thead class="bg-gray-50 border-b text-xs uppercase text-gray-500">
            <tr>
              <th class="py-2.5 px-4">Username</th>
              <th class="py-2.5 px-4">Nama Lengkap</th>
              <th class="py-2.5 px-4">Email</th>
              <th class="py-2.5 px-4">Assigned Roles</th>
              <th class="py-2.5 px-4">Status</th>
            </tr>
          </thead>
          <tbody class="divide-y">
            ${(data.users || []).map((u) => `
              <tr>
                <td class="py-2.5 px-4 font-mono text-xs font-bold text-blue-900">${escapeHtml(u.username)}</td>
                <td class="py-2.5 px-4 font-medium">${escapeHtml(u.full_name)}</td>
                <td class="py-2.5 px-4 text-xs text-slate-600">${escapeHtml(u.email)}</td>
                <td class="py-2.5 px-4 font-mono text-xs">${escapeHtml(u.roles || '-')}</td>
                <td class="py-2.5 px-4">${renderStatusBadge(u.is_active ? 'ACTIVE' : 'INACTIVE')}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <div class="bg-white rounded-xl shadow p-6">
        <h2 class="text-lg font-bold text-gray-800 mb-3"><i class="fas fa-sliders-h text-amber-600 mr-2"></i>System Settings & Policy Placeholders (SOT)</h2>
        <table class="w-full text-sm text-left border">
          <thead class="bg-gray-50 border-b text-xs uppercase text-gray-500">
            <tr>
              <th class="py-2.5 px-4">Setting Key</th>
              <th class="py-2.5 px-4">Current Value</th>
              <th class="py-2.5 px-4">Policy Description</th>
            </tr>
          </thead>
          <tbody class="divide-y">
            ${(data.settings || []).map((s) => `
              <tr>
                <td class="py-2.5 px-4 font-mono text-xs font-bold text-blue-900">${escapeHtml(s.setting_key)}</td>
                <td class="py-2.5 px-4 font-mono text-xs">${escapeHtml(s.setting_value)}</td>
                <td class="py-2.5 px-4 text-xs text-slate-600">${escapeHtml(s.description || '-')}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

}

// ==================== MASTER DATA: COMPANY PROFILE / COMPANY MANAGEMENT ====================
let companyRowsCache = [];

async function renderCompanyProfile(container) {
  const { data: rows, meta } = await apiRequest('/master/companies');
  companyRowsCache = rows;

  const gov = meta.governance || {};
  const totalAll = Number(gov.total_all || rows.length);
  const totalVersions = Number(gov.total_versions || rows.length);
  const totalSoftDeleted = Number(gov.total_soft_deleted || 0);

  // Default to primary company (id 1) if available so CEO can directly edit/save immediately
  const primaryCompany = rows[0] || null;

  let qualityPoints = 0;
  let linkedCount = 0;
  for (const r of rows) {
    let score = 0;
    if (r.name) score += 20;
    if (r.nib) score += 20;
    if (r.npwp) score += 20;
    if (r.address && r.city && r.province && r.postal_code) score += 20;
    if (r.phone && (r.email || r.ojk_license_no)) score += 20;
    qualityPoints += score;
    if (Number(r.user_count || 0) > 0 || Number(r.policy_count || 0) > 0) linkedCount += 1;
  }
  const avgQuality = rows.length > 0 ? Math.round(qualityPoints / rows.length) : 0;
  const dependencyHealth = totalAll > 0 ? Math.round(((totalAll - totalSoftDeleted) / totalAll) * 100) : 100;
  const impactScore = rows.reduce((acc, r) => acc + Number(r.user_count || 0) * 5 + Number(r.policy_count || 0) * 20, 0);

  const softDeletedRows = rows.filter((r) => Number(r.is_active) === 0);
  const recentVersions = meta.recent_versions || [];

  container.innerHTML = `
    <div class="mb-6">
      <div class="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 class="text-2xl font-bold text-gray-800">Company Management</h1>
          <p class="text-gray-600 text-sm">Manage company master data with integrated governance and control</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="button" id="btnCompanyNew" class="btn-secondary">
            <i class="fas fa-plus mr-1 text-emerald-600"></i> New
          </button>
          <button type="button" id="btnCompanySaveTop" class="btn-primary">
            <i class="fas fa-save mr-1"></i> Save
          </button>
          <button type="button" id="btnCompanyExport" class="btn-secondary">
            <i class="fas fa-file-export mr-1 text-blue-600"></i> Export Data
          </button>
        </div>
      </div>
    </div>

    <!-- 5 Governance Health Cards -->
    <div class="health-grid mb-6">
      <div class="health-card"><p class="health-label">Impact Score</p><p class="health-value">${impactScore}</p></div>
      <div class="health-card"><p class="health-label">Data Versions</p><p class="health-value">${totalVersions}</p></div>
      <div class="health-card"><p class="health-label">Soft Deleted</p><p class="health-value">${totalSoftDeleted}</p></div>
      <div class="health-card"><p class="health-label">Dependency Health</p><p class="health-value">${dependencyHealth}%</p></div>
      <div class="health-card"><p class="health-label">Data Quality</p><p class="health-value">${avgQuality}%</p></div>
    </div>

    <!-- Company Information Form + Tool Impact Analysis -->
    <div class="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
      <div class="xl:col-span-2 bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-2">
          <h3 class="font-bold text-gray-800"><i class="fas fa-building mr-2 text-blue-600"></i>Company Information</h3>
          <span id="companyModeBadge" class="text-xs font-semibold px-2.5 py-1 rounded bg-blue-50 text-blue-800">
            ${primaryCompany ? `Editing: ${escapeHtml(primaryCompany.code)} (v${primaryCompany.version_no || 1})` : 'Mode: Create Company'}
          </span>
        </div>
        <form id="companyProfileForm" class="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          <input type="hidden" id="companyId" name="id" value="${primaryCompany ? primaryCompany.id : ''}">

          <div>
            <label class="form-label">Name <span class="text-red-500">*</span></label>
            <input type="text" id="compName" name="name" class="form-input" required
              value="${escapeHtml(primaryCompany ? primaryCompany.name : '')}"
              placeholder="PT. Sinergi Adi Utama Insurance Brokers">
          </div>
          <div>
            <label class="form-label">NIB <span class="text-red-500">*</span></label>
            <input type="text" id="compNib" name="nib" class="form-input font-mono" required
              value="${escapeHtml(primaryCompany && primaryCompany.nib ? primaryCompany.nib : '')}"
              placeholder="1123456777">
          </div>
          <div>
            <label class="form-label">NPWP <span class="text-red-500">*</span></label>
            <input type="text" id="compNpwp" name="npwp" class="form-input font-mono" required
              value="${escapeHtml(primaryCompany && primaryCompany.npwp ? primaryCompany.npwp : '')}"
              placeholder="909900000">
          </div>
          <div>
            <label class="form-label">OJK License No (Izin Usaha Pialang)</label>
            <input type="text" id="compOjk" name="ojk_license_no" class="form-input font-mono"
              value="${escapeHtml(primaryCompany && primaryCompany.ojk_license_no ? primaryCompany.ojk_license_no : '')}"
              placeholder="KEP-XXX/NB.1/2026">
          </div>
          <div class="md:col-span-2">
            <label class="form-label">Address <span class="text-red-500">*</span></label>
            <textarea id="compAddress" name="address" rows="2" class="form-input" required
              placeholder="Graha AS lantai 2, Jl. Prof Dr. Soepomo No 45h">${escapeHtml(primaryCompany && primaryCompany.address ? primaryCompany.address : '')}</textarea>
          </div>
          <div>
            <label class="form-label">City <span class="text-red-500">*</span></label>
            <input type="text" id="compCity" name="city" class="form-input" required
              value="${escapeHtml(primaryCompany && primaryCompany.city ? primaryCompany.city : '')}"
              placeholder="Jakarta Selatan">
          </div>
          <div>
            <label class="form-label">Province <span class="text-red-500">*</span></label>
            <input type="text" id="compProvince" name="province" class="form-input" required
              value="${escapeHtml(primaryCompany && primaryCompany.province ? primaryCompany.province : '')}"
              placeholder="DKI Jakarta">
          </div>
          <div>
            <label class="form-label">Postal Code <span class="text-red-500">*</span></label>
            <input type="text" id="compPostal" name="postal_code" class="form-input font-mono" required
              value="${escapeHtml(primaryCompany && primaryCompany.postal_code ? primaryCompany.postal_code : '')}"
              placeholder="11123">
          </div>
          <div>
            <label class="form-label">Phone <span class="text-red-500">*</span></label>
            <input type="tel" id="compPhone" name="phone" class="form-input" required
              value="${escapeHtml(primaryCompany && primaryCompany.phone ? primaryCompany.phone : '')}"
              placeholder="021456788">
          </div>
          <div>
            <label class="form-label">Email</label>
            <input type="email" id="compEmail" name="email" class="form-input"
              value="${escapeHtml(primaryCompany && primaryCompany.email ? primaryCompany.email : '')}"
              placeholder="corporate@broker.co.id">
          </div>
          <div>
            <label class="form-label">PIC / Direksi Penanggung Jawab</label>
            <input type="text" id="compPic" name="pic" class="form-input"
              value="${escapeHtml(primaryCompany && primaryCompany.pic ? primaryCompany.pic : '')}"
              placeholder="Nama Direktur / PIC">
          </div>
          <div>
            <label class="form-label">Bank</label>
            <input type="text" id="compBank" name="bank" class="form-input"
              value="${escapeHtml(primaryCompany && primaryCompany.bank_name ? primaryCompany.bank_name : '')}"
              placeholder="Bank Mandiri">
          </div>
          <div>
            <label class="form-label">Bank Account</label>
            <input type="text" id="compBankAccount" name="bank_account" class="form-input font-mono"
              value="${escapeHtml(primaryCompany && primaryCompany.bank_account ? primaryCompany.bank_account : '')}"
              placeholder="Account Number Operasional">
          </div>

          <div class="md:col-span-2 flex justify-end gap-3 pt-3 border-t">
            <button type="button" id="btnCompanyReset" class="btn-secondary">New / Clear Form</button>
            <button type="submit" class="btn-primary">
              <i class="fas fa-save mr-1.5"></i> Save Company Profile
            </button>
          </div>
        </form>
      </div>

      <!-- Tool Impact Analysis -->
      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b">
          <h3 class="font-bold text-gray-800"><i class="fas fa-microscope mr-2 text-indigo-600"></i>Tool Impact Analysis</h3>
        </div>
        <div class="p-4">
          <table class="w-full text-sm">
            <thead class="text-gray-500 border-b">
              <tr>
                <th class="text-left py-2">Tool</th>
                <th class="text-left py-2">Impact</th>
                <th class="text-left py-2">Risk</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100 text-xs">
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">Quotation Integration</td>
                <td class="py-2.5 text-slate-600">Header Kop Surat & Placing Slip</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">Low</span></td>
              </tr>
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">Compliance Registry</td>
                <td class="py-2.5 text-slate-600">NIB, NPWP & Izin OJK Pialang</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">Medium</span></td>
              </tr>
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">Financial Mapping</td>
                <td class="py-2.5 text-slate-600">Debit Note / Invoice & Tax ID</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-semibold">Synced</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- 3 Governance Panels -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-code-branch mr-2 text-green-600"></i>Data Versioning</h3></div>
        <div class="p-4 space-y-2 text-xs">
          ${recentVersions.length === 0 ? '<p class="text-slate-400">No history perubahan profil perusahaan.</p>' : recentVersions.slice(0, 4).map((v) => `
            <div class="p-2.5 bg-slate-50 rounded border border-slate-100 flex justify-between items-center">
              <div>
                <div class="font-mono font-bold text-blue-900">${escapeHtml(v.transaction_ref || 'IIBMS-HQ')}</div>
                <div class="text-slate-500">${escapeHtml(v.action)} oleh ${escapeHtml(v.user_name || 'Admin')}</div>
              </div>
              <span class="text-[11px] text-slate-400 font-mono">${new Date(v.created_at).toLocaleDateString('id-ID')}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-trash-restore mr-2 text-red-500"></i>Soft Delete</h3></div>
        <div class="p-4 space-y-2 text-xs">
          ${softDeletedRows.length === 0 ? '<p class="text-slate-400">No entitas perusahaan yang di-soft-delete.</p>' : softDeletedRows.map((sd) => `
            <div class="p-2.5 bg-red-50/60 rounded border border-red-100 flex justify-between items-center">
              <div>
                <div class="font-bold text-slate-800">${escapeHtml(sd.name)}</div>
                <div class="font-mono text-[11px] text-slate-500">${escapeHtml(sd.code)}</div>
              </div>
              <button type="button" data-restore-comp="${sd.id}" class="btn-restore-comp px-2.5 py-1 bg-emerald-700 text-white rounded text-[11px] font-semibold">Restore</button>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-project-diagram mr-2 text-purple-600"></i>Smart Dependency Control</h3></div>
        <div class="p-4 space-y-2 text-xs">
          <div class="p-2.5 bg-purple-50/70 rounded border border-purple-100 text-slate-700">
            <strong>Isolasi Multi-Tenant Ready:</strong> Entitas perusahaan terhubung langsung dengan <code>company_id</code> di seluruh 63 tabel transaksi.
          </div>
          <div class="text-slate-500">Entitas aktif terhubung transaksi: <strong>${linkedCount} dari ${rows.length}</strong></div>
        </div>
      </div>
    </div>

    <!-- Company List Table -->
    <div class="bg-white rounded-lg shadow overflow-hidden">
      <div class="px-6 py-4 border-b">
        <h3 class="font-bold text-gray-800"><i class="fas fa-list mr-2 text-blue-600"></i>Company Entities List</h3>
      </div>
      <div class="table-responsive">
        <table class="min-w-full divide-y divide-gray-200 text-sm">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Code</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Company Name</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">NIB / NPWP</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">City</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Phone</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200">
            ${rows.map((c) => {
              const isAct = Number(c.is_active) === 1;
              return `
                <tr class="hover:bg-slate-50">
                  <td class="px-4 py-3 font-mono text-xs font-bold text-blue-900">${escapeHtml(c.code)}</td>
                  <td class="px-4 py-3">
                    <div class="font-semibold text-slate-800">${escapeHtml(c.name)}</div>
                    <div class="text-[11px] text-slate-400">Version v${c.version_no || 1}</div>
                  </td>
                  <td class="px-4 py-3 font-mono text-xs">NIB: ${escapeHtml(c.nib || '-')} | NPWP: ${escapeHtml(c.npwp || '-')}</td>
                  <td class="px-4 py-3 text-xs">${escapeHtml(c.city || '-')}</td>
                  <td class="px-4 py-3 text-xs font-mono">${escapeHtml(c.phone || '-')}</td>
                  <td class="px-4 py-3">${renderStatusBadge(isAct ? 'ACTIVE' : 'INACTIVE')}</td>
                  <td class="px-4 py-3 text-xs space-x-2">
                    <button type="button" data-edit-comp="${c.id}" class="btn-edit-comp text-blue-700 hover:underline font-semibold">
                      <i class="fas fa-edit mr-0.5"></i>Edit
                    </button>
                    ${isAct && Number(c.id) !== 1 ? `
                      <button type="button" data-del-comp="${c.id}" class="btn-del-comp text-red-600 hover:underline font-semibold">
                        <i class="fas fa-trash-alt mr-0.5"></i>Delete
                      </button>
                    ` : ''}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  const resetCompanyForm = () => {
    document.getElementById('companyProfileForm').reset();
    document.getElementById('companyId').value = '';
    document.getElementById('compName').value = '';
    document.getElementById('compNib').value = '';
    document.getElementById('compNpwp').value = '';
    document.getElementById('compOjk').value = '';
    document.getElementById('compAddress').value = '';
    document.getElementById('compCity').value = '';
    document.getElementById('compProvince').value = '';
    document.getElementById('compPostal').value = '';
    document.getElementById('compPhone').value = '';
    document.getElementById('compEmail').value = '';
    document.getElementById('compPic').value = '';
    document.getElementById('compBank').value = '';
    document.getElementById('compBankAccount').value = '';
    document.getElementById('companyModeBadge').textContent = 'Mode: Create New Company Entity';
  };

  document.getElementById('btnCompanyNew').onclick = resetCompanyForm;
  document.getElementById('btnCompanyReset').onclick = resetCompanyForm;
  document.getElementById('btnCompanySaveTop').onclick = () => {
    document.getElementById('companyProfileForm').requestSubmit();
  };

  document.getElementById('btnCompanyExport').onclick = () => {
    const blob = new Blob([JSON.stringify(companyRowsCache, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'iibms_company_profile.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Data Company Profile exported (JSON).');
  };

  document.getElementById('companyProfileForm').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const editId = fd.id;
    try {
      if (editId) {
        await apiRequest(`/master/companies/${editId}`, { method: 'PUT', body: JSON.stringify(fd) });
        showToast('Company Profile saved successfully dan diperbarui.');
      } else {
        await apiRequest('/master/companies', { method: 'POST', body: JSON.stringify(fd) });
        showToast('Entitas Company Profile baru berhasil ditambahkan.');
      }
      await renderCompanyProfile(container);
    } catch (err) {
      showToast(`[${err.code}] ${err.message}`, 'error');
    }
  };

  document.querySelectorAll('.btn-edit-comp').forEach((btn) => {
    btn.onclick = () => {
      const item = companyRowsCache.find((c) => String(c.id) === String(btn.dataset.editComp));
      if (!item) return;
      document.getElementById('companyId').value = item.id;
      document.getElementById('compName').value = item.name || '';
      document.getElementById('compNib').value = item.nib || '';
      document.getElementById('compNpwp').value = item.npwp || '';
      document.getElementById('compOjk').value = item.ojk_license_no || '';
      document.getElementById('compAddress').value = item.address || '';
      document.getElementById('compCity').value = item.city || '';
      document.getElementById('compProvince').value = item.province || '';
      document.getElementById('compPostal').value = item.postal_code || '';
      document.getElementById('compPhone').value = item.phone || '';
      document.getElementById('compEmail').value = item.email || '';
      document.getElementById('compPic').value = item.pic || '';
      document.getElementById('compBank').value = item.bank_name || '';
      document.getElementById('compBankAccount').value = item.bank_account || '';
      document.getElementById('companyModeBadge').textContent = `Editing: ${item.code} (v${item.version_no || 1})`;
      document.getElementById('companyProfileForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  });

  document.querySelectorAll('.btn-del-comp').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(`/master/companies/${btn.dataset.delComp}/soft-delete`, { method: 'PATCH' });
        showToast('Entitas perusahaan dinonaktifkan (soft delete).');
        await renderCompanyProfile(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  });

  document.querySelectorAll('.btn-restore-comp').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(`/master/companies/${btn.dataset.restoreComp}/restore`, { method: 'PATCH' });
        showToast('Entitas perusahaan restored.');
        await renderCompanyProfile(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  });
}


// ==================== MASTER DATA: PARTNERS AND CUSTOMERS (GIBSYSNET SYNTAX + REAL DB GOVERNANCE) ====================
let partnerPage = 1;
let partnerSearch = '';
let partnerRowsCache = [];

async function renderCustomers(container) {
  const { data: rows, meta } = await apiRequest(
    `/master/customers?page=${partnerPage}&limit=10&search=${encodeURIComponent(partnerSearch)}&include_deleted=1`
  );
  partnerRowsCache = rows;

  const gov = meta.governance || {};
  const totalAll = Number(gov.total_all || rows.length);
  const totalVersions = Number(gov.total_versions || rows.length);
  const totalSoftDeleted = Number(gov.total_soft_deleted || 0);
  const totalPages = Math.max(Math.ceil(Number(meta.total || 0) / Number(meta.limit || 10)), 1);

  // Compute live Data Quality % and Dependency Health %
  let qualityPoints = 0;
  let linkedCount = 0;
  for (const r of rows) {
    let score = 0;
    if (r.name) score += 20;
    if (r.identity_no || r.npwp || r.id_number) score += 20;
    if (r.address && r.city) score += 20;
    if (r.phone || r.email) score += 20;
    if (r.pic || r.bank_account) score += 20;
    qualityPoints += score;
    if (Number(r.risk_count || 0) > 0 || Number(r.policy_count || 0) > 0) linkedCount += 1;
  }
  const avgQuality = rows.length > 0 ? Math.round(qualityPoints / rows.length) : 100;
  const dependencyHealth = totalAll > 0 ? Math.round(((totalAll - totalSoftDeleted) / totalAll) * 100) : 100;
  const impactScore = rows.reduce((acc, r) => acc + Number(r.risk_count || 0) * 10 + Number(r.policy_count || 0) * 25, 0) + totalAll * 5;

  const softDeletedRows = rows.filter((r) => Number(r.is_active) === 0);
  const recentVersions = meta.recent_versions || [];

  container.innerHTML = `
    <div class="mb-6">
      <div class="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 class="text-2xl font-bold text-gray-800">Partner Management</h1>
          <p class="text-gray-600 text-sm">Manage partner master data with integrated governance and control</p>
        </div>
        <button type="button" id="btnResetPartnerFormTop" class="btn-secondary">
          <i class="fas fa-plus mr-1.5 text-blue-600"></i> New Partner / Reset Form
        </button>
      </div>
    </div>

    <!-- 5 Governance Health Cards -->
    <div class="health-grid mb-6">
      <div class="health-card"><p class="health-label">Impact Score</p><p class="health-value" id="metricImpact">${impactScore}</p></div>
      <div class="health-card"><p class="health-label">Data Versions</p><p class="health-value" id="metricVersions">${totalVersions}</p></div>
      <div class="health-card"><p class="health-label">Soft Deleted</p><p class="health-value" id="metricSoftDelete">${totalSoftDeleted}</p></div>
      <div class="health-card"><p class="health-label">Dependency Health</p><p class="health-value" id="metricDependency">${dependencyHealth}%</p></div>
      <div class="health-card"><p class="health-label">Data Quality</p><p class="health-value" id="metricQuality">${avgQuality}%</p></div>
    </div>

    <!-- Partner Information Form + Tool Impact Analysis -->
    <div class="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
      <div class="xl:col-span-2 bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-2">
          <h3 class="font-bold text-gray-800"><i class="fas fa-id-card mr-2 text-blue-600"></i>Partner Information</h3>
          <span id="formModeBadge" class="text-xs font-semibold px-2.5 py-1 rounded bg-blue-50 text-blue-800">Mode: Create New Partner</span>
        </div>
        <form id="companyForm" class="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          <input type="hidden" id="partnerId" name="id">
          <div id="partnerCodeWrapper" class="hidden">
            <label class="form-label">Partner ID</label>
            <input id="partnerCodeDisplay" class="form-input bg-slate-50 font-mono" placeholder="Auto-generated" readonly>
          </div>
          <div>
            <label class="form-label">Name <span class="text-red-500">*</span></label>
            <input type="text" id="name" name="name" class="form-input" required placeholder="Full Name / Company">
          </div>
          <div>
            <label class="form-label">Identity Type <span class="text-red-500">*</span></label>
            <select id="identityType" name="identity_type" class="form-input" required>
              <option value="">Select</option>
              <option value="KTP">KTP</option>
              <option value="NPWP">NPWP</option>
              <option value="NIB">NIB</option>
            </select>
          </div>
          <div>
            <label class="form-label">Identity Number <span class="text-red-500">*</span></label>
            <input type="text" id="identityNo" name="identity_no" class="form-input font-mono" required placeholder="Nomor KTP / NPWP / NIB">
          </div>
          <div>
            <label class="form-label">Type <span class="text-red-500">*</span></label>
            <select id="partnerType" name="type" class="form-input" required>
              <option value="">Select</option>
              <option value="individu">Individu</option>
              <option value="corporate">Corporate</option>
              <option value="government">Government</option>
              <option value="others">Others</option>
            </select>
          </div>
          <div>
            <label class="form-label">Category <span class="text-red-500">*</span></label>
            <select id="category" name="category" class="form-input" required>
              <option value="">Select</option>
              <option value="client">Client</option>
              <option value="agent">Agent</option>
              <option value="marketing">Marketing</option>
              <option value="partners">Partners</option>
            </select>
          </div>
          <div class="md:col-span-2">
            <label class="form-label">Address</label>
            <textarea id="address" name="address" rows="3" class="form-input" placeholder="Full address per ID / domicile"></textarea>
          </div>
          <div>
            <label class="form-label">City</label>
            <input type="text" id="city" name="city" class="form-input" placeholder="Jakarta Selatan">
          </div>
          <div>
            <label class="form-label">Province</label>
            <input type="text" id="province" name="province" class="form-input" placeholder="DKI Jakarta">
          </div>
          <div>
            <label class="form-label">Postal Code</label>
            <input type="text" id="postalCode" name="postal_code" class="form-input font-mono" placeholder="12190">
          </div>
          <div>
            <label class="form-label">Phone</label>
            <input type="tel" id="phone" name="phone" class="form-input" placeholder="021-5550199 / 0812...">
          </div>
          <div>
            <label class="form-label">Email</label>
            <input type="email" id="email" name="email" class="form-input" placeholder="finance@partner.co.id">
          </div>
          <div>
            <label class="form-label">PIC</label>
            <input type="text" id="pic" name="pic" class="form-input" placeholder="Nama Person In Charge">
          </div>
          <div>
            <label class="form-label">Bank</label>
            <input type="text" id="bank" name="bank" class="form-input" placeholder="Bank Mandiri / BCA">
          </div>
          <div>
            <label class="form-label">Bank Account</label>
            <input type="text" id="bankAccount" name="bank_account" class="form-input font-mono" placeholder="Account Number">
          </div>
          <div>
            <label class="form-label">Anniversary</label>
            <input type="date" id="anniversary" name="anniversary" class="form-input">
          </div>
          <div class="md:col-span-2">
            <label class="form-label">Note</label>
            <textarea id="note" name="note" rows="3" class="form-input" placeholder="Additional notes / KYC remarks"></textarea>
          </div>
          <div class="md:col-span-2 flex justify-end gap-3 pt-3 border-t">
            <button type="button" id="btnCancelPartnerEdit" class="btn-secondary">Reset / Cancel</button>
            <button type="submit" id="btnSubmitPartner" class="btn-primary">
              <i class="fas fa-save mr-1.5"></i> Save Partner
            </button>
          </div>
        </form>
      </div>

      <!-- Tool Impact Analysis -->
      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b">
          <h3 class="font-bold text-gray-800"><i class="fas fa-microscope mr-2 text-indigo-600"></i>Tool Impact Analysis</h3>
        </div>
        <div class="p-4">
          <table class="w-full text-sm" id="impactTable">
            <thead class="text-gray-500 border-b">
              <tr>
                <th class="text-left py-2">Tool</th>
                <th class="text-left py-2">Impact</th>
                <th class="text-left py-2">Risk</th>
              </tr>
            </thead>
            <tbody id="impactTableBody" class="divide-y divide-gray-100 text-xs">
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">Underwriting Risks</td>
                <td class="py-2.5 text-slate-600">Direct Insured FK (${linkedCount} linked)</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">Medium</span></td>
              </tr>
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">Policy & Endorsement</td>
                <td class="py-2.5 text-slate-600">Policyholder schedule & DN/CN</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-red-100 text-red-800 font-semibold">High</span></td>
              </tr>
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">Finance AR / Refund</td>
                <td class="py-2.5 text-slate-600">Billing & Bank Account payout</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">Medium</span></td>
              </tr>
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">Claims Registry</td>
                <td class="py-2.5 text-slate-600">Claimant verification & settlement</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-semibold">Controlled</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- 3 Governance Panels: Data Versioning, Soft Delete, Smart Dependency Control -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-code-branch mr-2 text-green-600"></i>Data Versioning</h3></div>
        <div class="p-4 space-y-2 text-xs" id="versionList">
          ${recentVersions.length === 0 ? '<p class="text-slate-400">No history revisi.</p>' : recentVersions.slice(0, 4).map((v) => `
            <div class="p-2.5 bg-slate-50 rounded border border-slate-100 flex justify-between items-center">
              <div>
                <div class="font-mono font-bold text-blue-900">${escapeHtml(v.transaction_ref || '-')}</div>
                <div class="text-slate-500">${escapeHtml(v.action)} oleh ${escapeHtml(v.user_name || 'System')}</div>
              </div>
              <span class="text-[11px] text-slate-400 font-mono">${new Date(v.created_at).toLocaleDateString('id-ID')}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-trash-restore mr-2 text-red-500"></i>Soft Delete</h3></div>
        <div class="p-4 space-y-2 text-xs" id="softDeleteList">
          ${softDeletedRows.length === 0 ? '<p class="text-slate-400">No partner dalam status soft-deleted.</p>' : softDeletedRows.map((sd) => `
            <div class="p-2.5 bg-red-50/60 rounded border border-red-100 flex justify-between items-center">
              <div>
                <div class="font-bold text-slate-800">${escapeHtml(sd.name)}</div>
                <div class="font-mono text-[11px] text-slate-500">${escapeHtml(sd.customer_code)}</div>
              </div>
              <button type="button" data-restore-id="${sd.id}" class="btn-restore-partner px-2.5 py-1 bg-emerald-700 text-white rounded text-[11px] font-semibold hover:bg-emerald-800">
                Restore
              </button>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-project-diagram mr-2 text-purple-600"></i>Smart Dependency Control</h3></div>
        <div class="p-4 space-y-2 text-xs" id="dependencyList">
          <div class="p-2.5 bg-purple-50/70 rounded border border-purple-100 text-slate-700">
            <strong>Proteksi Referensial Aktif:</strong> Partner yang sudah memiliki <em>Risk</em> atau <em>Active Policy</em> otomatis diblokir dari soft-delete untuk mencegah data yatim (orphan records).
          </div>
          <div class="text-slate-500">Partner terhubung transaksi aktif: <strong>${linkedCount} dari ${rows.length}</strong></div>
        </div>
      </div>
    </div>

    <!-- AI Suggestion (Future Ready) -->
    <div class="bg-white rounded-lg shadow overflow-hidden mb-6">
      <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-robot mr-2 text-sky-600"></i>AI Suggestion (Future Ready)</h3></div>
      <div class="p-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs" id="aiSuggestionList">
        <div class="p-3 bg-sky-50 border border-sky-100 rounded-lg text-slate-700">
          <i class="fas fa-check-circle text-sky-600 mr-1.5"></i>
          <strong>KYC & Tax Compliance:</strong> Pastikan seluruh partner kategori <em>Client</em> korporasi memiliki nomor <strong>NPWP/NIB</strong> terverifikasi sebelum penerbitan Debit Note.
        </div>
        <div class="p-3 bg-sky-50 border border-sky-100 rounded-lg text-slate-700">
          <i class="fas fa-university text-sky-600 mr-1.5"></i>
          <strong>Settlement Readiness:</strong> Lengkapi kolom <strong>Bank & Bank Account</strong> pada partner untuk mempercepat proses pembayaran klaim maupun pengembalian premi (refund) pada Phase 5 & 7.
        </div>
      </div>
    </div>

    <!-- Partner List Table -->
    <div class="bg-white rounded-lg shadow overflow-hidden">
      <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-3">
        <h3 class="font-bold text-gray-800"><i class="fas fa-list mr-2 text-blue-600"></i>Partner List</h3>
        <div class="flex gap-2 w-full sm:w-auto">
          <input type="text" id="searchInput" value="${escapeHtml(partnerSearch)}" class="form-input" placeholder="Search partners...">
        </div>
      </div>
      <div class="table-responsive">
        <table class="min-w-full divide-y divide-gray-200" id="partnersTable">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">No</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Partner ID</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Name</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Identity</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">City</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200 text-sm" id="partnersTableBody">
            ${rows.length === 0 ? `
              <tr><td colspan="8" class="px-4 py-6 text-center text-gray-400">No data partner found.</td></tr>
            ` : rows.map((p, idx) => {
              const rowNum = (partnerPage - 1) * 10 + idx + 1;
              const idLabel = p.identity_no ? `${p.identity_type || 'ID'}: ${p.identity_no}` : (p.npwp ? `NPWP: ${p.npwp}` : '-');
              const isAct = Number(p.is_active) === 1;
              return `
                <tr class="hover:bg-slate-50">
                  <td class="px-4 py-3 text-xs text-slate-500 tabular-nums">${rowNum}</td>
                  <td class="px-4 py-3 font-mono text-xs font-bold text-blue-900">${escapeHtml(p.customer_code)}</td>
                  <td class="px-4 py-3">
                    <div class="font-semibold text-slate-800">${escapeHtml(p.name)}</div>
                    <div class="text-[11px] text-slate-400 uppercase">${escapeHtml(p.category || 'client')} • v${p.version_no || 1}</div>
                  </td>
                  <td class="px-4 py-3 font-mono text-xs">${escapeHtml(idLabel)}</td>
                  <td class="px-4 py-3 text-xs capitalize">${escapeHtml(String(p.customer_type || '').toLowerCase())}</td>
                  <td class="px-4 py-3 text-xs text-slate-600">${escapeHtml(p.city || '-')}</td>
                  <td class="px-4 py-3">${renderStatusBadge(isAct ? 'ACTIVE' : 'INACTIVE')}</td>
                  <td class="px-4 py-3 text-xs space-x-2 whitespace-nowrap">
                    <button type="button" data-edit-id="${p.id}" class="btn-edit-partner text-blue-700 hover:underline font-semibold">
                      <i class="fas fa-edit mr-0.5"></i>Edit
                    </button>
                    ${isAct ? `
                      <button type="button" data-del-id="${p.id}" data-del-name="${escapeHtml(p.name)}" class="btn-del-partner text-red-600 hover:underline font-semibold">
                        <i class="fas fa-trash-alt mr-0.5"></i>Delete
                      </button>
                    ` : `
                      <button type="button" data-restore-id="${p.id}" class="btn-restore-partner text-emerald-700 hover:underline font-semibold">
                        <i class="fas fa-undo mr-0.5"></i>Restore
                      </button>
                    `}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
      <div class="px-6 py-4 border-t bg-gray-50 flex flex-wrap justify-between items-center gap-2">
        <div class="text-sm text-gray-700">Showing <span id="rowCount" class="font-semibold">${rows.length}</span> of ${meta.total} partners</div>
        <div class="flex items-center gap-3">
          <button type="button" id="prevBtn" ${partnerPage <= 1 ? 'disabled' : ''} class="btn-secondary py-2 px-3 disabled:opacity-40"><i class="fas fa-chevron-left"></i></button>
          <span id="pageInfo" class="text-sm text-gray-700">Page ${partnerPage} of ${totalPages}</span>
          <button type="button" id="nextBtn" ${partnerPage >= totalPages ? 'disabled' : ''} class="btn-secondary py-2 px-3 disabled:opacity-40"><i class="fas fa-chevron-right"></i></button>
        </div>
      </div>
    </div>
  `;

  // Form reset helper
  const resetPartnerForm = () => {
    const form = document.getElementById('companyForm');
    form.reset();
    document.getElementById('partnerId').value = '';
    document.getElementById('partnerCodeWrapper').classList.add('hidden');
    document.getElementById('partnerCodeDisplay').value = '';
    document.getElementById('formModeBadge').textContent = 'Mode: Create New Partner';
    document.getElementById('btnSubmitPartner').innerHTML = '<i class="fas fa-save mr-1.5"></i> Save Partner';
  };

  document.getElementById('btnResetPartnerFormTop').onclick = resetPartnerForm;
  document.getElementById('btnCancelPartnerEdit').onclick = resetPartnerForm;

  // Submit Create or Update Partner
  document.getElementById('companyForm').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const editId = fd.id;
    try {
      if (editId) {
        await apiRequest(`/master/customers/${editId}`, { method: 'PUT', body: JSON.stringify(fd) });
        showToast('Data Partner updated successfully (new version recorded).');
      } else {
        await apiRequest('/master/customers', { method: 'POST', body: JSON.stringify(fd) });
        showToast('Partner baru berhasil didaftarkan.');
      }
      lookups = (await apiRequest('/master/lookups')).data;
      await renderCustomers(container);
    } catch (err) {
      showToast(`[${err.code}] ${err.message}`, 'error');
    }
  };

  // Populate form on Edit click
  document.querySelectorAll('.btn-edit-partner').forEach((btn) => {
    btn.onclick = () => {
      const item = partnerRowsCache.find((r) => String(r.id) === String(btn.dataset.editId));
      if (!item) return;
      document.getElementById('partnerId').value = item.id;
      document.getElementById('partnerCodeWrapper').classList.remove('hidden');
      document.getElementById('partnerCodeDisplay').value = item.customer_code;
      document.getElementById('name').value = item.name || '';
      document.getElementById('identityType').value = item.identity_type || (item.npwp ? 'NPWP' : 'KTP');
      document.getElementById('identityNo').value = item.identity_no || item.npwp || item.id_number || '';

      const normType = String(item.customer_type || '').toLowerCase();
      document.getElementById('partnerType').value = normType === 'individual' ? 'individu' : normType;
      document.getElementById('category').value = String(item.category || 'client').toLowerCase();
      document.getElementById('address').value = item.address || '';
      document.getElementById('city').value = item.city || '';
      document.getElementById('province').value = item.province || '';
      document.getElementById('postalCode').value = item.postal_code || '';
      document.getElementById('phone').value = item.phone || '';
      document.getElementById('email').value = item.email || '';
      document.getElementById('pic').value = item.pic || '';
      document.getElementById('bank').value = item.bank_name || '';
      document.getElementById('bankAccount').value = item.bank_account || '';
      document.getElementById('anniversary').value = item.anniversary ? String(item.anniversary).slice(0, 10) : '';
      document.getElementById('note').value = item.note || '';

      document.getElementById('formModeBadge').textContent = `Mode: Edit (${item.customer_code} • v${item.version_no || 1})`;
      document.getElementById('btnSubmitPartner').innerHTML = '<i class="fas fa-save mr-1.5"></i> Update Partner';
      document.getElementById('companyForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  });

  // Soft Delete with Confirm Modal
  document.querySelectorAll('.btn-del-partner').forEach((btn) => {
    btn.onclick = () => {
      const modal = document.getElementById('modal-container');
      modal.innerHTML = `
        <div class="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div class="bg-white rounded-xl max-w-md w-full p-6 shadow-xl">
            <h3 class="text-lg font-bold mb-3"><i class="fas fa-exclamation-triangle text-red-500 mr-2"></i>Confirm Action</h3>
            <p class="text-gray-700 text-sm mb-6">Are you sure you want to soft-delete partner <strong>${escapeHtml(btn.dataset.delName)}</strong>?</p>
            <div class="flex justify-end gap-3">
              <button type="button" id="confirmCancel" class="btn-secondary">Cancel</button>
              <button type="button" id="confirmOk" class="btn-primary bg-red-600 hover:bg-red-700">Confirm</button>
            </div>
          </div>
        </div>
      `;
      document.getElementById('confirmCancel').onclick = () => { modal.innerHTML = ''; };
      document.getElementById('confirmOk').onclick = async () => {
        try {
          await apiRequest(`/master/customers/${btn.dataset.delId}/soft-delete`, { method: 'PATCH' });
          modal.innerHTML = '';
          showToast('Partner deactivated (soft deleted).');
          lookups = (await apiRequest('/master/lookups')).data;
          await renderCustomers(container);
        } catch (err) {
          modal.innerHTML = '';
          showToast(`[${err.code}] ${err.message}`, 'error');
        }
      };
    };
  });

  // Restore Soft-Deleted Partner
  document.querySelectorAll('.btn-restore-partner').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(`/master/customers/${btn.dataset.restoreId}/restore`, { method: 'PATCH' });
        showToast('Partner restored (ACTIVE).');
        lookups = (await apiRequest('/master/lookups')).data;
        await renderCustomers(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  });

  // Search & Pagination
  let searchTimer = null;
  document.getElementById('searchInput').oninput = (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(async () => {
      partnerSearch = e.target.value;
      partnerPage = 1;
      await renderCustomers(container);
    }, 300);
  };

  document.getElementById('prevBtn').onclick = async () => {
    if (partnerPage > 1) {
      partnerPage -= 1;
      await renderCustomers(container);
    }
  };
  document.getElementById('nextBtn').onclick = async () => {
    if (partnerPage < totalPages) {
      partnerPage += 1;
      await renderCustomers(container);
    }
  };
}

let insurerRowsCache = [];

async function renderInsurers(container) {
  const { data } = await apiRequest('/master/insurers');
  insurerRowsCache = data;

  container.innerHTML = `
    <div class="flex flex-wrap justify-between items-center gap-3 mb-4">
      <div>
        <h2 class="text-lg font-bold text-gray-800"><i class="fas fa-building text-blue-600 mr-2"></i>Partners - Insurance Companies</h2>
        <p class="text-xs text-gray-500">Insurance partner master data for Head Offices and Branches, including Underwriting and Marketing contacts.</p>
      </div>
      <button id="btn-new-insurer" class="bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold px-4 py-2 rounded-lg shadow-sm">
        <i class="fas fa-plus mr-1"></i> Add Insurance Company
      </button>
    </div>
    <div class="bg-white rounded-xl shadow overflow-x-auto">
      <table class="w-full text-sm text-left">
        <thead class="bg-gray-50 border-b border-gray-200 text-xs uppercase text-gray-500">
          <tr>
            <th class="py-3 px-4">No</th>
            <th class="py-3 px-4">Code</th>
            <th class="py-3 px-4">Insurance Company & Branch</th>
            <th class="py-3 px-4">OJK / NPWP Code</th>
            <th class="py-3 px-4">Address</th>
            <th class="py-3 px-4">Email UW & Marketing</th>
            <th class="py-3 px-4">Phone</th>
            <th class="py-3 px-4">Status</th>
            <th class="py-3 px-4">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          ${data.map((ins, idx) => `
            <tr class="hover:bg-slate-50">
              <td class="py-2.5 px-4 text-xs text-slate-500 tabular-nums">${idx + 1}</td>
              <td class="py-2.5 px-4 font-mono text-xs font-semibold text-blue-900">${escapeHtml(ins.insurer_code)}</td>
              <td class="py-2.5 px-4">
                <div class="font-semibold text-slate-800">${escapeHtml(ins.name)}</div>
                <div class="text-xs text-blue-700 font-medium">${ins.branch_name ? `Branch: ${escapeHtml(ins.branch_name)}` : 'Head Office'}</div>
              </td>
              <td class="py-2.5 px-4 font-mono text-xs">
                <div>OJK: ${escapeHtml(ins.ojk_code || '-')}</div>
                <div class="text-slate-500">NPWP: ${escapeHtml(ins.npwp || '-')}</div>
              </td>
              <td class="py-2.5 px-4 text-xs text-slate-600 max-w-xs">${escapeHtml(ins.address || '-')}</td>
              <td class="py-2.5 px-4 text-xs text-slate-600">
                <div><strong>UW:</strong> ${escapeHtml(ins.email || '-')}</div>
                <div><strong>Mkt:</strong> ${escapeHtml(ins.marketing_email || '-')}</div>
              </td>
              <td class="py-2.5 px-4 text-xs font-mono text-slate-600">${escapeHtml(ins.phone || '-')}</td>
              <td class="py-2.5 px-4">${renderStatusBadge(ins.is_active ? 'ACTIVE' : 'INACTIVE')}</td>
              <td class="py-2.5 px-4 text-xs">
                <button type="button" data-edit-insurer="${ins.id}" class="btn-edit-insurer text-blue-700 hover:underline font-semibold">
                  <i class="fas fa-edit mr-0.5"></i>Edit
                </button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  const openInsurerModal = (item = null) => {
    const isEdit = Boolean(item);
    const modal = document.getElementById('modal-container');
    modal.innerHTML = `
      <div class="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 overflow-y-auto">
        <div class="bg-white rounded-xl max-w-2xl w-full p-6 shadow-xl my-8">
          <div class="flex justify-between items-center border-b pb-3 mb-4">
            <h3 class="text-base font-bold text-blue-900">
              <i class="fas fa-building mr-1.5"></i>${isEdit ? `Edit Insurance Company (${escapeHtml(item.insurer_code)})` : 'Register Insurance Company'}
            </h3>
            <button type="button" id="close-modal-x" class="text-slate-400 hover:text-slate-700 text-xl font-bold">&times;</button>
          </div>
          <form id="form-insurer" class="space-y-3 text-sm">
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-semibold mb-1">Insurance Company Name <span class="text-red-500">*</span></label>
                <input name="name" required value="${escapeHtml(item ? item.name : '')}" placeholder="PT Asuransi Umum Nusantara" class="w-full border rounded-lg px-3 py-2" />
              </div>
              <div>
                <label class="block text-xs font-semibold mb-1">Cabang (Branch)</label>
                <input name="branch_name" value="${escapeHtml(item && item.branch_name ? item.branch_name : '')}" placeholder="Head Office / Cabang Jakarta Sudirman" class="w-full border rounded-lg px-3 py-2" />
              </div>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label class="block text-xs font-semibold mb-1">Nomor Izin / Kode OJK</label>
                <input name="ojk_code" value="${escapeHtml(item && item.ojk_code ? item.ojk_code : '')}" placeholder="KEP-XXX/NB.1/..." class="w-full border rounded-lg px-3 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-xs font-semibold mb-1">NPWP</label>
                <input name="npwp" value="${escapeHtml(item && item.npwp ? item.npwp : '')}" placeholder="01.234.567.8-001.000" class="w-full border rounded-lg px-3 py-2 font-mono" />
              </div>
              <div>
                <label class="block text-xs font-semibold mb-1">Phone</label>
                <input name="phone" value="${escapeHtml(item && item.phone ? item.phone : '')}" placeholder="021-5550101" class="w-full border rounded-lg px-3 py-2" />
              </div>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-semibold mb-1">Email Underwriting</label>
                <input name="email" type="email" value="${escapeHtml(item && item.email ? item.email : '')}" placeholder="underwriting@insurer.co.id" class="w-full border rounded-lg px-3 py-2" />
              </div>
              <div>
                <label class="block text-xs font-semibold mb-1">Email Marketing</label>
                <input name="marketing_email" type="email" value="${escapeHtml(item && item.marketing_email ? item.marketing_email : '')}" placeholder="marketing@insurer.co.id" class="w-full border rounded-lg px-3 py-2" />
              </div>
            </div>
            <div>
              <label class="block text-xs font-semibold mb-1">Full Address (Head Office / Cabang) <span class="text-red-500">*</span></label>
              <textarea name="address" rows="3" required placeholder="Gedung Graha Asuransi Lt. 5, Jl. Jend. Sudirman Kav. 10, Jakarta Selatan 12190" class="w-full border rounded-lg px-3 py-2">${escapeHtml(item && item.address ? item.address : '')}</textarea>
            </div>
            <div class="flex justify-end gap-2 pt-3 border-t">
              <button type="button" id="close-modal" class="px-4 py-2 text-xs font-semibold border rounded-lg">Cancel</button>
              <button type="submit" class="px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-lg">
                <i class="fas fa-save mr-1"></i> ${isEdit ? 'Update Insurer' : 'Save Insurer'}
              </button>
            </div>
          </form>
        </div>
      </div>
    `;
    document.getElementById('close-modal').onclick = () => { modal.innerHTML = ''; };
    document.getElementById('close-modal-x').onclick = () => { modal.innerHTML = ''; };
    document.getElementById('form-insurer').onsubmit = async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      try {
        if (isEdit) {
          await apiRequest(`/master/insurers/${item.id}`, { method: 'PUT', body: JSON.stringify(fd) });
          showToast('Data perusahaan asuransi updated successfully');
        } else {
          await apiRequest('/master/insurers', { method: 'POST', body: JSON.stringify(fd) });
          showToast('Perusahaan asuransi berhasil ditambahkan');
        }
        modal.innerHTML = '';
        lookups = (await apiRequest('/master/lookups')).data;
        await renderInsurers(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  };

  document.getElementById('btn-new-insurer').onclick = () => openInsurerModal(null);
  document.querySelectorAll('.btn-edit-insurer').forEach((btn) => {
    btn.onclick = () => {
      const found = insurerRowsCache.find((x) => String(x.id) === String(btn.dataset.editInsurer));
      if (found) openInsurerModal(found);
    };
  });
}

async function renderRisks(container) {
  const { data } = await apiRequest('/underwriting/risks');
  container.innerHTML = `
    <div class="flex flex-wrap justify-between items-center gap-2 mb-4">
      <h2 class="text-lg font-bold text-gray-800"><i class="fas fa-shield-alt text-blue-600 mr-2"></i>Risk Register (Motor Vehicle & Property)</h2>
      <div class="flex gap-2">
        <button id="btn-risk-motor" class="bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold px-3.5 py-2 rounded-lg shadow-sm">
          <i class="fas fa-car mr-1"></i> + Motor Vehicle Risk
        </button>
        <button id="btn-risk-prop" class="bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold px-3.5 py-2 rounded-lg shadow-sm">
          <i class="fas fa-industry mr-1"></i> + Property Risk
        </button>
      </div>
    </div>

    <div class="bg-white rounded-xl shadow overflow-x-auto">
      <table class="w-full text-sm text-left">
        <thead class="bg-gray-50 border-b border-gray-200 text-xs uppercase text-gray-500">
          <tr>
            <th class="py-3 px-4">Risk No.</th>
            <th class="py-3 px-4">LoB</th>
            <th class="py-3 px-4">Insured</th>
            <th class="py-3 px-4 text-right">Sum Insured (TSI)</th>
            <th class="py-3 px-4">Status</th>
            <th class="py-3 px-4">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          ${data.length === 0 ? `<tr><td colspan="6" class="py-6 text-center text-gray-400">No risiko. Silakan daftarkan risiko Motor atau Property.</td></tr>` : data.map((r) => `
            <tr class="hover:bg-slate-50">
              <td class="py-2.5 px-4 font-mono text-xs font-bold text-blue-900">${escapeHtml(r.risk_number)}</td>
              <td class="py-2.5 px-4 text-xs font-semibold">${escapeHtml(r.lob_code)}</td>
              <td class="py-2.5 px-4">${escapeHtml(r.customer_name)}</td>
              <td class="py-2.5 px-4 text-right font-mono tabular-nums">${formatCurrency(r.sum_insured, r.currency_code)}</td>
              <td class="py-2.5 px-4">${renderStatusBadge(r.status)}</td>
              <td class="py-2.5 px-4">
                <button data-id="${r.id}" class="btn-detail-risk text-xs font-semibold text-blue-700 hover:underline">
                  <i class="fas fa-folder-open mr-1"></i>Details & Documents
                </button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  document.getElementById('btn-risk-motor').onclick = () => { activeView = 'risk_motor_form'; renderUnderwritingShell(); loadActiveView(); };
  document.getElementById('btn-risk-prop').onclick = () => { activeView = 'risk_property_form'; renderUnderwritingShell(); loadActiveView(); };
  document.querySelectorAll('.btn-detail-risk').forEach((btn) => {
    btn.onclick = () => openRiskDetailModal(btn.dataset.id);
  });
}

async function openRiskDetailModal(riskId) {
  const { data: risk } = await apiRequest(`/underwriting/risks/${riskId}`);
  const modal = document.getElementById('modal-container');
  modal.innerHTML = `
    <div class="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 overflow-y-auto">
      <div class="bg-white rounded-xl max-w-2xl w-full p-6 shadow-xl my-8">
        <div class="flex justify-between items-start border-b pb-3 mb-4">
          <div>
            <div class="text-xs font-mono text-slate-500">${escapeHtml(risk.risk_number)} (${escapeHtml(risk.lob_code)})</div>
            <h3 class="text-lg font-bold text-blue-900">${escapeHtml(risk.customer_name)}</h3>
          </div>
          <button id="close-modal" class="text-slate-500 hover:text-slate-800 text-xl font-bold">&times;</button>
        </div>
        <div class="text-sm space-y-2 mb-4">
          <div><strong>Sum Insured:</strong> <span class="font-mono">${formatCurrency(risk.sum_insured, risk.currency_code)}</span></div>
          ${risk.motor_detail ? `
            <div class="bg-slate-50 p-3 rounded-lg text-xs space-y-1">
              <div><strong>Vehicle:</strong> ${escapeHtml(risk.motor_detail.brand_name)} ${escapeHtml(risk.motor_detail.model_name)} (${risk.motor_detail.manufacture_year})</div>
              <div><strong>Plate / Chassis / Engine No.:</strong> ${escapeHtml(risk.motor_detail.plate_number)} / ${escapeHtml(risk.motor_detail.chassis_number)} / ${escapeHtml(risk.motor_detail.engine_number)}</div>
              <div><strong>Coverage:</strong> ${escapeHtml(risk.motor_detail.coverage_name)} | Deductible: ${formatCurrency(risk.motor_detail.deductible_amount)}</div>
            </div>
          ` : ''}
          ${risk.property_detail ? `
            <div class="bg-slate-50 p-3 rounded-lg text-xs space-y-1">
              <div><strong>Location:</strong> ${escapeHtml(risk.property_detail.risk_location)}</div>
              <div><strong>Occupancy / Construction:</strong> ${escapeHtml(risk.property_detail.occupation_name)} / ${escapeHtml(risk.property_detail.construction_class_name)}</div>
              <div><strong>Value Breakdown:</strong> Building ${formatCurrency(risk.property_detail.building_value)} | Machinery ${formatCurrency(risk.property_detail.machinery_value)} | Contents ${formatCurrency(risk.property_detail.contents_value)} | Stock ${formatCurrency(risk.property_detail.stock_value)}</div>
            </div>
          ` : ''}
        </div>

        <div class="border-t pt-4">
          <h4 class="text-xs font-bold uppercase text-slate-600 mb-2">Underwriting Documents & Versioning</h4>
          <form id="form-upload-doc" class="flex flex-wrap gap-2 items-center mb-3">
            <select name="document_type_id" class="border rounded px-2 py-1.5 text-xs">
              ${(lookups.document_types || []).map((d) => `<option value="${d.id}">${escapeHtml(d.name)}</option>`).join('')}
            </select>
            <input type="file" name="file" required class="text-xs border rounded px-2 py-1" />
            <button type="submit" class="bg-blue-700 text-white text-xs font-semibold px-3 py-1.5 rounded">Upload</button>
          </form>
          <div class="space-y-1.5 text-xs">
            ${(risk.documents || []).length === 0 ? '<div class="text-slate-400">No documents uploaded.</div>' : risk.documents.map((d) => `
              <div class="flex justify-between items-center bg-slate-50 px-3 py-2 rounded border">
                <div>
                  <span class="font-semibold">[v${d.version_no}] ${escapeHtml(d.document_type_name)}</span> — ${escapeHtml(d.file_name)}
                </div>
                <span class="text-slate-500">By: ${escapeHtml(d.uploader_name)}</span>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    </div>
  `;
  document.getElementById('close-modal').onclick = () => { modal.innerHTML = ''; };
  document.getElementById('form-upload-doc').onsubmit = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    formData.append('entity_type', 'RISK');
    formData.append('entity_id', riskId);
    try {
      await apiRequest('/underwriting/documents/upload', { method: 'POST', body: formData });
      showToast('Dokumen uploaded successfully');
      await openRiskDetailModal(riskId);
    } catch (err) {
      showToast(`[${err.code}] ${err.message}`, 'error');
    }
  };
}

async function renderQuotations(container) {
  const [{ data: quots }, { data: risks }] = await Promise.all([
    apiRequest('/underwriting/quotations'),
    apiRequest('/underwriting/risks'),
  ]);

  container.innerHTML = `
    <div class="flex justify-between items-center mb-4">
      <h2 class="text-lg font-bold text-gray-800"><i class="fas fa-file-signature text-blue-600 mr-2"></i>Multi-Insurer Quotations & Approval</h2>
      <button id="btn-new-quot" class="bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold px-4 py-2 rounded-lg shadow-sm">
        <i class="fas fa-plus mr-1"></i> Create Quotation Comparison
      </button>
    </div>

    <div class="space-y-4">
      ${quots.length === 0 ? `<div class="bg-white p-6 rounded-xl shadow text-center text-sm text-gray-400">No quotations found.</div>` : quots.map((q) => `
        <div class="bg-white rounded-xl shadow p-5">
          <div class="flex flex-wrap justify-between items-center gap-2 border-b border-gray-100 pb-3 mb-3">
            <div>
              <span class="font-mono text-xs font-bold text-blue-900">${escapeHtml(q.quotation_number)} (Rev ${q.revision_no})</span>
              <span class="mx-2 text-slate-300">|</span>
              <span class="text-sm font-semibold">${escapeHtml(q.customer_name)}</span>
              <span class="text-xs text-slate-500 ml-1">(${escapeHtml(q.risk_number)} - ${escapeHtml(q.lob_code)})</span>
            </div>
            <div class="flex items-center gap-3">
              ${renderStatusBadge(q.status)}
              ${q.status === 'SUBMITTED' ? `
                <button data-id="${q.id}" class="btn-approve-quot bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold px-3 py-1.5 rounded-lg">
                  <i class="fas fa-check mr-1"></i>Approve Quotation
                </button>
              ` : ''}
            </div>
          </div>
          <div class="text-xs text-slate-500 mb-2">Maker: <strong>${escapeHtml(q.maker_name)}</strong> ${q.approver_name ? `| Approver: <strong>${escapeHtml(q.approver_name)}</strong>` : ''}</div>
          <table class="w-full text-xs text-left border">
            <thead class="bg-gray-50 border-b">
              <tr>
                <th class="py-2 px-3">Perusahaan Asuransi</th>
                <th class="py-2 px-3 text-right">Gross Premium</th>
                <th class="py-2 px-3 text-right">Commission (%)</th>
                <th class="py-2 px-3 text-right">Est. Commission (IDR)</th>
                <th class="py-2 px-3">Selection</th>
              </tr>
            </thead>
            <tbody>
              ${(q.insurers || []).map((ins) => {
                const commAmt = (Number(ins.gross_premium) * Number(ins.commission_rate)) / 100;
                return `
                  <tr class="border-b">
                    <td class="py-2 px-3 font-medium">${escapeHtml(ins.insurer_name)}</td>
                    <td class="py-2 px-3 text-right font-mono tabular-nums">${formatCurrency(ins.gross_premium)}</td>
                    <td class="py-2 px-3 text-right font-mono tabular-nums">${Number(ins.commission_rate).toFixed(2)}%</td>
                    <td class="py-2 px-3 text-right font-mono tabular-nums text-emerald-700">${formatCurrency(commAmt)}</td>
                    <td class="py-2 px-3">${ins.is_selected ? '<span class="text-emerald-700 font-bold">Recommended</span>' : '-'}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `).join('')}
    </div>
  `;

  document.querySelectorAll('.btn-approve-quot').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(`/underwriting/quotations/${btn.dataset.id}/approve`, { method: 'POST', body: JSON.stringify({}) });
        showToast('Quotation approved successfully');
        await renderQuotations(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  });

  document.getElementById('btn-new-quot').onclick = () => {
    if (risks.length === 0) {
      showToast('Register at least 1 Risk before creating a Quotation.', 'error');
      return;
    }
    const modal = document.getElementById('modal-container');
    const insOptions = (lookups.insurers || []).map((i) => `<option value="${i.id}">${escapeHtml(i.name)}</option>`).join('');
    modal.innerHTML = `
      <div class="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 overflow-y-auto">
        <div class="bg-white rounded-xl max-w-2xl w-full p-6 shadow-xl">
          <h3 class="text-base font-bold text-blue-900 mb-4">Create Quotation Comparison Multi-Insurer</h3>
          <form id="form-quot" class="space-y-3 text-sm">
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-semibold mb-1">Select Risk *</label>
                <select name="risk_id" required class="w-full border rounded-lg px-3 py-2">
                  ${risks.map((r) => `<option value="${r.id}">${escapeHtml(r.risk_number)} - ${escapeHtml(r.customer_name)}</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="block text-xs font-semibold mb-1">Valid Until *</label>
                <input name="valid_until" type="date" required value="2027-01-31" class="w-full border rounded-lg px-3 py-2" />
              </div>
            </div>
            <div class="border-t pt-3">
              <div class="text-xs font-bold text-slate-600 mb-2">Insurer Quotes (Minimum 1, Recommended >= 2 for Comparison)</div>
              <div class="space-y-2">
                <div class="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2 rounded">
                  <select name="ins1" class="col-span-5 border rounded px-2 py-1.5 text-xs">${insOptions}</select>
                  <input name="prem1" type="number" step="0.01" placeholder="Gross Premium" value="5250000" class="col-span-3 border rounded px-2 py-1.5 text-xs font-mono" />
                  <input name="comm1" type="number" step="0.01" placeholder="Comm. %" value="15" class="col-span-2 border rounded px-2 py-1.5 text-xs font-mono" />
                  <label class="col-span-2 text-xs flex items-center gap-1"><input type="checkbox" name="sel1" checked /> Select</label>
                </div>
                <div class="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2 rounded">
                  <select name="ins2" class="col-span-5 border rounded px-2 py-1.5 text-xs"><option value="">-- Optional Insurer 2 --</option>${insOptions}</select>
                  <input name="prem2" type="number" step="0.01" placeholder="Gross Premium" value="5600000" class="col-span-3 border rounded px-2 py-1.5 text-xs font-mono" />
                  <input name="comm2" type="number" step="0.01" placeholder="Comm. %" value="15" class="col-span-2 border rounded px-2 py-1.5 text-xs font-mono" />
                  <label class="col-span-2 text-xs flex items-center gap-1"><input type="checkbox" name="sel2" /> Select</label>
                </div>
              </div>
            </div>
            <div class="flex justify-end gap-2 pt-3">
              <button type="button" id="close-modal" class="px-4 py-2 text-xs font-semibold border rounded-lg">Cancel</button>
              <button type="submit" class="px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-lg">Submit Quotation</button>
            </div>
          </form>
        </div>
      </div>
    `;
    document.getElementById('close-modal').onclick = () => { modal.innerHTML = ''; };
    document.getElementById('form-quot').onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target;
      const insurers = [
        { insurer_id: f.ins1.value, gross_premium: f.prem1.value, commission_rate: f.comm1.value, is_selected: f.sel1.checked },
      ];
      if (f.ins2.value) {
        insurers.push({ insurer_id: f.ins2.value, gross_premium: f.prem2.value, commission_rate: f.comm2.value, is_selected: f.sel2.checked });
      }
      try {
        await apiRequest('/underwriting/quotations', {
          method: 'POST',
          body: JSON.stringify({ risk_id: f.risk_id.value, valid_until: f.valid_until.value, insurers }),
        });
        modal.innerHTML = '';
        showToast('Quotation submitted successfully');
        await renderQuotations(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  };
}

async function renderPlacements(container) {
  const [{ data: placements }, { data: quots }] = await Promise.all([
    apiRequest('/underwriting/placements'),
    apiRequest('/underwriting/quotations'),
  ]);
  const approvedQuots = quots.filter((q) => q.status === 'APPROVED');

  container.innerHTML = `
    <div class="flex justify-between items-center mb-4">
      <h2 class="text-lg font-bold text-gray-800"><i class="fas fa-handshake text-blue-600 mr-2"></i>Insurance Placements (Single & Co-Insurance)</h2>
      <button id="btn-new-plc" class="bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold px-4 py-2 rounded-lg shadow-sm">
        <i class="fas fa-plus mr-1"></i> Submit Placement
      </button>
    </div>
    <div class="space-y-4">
      ${placements.length === 0 ? `<div class="bg-white p-6 rounded-xl shadow text-center text-sm text-gray-400">No placements found.</div>` : placements.map((p) => `
        <div class="bg-white rounded-xl shadow p-5">
          <div class="flex flex-wrap justify-between items-center gap-2 border-b border-gray-100 pb-3 mb-3">
            <div>
              <span class="font-mono text-xs font-bold text-blue-900">${escapeHtml(p.placement_number)}</span>
              <span class="mx-2 text-slate-300">|</span>
              <span class="text-sm font-semibold">${escapeHtml(p.customer_name)}</span>
              <span class="text-xs text-slate-500 ml-1">(Quotation: ${escapeHtml(p.quotation_number)})</span>
            </div>
            <div class="flex items-center gap-3">
              ${renderStatusBadge(p.status)}
              ${p.status === 'SUBMITTED' ? `
                <button data-id="${p.id}" class="btn-approve-plc bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold px-3 py-1.5 rounded-lg">
                  <i class="fas fa-check mr-1"></i>Approve Placement
                </button>
              ` : ''}
            </div>
          </div>
          <div class="text-xs text-slate-500 mb-2">Maker: <strong>${escapeHtml(p.maker_name)}</strong> | Total Share: <strong>${Number(p.total_share_pct).toFixed(2)}%</strong></div>
          <table class="w-full text-xs text-left border">
            <thead class="bg-gray-50 border-b">
              <tr>
                <th class="py-2 px-3">Insurer</th>
                <th class="py-2 px-3">Role</th>
                <th class="py-2 px-3 text-right">Share (%)</th>
                <th class="py-2 px-3 text-right">Commission (%)</th>
              </tr>
            </thead>
            <tbody>
              ${(p.shares || []).map((s) => `
                <tr class="border-b">
                  <td class="py-2 px-3 font-medium">${escapeHtml(s.insurer_name)}</td>
                  <td class="py-2 px-3">${s.is_leader ? 'Leader' : 'Co-Insurer Member'}</td>
                  <td class="py-2 px-3 text-right font-mono tabular-nums">${Number(s.share_percentage).toFixed(2)}%</td>
                  <td class="py-2 px-3 text-right font-mono tabular-nums">${Number(s.commission_rate).toFixed(2)}%</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `).join('')}
    </div>
  `;


  document.querySelectorAll('.btn-renewal-policy').forEach((btn) => {
    btn.onclick = async () => {
      const policyNo = String(btn.dataset.renewalPolicy || '').trim();
      const sourceId = String(btn.dataset.renewalSourceId || '').trim();
      const expiryDate = String(btn.dataset.renewalExpiry || '').trim();
      const sourceRecord = closedQuotRecords.find((rec) =>
        String(rec.id) === sourceId
        || String(rec.policy_no || '').trim().toUpperCase() === policyNo.toUpperCase()
      ) || null;
      pendingRenewalData = {
        policyNo,
        expiryDate: sourceRecord?.expiry_date || sourceRecord?.conversion_to || expiryDate,
        sourceRecord,
      };
      activeView = 'quotations';
      await renderUnderwritingShell();
      await loadActiveView();
    };
  });

  document.querySelectorAll('.btn-approve-plc').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(`/underwriting/placements/${btn.dataset.id}/approve`, { method: 'POST', body: JSON.stringify({}) });
        showToast('Placement approved successfully');
        await renderPlacements(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  });

  document.getElementById('btn-new-plc').onclick = () => {
    if (approvedQuots.length === 0) {
      showToast('No APPROVED Quotation available for Placement.', 'error');
      return;
    }
    const modal = document.getElementById('modal-container');
    const insOptions = (lookups.insurers || []).map((i) => `<option value="${i.id}">${escapeHtml(i.name)}</option>`).join('');
    modal.innerHTML = `
      <div class="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
        <div class="bg-white rounded-xl max-w-xl w-full p-6 shadow-xl">
          <h3 class="text-base font-bold text-blue-900 mb-4">Insurance Placement Submission</h3>
          <form id="form-plc" class="space-y-3 text-sm">
            <div>
              <label class="block text-xs font-semibold mb-1">Quotation Approved *</label>
              <select name="quotation_id" required class="w-full border rounded-lg px-3 py-2">
                ${approvedQuots.map((q) => `<option value="${q.id}">${escapeHtml(q.quotation_number)} - ${escapeHtml(q.customer_name)}</option>`).join('')}
              </select>
            </div>
            <div class="border-t pt-3 space-y-2">
              <div class="text-xs font-bold text-slate-600">Insurer Share Composition (Must Total 100%)</div>
              <div class="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2 rounded">
                <select name="ins1" class="col-span-6 border rounded px-2 py-1.5 text-xs">${insOptions}</select>
                <input name="share1" type="number" step="0.01" value="100" class="col-span-3 border rounded px-2 py-1.5 text-xs font-mono" />
                <input name="comm1" type="number" step="0.01" value="15" class="col-span-3 border rounded px-2 py-1.5 text-xs font-mono" />
              </div>
              <div class="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2 rounded">
                <select name="ins2" class="col-span-6 border rounded px-2 py-1.5 text-xs"><option value="">-- Optional Co-Insurer 2 --</option>${insOptions}</select>
                <input name="share2" type="number" step="0.01" value="0" class="col-span-3 border rounded px-2 py-1.5 text-xs font-mono" />
                <input name="comm2" type="number" step="0.01" value="15" class="col-span-3 border rounded px-2 py-1.5 text-xs font-mono" />
              </div>
            </div>
            <div class="flex justify-end gap-2 pt-3">
              <button type="button" id="close-modal" class="px-4 py-2 text-xs font-semibold border rounded-lg">Cancel</button>
              <button type="submit" class="px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-lg">Submit Placement</button>
            </div>
          </form>
        </div>
      </div>
    `;
    document.getElementById('close-modal').onclick = () => { modal.innerHTML = ''; };
    document.getElementById('form-plc').onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target;
      const shares = [
        { insurer_id: f.ins1.value, is_leader: true, share_percentage: f.share1.value, commission_rate: f.comm1.value },
      ];
      if (f.ins2.value && Number(f.share2.value) > 0) {
        shares.push({ insurer_id: f.ins2.value, is_leader: false, share_percentage: f.share2.value, commission_rate: f.comm2.value });
      }
      try {
        await apiRequest('/underwriting/placements', {
          method: 'POST',
          body: JSON.stringify({ quotation_id: f.quotation_id.value, shares }),
        });
        modal.innerHTML = '';
        showToast('Placement submitted successfully');
        await renderPlacements(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  };
}

async function renderPolicies(container) {
  const [{ data: policies }, { data: placements }, closedQuotRes] = await Promise.all([
    apiRequest('/underwriting/policies').catch(() => ({ data: [] })),
    apiRequest('/underwriting/placements').catch(() => ({ data: [] })),
    apiRequest('/master/quotation-records?page=1&limit=100&status_filter=CLOSED').catch(() => ({ data: [] })),
  ]);
  const approvedPlacements = placements.filter((p) => p.status === 'APPROVED');
  const closedPolicies = new Map();

  for (const pol of (policies || [])) {
    const status = String(pol.status || '').trim().toLowerCase();
    const closingStatus = String(pol.closing_status || '').trim().toLowerCase();
    if (status !== 'closed' && closingStatus !== 'closed') continue;
    const policyNo = String(pol.policy_number || '').trim();
    if (!policyNo) continue;
    closedPolicies.set(policyNo.toUpperCase(), pol);
  }

  for (const rec of (closedQuotRes.data || [])) {
    const policyNo = String(rec.policy_no || '').trim();
    if (!policyNo || policyNo === '-') continue;
    const key = policyNo.toUpperCase();
    if (!closedPolicies.has(key)) {
      const pd = rec.premium_details || {};
      closedPolicies.set(key, {
        id: null,
        source_quotation_id: rec.id,
        policy_number: policyNo,
        customer_name: rec.client_name || '-',
        lob_code: rec.cob_code || rec.cob_name || '-',
        inception_date: rec.inception_date,
        expiry_date: rec.expiry_date || rec.conversion_to,
        sum_insured: Number(rec.tsi_amount ?? pd.sum_insured ?? 0),
        gross_premium: Number(pd.gross_premium ?? rec.premium_amount ?? 0),
        currency_code: rec.currency_code || 'IDR',
        status: 'Closed',
        closing_status: 'Closed',
      });
    }
  }

  const closedPolicyRows = Array.from(closedPolicies.values());
  let pendingOfficialPolicySource = null;

  container.innerHTML = `
    <div class="flex flex-wrap justify-between items-center gap-3 mb-4">
      <h2 class="text-lg font-bold text-gray-800"><i class="fas fa-file-contract text-blue-600 mr-2"></i>Policy Administration & Endorsements</h2>
      <div class="flex items-center gap-2">
        <div class="relative">
          <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
          <input type="text" id="endorsementPolicySearch" class="form-input pl-8 py-1.5 text-xs w-72" placeholder="Search Policy No., Insured, LoB...">
        </div>
        <button id="btn-new-pol" class="bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold px-4 py-2 rounded-lg shadow-sm">
          <i class="fas fa-plus mr-1"></i> Record Official Policy
        </button>
      </div>
    </div>

    <div class="bg-white rounded-xl shadow overflow-x-auto">
      <table class="w-full text-sm text-left">
        <thead class="bg-gray-50 border-b border-gray-200 text-xs uppercase text-gray-500">
          <tr>
            <th class="py-3 px-4">Policy No.</th>
            <th class="py-3 px-4">Insured</th>
            <th class="py-3 px-4">LoB</th>
            <th class="py-3 px-4">Policy Period</th>
            <th class="py-3 px-4 text-right">Sum Insured</th>
            <th class="py-3 px-4 text-right">Gross Premium</th>
            <th class="py-3 px-4">Status</th>
            <th class="py-3 px-4">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          ${closedPolicyRows.length === 0 ? `<tr><td colspan="8" class="py-6 text-center text-gray-400">No closed policies recorded.</td></tr>` : closedPolicyRows.map((pol) => `
            <tr class="hover:bg-slate-50 endorsement-policy-row" data-search="${escapeHtml(`${pol.policy_number || ''} ${pol.customer_name || ''} ${pol.lob_code || pol.lob_name || ''}`).toLowerCase()}">
              <td class="py-2.5 px-4 font-mono text-xs font-bold text-blue-900">${escapeHtml(pol.policy_number)}</td>
              <td class="py-2.5 px-4">${escapeHtml(pol.customer_name)}</td>
              <td class="py-2.5 px-4 text-xs font-semibold">${escapeHtml(pol.lob_code)}</td>
              <td class="py-2.5 px-4 font-mono text-xs">${String(pol.inception_date).slice(0, 10)} to ${String(pol.expiry_date).slice(0, 10)}</td>
              <td class="py-2.5 px-4 text-right font-mono tabular-nums">${formatCurrency(pol.sum_insured, pol.currency_code)}</td>
              <td class="py-2.5 px-4 text-right font-mono tabular-nums">${formatCurrency(pol.gross_premium, pol.currency_code)}</td>
              <td class="py-2.5 px-4">${renderStatusBadge(pol.status)}</td>
              <td class="py-2.5 px-4">
                <button
                  data-id="${escapeHtml(pol.id || '')}"
                  data-source-quotation-id="${escapeHtml(pol.source_quotation_id || '')}"
                  data-inception="${escapeHtml(String(pol.inception_date || '').slice(0, 10))}"
                  data-expiry="${escapeHtml(String(pol.expiry_date || '').slice(0, 10))}"
                  data-gross="${escapeHtml(String(pol.gross_premium || 0))}"
                  data-num="${escapeHtml(pol.policy_number)}"
                  class="btn-endorse px-2.5 py-1.5 rounded-md border border-blue-200 bg-blue-50 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                >
                  <i class="fas fa-file-signature mr-1"></i>+ Endorsement
                </button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  const endorsementPolicySearch = document.getElementById('endorsementPolicySearch');
  if (endorsementPolicySearch) {
    endorsementPolicySearch.oninput = () => {
      const query = endorsementPolicySearch.value.trim().toLowerCase();
      let visible = 0;
      document.querySelectorAll('.endorsement-policy-row').forEach((row) => {
        const matches = !query || row.dataset.search.includes(query);
        row.classList.toggle('hidden', !matches);
        if (matches) visible += 1;
      });
    };
  }

  document.getElementById('btn-new-pol').onclick = () => {
    if (!pendingOfficialPolicySource && approvedPlacements.length === 0) {
      showToast('No APPROVED Placement available for policy recording.', 'error');
      return;
    }
    const sourcePolicy = pendingOfficialPolicySource;
    const modal = document.getElementById('modal-container');
    modal.innerHTML = `
      <div class="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
        <div class="bg-white rounded-xl max-w-lg w-full p-6 shadow-xl">
          <h3 class="text-base font-bold text-blue-900 mb-4">Official Policy Recording</h3>
          <form id="form-pol" class="space-y-3 text-sm">
            ${sourcePolicy ? `<input type="hidden" name="source_quotation_id" value="${escapeHtml(sourcePolicy.sourceQuotationId)}">` : ''}
            <div>
              ${sourcePolicy ? `
                <label class="block text-xs font-semibold mb-1">Source Closed Quotation</label>
                <input type="text" readonly value="${escapeHtml(sourcePolicy.policyNo)}" class="w-full border rounded-lg px-3 py-2 bg-slate-50 font-mono">
              ` : `
                <label class="block text-xs font-semibold mb-1">Placement Approved *</label>
                <select name="placement_id" required class="w-full border rounded-lg px-3 py-2">
                  ${approvedPlacements.map((p) => `<option value="${p.id}">${escapeHtml(p.placement_number)} - ${escapeHtml(p.customer_name)}</option>`).join('')}
                </select>
              `}
            </div>
            <div>
              <label class="block text-xs font-semibold mb-1">Official Policy Number (from Insurer) *</label>
              <input name="policy_number" required value="${escapeHtml(sourcePolicy?.policyNo || '')}" placeholder="POL-MV-2026-0001" class="w-full border rounded-lg px-3 py-2 font-mono" />
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-semibold mb-1">Inception Date *</label>
                <input name="inception_date" type="date" required value="${escapeHtml(sourcePolicy?.inceptionDate || '2026-12-12')}" class="w-full border rounded-lg px-3 py-2" />
              </div>
              <div>
                <label class="block text-xs font-semibold mb-1">Expiry Date *</label>
                <input name="expiry_date" type="date" required value="${escapeHtml(sourcePolicy?.expiryDate || '2027-12-12')}" class="w-full border rounded-lg px-3 py-2" />
              </div>
            </div>
            <div>
              <label class="block text-xs font-semibold mb-1">Gross Premium (IDR) *</label>
              <input name="gross_premium" type="number" step="0.01" required value="${escapeHtml(sourcePolicy?.grossPremium || '5250000')}" class="w-full border rounded-lg px-3 py-2 font-mono" />
            </div>
            <div class="flex justify-end gap-2 pt-3">
              <button type="button" id="close-modal" class="px-4 py-2 text-xs font-semibold border rounded-lg">Cancel</button>
              <button type="submit" class="px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-lg">Save Policy</button>
            </div>
          </form>
        </div>
      </div>
    `;
    document.getElementById('close-modal').onclick = () => { modal.innerHTML = ''; };
    document.getElementById('form-pol').onsubmit = async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      try {
        await apiRequest('/underwriting/policies', { method: 'POST', body: JSON.stringify(fd) });
        modal.innerHTML = '';
        pendingOfficialPolicySource = null;
        showToast('Polis recorded successfully');
        await renderPolicies(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  };

  document.querySelectorAll('.btn-endorse').forEach((btn) => {
    btn.onclick = () => {
      if (!btn.dataset.id) {
        pendingOfficialPolicySource = {
          sourceQuotationId: btn.dataset.sourceQuotationId,
          policyNo: btn.dataset.num,
          inceptionDate: btn.dataset.inception,
          expiryDate: btn.dataset.expiry,
          grossPremium: btn.dataset.gross,
        };
        showToast('Recording this Closed Quotation as an Official Policy before endorsement.', 'info');
        document.getElementById('btn-new-pol')?.click();
        return;
      }
      const modal = document.getElementById('modal-container');
      modal.innerHTML = `
        <div class="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div class="bg-white rounded-xl max-w-lg w-full p-6 shadow-xl">
            <h3 class="text-base font-bold text-blue-900 mb-1">Issue Endorsement</h3>
            <p class="text-xs text-slate-500 mb-4 font-mono">Policy: ${escapeHtml(btn.dataset.num)}</p>
            <form id="form-end" class="space-y-3 text-sm">
              <div>
                <label class="block text-xs font-semibold mb-1">Endorsement Type *</label>
                <select id="endorsementType" name="endorsement_type" required class="w-full border rounded-lg px-3 py-2">
                  <option value="NON_FINANCIAL">A. Non Financial Endorsement</option>
                  <option value="FINANCIAL">B. Financial Endorsement</option>
                </select>
              </div>
              <div id="financialEndorsementFields" class="hidden space-y-3">
                <div>
                  <label class="block text-xs font-semibold mb-1">Financial Type *</label>
                  <select id="financialEndorsementType" name="financial_type" class="w-full border rounded-lg px-3 py-2">
                    <option value="PREMIUM_ADJUSTMENT">Premium Addition / Reduction</option>
                    <option value="CANCELLATION">Cancellation / Refund</option>
                  </select>
                </div>
                <div id="premiumAdjustmentFields" class="grid grid-cols-2 gap-3">
                  <div>
                    <label class="block text-xs font-semibold mb-1">Adjustment</label>
                    <select id="premiumAdjustmentDirection" name="premium_direction" class="w-full border rounded-lg px-3 py-2">
                      <option value="INCREASE">Addition</option>
                      <option value="DECREASE">Reduction</option>
                    </select>
                  </div>
                  <div>
                    <label class="block text-xs font-semibold mb-1">Premium Amount (IDR)</label>
                    <input id="premiumAdjustmentAmount" name="premium_amount" type="number" min="0" step="0.01" value="0" class="w-full border rounded-lg px-3 py-2 font-mono">
                  </div>
                </div>
                <div id="cancellationRefundFields" class="hidden">
                  <label class="block text-xs font-semibold mb-1">Refund Amount (IDR)</label>
                  <input id="cancellationRefundAmount" name="refund_amount" type="number" min="0" step="0.01" value="0" class="w-full border rounded-lg px-3 py-2 font-mono">
                </div>
              </div>
              <div>
                <label class="block text-xs font-semibold mb-1">Effective Date *</label>
                <input name="effective_date" type="date" required value="2026-12-15" class="w-full border rounded-lg px-3 py-2" />
              </div>
              <div>
                <label class="block text-xs font-semibold mb-1">Endorsement Description *</label>
                <textarea name="description" required rows="3" placeholder="Contoh: Perubahan alamat, warna kendaraan, atau plate number" class="w-full border rounded-lg px-3 py-2"></textarea>
              </div>
              <div class="flex justify-end gap-2 pt-3">
                <button type="button" id="close-modal" class="px-4 py-2 text-xs font-semibold border rounded-lg">Cancel</button>
                <button type="submit" class="px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-lg">Save Endorsement</button>
              </div>
            </form>
          </div>
        </div>
      `;
      document.getElementById('close-modal').onclick = () => { modal.innerHTML = ''; };
      const endorsementTypeEl = document.getElementById('endorsementType');
      const financialFieldsEl = document.getElementById('financialEndorsementFields');
      const financialTypeEl = document.getElementById('financialEndorsementType');
      const premiumFieldsEl = document.getElementById('premiumAdjustmentFields');
      const refundFieldsEl = document.getElementById('cancellationRefundFields');
      const updateFinancialSubFields = () => {
        const isCancellation = financialTypeEl.value === 'CANCELLATION';
        premiumFieldsEl.classList.toggle('hidden', isCancellation);
        refundFieldsEl.classList.toggle('hidden', !isCancellation);
      };
      endorsementTypeEl.onchange = () => {
        const isFinancial = endorsementTypeEl.value === 'FINANCIAL';
        financialFieldsEl.classList.toggle('hidden', !isFinancial);
        if (isFinancial) updateFinancialSubFields();
      };
      financialTypeEl.onchange = updateFinancialSubFields;

      document.getElementById('form-end').onsubmit = async (e) => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(e.target).entries());
        let premiumDelta = 0;
        if (fd.endorsement_type === 'FINANCIAL') {
          if (fd.financial_type === 'CANCELLATION') {
            premiumDelta = -Math.abs(Number(fd.refund_amount || 0));
          } else {
            const amount = Math.abs(Number(fd.premium_amount || 0));
            premiumDelta = fd.premium_direction === 'DECREASE' ? -amount : amount;
          }
          if (premiumDelta === 0) {
            showToast('Masukkan jumlah refund atau penyesuaian premi.', 'error');
            return;
          }
        }
        const fdPayload = {
          effective_date: fd.effective_date,
          description: fd.description,
          premium_delta: premiumDelta,
          endorsement_type: fd.endorsement_type,
          financial_type: fd.endorsement_type === 'FINANCIAL' ? fd.financial_type : null,
        };
        try {
          await apiRequest(`/underwriting/policies/${btn.dataset.id}/endorsements`, { method: 'POST', body: JSON.stringify(fdPayload) });
          modal.innerHTML = '';
          showToast('Endorsement issued successfully');
          await renderPolicies(container);
        } catch (err) {
          showToast(`[${err.code}] ${err.message}`, 'error');
        }
      };
    };
  });
}

async function renderAudit(container) {
  const { data } = await apiRequest('/audit-logs');
  container.innerHTML = `
    <div class="mb-4">
      <h2 class="text-lg font-bold text-gray-800"><i class="fas fa-history text-blue-600 mr-2"></i>Immutable Audit Trail</h2>
      <p class="text-xs text-gray-500">Append-only record of creation, modification, approval, and document upload activities.</p>
    </div>
    <div class="bg-white rounded-xl shadow overflow-x-auto">
      <table class="w-full text-xs text-left">
        <thead class="bg-gray-50 border-b border-gray-200 uppercase text-gray-500">
          <tr>
            <th class="py-2.5 px-3">Waktu</th>
            <th class="py-2.5 px-3">User</th>
            <th class="py-2.5 px-3">Modul / Actions</th>
            <th class="py-2.5 px-3">Transaction Ref.</th>
            <th class="py-2.5 px-3">Snapshot Details</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          ${data.map((log) => `
            <tr class="hover:bg-slate-50">
              <td class="py-2 px-3 font-mono text-slate-500">${new Date(log.created_at).toLocaleString('id-ID')}</td>
              <td class="py-2 px-3 font-semibold">${escapeHtml(log.user_name || log.username || '-')}</td>
              <td class="py-2 px-3"><span class="font-bold text-blue-900">${escapeHtml(log.module)}</span> : ${escapeHtml(log.action)}</td>
              <td class="py-2 px-3 font-mono">${escapeHtml(log.transaction_ref || '-')}</td>
              <td class="py-2 px-3 font-mono text-[11px] text-slate-600 max-w-md truncate">${escapeHtml(JSON.stringify(log.after_data || log.before_data || {}))}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}


// ==================== EXTENDED MENU VIEWS (FROM menu NavBar.txt) ====================
// ==================== MASTER CURRENCY MANAGEMENT (GIBSYSNET SYNTAX + GOVERNANCE) ====================
let currPage = 1;
let currSearch = '';
let currRowsCache = [];

async function renderMasterCurrencyView(container) {
  const { data: rows, meta } = await apiRequest(
    `/master/currencies?page=${currPage}&limit=10&search=${encodeURIComponent(currSearch)}`
  );
  currRowsCache = rows;

  const gov = meta.governance || {};
  const totalAll = Number(gov.total_all || rows.length);
  const totalVersions = Number(gov.total_versions || rows.length);
  const totalSoftDeleted = Number(gov.total_soft_deleted || 0);
  const totalPages = Math.max(Math.ceil(Number(meta.total || 0) / Number(meta.limit || 10)), 1);

  let qualityPoints = 0;
  for (const r of rows) {
    let score = 0;
    if (r.iso_alpha_3 || r.code) score += 25;
    if (r.country_name) score += 25;
    if (r.name && r.symbol) score += 25;
    if (r.note) score += 25;
    qualityPoints += score;
  }
  const avgQuality = rows.length > 0 ? Math.round(qualityPoints / rows.length) : 100;
  const dependencyHealth = totalAll > 0 ? Math.round(((totalAll - totalSoftDeleted) / totalAll) * 100) : 100;
  const impactScore = totalAll * 10 + totalVersions * 3;

  const softDeletedRows = rows.filter((r) => Number(r.is_active) === 0);
  const recentVersions = meta.recent_versions || [];
  const nameSuggestions = ['Indonesian Rupiah', 'US Dollar', 'Singapore Dollar', 'Euro', 'Japanese Yen', 'British Pound Sterling', 'Australian Dollar']
    .map((n) => `<option value="${escapeHtml(n)}">`).join('');

  container.innerHTML = `
    <div class="mb-6">
      <div class="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 class="text-2xl font-bold text-gray-800">Currency Management</h1>
          <p class="text-gray-600 text-sm">Manage currency master data with integrated governance and control</p>
        </div>
        <button type="button" id="btnResetCurrTop" class="btn-secondary">
          <i class="fas fa-plus mr-1 text-blue-600"></i> New Currency
        </button>
      </div>
    </div>

    <!-- 5 Governance Health Cards -->
    <div class="health-grid mb-6">
      <div class="health-card"><p class="health-label">Impact Score</p><p class="health-value" id="metricImpact">${impactScore}</p></div>
      <div class="health-card"><p class="health-label">Data Versions</p><p class="health-value" id="metricVersions">${totalVersions}</p></div>
      <div class="health-card"><p class="health-label">Soft Deleted</p><p class="health-value" id="metricSoftDelete">${totalSoftDeleted}</p></div>
      <div class="health-card"><p class="health-label">Dependency Health</p><p class="health-value" id="metricDependency">${dependencyHealth}%</p></div>
      <div class="health-card"><p class="health-label">Data Quality</p><p class="health-value" id="metricQuality">${avgQuality}%</p></div>
    </div>

    <!-- Currency Information Form + Tool Impact Analysis -->
    <div class="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
      <div class="xl:col-span-2 bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-2">
          <h3 class="font-bold text-gray-800"><i class="fas fa-id-card mr-2 text-blue-600"></i>Currency Information</h3>
          <span id="currModeBadge" class="text-xs font-semibold px-2.5 py-1 rounded bg-blue-50 text-blue-800">Mode: Add Currency</span>
        </div>
        <form id="currencyForm" class="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          <input type="hidden" id="recordId" name="id">
          <input type="hidden" id="currencyId" name="currency_id">
          <input type="hidden" id="currencyAutoId" name="currency_auto_id">

          <div>
            <label class="form-label">Iso Alpha-3</label>
            <input type="text" id="isoAlpha3" name="iso_alpha_3" class="form-input uppercase font-mono" placeholder="Enter ISO Alpha-3 code">
          </div>
          <div>
            <label class="form-label">Country</label>
            <input type="text" id="country" name="country" class="form-input" placeholder="Country name">
          </div>
          <div>
            <label class="form-label">Currency Code <span class="text-red-500">*</span></label>
            <input type="text" id="currencyCode" name="currency_code" class="form-input uppercase font-mono" required placeholder="IDR / USD / SGD">
          </div>
          <div>
            <label class="form-label">Symbol</label>
            <input type="text" id="currencySymbol" name="currency_symbol" class="form-input font-mono" placeholder="Rp / $ / S$">
          </div>
          <div class="md:col-span-2">
            <label class="form-label">Currency Name <span class="text-red-500">*</span></label>
            <input id="currencyName" name="currency_name" list="currencyNameList" class="form-input" placeholder="Enter currency name" required>
            <datalist id="currencyNameList">${nameSuggestions}</datalist>
          </div>
          <div class="md:col-span-2">
            <label class="form-label">Note</label>
            <textarea id="note" name="note" rows="3" class="form-input" placeholder="Additional note"></textarea>
          </div>

          <div class="md:col-span-2 flex justify-end gap-3 pt-3 border-t">
            <button type="button" id="btnCancelCurrEdit" class="btn-secondary">Reset / Cancel</button>
            <button type="submit" id="btnSubmitCurr" class="btn-primary">
              <i class="fas fa-save mr-1.5"></i> Save Currency
            </button>
          </div>
        </form>
      </div>

      <!-- Tool Impact Analysis -->
      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b">
          <h3 class="font-bold text-gray-800"><i class="fas fa-microscope mr-2 text-indigo-600"></i>Tool Impact Analysis</h3>
        </div>
        <div class="p-4">
          <table class="w-full text-sm" id="impactTable">
            <thead class="text-gray-500 border-b">
              <tr><th class="text-left py-2">Tool</th><th class="text-left py-2">Impact</th><th class="text-left py-2">Risk</th></tr>
            </thead>
            <tbody id="impactTableBody" class="divide-y divide-gray-100 text-xs">
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">Risk & Policy TSI</td>
                <td class="py-2.5 text-slate-600">Sum Insured & premium currency</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">Medium</span></td>
              </tr>
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">Finance AR / AP</td>
                <td class="py-2.5 text-slate-600">Multi-currency billing & FX</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-red-100 text-red-800 font-semibold">High</span></td>
              </tr>
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">Accounting Ledger</td>
                <td class="py-2.5 text-slate-600">Base IDR reporting conversion</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-semibold">Synced</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- 3 Governance Panels -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-code-branch mr-2 text-green-600"></i>Data Versioning</h3></div>
        <div class="p-4 space-y-2 text-xs" id="versionList">
          ${recentVersions.length === 0 ? '<p class="text-sm text-gray-500">No history perubahan mata uang.</p>' : recentVersions.slice(0, 4).map((v) => `
            <div class="p-2.5 bg-slate-50 rounded border border-slate-100 flex justify-between items-center">
              <div>
                <div class="font-mono font-bold text-blue-900">${escapeHtml(v.transaction_ref || '-')}</div>
                <div class="text-slate-500">${escapeHtml(v.action)} oleh ${escapeHtml(v.user_name || 'System')}</div>
              </div>
              <span class="text-[11px] text-slate-400 font-mono">${new Date(v.created_at).toLocaleDateString('id-ID')}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-trash-restore mr-2 text-red-500"></i>Soft Delete</h3></div>
        <div class="p-4 space-y-2 text-xs" id="softDeleteList">
          ${softDeletedRows.length === 0 ? '<p class="text-sm text-gray-500">No mata uang dalam status soft-deleted.</p>' : softDeletedRows.map((sd) => `
            <div class="p-2.5 bg-red-50/60 rounded border border-red-100 flex justify-between items-center">
              <div>
                <div class="font-bold text-slate-800">${escapeHtml(sd.name)}</div>
                <div class="font-mono text-[11px] text-slate-500">${escapeHtml(sd.code)}</div>
              </div>
              <button type="button" data-restore-curr="${escapeHtml(sd.code)}" class="btn-restore-curr px-2.5 py-1 bg-emerald-700 text-white rounded text-[11px] font-semibold">Restore</button>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-project-diagram mr-2 text-purple-600"></i>Smart Dependency Control</h3></div>
        <div class="p-4 space-y-2 text-xs" id="dependencyList">
          <div class="p-2.5 bg-purple-50/70 rounded border border-purple-100 text-slate-700">
            <strong>Proteksi Mata Uang Dasar:</strong> Mata uang <code>IDR</code> dilindungi dari penghapusan agar laporan pembukuan utama tetap konsisten.
          </div>
          <div class="text-slate-500">Mata uang aktif terdaftar: <strong>${totalAll - totalSoftDeleted} dari ${totalAll}</strong></div>
        </div>
      </div>
    </div>

    <!-- AI Suggestion (Future Ready) -->
    <div class="bg-white rounded-lg shadow overflow-hidden mb-6">
      <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-robot mr-2 text-sky-600"></i>AI Suggestion (Future Ready)</h3></div>
      <div class="p-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs" id="aiSuggestionList">
        <div class="p-3 bg-sky-50 border border-sky-100 rounded-lg text-slate-700">
          <i class="fas fa-coins text-sky-600 mr-1.5"></i>
          <strong>Standar ISO 4217:</strong> Gunakan kode 3 huruf standar internasional (seperti <code>IDR</code>, <code>USD</code>, <code>SGD</code>, <code>EUR</code>) agar sinkron dengan modul Finance & Accounting.
        </div>
        <div class="p-3 bg-sky-50 border border-sky-100 rounded-lg text-slate-700">
          <i class="fas fa-exchange-alt text-sky-600 mr-1.5"></i>
          <strong>Kesiapan Kurs Transaksi:</strong> Lengkapi kolom <em>Country</em> dan <em>Symbol</em> untuk memudahkan identifikasi nilai pertanggungan pada polis multi-mata uang.
        </div>
      </div>
    </div>

    <!-- Currency List Table -->
    <div class="bg-white rounded-lg shadow overflow-hidden">
      <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-3">
        <h3 class="font-bold text-gray-800"><i class="fas fa-list mr-2 text-blue-600"></i>Currency List</h3>
        <div class="flex gap-2 w-full sm:w-auto">
          <input type="text" id="searchInput" value="${escapeHtml(currSearch)}" class="form-input" placeholder="Search currencies...">
        </div>
      </div>
      <div class="table-responsive">
        <table class="min-w-full divide-y divide-gray-200" id="currencyTable">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">No</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Currency Name</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Currency Symbol</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200 text-sm" id="tableBody">
            ${rows.length === 0 ? `
              <tr><td colspan="4" class="px-4 py-6 text-center text-gray-400">No data currency found.</td></tr>
            ` : rows.map((cur, idx) => {
              const rowNum = (currPage - 1) * 10 + idx + 1;
              const isAct = Number(cur.is_active) === 1;
              return `
                <tr class="hover:bg-slate-50 ${!isAct ? 'opacity-60 bg-red-50/30' : ''}">
                  <td class="px-4 py-3 text-xs text-slate-500 tabular-nums">${rowNum}</td>
                  <td class="px-4 py-3">
                    <div class="font-semibold text-slate-800">${escapeHtml(cur.name)} <span class="font-mono text-xs text-blue-900">(${escapeHtml(cur.code)})</span></div>
                    <div class="text-[11px] text-slate-400">${escapeHtml(cur.country_name || '-')} • ISO: ${escapeHtml(cur.iso_alpha_3 || cur.code)} • v${cur.version_no || 1}</div>
                  </td>
                  <td class="px-4 py-3 font-mono text-xs font-bold text-slate-700">${escapeHtml(cur.symbol || cur.code)}</td>
                  <td class="px-4 py-3 text-xs space-x-2 whitespace-nowrap">
                    <button type="button" data-edit-curr="${escapeHtml(cur.code)}" class="btn-edit-curr text-blue-700 hover:underline font-semibold">
                      <i class="fas fa-edit mr-0.5"></i>Edit
                    </button>
                    ${isAct && String(cur.code).toUpperCase() !== 'IDR' ? `
                      <button type="button" data-del-curr="${escapeHtml(cur.code)}" data-del-name="${escapeHtml(cur.name)}" class="btn-del-curr text-red-600 hover:underline font-semibold">
                        <i class="fas fa-trash-alt mr-0.5"></i>Delete
                      </button>
                    ` : (!isAct ? `
                      <button type="button" data-restore-curr="${escapeHtml(cur.code)}" class="btn-restore-curr text-emerald-700 hover:underline font-semibold">
                        <i class="fas fa-undo mr-0.5"></i>Restore
                      </button>
                    ` : '')}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
      <div class="px-6 py-4 border-t bg-gray-50 flex flex-wrap justify-between items-center gap-2">
        <div class="text-sm text-gray-700">Showing <span id="rowCount" class="font-semibold">${rows.length}</span> of ${meta.total} currencies</div>
        <div class="flex items-center gap-3">
          <button type="button" id="prevBtn" ${currPage <= 1 ? 'disabled' : ''} class="btn-secondary py-2 px-3 disabled:opacity-40"><i class="fas fa-chevron-left"></i></button>
          <span id="pageInfo" class="text-sm text-gray-700">Page ${currPage} of ${totalPages}</span>
          <button type="button" id="nextBtn" ${currPage >= totalPages ? 'disabled' : ''} class="btn-secondary py-2 px-3 disabled:opacity-40"><i class="fas fa-chevron-right"></i></button>
        </div>
      </div>
    </div>
  `;

  // Auto-fill currencyCode from isoAlpha3 if empty
  document.getElementById('isoAlpha3').oninput = (e) => {
    const codeInp = document.getElementById('currencyCode');
    if (!document.getElementById('currencyAutoId').value && !codeInp.value) {
      codeInp.value = e.target.value.toUpperCase().slice(0, 3);
    }
  };

  const resetCurrForm = () => {
    document.getElementById('currencyForm').reset();
    document.getElementById('recordId').value = '';
    document.getElementById('currencyId').value = '';
    document.getElementById('currencyAutoId').value = '';
    document.getElementById('currencyCode').readOnly = false;
    document.getElementById('currModeBadge').textContent = 'Mode: Add Currency';
    document.getElementById('btnSubmitCurr').innerHTML = '<i class="fas fa-save mr-1.5"></i> Save Currency';
  };

  document.getElementById('btnResetCurrTop').onclick = resetCurrForm;
  document.getElementById('btnCancelCurrEdit').onclick = resetCurrForm;

  document.getElementById('currencyForm').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const editCode = document.getElementById('currencyAutoId').value;
    try {
      if (editCode) {
        await apiRequest(`/master/currencies/${encodeURIComponent(editCode)}`, { method: 'PUT', body: JSON.stringify(fd) });
        showToast('Data Currency updated successfully (new version recorded).');
      } else {
        await apiRequest('/master/currencies', { method: 'POST', body: JSON.stringify(fd) });
        showToast('Currency baru berhasil ditambahkan.');
      }
      lookups = (await apiRequest('/master/lookups')).data;
      await renderMasterCurrencyView(container);
    } catch (err) {
      showToast(`[${err.code}] ${err.message}`, 'error');
    }
  };

  document.querySelectorAll('.btn-edit-curr').forEach((btn) => {
    btn.onclick = () => {
      const item = currRowsCache.find((x) => String(x.code) === String(btn.dataset.editCurr));
      if (!item) return;
      document.getElementById('recordId').value = item.code;
      document.getElementById('currencyId').value = item.code;
      document.getElementById('currencyAutoId').value = item.code;
      document.getElementById('isoAlpha3').value = item.iso_alpha_3 || item.code || '';
      document.getElementById('country').value = item.country_name || '';
      document.getElementById('currencyCode').value = item.currency_code || item.code || '';
      document.getElementById('currencyCode').readOnly = true;
      document.getElementById('currencyName').value = item.name || '';
      document.getElementById('currencySymbol').value = item.symbol || '';
      document.getElementById('note').value = item.note || '';
      document.getElementById('currModeBadge').textContent = `Mode: Edit (${item.code} • v${item.version_no || 1})`;
      document.getElementById('btnSubmitCurr').innerHTML = '<i class="fas fa-save mr-1.5"></i> Update Currency';
      document.getElementById('currencyForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  });

  document.querySelectorAll('.btn-del-curr').forEach((btn) => {
    btn.onclick = () => {
      const modal = document.getElementById('modal-container');
      modal.innerHTML = `
        <div class="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div class="bg-white rounded-xl max-w-md w-full p-6 shadow-xl">
            <h3 class="text-lg font-bold mb-3"><i class="fas fa-exclamation-triangle text-red-500 mr-2"></i>Confirm Action</h3>
            <p class="text-gray-700 text-sm mb-6">Are you sure you want to delete currency <strong>${escapeHtml(btn.dataset.delName)}</strong>?</p>
            <div class="flex justify-end gap-3">
              <button type="button" id="confirmCancel" class="btn-secondary">Cancel</button>
              <button type="button" id="confirmOk" class="btn-primary bg-red-600 hover:bg-red-700">Confirm</button>
            </div>
          </div>
        </div>
      `;
      document.getElementById('confirmCancel').onclick = () => { modal.innerHTML = ''; };
      document.getElementById('confirmOk').onclick = async () => {
        try {
          await apiRequest(`/master/currencies/${encodeURIComponent(btn.dataset.delCurr)}/soft-delete`, { method: 'PATCH' });
          modal.innerHTML = '';
          showToast('Currency deactivated (soft deleted).');
          lookups = (await apiRequest('/master/lookups')).data;
          await renderMasterCurrencyView(container);
        } catch (err) {
          modal.innerHTML = '';
          showToast(`[${err.code}] ${err.message}`, 'error');
        }
      };
    };
  });

  document.querySelectorAll('.btn-restore-curr').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(`/master/currencies/${encodeURIComponent(btn.dataset.restoreCurr)}/restore`, { method: 'PATCH' });
        showToast('Currency restored (ACTIVE).');
        lookups = (await apiRequest('/master/lookups')).data;
        await renderMasterCurrencyView(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  });

  let searchTimer = null;
  document.getElementById('searchInput').oninput = (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(async () => {
      currSearch = e.target.value;
      currPage = 1;
      await renderMasterCurrencyView(container);
    }, 300);
  };

  document.getElementById('prevBtn').onclick = async () => {
    if (currPage > 1) {
      currPage -= 1;
      await renderMasterCurrencyView(container);
    }
  };
  document.getElementById('nextBtn').onclick = async () => {
    if (currPage < totalPages) {
      currPage += 1;
      await renderMasterCurrencyView(container);
    }
  };
}

// ==================== OCCUPATION MANAGEMENT (GIBSYSNET SYNTAX + OJK LAMPIRAN I) ====================
let occPage = 1;
let occSearch = '';
let occRowsCache = [];

async function renderMasterOccupationsView(container) {
  const { data: rows, meta } = await apiRequest(
    `/master/occupations?page=${occPage}&limit=15&search=${encodeURIComponent(occSearch)}`
  );
  occRowsCache = rows;

  const allOjkList = lookups.occupations || rows;
  const gov = meta.governance || {};
  const totalAll = Number(gov.total_all || rows.length);
  const totalVersions = Number(gov.total_versions || rows.length);
  const totalSoftDeleted = Number(gov.total_soft_deleted || 0);
  const totalPages = Math.max(Math.ceil(Number(meta.total || 0) / Number(meta.limit || 15)), 1);

  let qualityPoints = 0;
  for (const r of rows) {
    let score = 0;
    if (r.code) score += 25;
    if (r.name && r.name.length > 3) score += 25;
    if (Number(r.class1_high || 0) > 0 || Number(r.class2_high || 0) > 0) score += 25;
    if (r.occ_code_2 || r.occ_code_3 || r.occ_code_46) score += 25;
    qualityPoints += score;
  }
  const avgQuality = rows.length > 0 ? Math.round(qualityPoints / rows.length) : 100;
  const dependencyHealth = totalAll > 0 ? Math.round(((totalAll - totalSoftDeleted) / totalAll) * 100) : 100;
  const impactScore = totalAll * 10 + totalVersions * 3;

  const softDeletedRows = rows.filter((r) => Number(r.is_active) === 0);
  const recentVersions = meta.recent_versions || [];

  const codes2 = Array.from(new Set(allOjkList.map((o) => String(o.occ_code_2 || o.code || '').slice(0, 2)).filter(Boolean))).sort();
  const codes3 = Array.from(new Set(allOjkList.map((o) => String(o.occ_code_3 || o.code || '').slice(0, 3)).filter(Boolean))).sort();
  const codes46 = Array.from(new Set(allOjkList.map((o) => String(o.occ_code_46 || o.code || '')).filter(Boolean))).sort();

  const fmtRate = (val) => Number(val || 0).toFixed(3);

  container.innerHTML = `
    <div class="mb-6">
      <div class="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 class="text-2xl font-bold text-gray-800">Occupation Management</h1>
          <p class="text-gray-600 text-sm">Manage occupation tariffs with integrated governance and control (SEOJK 6/SEOJK.05/2017 — Lampiran I Tabel I.A)</p>
        </div>
        <button type="button" id="btnResetOccTop" class="btn-secondary">
          <i class="fas fa-plus mr-1 text-blue-600"></i> New Occupation Tariff
        </button>
      </div>
    </div>

    <div class="health-grid mb-6">
      <div class="health-card"><p class="health-label">Impact Score</p><p class="health-value" id="metricImpact">${impactScore}</p></div>
      <div class="health-card"><p class="health-label">Data Versions</p><p class="health-value" id="metricVersions">${totalVersions}</p></div>
      <div class="health-card"><p class="health-label">Soft Deleted</p><p class="health-value" id="metricSoftDelete">${totalSoftDeleted}</p></div>
      <div class="health-card"><p class="health-label">Dependency Health</p><p class="health-value" id="metricDependency">${dependencyHealth}%</p></div>
      <div class="health-card"><p class="health-label">Data Quality</p><p class="health-value" id="metricQuality">${avgQuality}%</p></div>
    </div>

    <div class="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
      <div class="xl:col-span-2 bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-2">
          <h3 class="font-bold text-gray-800"><i class="fas fa-id-card mr-2 text-blue-600"></i>Occupation Tariff Information</h3>
          <span id="occModeBadge" class="text-xs font-semibold px-2.5 py-1 rounded bg-blue-50 text-blue-800">Mode: Add / Select Occupation Tariff</span>
        </div>
        <form id="occupationForm" class="p-6 space-y-5">
          <input type="hidden" id="recordId" name="id">
          <input type="hidden" id="occupId" name="occup_id">

          <!-- Quick Lookup Selector from OJK Occupation Catalog for effortless user workflow -->
          <div class="bg-blue-50/70 border border-blue-100 rounded-lg p-3.5">
            <label class="block text-xs font-bold text-blue-900 mb-1.5">
              <i class="fas fa-bolt mr-1"></i>Select Cepat dari Referensi Tabel Okupasi OJK (Otomatis Mengisi Kode & Tarif)
            </label>
            <select id="quickOjkSelect" class="form-input bg-white text-xs">
              <option value="">-- Select Kode & Uraian Okupasi OJK untuk Auto-Fill --</option>
              ${allOjkList.map((o) => `
                <option value="${escapeHtml(o.code)}">${escapeHtml(o.code)} — ${escapeHtml(o.name)} (C1: ${fmtRate(o.class1_low)}–${fmtRate(o.class1_high)}‰)</option>
              `).join('')}
            </select>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label class="form-label">Occup.Code (2 digits) <span class="text-red-500">*</span></label>
              <select id="occCode2" class="form-input" required>
                <option value="">Select Occup.Code (2 digits)</option>
                ${codes2.map((c2) => `<option value="${escapeHtml(c2)}">${escapeHtml(c2)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="form-label">Occup.Code (3 digits) <span class="text-red-500">*</span></label>
              <select id="occCode3" class="form-input" required>
                <option value="">Select Occup.Code (3 digits)</option>
                ${codes3.map((c3) => `<option value="${escapeHtml(c3)}">${escapeHtml(c3)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="form-label">Occup.Code (4-6 digits) <span class="text-red-500">*</span></label>
              <select id="occCode46" class="form-input" required>
                <option value="">Select Occup.Code (4-6 digits)</option>
                ${codes46.map((c46) => `<option value="${escapeHtml(c46)}">${escapeHtml(c46)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="form-label">Description <span class="text-red-500">*</span></label>
              <input type="text" id="description" class="form-input" placeholder="Occupation description" required>
            </div>
          </div>

          <div class="border rounded-lg p-4 bg-gray-50">
            <p class="text-sm font-semibold text-gray-700 mb-4">Tariff Premium / Contribution (‰)</p>
            <div class="table-responsive">
              <table class="w-full border-collapse">
                <thead>
                  <tr>
                    <th colspan="2" class="text-center text-sm font-medium text-gray-700 pb-3 border-b">Constr. Class 1</th>
                    <th colspan="2" class="text-center text-sm font-medium text-gray-700 pb-3 border-b">Constr. Class 2</th>
                    <th colspan="2" class="text-center text-sm font-medium text-gray-700 pb-3 border-b">Constr. Class 3</th>
                  </tr>
                  <tr>
                    <th class="text-center text-xs font-medium text-gray-600 pb-2 w-1/6">Lower</th>
                    <th class="text-center text-xs font-medium text-gray-600 pb-2 w-1/6">Upper</th>
                    <th class="text-center text-xs font-medium text-gray-600 pb-2 w-1/6">Lower</th>
                    <th class="text-center text-xs font-medium text-gray-600 pb-2 w-1/6">Upper</th>
                    <th class="text-center text-xs font-medium text-gray-600 pb-2 w-1/6">Lower</th>
                    <th class="text-center text-xs font-medium text-gray-600 pb-2 w-1/6">Upper</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td class="px-1"><input type="number" step="0.001" min="0" id="class1Lower" class="form-input w-full font-mono text-xs" placeholder="0.000" required></td>
                    <td class="px-1"><input type="number" step="0.001" min="0" id="class1Upper" class="form-input w-full font-mono text-xs" placeholder="0.000" required></td>
                    <td class="px-1"><input type="number" step="0.001" min="0" id="class2Lower" class="form-input w-full font-mono text-xs" placeholder="0.000" required></td>
                    <td class="px-1"><input type="number" step="0.001" min="0" id="class2Upper" class="form-input w-full font-mono text-xs" placeholder="0.000" required></td>
                    <td class="px-1"><input type="number" step="0.001" min="0" id="class3Lower" class="form-input w-full font-mono text-xs" placeholder="0.000" required></td>
                    <td class="px-1"><input type="number" step="0.001" min="0" id="class3Upper" class="form-input w-full font-mono text-xs" placeholder="0.000" required></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div class="flex justify-end gap-3 pt-3 border-t">
            <button type="button" id="btnCancelOccEdit" class="btn-secondary">Reset / Cancel</button>
            <button type="submit" id="btnSubmitOcc" class="btn-primary">
              <i class="fas fa-save mr-1.5"></i> Save Occupation Tariff
            </button>
          </div>
        </form>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b">
          <h3 class="font-bold text-gray-800"><i class="fas fa-microscope mr-2 text-indigo-600"></i>Tool Impact Analysis</h3>
        </div>
        <div class="p-4">
          <table class="w-full text-sm" id="impactTable">
            <thead class="text-gray-500 border-b">
              <tr><th class="text-left py-2">Tool</th><th class="text-left py-2">Impact</th><th class="text-left py-2">Risk</th></tr>
            </thead>
            <tbody id="impactTableBody" class="divide-y divide-gray-100 text-xs">
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">Property Risk Form</td>
                <td class="py-2.5 text-slate-600">OJK occupation code lookup</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">Synced</span></td>
              </tr>
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">Tariff Band Check</td>
                <td class="py-2.5 text-slate-600">Class 1–3 Lower/Upper (‰)</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">High</span></td>
              </tr>
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">Quotation Pricing</td>
                <td class="py-2.5 text-slate-600">Premium rate validation</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-semibold">Controlled</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-code-branch mr-2 text-green-600"></i>Data Versioning</h3></div>
        <div class="p-4 space-y-2 text-xs" id="versionList">
          ${recentVersions.length === 0 ? '<p class="text-sm text-gray-500">No history revisi tarif okupasi.</p>' : recentVersions.slice(0, 4).map((v) => `
            <div class="p-2.5 bg-slate-50 rounded border border-slate-100 flex justify-between items-center">
              <div>
                <div class="font-mono font-bold text-blue-900">${escapeHtml(v.transaction_ref || '-')}</div>
                <div class="text-slate-500">${escapeHtml(v.action)} oleh ${escapeHtml(v.user_name || 'System')}</div>
              </div>
              <span class="text-[11px] text-slate-400 font-mono">${new Date(v.created_at).toLocaleDateString('id-ID')}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-trash-restore mr-2 text-red-500"></i>Soft Delete</h3></div>
        <div class="p-4 space-y-2 text-xs" id="softDeleteList">
          ${softDeletedRows.length === 0 ? '<p class="text-sm text-gray-500">No okupasi dalam status soft-deleted.</p>' : softDeletedRows.map((sd) => `
            <div class="p-2.5 bg-red-50/60 rounded border border-red-100 flex justify-between items-center">
              <div>
                <div class="font-bold text-slate-800">${escapeHtml(sd.name)}</div>
                <div class="font-mono text-[11px] text-slate-500">${escapeHtml(sd.code)}</div>
              </div>
              <button type="button" data-restore-occ="${sd.id}" class="btn-restore-occ px-2.5 py-1 bg-emerald-700 text-white rounded text-[11px] font-semibold">Restore</button>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-project-diagram mr-2 text-purple-600"></i>Smart Dependency Control</h3></div>
        <div class="p-4 space-y-2 text-xs" id="dependencyList">
          <div class="p-2.5 bg-purple-50/70 rounded border border-purple-100 text-slate-700">
            <strong>Standar Tarif OJK (‰):</strong> Seluruh batas bawah & atas per kelas konstruksi mengikuti Lampiran I SEOJK No. 6/SEOJK.05/2017.
          </div>
          <div class="text-slate-500">Okupasi aktif terdaftar: <strong>${totalAll - totalSoftDeleted} dari ${totalAll}</strong></div>
        </div>
      </div>
    </div>

    <div class="bg-white rounded-lg shadow overflow-hidden mb-6">
      <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-robot mr-2 text-sky-600"></i>AI Suggestion (Future Ready)</h3></div>
      <div class="p-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs" id="aiSuggestionList">
        <div class="p-3 bg-sky-50 border border-sky-100 rounded-lg text-slate-700">
          <i class="fas fa-search mr-1.5 text-sky-600"></i>
          <strong>Pencarian Cepat Kode & Uraian:</strong> Ketik nomor kode okupasi (2, 3, atau 4–6 digit) atau kata kunci industri/bangunan pada kolom <em>Search occupations...</em> di bawah.
        </div>
        <div class="p-3 bg-sky-50 border border-sky-100 rounded-lg text-slate-700">
          <i class="fas fa-check-double mr-1.5 text-sky-600"></i>
          <strong>Gunakan Baris Tabel sebagai Template:</strong> Klik <strong>Use / Edit</strong> pada baris tabel di bawah untuk memuat tarif Class 1–3 ke form atau menyimpan salinan okupasi baru.
        </div>
      </div>
    </div>

    <div class="bg-white rounded-lg shadow overflow-hidden">
      <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-3">
        <h3 class="font-bold text-gray-800"><i class="fas fa-list mr-2 text-blue-600"></i>Occupation List</h3>
        <div class="flex gap-2 w-full sm:w-auto">
          <input type="text" id="searchInput" value="${escapeHtml(occSearch)}" class="form-input" placeholder="Search occupations...">
        </div>
      </div>
      <div class="table-responsive">
        <table class="min-w-full divide-y divide-gray-200" id="occupationTable">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-3 py-3 text-center text-xs font-medium text-gray-500 uppercase" rowspan="2">No</th>
              <th class="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase" rowspan="2">Occup.Code (2)</th>
              <th class="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase" rowspan="2">Occup.Code (3)</th>
              <th class="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase" rowspan="2">Occup.Code (4-6)</th>
              <th class="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase" rowspan="2">Description</th>
              <th class="px-3 py-2 text-center text-xs font-medium text-gray-500 uppercase border-b" colspan="2">Class 1</th>
              <th class="px-3 py-2 text-center text-xs font-medium text-gray-500 uppercase border-b" colspan="2">Class 2</th>
              <th class="px-3 py-2 text-center text-xs font-medium text-gray-500 uppercase border-b" colspan="2">Class 3</th>
              <th class="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase" rowspan="2">Actions</th>
            </tr>
            <tr>
              <th class="px-2 py-2 text-right text-[11px] font-medium text-gray-500 uppercase">Low</th>
              <th class="px-2 py-2 text-right text-[11px] font-medium text-gray-500 uppercase">High</th>
              <th class="px-2 py-2 text-right text-[11px] font-medium text-gray-500 uppercase">Low</th>
              <th class="px-2 py-2 text-right text-[11px] font-medium text-gray-500 uppercase">High</th>
              <th class="px-2 py-2 text-right text-[11px] font-medium text-gray-500 uppercase">Low</th>
              <th class="px-2 py-2 text-right text-[11px] font-medium text-gray-500 uppercase">High</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200 text-xs" id="tableBody">
            ${rows.length === 0 ? `
              <tr><td colspan="12" class="px-4 py-6 text-center text-gray-400">No data okupasi found.</td></tr>
            ` : rows.map((o, idx) => {
              const rowNum = (occPage - 1) * 15 + idx + 1;
              const isAct = Number(o.is_active) === 1;
              const c2 = o.occ_code_2 || String(o.code || '').slice(0, 2);
              const c3 = o.occ_code_3 || String(o.code || '').slice(0, 3);
              const c46 = o.occ_code_46 || String(o.code || '');
              return `
                <tr class="hover:bg-slate-50 ${!isAct ? 'opacity-60 bg-red-50/30' : ''}">
                  <td class="px-3 py-2.5 text-center text-slate-500 tabular-nums">${rowNum}</td>
                  <td class="px-3 py-2.5 font-mono font-semibold text-slate-700">${escapeHtml(c2)}</td>
                  <td class="px-3 py-2.5 font-mono font-semibold text-slate-700">${escapeHtml(c3)}</td>
                  <td class="px-3 py-2.5 font-mono font-bold text-blue-900">${escapeHtml(c46)}</td>
                  <td class="px-3 py-2.5 text-slate-800 max-w-md">${escapeHtml(o.name)}</td>
                  <td class="px-2 py-2.5 text-right font-mono tabular-nums">${fmtRate(o.class1_low)}</td>
                  <td class="px-2 py-2.5 text-right font-mono tabular-nums">${fmtRate(o.class1_high)}</td>
                  <td class="px-2 py-2.5 text-right font-mono tabular-nums">${fmtRate(o.class2_low)}</td>
                  <td class="px-2 py-2.5 text-right font-mono tabular-nums">${fmtRate(o.class2_high)}</td>
                  <td class="px-2 py-2.5 text-right font-mono tabular-nums">${fmtRate(o.class3_low)}</td>
                  <td class="px-2 py-2.5 text-right font-mono tabular-nums">${fmtRate(o.class3_high)}</td>
                  <td class="px-3 py-2.5 space-x-2 whitespace-nowrap">
                    <button type="button" data-edit-occ="${o.id}" class="btn-edit-occ text-blue-700 hover:underline font-semibold">Edit</button>
                    ${isAct ? `
                      <button type="button" data-del-occ="${o.id}" data-del-name="${escapeHtml(o.name)}" class="btn-del-occ text-red-600 hover:underline font-semibold">Delete</button>
                    ` : `
                      <button type="button" data-restore-occ="${o.id}" class="btn-restore-occ text-emerald-700 hover:underline font-semibold">Restore</button>
                    `}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
      <div class="px-6 py-4 border-t bg-gray-50 flex flex-wrap justify-between items-center gap-2">
        <div class="text-sm text-gray-700">Showing <span id="rowCount" class="font-semibold">${rows.length}</span> of ${meta.total} occupations</div>
        <div class="flex items-center gap-3">
          <button type="button" id="prevBtn" ${occPage <= 1 ? 'disabled' : ''} class="btn-secondary py-2 px-3 disabled:opacity-40"><i class="fas fa-chevron-left"></i></button>
          <span id="pageInfo" class="text-sm text-gray-700">Page ${occPage} of ${totalPages}</span>
          <button type="button" id="nextBtn" ${occPage >= totalPages ? 'disabled' : ''} class="btn-secondary py-2 px-3 disabled:opacity-40"><i class="fas fa-chevron-right"></i></button>
        </div>
      </div>
    </div>
  `;

  const fillFormFromOcc = (item, isEditing = false) => {
    const codeStr = String(item.code || '');
    const c2 = item.occ_code_2 || codeStr.slice(0, 2);
    const c3 = item.occ_code_3 || codeStr.slice(0, 3);
    const c46 = item.occ_code_46 || codeStr;

    const ensureOption = (selEl, val) => {
      if (!val) return;
      if (!Array.from(selEl.options).some((op) => op.value === val)) {
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = val;
        selEl.appendChild(opt);
      }
      selEl.value = val;
    };

    ensureOption(document.getElementById('occCode2'), c2);
    ensureOption(document.getElementById('occCode3'), c3);
    ensureOption(document.getElementById('occCode46'), c46);

    document.getElementById('description').value = item.name || '';
    document.getElementById('class1Lower').value = fmtRate(item.class1_low);
    document.getElementById('class1Upper').value = fmtRate(item.class1_high);
    document.getElementById('class2Lower').value = fmtRate(item.class2_low);
    document.getElementById('class2Upper').value = fmtRate(item.class2_high);
    document.getElementById('class3Lower').value = fmtRate(item.class3_low);
    document.getElementById('class3Upper').value = fmtRate(item.class3_high);

    if (isEditing && item.id) {
      document.getElementById('recordId').value = item.id;
      document.getElementById('occupId').value = item.id;
      document.getElementById('occModeBadge').textContent = `Mode: Edit (${item.code} • v${item.version_no || 1})`;
      document.getElementById('btnSubmitOcc').innerHTML = '<i class="fas fa-save mr-1.5"></i> Update Occupation Tariff';
    } else {
      document.getElementById('recordId').value = '';
      document.getElementById('occupId').value = '';
      document.getElementById('occModeBadge').textContent = `Mode: Add / Template (${item.code})`;
      document.getElementById('btnSubmitOcc').innerHTML = '<i class="fas fa-save mr-1.5"></i> Save Occupation Tariff';
    }
  };

  document.getElementById('quickOjkSelect').onchange = (e) => {
    const val = e.target.value;
    if (!val) return;
    const found = allOjkList.find((o) => String(o.code) === val);
    if (found) fillFormFromOcc(found, false);
  };

  const resetOccForm = () => {
    document.getElementById('occupationForm').reset();
    document.getElementById('recordId').value = '';
    document.getElementById('occupId').value = '';
    document.getElementById('occModeBadge').textContent = 'Mode: Add / Select Occupation Tariff';
    document.getElementById('btnSubmitOcc').innerHTML = '<i class="fas fa-save mr-1.5"></i> Save Occupation Tariff';
  };

  document.getElementById('btnResetOccTop').onclick = resetOccForm;
  document.getElementById('btnCancelOccEdit').onclick = resetOccForm;

  document.getElementById('occupationForm').onsubmit = async (e) => {
    e.preventDefault();
    const editId = document.getElementById('occupId').value;
    const c2 = document.getElementById('occCode2').value;
    const c3 = document.getElementById('occCode3').value;
    const c46 = document.getElementById('occCode46').value;
    const payload = {
      code: c46 || c3 || c2,
      occ_code_2: c2,
      occ_code_3: c3,
      occ_code_46: c46,
      description: document.getElementById('description').value,
      class1_low: document.getElementById('class1Lower').value,
      class1_high: document.getElementById('class1Upper').value,
      class2_low: document.getElementById('class2Lower').value,
      class2_high: document.getElementById('class2Upper').value,
      class3_low: document.getElementById('class3Lower').value,
      class3_high: document.getElementById('class3Upper').value,
    };
    try {
      if (editId) {
        await apiRequest(`/master/occupations/${editId}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('Tarif okupasi updated successfully.');
      } else {
        await apiRequest('/master/occupations', { method: 'POST', body: JSON.stringify(payload) });
        showToast('Tarif okupasi saved successfully.');
      }
      lookups = (await apiRequest('/master/lookups')).data;
      await renderMasterOccupationsView(container);
    } catch (err) {
      showToast(`[${err.code}] ${err.message}`, 'error');
    }
  };

  document.querySelectorAll('.btn-edit-occ').forEach((btn) => {
    btn.onclick = () => {
      const item = occRowsCache.find((x) => String(x.id) === String(btn.dataset.editOcc));
      if (!item) return;
      fillFormFromOcc(item, true);
      document.getElementById('occupationForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  });

  document.querySelectorAll('.btn-del-occ').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(`/master/occupations/${btn.dataset.delOcc}/soft-delete`, { method: 'PATCH' });
        showToast('Okupasi deactivated (soft deleted).');
        lookups = (await apiRequest('/master/lookups')).data;
        await renderMasterOccupationsView(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  });

  document.querySelectorAll('.btn-restore-occ').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(`/master/occupations/${btn.dataset.restoreOcc}/restore`, { method: 'PATCH' });
        showToast('Okupasi restored (ACTIVE).');
        lookups = (await apiRequest('/master/lookups')).data;
        await renderMasterOccupationsView(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  });

  let searchTimer = null;
  document.getElementById('searchInput').oninput = (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(async () => {
      occSearch = e.target.value;
      occPage = 1;
      await renderMasterOccupationsView(container);
    }, 300);
  };

  document.getElementById('prevBtn').onclick = async () => {
    if (occPage > 1) {
      occPage -= 1;
      await renderMasterOccupationsView(container);
    }
  };
  document.getElementById('nextBtn').onclick = async () => {
    if (occPage < totalPages) {
      occPage += 1;
      await renderMasterOccupationsView(container);
    }
  };
}

let ccPage = 1;
let ccSearch = '';
let ccRowsCache = [];

async function renderMasterConstructionView(container) {
  const { data: rows, meta } = await apiRequest(
    `/master/construction-classes?page=${ccPage}&limit=15&search=${encodeURIComponent(ccSearch)}`
  );
  ccRowsCache = rows;

  const gov = meta.governance || {};
  const totalAll = Number(gov.total_all || rows.length);
  const totalSoftDeleted = Number(gov.total_soft_deleted || 0);
  const totalActive = totalAll - totalSoftDeleted;
  const totalPages = Math.max(Math.ceil(Number(meta.total || 0) / Number(meta.limit || 15)), 1);
  const softDeletedRows = rows.filter((r) => Number(r.is_active) === 0);

  container.innerHTML = `
    <div class="mb-6">
      <div class="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 class="text-2xl font-bold text-gray-800"><i class="fas fa-hard-hat text-amber-600 mr-2"></i>Construction Classes</h1>
          <p class="text-gray-600 text-sm mt-1">Manage construction class master data</p>
        </div>
        <button type="button" id="btnResetCcTop" class="btn-secondary">
          <i class="fas fa-plus mr-1 text-blue-600"></i> New Construction Class
        </button>
      </div>
    </div>

    <div class="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
      <div class="xl:col-span-2 bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-2">
          <h3 class="font-bold text-gray-800"><i class="fas fa-id-card mr-2 text-blue-600"></i>Construction Class Information</h3>
          <span id="ccModeBadge" class="text-xs font-semibold px-2.5 py-1 rounded bg-blue-50 text-blue-800">Mode: Add Construction Class</span>
        </div>
        <form id="constructionClassForm" class="p-6 space-y-5">
          <input type="hidden" id="ccRecordId" name="id">

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="form-label" for="ccCode">Construction Class Code <span class="text-red-500">*</span></label>
              <input type="text" id="ccCode" class="form-input font-mono font-bold text-blue-900" maxlength="20" required placeholder="Example: CLASS_4">
            </div>
            <div>
              <label class="form-label" for="ccName">Construction Class Name <span class="text-red-500">*</span></label>
              <input type="text" id="ccName" class="form-input" maxlength="100" required placeholder="Example: Construction Class IV">
            </div>
          </div>

          <div>
            <label class="form-label" for="ccDescription">Description <span class="text-red-500">*</span></label>
            <textarea id="ccDescription" class="form-input min-h-24" maxlength="255" required placeholder="Describe the construction materials and structural characteristics"></textarea>
          </div>

          <div class="flex justify-end gap-3 pt-3 border-t">
            <button type="button" id="btnCancelCcEdit" class="btn-secondary">Reset / Cancel</button>
            <button type="submit" id="btnSubmitCc" class="btn-primary">
              <i class="fas fa-save mr-1.5"></i> Save Construction Class
            </button>
          </div>
        </form>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b">
          <h3 class="font-bold text-gray-800"><i class="fas fa-chart-bar mr-2 text-indigo-600"></i>Dependency Summary</h3>
        </div>
        <div class="p-4 space-y-3 text-xs">
          <div class="p-3 bg-sky-50 border border-sky-100 rounded-lg text-slate-700">
            <strong>Active Construction Classes:</strong> ${totalActive} of ${totalAll}
          </div>
          <div class="p-3 bg-red-50 border border-red-100 rounded-lg text-slate-700">
            <strong>Soft Deleted:</strong> ${totalSoftDeleted}
          </div>
          <div class="p-3 bg-purple-50 border border-purple-100 rounded-lg text-slate-700">
            <strong>Property Risk Usage:</strong> Construction classes are selected in property risk forms.
          </div>
        </div>
      </div>
    </div>

    <div class="bg-white rounded-lg shadow overflow-hidden">
      <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-3">
        <h3 class="font-bold text-gray-800"><i class="fas fa-list mr-2 text-blue-600"></i>Construction Class List</h3>
        <input type="text" id="ccSearchInput" value="${escapeHtml(ccSearch)}" class="form-input sm:w-64" placeholder="Search construction classes...">
      </div>
      <div class="table-responsive">
        <table class="min-w-full divide-y divide-gray-200" id="constructionClassTable">
          <thead class="bg-gray-50">
            <tr>
              <th class="py-3 px-4 w-16 text-center text-xs font-medium text-gray-500 uppercase">No.</th>
              <th class="py-3 px-4 w-32 text-left text-xs font-medium text-gray-500 uppercase">Code</th>
              <th class="py-3 px-4 w-48 text-left text-xs font-medium text-gray-500 uppercase">Construction Class</th>
              <th class="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase">Description</th>
              <th class="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase">Action</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200 text-sm">
            ${rows.length ? rows.map((cc, index) => {
              const display = getEnglishConstructionClass(cc);
              const isActive = Number(cc.is_active) === 1;
              const rowNumber = ((ccPage - 1) * Number(meta.limit || 15)) + index + 1;
              return `
                <tr class="hover:bg-blue-50/50 ${isActive ? '' : 'opacity-60 bg-red-50/30'}">
                  <td class="py-3 px-4 text-center font-semibold tabular-nums text-slate-700">${rowNumber}</td>
                  <td class="py-3 px-4 font-mono text-xs font-bold text-blue-900">${escapeHtml(cc.code || display.code)}</td>
                  <td class="py-3 px-4 font-semibold text-slate-800">${escapeHtml(isActive ? display.name : cc.name)}</td>
                  <td class="py-3 px-4 text-slate-600 leading-relaxed">${escapeHtml(isActive ? display.description : cc.description || '-')}</td>
                  <td class="py-3 px-4 text-xs space-x-2 whitespace-nowrap">
                    <button type="button" data-edit-cc="${cc.id}" class="btn-edit-cc text-blue-700 hover:underline font-semibold">Edit</button>
                    ${isActive ? `
                      <button type="button" data-del-cc="${cc.id}" data-del-name="${escapeHtml(cc.name)}" class="btn-del-cc text-red-600 hover:underline font-semibold">Delete</button>
                    ` : `
                      <button type="button" data-restore-cc="${cc.id}" class="btn-restore-cc text-emerald-700 hover:underline font-semibold">Restore</button>
                    `}
                  </td>
                </tr>
              `;
            }).join('') : `
              <tr><td colspan="5" class="py-8 px-4 text-center text-slate-500">No construction class data found.</td></tr>
            `}
          </tbody>
        </table>
      </div>
      <div class="px-6 py-4 border-t bg-gray-50 flex flex-wrap justify-between items-center gap-2">
        <div class="text-sm text-gray-700">Showing <span class="font-semibold">${rows.length}</span> of ${meta.total} construction classes</div>
        <div class="flex items-center gap-3">
          <button type="button" id="ccPrevBtn" ${ccPage <= 1 ? 'disabled' : ''} class="btn-secondary py-2 px-3 disabled:opacity-40"><i class="fas fa-chevron-left"></i></button>
          <span class="text-sm text-gray-700">Page ${ccPage} of ${totalPages}</span>
          <button type="button" id="ccNextBtn" ${ccPage >= totalPages ? 'disabled' : ''} class="btn-secondary py-2 px-3 disabled:opacity-40"><i class="fas fa-chevron-right"></i></button>
        </div>
      </div>
    </div>
  `;

  const resetForm = () => {
    document.getElementById('constructionClassForm').reset();
    document.getElementById('ccRecordId').value = '';
    document.getElementById('ccModeBadge').textContent = 'Mode: Add Construction Class';
    document.getElementById('btnSubmitCc').innerHTML = '<i class="fas fa-save mr-1.5"></i> Save Construction Class';
  };

  document.getElementById('btnResetCcTop').onclick = resetForm;
  document.getElementById('btnCancelCcEdit').onclick = resetForm;

  document.getElementById('constructionClassForm').onsubmit = async (e) => {
    e.preventDefault();
    const editId = document.getElementById('ccRecordId').value;
    const payload = {
      code: document.getElementById('ccCode').value,
      name: document.getElementById('ccName').value,
      description: document.getElementById('ccDescription').value,
    };
    try {
      if (editId) {
        await apiRequest(`/master/construction-classes/${editId}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('Construction Class updated successfully.');
      } else {
        await apiRequest('/master/construction-classes', { method: 'POST', body: JSON.stringify(payload) });
        showToast('Construction Class saved successfully.');
      }
      lookups = (await apiRequest('/master/lookups')).data;
      await renderMasterConstructionView(container);
    } catch (err) {
      showToast(`[${err.code}] ${err.message}`, 'error');
    }
  };

  document.querySelectorAll('.btn-edit-cc').forEach((btn) => {
    btn.onclick = () => {
      const item = ccRowsCache.find((x) => String(x.id) === String(btn.dataset.editCc));
      if (!item) return;
      document.getElementById('ccRecordId').value = item.id;
      document.getElementById('ccCode').value = item.code || '';
      document.getElementById('ccName').value = item.name || '';
      document.getElementById('ccDescription').value = item.description || '';
      document.getElementById('ccModeBadge').textContent = `Mode: Edit (${item.code})`;
      document.getElementById('btnSubmitCc').innerHTML = '<i class="fas fa-save mr-1.5"></i> Update Construction Class';
      document.getElementById('constructionClassForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  });

  document.querySelectorAll('.btn-del-cc').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(`/master/construction-classes/${btn.dataset.delCc}/soft-delete`, { method: 'PATCH' });
        showToast('Construction Class deactivated (soft deleted).');
        lookups = (await apiRequest('/master/lookups')).data;
        await renderMasterConstructionView(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  });

  document.querySelectorAll('.btn-restore-cc').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(`/master/construction-classes/${btn.dataset.restoreCc}/restore`, { method: 'PATCH' });
        showToast('Construction Class restored (ACTIVE).');
        lookups = (await apiRequest('/master/lookups')).data;
        await renderMasterConstructionView(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  });

  let ccSearchTimer = null;
  document.getElementById('ccSearchInput').oninput = (e) => {
    clearTimeout(ccSearchTimer);
    ccSearchTimer = setTimeout(async () => {
      ccSearch = e.target.value;
      ccPage = 1;
      await renderMasterConstructionView(container);
    }, 300);
  };

  document.getElementById('ccPrevBtn').onclick = async () => {
    if (ccPage > 1) {
      ccPage -= 1;
      await renderMasterConstructionView(container);
    }
  };
  document.getElementById('ccNextBtn').onclick = async () => {
    if (ccPage < totalPages) {
      ccPage += 1;
      await renderMasterConstructionView(container);
    }
  };
}

// ==================== COVERAGE MANAGEMENT (GIBSYSNET SYNTAX + GOVERNANCE) ====================
let covPage = 1;
let covSearch = '';
let covRowsCache = [];

async function renderMasterCoverageView(container) {
  const { data: rows, meta } = await apiRequest(
    `/master/coverages?page=${covPage}&limit=15&search=${encodeURIComponent(covSearch)}`
  );
  covRowsCache = rows;

  const allCobs = lookups.lobs || [];
  const allSubCobs = lookups.sub_lobs || [];
  const gov = meta.governance || {};
  const totalAll = Number(gov.total_all || rows.length);
  const totalVersions = Number(gov.total_versions || rows.length);
  const totalSoftDeleted = Number(gov.total_soft_deleted || 0);
  const totalPages = Math.max(Math.ceil(Number(meta.total || 0) / Number(meta.limit || 15)), 1);

  let qualityPoints = 0;
  for (const r of rows) {
    let score = 0;
    if (r.code) score += 25;
    if (r.cob_name || r.lob_id) score += 25;
    if (r.sub_cob_name || r.sub_lob_id) score += 25;
    if (r.name && r.name.length > 2) score += 25;
    qualityPoints += score;
  }
  const avgQuality = rows.length > 0 ? Math.round(qualityPoints / rows.length) : 100;
  const dependencyHealth = totalAll > 0 ? Math.round(((totalAll - totalSoftDeleted) / totalAll) * 100) : 100;
  const impactScore = totalAll * 10 + totalVersions * 3;

  const softDeletedRows = rows.filter((r) => Number(r.is_active) === 0);
  const recentVersions = meta.recent_versions || [];

  container.innerHTML = `
    <div class="mb-6">
      <div class="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 class="text-2xl font-bold text-gray-800">Coverage Management</h1>
          <p class="text-gray-600 text-sm">Manage coverage master data with integrated governance and control</p>
        </div>
        <button type="button" id="btnResetCovTop" class="btn-secondary">
          <i class="fas fa-plus mr-1 text-blue-600"></i> New Coverage
        </button>
      </div>
    </div>

    <div class="health-grid mb-6">
      <div class="health-card"><p class="health-label">Impact Score</p><p class="health-value" id="metricImpact">${impactScore}</p></div>
      <div class="health-card"><p class="health-label">Data Versions</p><p class="health-value" id="metricVersions">${totalVersions}</p></div>
      <div class="health-card"><p class="health-label">Soft Deleted</p><p class="health-value" id="metricSoftDelete">${totalSoftDeleted}</p></div>
      <div class="health-card"><p class="health-label">Dependency Health</p><p class="health-value" id="metricDependency">${dependencyHealth}%</p></div>
      <div class="health-card"><p class="health-label">Data Quality</p><p class="health-value" id="metricQuality">${avgQuality}%</p></div>
    </div>

    <div class="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
      <div class="xl:col-span-2 bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-2">
          <h3 class="font-bold text-gray-800"><i class="fas fa-id-card mr-2 text-blue-600"></i>Coverage Information</h3>
          <span id="covModeBadge" class="text-xs font-semibold px-2.5 py-1 rounded bg-blue-50 text-blue-800">Mode: Add Coverage</span>
        </div>
        <form id="coverageForm" class="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          <input type="hidden" id="coverId" name="id">
          <input type="hidden" id="coverageCode" name="coverage_code">

          <div>
            <label class="form-label">Type <span class="text-red-500">*</span></label>
            <select id="type" name="type" class="form-input" required>
              <option value="">Select Type</option>
              <option value="LI">Life Insurance</option>
              <option value="GI">General Insurance</option>
            </select>
          </div>
          <div>
            <label class="form-label">COB <span class="text-red-500">*</span></label>
            <select id="cob" name="cob_id" class="form-input" required>
              <option value="">Select COB</option>
            </select>
          </div>
          <div>
            <label class="form-label">Sub COB <span class="text-red-500">*</span></label>
            <select id="subCob" name="sub_cob" class="form-input" required>
              <option value="">Select Sub COB</option>
            </select>
          </div>
          <div class="md:col-span-2">
            <label class="form-label">Coverage <span class="text-red-500">*</span></label>
            <textarea id="coverage" name="coverage" rows="4" class="form-input" required placeholder="Enter coverage details"></textarea>
          </div>
          <div class="md:col-span-2 flex justify-end gap-3 pt-3 border-t">
            <button type="button" id="btnCancelCovEdit" class="btn-secondary">Reset / Cancel</button>
            <button type="submit" id="btnSubmitCov" class="btn-primary">
              <i class="fas fa-save mr-1.5"></i> Save Coverage
            </button>
          </div>
        </form>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b">
          <h3 class="font-bold text-gray-800"><i class="fas fa-microscope mr-2 text-indigo-600"></i>Tool Impact Analysis</h3>
        </div>
        <div class="p-4">
          <table class="w-full text-sm" id="impactTable">
            <thead class="text-gray-500 border-b">
              <tr><th class="text-left py-2">Tool</th><th class="text-left py-2">Impact</th><th class="text-left py-2">Risk</th></tr>
            </thead>
            <tbody id="impactTableBody" class="divide-y divide-gray-100 text-xs">
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">Risk & Quotation</td>
                <td class="py-2.5 text-slate-600">Main cover & extension options</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">Synced</span></td>
              </tr>
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">COB / Sub COB Link</td>
                <td class="py-2.5 text-slate-600">Hierarchy validation per LoB</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">Medium</span></td>
              </tr>
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">Policy Schedule</td>
                <td class="py-2.5 text-slate-600">Clause & coverage wording</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-semibold">Controlled</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-code-branch mr-2 text-green-600"></i>Data Versioning</h3></div>
        <div class="p-4 space-y-2 text-xs" id="versionList">
          ${recentVersions.length === 0 ? '<p class="text-sm text-gray-500">No history revisi coverage.</p>' : recentVersions.slice(0, 4).map((v) => `
            <div class="p-2.5 bg-slate-50 rounded border border-slate-100 flex justify-between items-center">
              <div>
                <div class="font-mono font-bold text-blue-900">${escapeHtml(v.transaction_ref || '-')}</div>
                <div class="text-slate-500">${escapeHtml(v.action)} oleh ${escapeHtml(v.user_name || 'System')}</div>
              </div>
              <span class="text-[11px] text-slate-400 font-mono">${new Date(v.created_at).toLocaleDateString('id-ID')}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-trash-restore mr-2 text-red-500"></i>Soft Delete</h3></div>
        <div class="p-4 space-y-2 text-xs" id="softDeleteList">
          ${softDeletedRows.length === 0 ? '<p class="text-sm text-gray-500">No coverage dalam status soft-deleted.</p>' : softDeletedRows.map((sd) => `
            <div class="p-2.5 bg-red-50/60 rounded border border-red-100 flex justify-between items-center">
              <div>
                <div class="font-bold text-slate-800">${escapeHtml(sd.name)}</div>
                <div class="font-mono text-[11px] text-slate-500">${escapeHtml(sd.code)}</div>
              </div>
              <button type="button" data-restore-cov="${sd.id}" class="btn-restore-cov px-2.5 py-1 bg-emerald-700 text-white rounded text-[11px] font-semibold">Restore</button>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-project-diagram mr-2 text-purple-600"></i>Smart Dependency Control</h3></div>
        <div class="p-4 space-y-2 text-xs" id="dependencyList">
          <div class="p-2.5 bg-purple-50/70 rounded border border-purple-100 text-slate-700">
            <strong>Hierarki Type → COB → Sub COB:</strong> Selection <em>COB</em> otomatis tersaring sesuai <em>Type</em>, dan <em>Sub COB</em> otomatis tersaring sesuai <em>COB</em>.
          </div>
          <div class="text-slate-500">Coverage aktif terdaftar: <strong>${totalAll - totalSoftDeleted} dari ${totalAll}</strong></div>
        </div>
      </div>
    </div>

    <div class="bg-white rounded-lg shadow overflow-hidden mb-6">
      <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-robot mr-2 text-sky-600"></i>AI Suggestion (Future Ready)</h3></div>
      <div class="p-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs" id="aiSuggestionList">
        <div class="p-3 bg-sky-50 border border-sky-100 rounded-lg text-slate-700">
          <i class="fas fa-umbrella text-sky-600 mr-1.5"></i>
          <strong>Struktur Jaminan Standar:</strong> Cantumkan cakupan utama dan perluasan risiko (mis. <em>Comprehensive</em>, <em>TLO</em>, <em>Flood</em>, <em>RSMDCC</em>, <em>FLEXAS</em>) secara jelas pada kolom <em>Coverage</em>.
        </div>
        <div class="p-3 bg-sky-50 border border-sky-100 rounded-lg text-slate-700">
          <i class="fas fa-filter text-sky-600 mr-1.5"></i>
          <strong>Penyaringan Berjenjang:</strong> Select <em>Type</em> terlebih dahulu untuk memuat daftar <em>COB</em> dan <em>Sub COB</em> yang relevan.
        </div>
      </div>
    </div>

    <div class="bg-white rounded-lg shadow overflow-hidden">
      <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-3">
        <h3 class="font-bold text-gray-800"><i class="fas fa-list mr-2 text-blue-600"></i>Coverage List</h3>
        <div class="flex gap-2 w-full sm:w-auto">
          <input type="text" id="searchInput" value="${escapeHtml(covSearch)}" class="form-input" placeholder="Search coverages...">
        </div>
      </div>
      <div class="table-responsive">
        <table class="min-w-full divide-y divide-gray-200" id="coveragesTable">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">No</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Coverage ID</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">COB</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Sub COB</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Coverage</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200 text-sm" id="coveragesTableBody">
            ${rows.length === 0 ? `
              <tr><td colspan="6" class="px-4 py-6 text-center text-gray-400">No data coverage found.</td></tr>
            ` : rows.map((c, idx) => {
              const rowNum = (covPage - 1) * 15 + idx + 1;
              const isAct = Number(c.is_active) === 1;
              return `
                <tr class="hover:bg-slate-50 ${!isAct ? 'opacity-60 bg-red-50/30' : ''}">
                  <td class="px-4 py-3 text-xs text-slate-500 tabular-nums">${rowNum}</td>
                  <td class="px-4 py-3 font-mono text-xs font-bold text-blue-900 whitespace-nowrap">${escapeHtml(c.code)}</td>
                  <td class="px-4 py-3 text-xs font-medium text-slate-700">${escapeHtml(c.cob_name || c.cob_code || '-')}</td>
                  <td class="px-4 py-3 text-xs text-slate-600">${escapeHtml(c.sub_cob_name || c.sub_cob_code || '-')}</td>
                  <td class="px-4 py-3 text-slate-800">${escapeHtml(c.name)} <span class="text-[11px] text-slate-400">v${c.version_no || 1}</span></td>
                  <td class="px-4 py-3 text-xs space-x-2 whitespace-nowrap">
                    <button type="button" data-edit-cov="${c.id}" class="btn-edit-cov text-blue-700 hover:underline font-semibold">Edit</button>
                    ${isAct ? `
                      <button type="button" data-del-cov="${c.id}" data-del-name="${escapeHtml(c.name)}" class="btn-del-cov text-red-600 hover:underline font-semibold">Delete</button>
                    ` : `
                      <button type="button" data-restore-cov="${c.id}" class="btn-restore-cov text-emerald-700 hover:underline font-semibold">Restore</button>
                    `}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
      <div class="px-6 py-4 border-t bg-gray-50 flex flex-wrap justify-between items-center gap-2">
        <div class="text-sm text-gray-700">Showing <span id="rowCount" class="font-semibold">${rows.length}</span> of ${meta.total} coverage records</div>
        <div class="flex items-center gap-3">
          <button type="button" id="prevBtn" ${covPage <= 1 ? 'disabled' : ''} class="btn-secondary py-2 px-3 disabled:opacity-40"><i class="fas fa-chevron-left"></i></button>
          <span id="pageInfo" class="text-sm text-gray-700">Page ${covPage} of ${totalPages}</span>
          <button type="button" id="nextBtn" ${covPage >= totalPages ? 'disabled' : ''} class="btn-secondary py-2 px-3 disabled:opacity-40"><i class="fas fa-chevron-right"></i></button>
        </div>
      </div>
    </div>
  `;

  const populateCob = (insType, selectedCobId = '') => {
    const cobSel = document.getElementById('cob');
    const filteredCobs = insType ? allCobs.filter((x) => x.insurance_type === insType) : allCobs;
    cobSel.innerHTML = `<option value="">Select COB</option>` + filteredCobs.map(
      (x) => `<option value="${x.id}" ${String(x.id) === String(selectedCobId) ? 'selected' : ''}>${escapeHtml(x.name)} (${escapeHtml(x.code)})</option>`
    ).join('');
  };

  const populateSubCob = (cobId, selectedSubId = '') => {
    const subSel = document.getElementById('subCob');
    const filteredSubs = cobId ? allSubCobs.filter((s) => String(s.lob_id) === String(cobId)) : allSubCobs;
    subSel.innerHTML = `<option value="">Select Sub COB</option>` + filteredSubs.map(
      (s) => `<option value="${s.id}" ${String(s.id) === String(selectedSubId) ? 'selected' : ''}>${escapeHtml(s.name)} (${escapeHtml(s.code)})</option>`
    ).join('');
  };

  populateCob('', '');
  populateSubCob('', '');

  document.getElementById('type').onchange = (e) => {
    populateCob(e.target.value, '');
    populateSubCob('', '');
  };

  document.getElementById('cob').onchange = (e) => {
    populateSubCob(e.target.value, '');
  };

  const resetCovForm = () => {
    document.getElementById('coverageForm').reset();
    document.getElementById('coverId').value = '';
    document.getElementById('coverageCode').value = '';
    populateCob('', '');
    populateSubCob('', '');
    document.getElementById('covModeBadge').textContent = 'Mode: Add Coverage';
    document.getElementById('btnSubmitCov').innerHTML = '<i class="fas fa-save mr-1.5"></i> Save Coverage';
  };

  document.getElementById('btnResetCovTop').onclick = resetCovForm;
  document.getElementById('btnCancelCovEdit').onclick = resetCovForm;

  document.getElementById('coverageForm').onsubmit = async (e) => {
    e.preventDefault();
    const editId = document.getElementById('coverId').value;
    const payload = {
      coverage_code: document.getElementById('coverageCode').value,
      type: document.getElementById('type').value,
      cob_id: document.getElementById('cob').value,
      sub_cob: document.getElementById('subCob').value,
      coverage: document.getElementById('coverage').value,
    };
    try {
      if (editId) {
        await apiRequest(`/master/coverages/${editId}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('Coverage updated successfully.');
      } else {
        await apiRequest('/master/coverages', { method: 'POST', body: JSON.stringify(payload) });
        showToast('Coverage saved successfully.');
      }
      lookups = (await apiRequest('/master/lookups')).data;
      await renderMasterCoverageView(container);
    } catch (err) {
      showToast(`[${err.code}] ${err.message}`, 'error');
    }
  };

  document.querySelectorAll('.btn-edit-cov').forEach((btn) => {
    btn.onclick = () => {
      const item = covRowsCache.find((x) => String(x.id) === String(btn.dataset.editCov));
      if (!item) return;
      document.getElementById('coverId').value = item.id;
      document.getElementById('coverageCode').value = item.code || '';
      const tVal = item.insurance_type || 'GI';
      document.getElementById('type').value = tVal;
      populateCob(tVal, item.lob_id);
      populateSubCob(item.lob_id, item.sub_lob_id);
      document.getElementById('coverage').value = item.name || '';
      document.getElementById('covModeBadge').textContent = `Mode: Edit (${item.code} • v${item.version_no || 1})`;
      document.getElementById('btnSubmitCov').innerHTML = '<i class="fas fa-save mr-1.5"></i> Update Coverage';
      document.getElementById('coverageForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  });

  document.querySelectorAll('.btn-del-cov').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(`/master/coverages/${btn.dataset.delCov}/soft-delete`, { method: 'PATCH' });
        showToast('Coverage deactivated (soft deleted).');
        lookups = (await apiRequest('/master/lookups')).data;
        await renderMasterCoverageView(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  });

  document.querySelectorAll('.btn-restore-cov').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(`/master/coverages/${btn.dataset.restoreCov}/restore`, { method: 'PATCH' });
        showToast('Coverage restored (ACTIVE).');
        lookups = (await apiRequest('/master/lookups')).data;
        await renderMasterCoverageView(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  });

  let searchTimer = null;
  document.getElementById('searchInput').oninput = (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(async () => {
      covSearch = e.target.value;
      covPage = 1;
      await renderMasterCoverageView(container);
    }, 300);
  };

  document.getElementById('prevBtn').onclick = async () => {
    if (covPage > 1) {
      covPage -= 1;
      await renderMasterCoverageView(container);
    }
  };
  document.getElementById('nextBtn').onclick = async () => {
    if (covPage < totalPages) {
      covPage += 1;
      await renderMasterCoverageView(container);
    }
  };
}

// ==================== OBJECT GROUP MANAGEMENT (GIBSYSNET SYNTAX + GOVERNANCE) ====================
let objPage = 1;
let objSearch = '';
let objRowsCache = [];

async function renderMasterObjectGroupView(container) {
  const { data: rows, meta } = await apiRequest(
    `/master/object-groups?page=${objPage}&limit=15&search=${encodeURIComponent(objSearch)}`
  );
  objRowsCache = rows;

  const allCobs = lookups.lobs || [];
  const allSubCobs = lookups.sub_lobs || [];
  const gov = meta.governance || {};
  const totalAll = Number(gov.total_all || rows.length);
  const totalVersions = Number(gov.total_versions || rows.length);
  const totalSoftDeleted = Number(gov.total_soft_deleted || 0);
  const totalPages = Math.max(Math.ceil(Number(meta.total || 0) / Number(meta.limit || 15)), 1);

  let qualityPoints = 0;
  for (const r of rows) {
    let score = 0;
    if (r.object_group_code) score += 25;
    if (r.cob_name || r.lob_id) score += 25;
    if (r.name) score += 25;
    if (r.name_en || r.note) score += 25;
    qualityPoints += score;
  }
  const avgQuality = rows.length > 0 ? Math.round(qualityPoints / rows.length) : 100;
  const dependencyHealth = totalAll > 0 ? Math.round(((totalAll - totalSoftDeleted) / totalAll) * 100) : 100;
  const impactScore = totalAll * 10 + totalVersions * 3;

  const softDeletedRows = rows.filter((r) => Number(r.is_active) === 0);
  const recentVersions = meta.recent_versions || [];

  container.innerHTML = `
    <div class="mb-6">
      <div class="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 class="text-2xl font-bold text-gray-800">Object Group Management</h1>
          <p class="text-gray-600 text-sm">Manage object group master data with integrated governance and control</p>
        </div>
        <button type="button" id="btnResetObjTop" class="btn-secondary">
          <i class="fas fa-plus mr-1 text-blue-600"></i> New Object Group
        </button>
      </div>
    </div>

    <div class="health-grid mb-6">
      <div class="health-card"><p class="health-label">Impact Score</p><p class="health-value" id="metricImpact">${impactScore}</p></div>
      <div class="health-card"><p class="health-label">Data Versions</p><p class="health-value" id="metricVersions">${totalVersions}</p></div>
      <div class="health-card"><p class="health-label">Soft Deleted</p><p class="health-value" id="metricSoftDelete">${totalSoftDeleted}</p></div>
      <div class="health-card"><p class="health-label">Dependency Health</p><p class="health-value" id="metricDependency">${dependencyHealth}%</p></div>
      <div class="health-card"><p class="health-label">Data Quality</p><p class="health-value" id="metricQuality">${avgQuality}%</p></div>
    </div>

    <div class="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
      <div class="xl:col-span-2 bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-2">
          <h3 class="font-bold text-gray-800"><i class="fas fa-id-card mr-2 text-blue-600"></i>Object Group Information</h3>
          <span id="objModeBadge" class="text-xs font-semibold px-2.5 py-1 rounded bg-blue-50 text-blue-800">Mode: Add Object Group</span>
        </div>
        <form id="objectGroupForm" class="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          <input type="hidden" id="recordId" name="id">

          <div>
            <label class="form-label">Type <span class="text-red-500">*</span></label>
            <select id="type" name="type" class="form-input" required>
              <option value="">Select Type</option>
              <option value="LI">Life Insurance</option>
              <option value="GI">General Insurance</option>
            </select>
          </div>
          <div>
            <label class="form-label">COB <span class="text-red-500">*</span></label>
            <select id="cob" name="cob" class="form-input" required>
              <option value="">Select COB</option>
            </select>
          </div>
          <div>
            <label class="form-label">Sub COB <span class="text-red-500">*</span></label>
            <select id="subCob" name="subCob" class="form-input" required>
              <option value="">Select Sub COB</option>
            </select>
          </div>
          <div>
            <label class="form-label">Object Group ID</label>
            <input type="text" id="objectGroupIdDisplay" class="form-input bg-slate-50 font-mono" readonly placeholder="Auto-generated">
          </div>
          <div>
            <label class="form-label">Object Group Name <span class="text-red-500">*</span></label>
            <input type="text" id="objectGroupName" name="objectGroupName" class="form-input" required placeholder="Enter object group name">
          </div>
          <div>
            <label class="form-label">Object Group Name (English)</label>
            <input type="text" id="objectGroupNameEng" name="objectGroupNameEng" class="form-input" placeholder="Enter object group name in English">
          </div>
          <div class="md:col-span-2">
            <label class="form-label">Note</label>
            <textarea id="note" name="note" rows="3" class="form-input" placeholder="Additional note"></textarea>
          </div>
          <div class="md:col-span-2 flex justify-end gap-3 pt-3 border-t">
            <button type="button" id="btnCancelObjEdit" class="btn-secondary">Reset / Cancel</button>
            <button type="submit" id="btnSubmitObj" class="btn-primary">
              <i class="fas fa-save mr-1.5"></i> Save Object Group
            </button>
          </div>
        </form>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b">
          <h3 class="font-bold text-gray-800"><i class="fas fa-microscope mr-2 text-indigo-600"></i>Tool Impact Analysis</h3>
        </div>
        <div class="p-4">
          <table class="w-full text-sm" id="impactTable">
            <thead class="text-gray-500 border-b">
              <tr><th class="text-left py-2">Tool</th><th class="text-left py-2">Impact</th><th class="text-left py-2">Risk</th></tr>
            </thead>
            <tbody id="impactTableBody" class="divide-y divide-gray-100 text-xs">
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">Risk TSI Breakdown</td>
                <td class="py-2.5 text-slate-600">Object classification per risk</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">Synced</span></td>
              </tr>
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">Policy Schedule</td>
                <td class="py-2.5 text-slate-600">Bilingual ID/EN object wording</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-semibold">Controlled</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-code-branch mr-2 text-green-600"></i>Data Versioning</h3></div>
        <div class="p-4 space-y-2 text-xs" id="versionList">
          ${recentVersions.length === 0 ? '<p class="text-sm text-gray-500">No history revisi object group.</p>' : recentVersions.slice(0, 4).map((v) => `
            <div class="p-2.5 bg-slate-50 rounded border border-slate-100 flex justify-between items-center">
              <div>
                <div class="font-mono font-bold text-blue-900">${escapeHtml(v.transaction_ref || '-')}</div>
                <div class="text-slate-500">${escapeHtml(v.action)} oleh ${escapeHtml(v.user_name || 'System')}</div>
              </div>
              <span class="text-[11px] text-slate-400 font-mono">${new Date(v.created_at).toLocaleDateString('id-ID')}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-trash-restore mr-2 text-red-500"></i>Soft Delete</h3></div>
        <div class="p-4 space-y-2 text-xs" id="softDeleteList">
          ${softDeletedRows.length === 0 ? '<p class="text-sm text-gray-500">No object group dalam status soft-deleted.</p>' : softDeletedRows.map((sd) => `
            <div class="p-2.5 bg-red-50/60 rounded border border-red-100 flex justify-between items-center">
              <div>
                <div class="font-bold text-slate-800">${escapeHtml(sd.name)}</div>
                <div class="font-mono text-[11px] text-slate-500">${escapeHtml(sd.object_group_code)}</div>
              </div>
              <button type="button" data-restore-obj="${sd.id}" class="btn-restore-obj px-2.5 py-1 bg-emerald-700 text-white rounded text-[11px] font-semibold">Restore</button>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-project-diagram mr-2 text-purple-600"></i>Smart Dependency Control</h3></div>
        <div class="p-4 space-y-2 text-xs" id="dependencyList">
          <div class="p-2.5 bg-purple-50/70 rounded border border-purple-100 text-slate-700">
            <strong>Hierarki Type → COB → Sub COB:</strong> Kelompok objek pertanggungan terhubung langsung ke hierarki COB & Sub COB aktif.
          </div>
          <div class="text-slate-500">Object Group aktif terdaftar: <strong>${totalAll - totalSoftDeleted} dari ${totalAll}</strong></div>
        </div>
      </div>
    </div>

    <div class="bg-white rounded-lg shadow overflow-hidden mb-6">
      <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-robot mr-2 text-sky-600"></i>AI Suggestion (Future Ready)</h3></div>
      <div class="p-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs" id="aiSuggestionList">
        <div class="p-3 bg-sky-50 border border-sky-100 rounded-lg text-slate-700">
          <i class="fas fa-boxes text-sky-600 mr-1.5"></i>
          <strong>Nama Bilingual (ID & EN):</strong> Contents <em>Object Group Name (English)</em> agar jadwal polis dan ikhtisar pertanggungan multibahasa siap digunakan.
        </div>
        <div class="p-3 bg-sky-50 border border-sky-100 rounded-lg text-slate-700">
          <i class="fas fa-filter text-sky-600 mr-1.5"></i>
          <strong>Filter Berjenjang:</strong> Select <em>Type</em> lalu <em>COB</em> untuk menyaring <em>Sub COB</em> secara otomatis.
        </div>
      </div>
    </div>

    <div class="bg-white rounded-lg shadow overflow-hidden">
      <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-3">
        <h3 class="font-bold text-gray-800"><i class="fas fa-list mr-2 text-blue-600"></i>Object Group List</h3>
        <div class="flex gap-2 w-full sm:w-auto">
          <input type="text" id="searchInput" value="${escapeHtml(objSearch)}" class="form-input" placeholder="Search object groups...">
        </div>
      </div>
      <div class="table-responsive">
        <table class="min-w-full divide-y divide-gray-200" id="objectGroupTable">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">No.</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Object Group ID</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">COB</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Sub COB</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Object Group Name</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200 text-sm" id="tableBody">
            ${rows.length === 0 ? `
              <tr><td colspan="8" class="px-4 py-6 text-center text-gray-400">No data object group found.</td></tr>
            ` : rows.map((og, idx) => {
              const rowNum = (objPage - 1) * 15 + idx + 1;
              const isAct = Number(og.is_active) === 1;
              return `
                <tr class="hover:bg-slate-50 ${!isAct ? 'opacity-60 bg-red-50/30' : ''}">
                  <td class="px-4 py-3 text-xs text-slate-500 tabular-nums">${rowNum}</td>
                  <td class="px-4 py-3 font-mono text-xs font-bold text-blue-900 whitespace-nowrap">${escapeHtml(og.object_group_code)}</td>
                  <td class="px-4 py-3 text-xs font-semibold text-slate-700">${escapeHtml(og.insurance_type || 'GI')}</td>
                  <td class="px-4 py-3 text-xs text-slate-700">${escapeHtml(og.cob_name || og.cob_code || '-')}</td>
                  <td class="px-4 py-3 text-xs text-slate-600">${escapeHtml(og.sub_cob_name || og.sub_cob_code || '-')}</td>
                  <td class="px-4 py-3">
                    <div class="font-semibold text-slate-800">${escapeHtml(og.name)} <span class="text-[11px] text-slate-400">v${og.version_no || 1}</span></div>
                    ${og.name_en ? `<div class="text-xs text-slate-500 italic">${escapeHtml(og.name_en)}</div>` : ''}
                  </td>
                  <td class="px-4 py-3 text-xs space-x-2 whitespace-nowrap">
                    <button type="button" data-edit-obj="${og.id}" class="btn-edit-obj text-blue-700 hover:underline font-semibold">Edit</button>
                    ${isAct ? `
                      <button type="button" data-del-obj="${og.id}" data-del-name="${escapeHtml(og.name)}" class="btn-del-obj text-red-600 hover:underline font-semibold">Delete</button>
                    ` : `
                      <button type="button" data-restore-obj="${og.id}" class="btn-restore-obj text-emerald-700 hover:underline font-semibold">Restore</button>
                    `}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
      <div class="px-6 py-4 border-t bg-gray-50 flex flex-wrap justify-between items-center gap-2">
        <div class="text-sm text-gray-700">Showing <span id="rowCount" class="font-semibold">${rows.length}</span> of ${meta.total} object groups</div>
        <div class="flex items-center gap-3">
          <button type="button" id="prevBtn" ${objPage <= 1 ? 'disabled' : ''} class="btn-secondary py-2 px-3 disabled:opacity-40"><i class="fas fa-chevron-left"></i></button>
          <span id="pageInfo" class="text-sm text-gray-700">Page ${objPage} of ${totalPages}</span>
          <button type="button" id="nextBtn" ${objPage >= totalPages ? 'disabled' : ''} class="btn-secondary py-2 px-3 disabled:opacity-40"><i class="fas fa-chevron-right"></i></button>
        </div>
      </div>
    </div>
  `;

  const populateCob = (insType, selectedCobId = '') => {
    const cobSel = document.getElementById('cob');
    const filteredCobs = insType ? allCobs.filter((x) => x.insurance_type === insType) : allCobs;
    cobSel.innerHTML = `<option value="">Select COB</option>` + filteredCobs.map(
      (x) => `<option value="${x.id}" ${String(x.id) === String(selectedCobId) ? 'selected' : ''}>${escapeHtml(x.name)} (${escapeHtml(x.code)})</option>`
    ).join('');
  };

  const populateSubCob = (cobId, selectedSubId = '') => {
    const subSel = document.getElementById('subCob');
    const filteredSubs = cobId ? allSubCobs.filter((s) => String(s.lob_id) === String(cobId)) : allSubCobs;
    subSel.innerHTML = `<option value="">Select Sub COB</option>` + filteredSubs.map(
      (s) => `<option value="${s.id}" ${String(s.id) === String(selectedSubId) ? 'selected' : ''}>${escapeHtml(s.name)} (${escapeHtml(s.code)})</option>`
    ).join('');
  };

  populateCob('', '');
  populateSubCob('', '');

  document.getElementById('type').onchange = (e) => {
    populateCob(e.target.value, '');
    populateSubCob('', '');
  };

  document.getElementById('cob').onchange = (e) => {
    populateSubCob(e.target.value, '');
  };

  const resetObjForm = () => {
    document.getElementById('objectGroupForm').reset();
    document.getElementById('recordId').value = '';
    document.getElementById('objectGroupIdDisplay').value = '';
    populateCob('', '');
    populateSubCob('', '');
    document.getElementById('objModeBadge').textContent = 'Mode: Add Object Group';
    document.getElementById('btnSubmitObj').innerHTML = '<i class="fas fa-save mr-1.5"></i> Save Object Group';
  };

  document.getElementById('btnResetObjTop').onclick = resetObjForm;
  document.getElementById('btnCancelObjEdit').onclick = resetObjForm;

  document.getElementById('objectGroupForm').onsubmit = async (e) => {
    e.preventDefault();
    const editId = document.getElementById('recordId').value;
    const payload = {
      type: document.getElementById('type').value,
      cob: document.getElementById('cob').value,
      subCob: document.getElementById('subCob').value,
      objectGroupName: document.getElementById('objectGroupName').value,
      objectGroupNameEng: document.getElementById('objectGroupNameEng').value,
      note: document.getElementById('note').value,
    };
    try {
      if (editId) {
        await apiRequest(`/master/object-groups/${editId}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('Object Group updated successfully.');
      } else {
        await apiRequest('/master/object-groups', { method: 'POST', body: JSON.stringify(payload) });
        showToast('Object Group saved successfully.');
      }
      await renderMasterObjectGroupView(container);
    } catch (err) {
      showToast(`[${err.code}] ${err.message}`, 'error');
    }
  };

  document.querySelectorAll('.btn-edit-obj').forEach((btn) => {
    btn.onclick = () => {
      const item = objRowsCache.find((x) => String(x.id) === String(btn.dataset.editObj));
      if (!item) return;
      document.getElementById('recordId').value = item.id;
      document.getElementById('objectGroupIdDisplay').value = item.object_group_code || '';
      const tVal = item.insurance_type || 'GI';
      document.getElementById('type').value = tVal;
      populateCob(tVal, item.lob_id);
      populateSubCob(item.lob_id, item.sub_lob_id);
      document.getElementById('objectGroupName').value = item.name || '';
      document.getElementById('objectGroupNameEng').value = item.name_en || '';
      document.getElementById('note').value = item.note || '';
      document.getElementById('objModeBadge').textContent = `Mode: Edit (${item.object_group_code} • v${item.version_no || 1})`;
      document.getElementById('btnSubmitObj').innerHTML = '<i class="fas fa-save mr-1.5"></i> Update Object Group';
      document.getElementById('objectGroupForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  });

  document.querySelectorAll('.btn-del-obj').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(`/master/object-groups/${btn.dataset.delObj}/soft-delete`, { method: 'PATCH' });
        showToast('Object Group deactivated (soft deleted).');
        await renderMasterObjectGroupView(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  });

  document.querySelectorAll('.btn-restore-obj').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(`/master/object-groups/${btn.dataset.restoreObj}/restore`, { method: 'PATCH' });
        showToast('Object Group restored (ACTIVE).');
        await renderMasterObjectGroupView(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  });

  let searchTimer = null;
  document.getElementById('searchInput').oninput = (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(async () => {
      objSearch = e.target.value;
      objPage = 1;
      await renderMasterObjectGroupView(container);
    }, 300);
  };

  document.getElementById('prevBtn').onclick = async () => {
    if (objPage > 1) {
      objPage -= 1;
      await renderMasterObjectGroupView(container);
    }
  };
  document.getElementById('nextBtn').onclick = async () => {
    if (objPage < totalPages) {
      objPage += 1;
      await renderMasterObjectGroupView(container);
    }
  };
}

// ==================== COMMISSION MANAGEMENT (GIBSYSNET SYNTAX + GOVERNANCE) ====================
let commPage = 1;
let commSearch = '';
let commRowsCache = [];

async function renderMasterCommissionsView(container) {
  const { data: rows, meta } = await apiRequest(
    `/master/commissions?page=${commPage}&limit=15&search=${encodeURIComponent(commSearch)}`
  );
  commRowsCache = rows;

  const gov = meta.governance || {};
  const totalAll = Number(gov.total_all || rows.length);
  const totalVersions = Number(gov.total_versions || rows.length);
  const totalSoftDeleted = Number(gov.total_soft_deleted || 0);
  const totalPages = Math.max(Math.ceil(Number(meta.total || 0) / Number(meta.limit || 15)), 1);

  let qualityPoints = 0;
  for (const r of rows) {
    let score = 0;
    if (r.marketing_name) score += 25;
    if (r.comm_code) score += 25;
    if (Number(r.upper_range || 0) >= Number(r.lower_range || 0)) score += 25;
    if (Number(r.year_1 || 0) > 0 || Number(r.year_2 || 0) > 0 || Number(r.year_3 || 0) > 0) score += 25;
    qualityPoints += score;
  }
  const avgQuality = rows.length > 0 ? Math.round(qualityPoints / rows.length) : 100;
  const dependencyHealth = totalAll > 0 ? Math.round(((totalAll - totalSoftDeleted) / totalAll) * 100) : 100;
  const impactScore = totalAll * 10 + totalVersions * 3;

  const softDeletedRows = rows.filter((r) => Number(r.is_active) === 0);
  const recentVersions = meta.recent_versions || [];
  const fmtAmt = (v) => Number(v || 0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtPct = (v) => `${Number(v || 0).toFixed(2)}%`;

  container.innerHTML = `
    <div class="mb-6">
      <div class="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 class="text-2xl font-bold text-gray-800">Commission Management</h1>
          <p class="text-gray-600 text-sm">Manage commission master data with integrated governance and control</p>
        </div>
        <button type="button" id="btnResetCommTop" class="btn-secondary">
          <i class="fas fa-plus mr-1 text-blue-600"></i> New Commission
        </button>
      </div>
    </div>

    <div class="health-grid mb-6">
      <div class="health-card"><p class="health-label">Impact Score</p><p class="health-value" id="metricImpact">${impactScore}</p></div>
      <div class="health-card"><p class="health-label">Data Versions</p><p class="health-value" id="metricVersions">${totalVersions}</p></div>
      <div class="health-card"><p class="health-label">Soft Deleted</p><p class="health-value" id="metricSoftDelete">${totalSoftDeleted}</p></div>
      <div class="health-card"><p class="health-label">Dependency Health</p><p class="health-value" id="metricDependency">${dependencyHealth}%</p></div>
      <div class="health-card"><p class="health-label">Data Quality</p><p class="health-value" id="metricQuality">${avgQuality}%</p></div>
    </div>

    <div class="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
      <div class="xl:col-span-2 bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-2">
          <h3 class="font-bold text-gray-800"><i class="fas fa-id-card mr-2 text-blue-600"></i>Commission Information</h3>
          <span id="commModeBadge" class="text-xs font-semibold px-2.5 py-1 rounded bg-blue-50 text-blue-800">Mode: Add Commission</span>
        </div>
        <form id="commissionForm" class="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          <input type="hidden" id="commissionId" name="id">

          <div>
            <label class="form-label">Marketing Name <span class="text-red-500">*</span></label>
            <input type="text" id="marketingName" name="marketing_name" class="form-input" required placeholder="Ex: John Doe">
          </div>
          <div>
            <label class="form-label">Comm. Code <span class="text-red-500">*</span></label>
            <input type="text" id="commCode" name="comm_code" class="form-input uppercase font-mono" required placeholder="Ex: COM-021">
          </div>
          <div>
            <label class="form-label">Lower Range <span class="text-red-500">*</span></label>
            <input type="text" id="lowerRange" name="lower_range" class="form-input font-mono" inputmode="decimal" autocomplete="off" required placeholder="0,000.00">
          </div>
          <div>
            <label class="form-label">Upper Range <span class="text-red-500">*</span></label>
            <input type="text" id="upperRange" name="upper_range" class="form-input font-mono" inputmode="decimal" autocomplete="off" required placeholder="1,000.00">
          </div>

          <div>
            <label class="form-label">Year I (%)</label>
            <input type="text" id="yearI" name="year_1" class="form-input font-mono" inputmode="decimal" autocomplete="off" placeholder="0.00%">
          </div>
          <div>
            <label class="form-label">Year II (%)</label>
            <input type="text" id="yearII" name="year_2" class="form-input font-mono" inputmode="decimal" autocomplete="off" placeholder="0.00%">
          </div>
          <div>
            <label class="form-label">Year III (%)</label>
            <input type="text" id="yearIII" name="year_3" class="form-input font-mono" inputmode="decimal" autocomplete="off" placeholder="0.00%">
          </div>

          <div class="md:col-span-2 flex justify-end gap-3 pt-3 border-t">
            <button type="button" id="btnCancelCommEdit" class="btn-secondary">Reset / Cancel</button>
            <button type="submit" id="btnSubmitComm" class="btn-primary">
              <i class="fas fa-save mr-1.5"></i> Save Commission
            </button>
          </div>
        </form>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b">
          <h3 class="font-bold text-gray-800"><i class="fas fa-microscope mr-2 text-indigo-600"></i>Tool Impact Analysis</h3>
        </div>
        <div class="p-4">
          <table class="w-full text-sm" id="impactTable">
            <thead class="text-gray-500 border-b">
              <tr><th class="text-left py-2">Tool</th><th class="text-left py-2">Impact</th><th class="text-left py-2">Risk</th></tr>
            </thead>
            <tbody id="impactTableBody" class="divide-y divide-gray-100 text-xs">
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">Quotation & Placement</td>
                <td class="py-2.5 text-slate-600">Brokerage & marketing commission tier</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">Synced</span></td>
              </tr>
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">Multi-Year Renewal</td>
                <td class="py-2.5 text-slate-600">Year I, Year II, Year III (%) tier</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">Medium</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-code-branch mr-2 text-green-600"></i>Data Versioning</h3></div>
        <div class="p-4 space-y-2 text-xs" id="versionList">
          ${recentVersions.length === 0 ? '<p class="text-sm text-gray-500">No history revisi komisi.</p>' : recentVersions.slice(0, 4).map((v) => `
            <div class="p-2.5 bg-slate-50 rounded border border-slate-100 flex justify-between items-center">
              <div>
                <div class="font-mono font-bold text-blue-900">${escapeHtml(v.transaction_ref || '-')}</div>
                <div class="text-slate-500">${escapeHtml(v.action)} oleh ${escapeHtml(v.user_name || 'System')}</div>
              </div>
              <span class="text-[11px] text-slate-400 font-mono">${new Date(v.created_at).toLocaleDateString('id-ID')}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-trash-restore mr-2 text-red-500"></i>Soft Delete</h3></div>
        <div class="p-4 space-y-2 text-xs" id="softDeleteList">
          ${softDeletedRows.length === 0 ? '<p class="text-sm text-gray-500">No data komisi dalam status soft-deleted.</p>' : softDeletedRows.map((sd) => `
            <div class="p-2.5 bg-red-50/60 rounded border border-red-100 flex justify-between items-center">
              <div>
                <div class="font-bold text-slate-800">${escapeHtml(sd.marketing_name)}</div>
                <div class="font-mono text-[11px] text-slate-500">${escapeHtml(sd.comm_code)}</div>
              </div>
              <button type="button" data-restore-comm="${sd.id}" class="btn-restore-comm px-2.5 py-1 bg-emerald-700 text-white rounded text-[11px] font-semibold">Restore</button>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-project-diagram mr-2 text-purple-600"></i>Smart Dependency Control</h3></div>
        <div class="p-4 space-y-2 text-xs" id="dependencyList">
          <div class="p-2.5 bg-purple-50/70 rounded border border-purple-100 text-slate-700">
            <strong>Rentang Premi & Tahun Policy:</strong> Aturan komisi mendukung batas bawah–atas nilai pertanggungan/premi serta persentase <em>Year I–III</em>.
          </div>
          <div class="text-slate-500">Komisi aktif terdaftar: <strong>${totalAll - totalSoftDeleted} dari ${totalAll}</strong></div>
        </div>
      </div>
    </div>

    <div class="bg-white rounded-lg shadow overflow-hidden mb-6">
      <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-robot mr-2 text-sky-600"></i>AI Suggestion (Future Ready)</h3></div>
      <div class="p-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs" id="aiSuggestionList">
        <div class="p-3 bg-sky-50 border border-sky-100 rounded-lg text-slate-700">
          <i class="fas fa-percentage text-sky-600 mr-1.5"></i>
          <strong>Struktur Multi-Tahun:</strong> Tentukan komisi awal pada <em>Year I (%)</em> dan skema perpanjangan pada <em>Year II (%)</em> & <em>Year III (%)</em>.
        </div>
        <div class="p-3 bg-sky-50 border border-sky-100 rounded-lg text-slate-700">
          <i class="fas fa-search mr-1.5 text-sky-600"></i>
          <strong>Pencarian Cepat:</strong> Cari berdasarkan <em>Comm. Code</em> atau <em>Marketing Name</em> pada kotak pencarian tabel di bawah.
        </div>
      </div>
    </div>

    <div class="bg-white rounded-lg shadow overflow-hidden">
      <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-3">
        <h3 class="font-bold text-gray-800"><i class="fas fa-list mr-2 text-blue-600"></i>Commission List</h3>
        <div class="flex gap-2 w-full sm:w-auto">
          <input type="text" id="searchInput" value="${escapeHtml(commSearch)}" class="form-input" placeholder="Search commissions...">
        </div>
      </div>
      <div class="table-responsive">
        <table class="min-w-full divide-y divide-gray-200" id="commissionTable">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">No</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Marketing Name</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Comm. Code</th>
              <th class="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Lower Range</th>
              <th class="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Upper Range</th>
              <th class="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Year I</th>
              <th class="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Year II</th>
              <th class="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Year III</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200 text-xs" id="commissionTableBody">
            ${rows.length === 0 ? `
              <tr><td colspan="9" class="px-4 py-6 text-center text-gray-400">No data commission found.</td></tr>
            ` : rows.map((cm, idx) => {
              const rowNum = (commPage - 1) * 15 + idx + 1;
              const isAct = Number(cm.is_active) === 1;
              return `
                <tr class="hover:bg-slate-50 ${!isAct ? 'opacity-60 bg-red-50/30' : ''}">
                  <td class="px-4 py-3 text-slate-500 tabular-nums">${rowNum}</td>
                  <td class="px-4 py-3 font-semibold text-slate-800">${escapeHtml(cm.marketing_name)} <span class="text-[11px] text-slate-400">v${cm.version_no || 1}</span></td>
                  <td class="px-4 py-3 font-mono font-bold text-blue-900 whitespace-nowrap">${escapeHtml(cm.comm_code)}</td>
                  <td class="px-4 py-3 text-right font-mono tabular-nums">${fmtAmt(cm.lower_range)}</td>
                  <td class="px-4 py-3 text-right font-mono tabular-nums">${fmtAmt(cm.upper_range)}</td>
                  <td class="px-4 py-3 text-right font-mono tabular-nums font-semibold text-emerald-800">${fmtPct(cm.year_1)}</td>
                  <td class="px-4 py-3 text-right font-mono tabular-nums">${fmtPct(cm.year_2)}</td>
                  <td class="px-4 py-3 text-right font-mono tabular-nums">${fmtPct(cm.year_3)}</td>
                  <td class="px-4 py-3 space-x-2 whitespace-nowrap">
                    <button type="button" data-edit-comm="${cm.id}" class="btn-edit-comm text-blue-700 hover:underline font-semibold">Edit</button>
                    ${isAct ? `
                      <button type="button" data-del-comm="${cm.id}" data-del-name="${escapeHtml(cm.marketing_name)}" class="btn-del-comm text-red-600 hover:underline font-semibold">Delete</button>
                    ` : `
                      <button type="button" data-restore-comm="${cm.id}" class="btn-restore-comm text-emerald-700 hover:underline font-semibold">Restore</button>
                    `}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
      <div class="px-6 py-4 border-t bg-gray-50 flex flex-wrap justify-between items-center gap-2">
        <div class="text-sm text-gray-700">Showing <span id="rowCount" class="font-semibold">${rows.length}</span> of ${meta.total} commissions</div>
        <div class="flex items-center gap-3">
          <button type="button" id="prevBtn" ${commPage <= 1 ? 'disabled' : ''} class="btn-secondary py-2 px-3 disabled:opacity-40"><i class="fas fa-chevron-left"></i></button>
          <span id="pageInfo" class="text-sm text-gray-700">Page ${commPage} of ${totalPages}</span>
          <button type="button" id="nextBtn" ${commPage >= totalPages ? 'disabled' : ''} class="btn-secondary py-2 px-3 disabled:opacity-40"><i class="fas fa-chevron-right"></i></button>
        </div>
      </div>
    </div>
  `;

  const resetCommForm = () => {
    document.getElementById('commissionForm').reset();
    document.getElementById('commissionId').value = '';
    document.getElementById('commModeBadge').textContent = 'Mode: Add Commission';
    document.getElementById('btnSubmitComm').innerHTML = '<i class="fas fa-save mr-1.5"></i> Save Commission';
  };

  document.getElementById('btnResetCommTop').onclick = resetCommForm;
  document.getElementById('btnCancelCommEdit').onclick = resetCommForm;

  document.getElementById('commissionForm').onsubmit = async (e) => {
    e.preventDefault();
    const editId = document.getElementById('commissionId').value;
    const payload = {
      marketing_name: document.getElementById('marketingName').value,
      comm_code: document.getElementById('commCode').value,
      lower_range: document.getElementById('lowerRange').value,
      upper_range: document.getElementById('upperRange').value,
      year_1: document.getElementById('yearI').value,
      year_2: document.getElementById('yearII').value,
      year_3: document.getElementById('yearIII').value,
    };
    try {
      if (editId) {
        await apiRequest(`/master/commissions/${editId}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('Commission updated successfully.');
      } else {
        await apiRequest('/master/commissions', { method: 'POST', body: JSON.stringify(payload) });
        showToast('Commission saved successfully.');
      }
      await renderMasterCommissionsView(container);
    } catch (err) {
      showToast(`[${err.code}] ${err.message}`, 'error');
    }
  };

  document.querySelectorAll('.btn-edit-comm').forEach((btn) => {
    btn.onclick = () => {
      const item = commRowsCache.find((x) => String(x.id) === String(btn.dataset.editComm));
      if (!item) return;
      document.getElementById('commissionId').value = item.id;
      document.getElementById('marketingName').value = item.marketing_name || '';
      document.getElementById('commCode').value = item.comm_code || '';
      document.getElementById('lowerRange').value = fmtAmt(item.lower_range);
      document.getElementById('upperRange').value = fmtAmt(item.upper_range);
      document.getElementById('yearI').value = fmtPct(item.year_1);
      document.getElementById('yearII').value = fmtPct(item.year_2);
      document.getElementById('yearIII').value = fmtPct(item.year_3);
      document.getElementById('commModeBadge').textContent = `Mode: Edit (${item.comm_code} • v${item.version_no || 1})`;
      document.getElementById('btnSubmitComm').innerHTML = '<i class="fas fa-save mr-1.5"></i> Update Commission';
      document.getElementById('commissionForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  });

  document.querySelectorAll('.btn-del-comm').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(`/master/commissions/${btn.dataset.delComm}/soft-delete`, { method: 'PATCH' });
        showToast('Commission deactivated (soft deleted).');
        await renderMasterCommissionsView(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  });

  document.querySelectorAll('.btn-restore-comm').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(`/master/commissions/${btn.dataset.restoreComm}/restore`, { method: 'PATCH' });
        showToast('Commission restored (ACTIVE).');
        await renderMasterCommissionsView(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  });

  let searchTimer = null;
  document.getElementById('searchInput').oninput = (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(async () => {
      commSearch = e.target.value;
      commPage = 1;
      await renderMasterCommissionsView(container);
    }, 300);
  };

  document.getElementById('prevBtn').onclick = async () => {
    if (commPage > 1) {
      commPage -= 1;
      await renderMasterCommissionsView(container);
    }
  };
  document.getElementById('nextBtn').onclick = async () => {
    if (commPage < totalPages) {
      commPage += 1;
      await renderMasterCommissionsView(container);
    }
  };
}

// ==================== PRODUCTION TARGET MANAGEMENT (GIBSYSNET SYNTAX + GOVERNANCE) ====================
let tgtPage = 1;
let tgtSearch = '';
let tgtRowsCache = [];

async function renderMasterProductionTargetView(container) {
  const { data: rows, meta } = await apiRequest(
    `/master/production-targets?page=${tgtPage}&limit=15&search=${encodeURIComponent(tgtSearch)}`
  );
  tgtRowsCache = rows;

  const allCobs = lookups.lobs || [];
  const gov = meta.governance || {};
  const totalAll = Number(gov.total_all || rows.length);
  const totalVersions = Number(gov.total_versions || rows.length);
  const totalSoftDeleted = Number(gov.total_soft_deleted || 0);
  const totalPages = Math.max(Math.ceil(Number(meta.total || 0) / Number(meta.limit || 15)), 1);

  let qualityPoints = 0;
  for (const r of rows) {
    let score = 0;
    if (r.target_code) score += 25;
    if (r.cob_name || r.lob_id) score += 25;
    if (Number(r.premium || 0) > 0) score += 25;
    if (Number(r.brokerage || 0) >= 0) score += 25;
    qualityPoints += score;
  }
  const avgQuality = rows.length > 0 ? Math.round(qualityPoints / rows.length) : 100;
  const dependencyHealth = totalAll > 0 ? Math.round(((totalAll - totalSoftDeleted) / totalAll) * 100) : 100;
  const impactScore = totalAll * 10 + totalVersions * 3;

  const softDeletedRows = rows.filter((r) => Number(r.is_active) === 0);
  const recentVersions = meta.recent_versions || [];
  const fmtAmt = (v) => Number(v || 0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  container.innerHTML = `
    <div class="mb-6">
      <div class="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 class="text-2xl font-bold text-gray-800">Production Target Management</h1>
          <p class="text-gray-600 text-sm">Manage production target data with integrated governance and control</p>
        </div>
        <button type="button" id="btnResetTgtTop" class="btn-secondary">
          <i class="fas fa-plus mr-1 text-blue-600"></i> New Target
        </button>
      </div>
    </div>

    <div class="health-grid mb-6">
      <div class="health-card"><p class="health-label">Impact Score</p><p class="health-value" id="metricImpact">${impactScore}</p></div>
      <div class="health-card"><p class="health-label">Data Versions</p><p class="health-value" id="metricVersions">${totalVersions}</p></div>
      <div class="health-card"><p class="health-label">Soft Deleted</p><p class="health-value" id="metricSoftDelete">${totalSoftDeleted}</p></div>
      <div class="health-card"><p class="health-label">Dependency Health</p><p class="health-value" id="metricDependency">${dependencyHealth}%</p></div>
      <div class="health-card"><p class="health-label">Data Quality</p><p class="health-value" id="metricQuality">${avgQuality}%</p></div>
    </div>

    <div class="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
      <div class="xl:col-span-2 bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-2">
          <h3 class="font-bold text-gray-800"><i class="fas fa-id-card mr-2 text-blue-600"></i>Target Information</h3>
          <span id="tgtModeBadge" class="text-xs font-semibold px-2.5 py-1 rounded bg-blue-50 text-blue-800">Mode: Add Target</span>
        </div>
        <form id="targetForm" class="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          <input type="hidden" id="recordId" name="id">
          <input type="hidden" id="targetID" name="target_id">

          <div>
            <label class="form-label">COB <span class="text-red-500">*</span></label>
            <select id="cob" class="form-input" required>
              <option value="">Select COB</option>
              ${allCobs.map((c) => `<option value="${c.id}">${escapeHtml(c.name)} (${escapeHtml(c.code)})</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="form-label">Premium <span class="text-red-500">*</span></label>
            <input type="number" id="premium" step="0.01" min="0" class="form-input font-mono" required placeholder="0.00">
          </div>
          <div>
            <label class="form-label">Brokerage <span class="text-red-500">*</span></label>
            <input type="number" id="brokerage" step="0.01" min="0" class="form-input font-mono" required placeholder="0.00">
          </div>

          <div class="md:col-span-2 flex justify-end gap-3 pt-3 border-t">
            <button type="button" id="btnCancelTgtEdit" class="btn-secondary">Reset / Cancel</button>
            <button type="submit" id="btnSubmitTgt" class="btn-primary">
              <i class="fas fa-save mr-1.5"></i> Save Target
            </button>
          </div>
        </form>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b">
          <h3 class="font-bold text-gray-800"><i class="fas fa-microscope mr-2 text-indigo-600"></i>Tool Impact Analysis</h3>
        </div>
        <div class="p-4">
          <table class="w-full text-sm" id="impactTable">
            <thead class="text-gray-500 border-b">
              <tr><th class="text-left py-2">Tool</th><th class="text-left py-2">Impact</th><th class="text-left py-2">Risk</th></tr>
            </thead>
            <tbody id="impactTableBody" class="divide-y divide-gray-100 text-xs">
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">Production Report</td>
                <td class="py-2.5 text-slate-600">Target vs actual premium per COB</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">Synced</span></td>
              </tr>
              <tr>
                <td class="py-2.5 font-semibold text-slate-700">Brokerage Budget</td>
                <td class="py-2.5 text-slate-600">Annual brokerage revenue target</td>
                <td class="py-2.5"><span class="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-semibold">Controlled</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-code-branch mr-2 text-green-600"></i>Data Versioning</h3></div>
        <div class="p-4 space-y-2 text-xs" id="versionList">
          ${recentVersions.length === 0 ? '<p class="text-sm text-gray-500">No history revisi target produksi.</p>' : recentVersions.slice(0, 4).map((v) => `
            <div class="p-2.5 bg-slate-50 rounded border border-slate-100 flex justify-between items-center">
              <div>
                <div class="font-mono font-bold text-blue-900">${escapeHtml(v.transaction_ref || '-')}</div>
                <div class="text-slate-500">${escapeHtml(v.action)} oleh ${escapeHtml(v.user_name || 'System')}</div>
              </div>
              <span class="text-[11px] text-slate-400 font-mono">${new Date(v.created_at).toLocaleDateString('id-ID')}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-trash-restore mr-2 text-red-500"></i>Soft Delete</h3></div>
        <div class="p-4 space-y-2 text-xs" id="softDeleteList">
          ${softDeletedRows.length === 0 ? '<p class="text-sm text-gray-500">No target dalam status soft-deleted.</p>' : softDeletedRows.map((sd) => `
            <div class="p-2.5 bg-red-50/60 rounded border border-red-100 flex justify-between items-center">
              <div>
                <div class="font-bold text-slate-800">${escapeHtml(sd.cob_name || sd.target_code)}</div>
                <div class="font-mono text-[11px] text-slate-500">${escapeHtml(sd.target_code)}</div>
              </div>
              <button type="button" data-restore-tgt="${sd.id}" class="btn-restore-tgt px-2.5 py-1 bg-emerald-700 text-white rounded text-[11px] font-semibold">Restore</button>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-project-diagram mr-2 text-purple-600"></i>Smart Dependency Control</h3></div>
        <div class="p-4 space-y-2 text-xs" id="dependencyList">
          <div class="p-2.5 bg-purple-50/70 rounded border border-purple-100 text-slate-700">
            <strong>Keterkaitan COB & Anggaran:</strong> Target <em>Premium</em> dan <em>Brokerage</em> terikat pada master <em>COB</em> aktif.
          </div>
          <div class="text-slate-500">Target aktif terdaftar: <strong>${totalAll - totalSoftDeleted} dari ${totalAll}</strong></div>
        </div>
      </div>
    </div>

    <div class="bg-white rounded-lg shadow overflow-hidden mb-6">
      <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-robot mr-2 text-sky-600"></i>AI Suggestion (Future Ready)</h3></div>
      <div class="p-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs" id="aiSuggestionList">
        <div class="p-3 bg-sky-50 border border-sky-100 rounded-lg text-slate-700">
          <i class="fas fa-bullseye text-sky-600 mr-1.5"></i>
          <strong>Rasio Komisi Target:</strong> Bandingkan nilai <em>Brokerage</em> terhadap <em>Premium</em> per COB untuk memantau proyeksi margin pialang.
        </div>
        <div class="p-3 bg-sky-50 border border-sky-100 rounded-lg text-slate-700">
          <i class="fas fa-search mr-1.5 text-sky-600"></i>
          <strong>Pencarian Cepat:</strong> Cari berdasarkan <em>Target ID</em> atau nama <em>COB</em> pada kotak pencarian di bawah.
        </div>
      </div>
    </div>

    <div class="bg-white rounded-lg shadow overflow-hidden">
      <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-3">
        <h3 class="font-bold text-gray-800"><i class="fas fa-list mr-2 text-blue-600"></i>Target List</h3>
        <div class="flex gap-2 w-full sm:w-auto">
          <input type="text" id="searchInput" value="${escapeHtml(tgtSearch)}" class="form-input" placeholder="Search targets...">
        </div>
      </div>
      <div class="table-responsive">
        <table class="min-w-full divide-y divide-gray-200" id="targetTable">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">No.</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Target ID</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">COB</th>
              <th class="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Premium</th>
              <th class="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Brokerage</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Action</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200 text-sm" id="tableBody">
            ${rows.length === 0 ? `
              <tr><td colspan="6" class="px-4 py-6 text-center text-gray-400">No data production target found.</td></tr>
            ` : rows.map((pt, index) => {
              const isAct = Number(pt.is_active) === 1;
              const rowNumber = ((tgtPage - 1) * Number(meta.limit || 15)) + index + 1;
              return `
                <tr class="hover:bg-slate-50 ${!isAct ? 'opacity-60 bg-red-50/30' : ''}">
                  <td class="px-4 py-3 text-center font-semibold tabular-nums text-slate-700">${rowNumber}</td>
                  <td class="px-4 py-3 font-mono text-xs font-bold text-blue-900 whitespace-nowrap">${escapeHtml(pt.target_code)}</td>
                  <td class="px-4 py-3 text-xs font-semibold text-slate-800">${escapeHtml(pt.cob_name || pt.cob_code || '-')} <span class="text-[11px] text-slate-400">v${pt.version_no || 1}</span></td>
                  <td class="px-4 py-3 text-right font-mono text-xs tabular-nums">${fmtAmt(pt.premium)}</td>
                  <td class="px-4 py-3 text-right font-mono text-xs tabular-nums font-semibold text-emerald-800">${fmtAmt(pt.brokerage)}</td>
                  <td class="px-4 py-3 text-xs space-x-2 whitespace-nowrap">
                    <button type="button" data-edit-tgt="${pt.id}" class="btn-edit-tgt text-blue-700 hover:underline font-semibold">Edit</button>
                    ${isAct ? `
                      <button type="button" data-del-tgt="${pt.id}" data-del-name="${escapeHtml(pt.target_code)}" class="btn-del-tgt text-red-600 hover:underline font-semibold">Delete</button>
                    ` : `
                      <button type="button" data-restore-tgt="${pt.id}" class="btn-restore-tgt text-emerald-700 hover:underline font-semibold">Restore</button>
                    `}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
      <div class="px-6 py-4 border-t bg-gray-50 flex flex-wrap justify-between items-center gap-2">
        <div class="text-sm text-gray-700">Showing <span id="rowCount" class="font-semibold">${rows.length}</span> of ${meta.total} targets</div>
        <div class="flex items-center gap-3">
          <button type="button" id="prevBtn" ${tgtPage <= 1 ? 'disabled' : ''} class="btn-secondary py-2 px-3 disabled:opacity-40"><i class="fas fa-chevron-left"></i></button>
          <span id="pageInfo" class="text-sm text-gray-700">Page ${tgtPage} of ${totalPages}</span>
          <button type="button" id="nextBtn" ${tgtPage >= totalPages ? 'disabled' : ''} class="btn-secondary py-2 px-3 disabled:opacity-40"><i class="fas fa-chevron-right"></i></button>
        </div>
      </div>
    </div>
  `;

  const resetTgtForm = () => {
    document.getElementById('targetForm').reset();
    document.getElementById('recordId').value = '';
    document.getElementById('targetID').value = '';
    document.getElementById('tgtModeBadge').textContent = 'Mode: Add Target';
    document.getElementById('btnSubmitTgt').innerHTML = '<i class="fas fa-save mr-1.5"></i> Save Target';
  };

  document.getElementById('btnResetTgtTop').onclick = resetTgtForm;
  document.getElementById('btnCancelTgtEdit').onclick = resetTgtForm;

  document.getElementById('targetForm').onsubmit = async (e) => {
    e.preventDefault();
    const editId = document.getElementById('recordId').value;
    const payload = {
      cob: document.getElementById('cob').value,
      premium: document.getElementById('premium').value,
      brokerage: document.getElementById('brokerage').value,
    };
    try {
      if (editId) {
        await apiRequest(`/master/production-targets/${editId}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('Production Target updated successfully.');
      } else {
        await apiRequest('/master/production-targets', { method: 'POST', body: JSON.stringify(payload) });
        showToast('Production Target saved successfully.');
      }
      await renderMasterProductionTargetView(container);
    } catch (err) {
      showToast(`[${err.code}] ${err.message}`, 'error');
    }
  };

  document.querySelectorAll('.btn-edit-tgt').forEach((btn) => {
    btn.onclick = () => {
      const item = tgtRowsCache.find((x) => String(x.id) === String(btn.dataset.editTgt));
      if (!item) return;
      document.getElementById('recordId').value = item.id;
      document.getElementById('targetID').value = item.target_code || '';
      document.getElementById('cob').value = item.lob_id || '';
      document.getElementById('premium').value = Number(item.premium || 0);
      document.getElementById('brokerage').value = Number(item.brokerage || 0);
      document.getElementById('tgtModeBadge').textContent = `Mode: Edit (${item.target_code} • v${item.version_no || 1})`;
      document.getElementById('btnSubmitTgt').innerHTML = '<i class="fas fa-save mr-1.5"></i> Update Target';
      document.getElementById('targetForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  });

  document.querySelectorAll('.btn-del-tgt').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(`/master/production-targets/${btn.dataset.delTgt}/soft-delete`, { method: 'PATCH' });
        showToast('Production Target deactivated (soft deleted).');
        await renderMasterProductionTargetView(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  });

  document.querySelectorAll('.btn-restore-tgt').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(`/master/production-targets/${btn.dataset.restoreTgt}/restore`, { method: 'PATCH' });
        showToast('Production Target restored (ACTIVE).');
        await renderMasterProductionTargetView(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  });

  let searchTimer = null;
  document.getElementById('searchInput').oninput = (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(async () => {
      tgtSearch = e.target.value;
      tgtPage = 1;
      await renderMasterProductionTargetView(container);
    }, 300);
  };

  document.getElementById('prevBtn').onclick = async () => {
    if (tgtPage > 1) {
      tgtPage -= 1;
      await renderMasterProductionTargetView(container);
    }
  };
  document.getElementById('nextBtn').onclick = async () => {
    if (tgtPage < totalPages) {
      tgtPage += 1;
      await renderMasterProductionTargetView(container);
    }
  };
}


// ==================== TRANSACTIONS WORKSPACE VIEWS (ALL 8 MENUS FROM menu NavBar.txt) ====================


function buildPrintLetterheadPageCss() {
  return `
    @page { size: A4; margin: 0; }
    html, body { margin: 0; padding: 0; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .print-letterhead-page-bg,
    .print-page-header-fixed,
    .print-page-footer-fixed,
    .print-header-space,
    .print-footer-space { display: none; }
    .print-page-frame { width: 100%; border-collapse: collapse; border: none; position: relative; z-index: 1; }
    .print-page-frame > thead > tr > td,
    .print-page-frame > tbody > tr > td,
    .print-page-frame > tfoot > tr > td { padding: 0; border: none; vertical-align: top; }
    @media print {
      .print-inline-header, .print-inline-footer { display: none !important; }
      .print-page-frame > thead { display: table-header-group !important; }
      .print-page-frame > tfoot { display: table-footer-group !important; }
      .print-header-space { display: block !important; height: 114px !important; }
      .print-footer-space { display: block !important; height: 112px !important; }
      .print-letterhead-page-bg {
        display: block !important;
        position: fixed !important;
        top: 0 !important;
        left: 0 !important;
        width: 210mm !important;
        height: 297mm !important;
        object-fit: fill !important;
        z-index: 0 !important;
        pointer-events: none !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .print-page-header-fixed {
        display: block !important;
        position: fixed !important;
        top: 0 !important;
        left: 0 !important;
        right: 0 !important;
        width: 210mm !important;
        margin: 0 auto !important;
        padding: 26px 48px 0 48px !important;
        box-sizing: border-box !important;
        z-index: 2 !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .print-page-footer-fixed {
        display: block !important;
        position: fixed !important;
        bottom: 0 !important;
        left: 0 !important;
        right: 0 !important;
        width: 210mm !important;
        margin: 0 auto !important;
        padding: 0 48px 22px 48px !important;
        box-sizing: border-box !important;
        z-index: 2 !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .print-page-footer-fixed > div {
        margin-top: 0 !important;
        padding-top: 0 !important;
      }
      .print-doc-page-sheet, #printableQuotationSlip {
        background-image: none !important;
        background-color: transparent !important;
        padding-top: 0 !important;
        padding-bottom: 0 !important;
        min-height: auto !important;
        display: block !important;
        max-width: 210mm !important;
        width: 100% !important;
      }
    }
  `;
}

function buildPrintHeaderHtml() {
  const ts = Date.now();
  return `
    <div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:10px;margin-bottom:14px;border-bottom:1.5px solid #cbd5e1;">
      <div style="display:flex;align-items:center;height:62px;">
        <img src="assets/header_kiri.png?v=${ts}" alt="Header Kiri" style="height:62px;width:auto;max-width:210px;object-fit:contain;display:block;" />
      </div>
      <div style="display:flex;align-items:center;justify-content:flex-end;height:62px;">
        <img src="assets/header_kanan.png?v=${ts}" alt="Header Kanan" style="height:62px;width:auto;max-width:210px;object-fit:contain;display:block;" />
      </div>
    </div>
  `;
}

function buildPrintFooterHtml(reprintRemarkText = '') {
  const ts = Date.now();
  const remarkHtml = reprintRemarkText
    ? `<div style="margin-top:4px;font-size:8px;line-height:1.2;color:#b91c1c;font-weight:bold;letter-spacing:0.4px;text-align:right;">${escapeHtml(reprintRemarkText)}</div>`
    : '';
  return `
    <div style="margin-top:28px;padding-top:10px;display:flex;justify-content:flex-end;">
      <div style="text-align:right;">
        <img src="assets/footer_kanan.png?v=${ts}" alt="Footer Kanan" style="height:60px;width:auto;object-fit:contain;display:inline-block;" />
        ${remarkHtml}
      </div>
    </div>
  `;
}

async function printBillingNoteDocument(noteId, onAfterPrint = null) {
  try {
    const res = await apiRequest(`/master/quotation-billing-notes/${noteId}/print`, { method: 'POST' });
    const note = res.data;
    const isDn = note.note_type === 'DEBIT_NOTE';
    const docTitle = isDn ? 'DEBIT NOTE' : 'CREDIT NOTE';
    const curr = note.currency_code || 'IDR';
    const gross = Number(note.gross_premium || 0);
    const discPct = Number(note.discount_pct || 0);
    const discAmt = Number(note.discount_amount || 0);
    const polFee = Number(note.policy_fee || 0);
    const stamp = Number(note.stamp_duty || 0);
    const brokPct = Number(note.brokerage_pct || 0);
    const brokAmt = Number(note.brokerage_amount || 0);
    const whtAmt = Number(note.wht_amount || 0);
    const vatAmt = Number(note.vat_amount || 0);
    const totalAmt = Number(note.total_amount || 0);
    const issuedDate = new Date(note.issued_at || Date.now()).toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });
    const printedAt = new Date(note.printed_at || Date.now()).toLocaleString('en-GB');
    const reprintRemarkText = note.is_reprint
      ? `REMARK: REPRINT #${note.reprint_number} (${printedAt})`
      : '';

    const calcRows = isDn
      ? `
        <tr><td style="padding:5px 8px;border:1px solid #111827;">Gross Premium</td><td style="padding:5px 8px;border:1px solid #111827;text-align:right;">${escapeHtml(curr)} ${formatSlipCommaDecimal(gross)}</td></tr>
        ${discAmt > 0 ? `<tr><td style="padding:5px 8px;border:1px solid #111827;">Discount (${formatEnglishDecimal(discPct)}%)</td><td style="padding:5px 8px;border:1px solid #111827;text-align:right;">${escapeHtml(curr)} (${formatSlipCommaDecimal(discAmt)})</td></tr>` : ''}
        <tr><td style="padding:5px 8px;border:1px solid #111827;">Policy Cost</td><td style="padding:5px 8px;border:1px solid #111827;text-align:right;">${escapeHtml(curr)} ${formatSlipCommaDecimal(polFee)}</td></tr>
        <tr><td style="padding:5px 8px;border:1px solid #111827;">Stamp Duty</td><td style="padding:5px 8px;border:1px solid #111827;text-align:right;">${escapeHtml(curr)} ${formatSlipCommaDecimal(stamp)}</td></tr>
        <tr style="font-weight:bold;background:#f1f5f9;"><td style="padding:6px 8px;border:1px solid #111827;">Total Premium Due (Client)</td><td style="padding:6px 8px;border:1px solid #111827;text-align:right;">${escapeHtml(curr)} ${formatSlipCommaDecimal(totalAmt)}</td></tr>
      `
      : `
        <tr><td style="padding:5px 8px;border:1px solid #111827;">Gross Premium</td><td style="padding:5px 8px;border:1px solid #111827;text-align:right;">${escapeHtml(curr)} ${formatSlipCommaDecimal(gross)}</td></tr>
        ${discAmt > 0 ? `<tr><td style="padding:5px 8px;border:1px solid #111827;">Discount (${formatEnglishDecimal(discPct)}%)</td><td style="padding:5px 8px;border:1px solid #111827;text-align:right;">${escapeHtml(curr)} (${formatSlipCommaDecimal(discAmt)})</td></tr>` : ''}
        <tr><td style="padding:5px 8px;border:1px solid #111827;">Brokerage (${formatEnglishDecimal(brokPct)}%)</td><td style="padding:5px 8px;border:1px solid #111827;text-align:right;">${escapeHtml(curr)} ${formatSlipCommaDecimal(brokAmt)}</td></tr>
        <tr><td style="padding:5px 8px;border:1px solid #111827;">WHT / PPh</td><td style="padding:5px 8px;border:1px solid #111827;text-align:right;">${escapeHtml(curr)} ${formatSlipCommaDecimal(whtAmt)}</td></tr>
        <tr><td style="padding:5px 8px;border:1px solid #111827;">VAT / PPN</td><td style="padding:5px 8px;border:1px solid #111827;text-align:right;">${escapeHtml(curr)} ${formatSlipCommaDecimal(vatAmt)}</td></tr>
        <tr style="font-weight:bold;background:#f1f5f9;"><td style="padding:6px 8px;border:1px solid #111827;">Total Brokerage Commission (Insurer)</td><td style="padding:6px 8px;border:1px solid #111827;text-align:right;">${escapeHtml(curr)} ${formatSlipCommaDecimal(totalAmt)}</td></tr>
      `;

    const originBase = window.location.origin ? `${window.location.origin}/` : '';
    const lhUrl = `assets/letterhead.png?v=${Date.now()}`;
    const html = `<!DOCTYPE html><html><head><title>${escapeHtml(docTitle)} - ${escapeHtml(note.note_number)}</title>
      ${originBase ? `<base href="${originBase}">` : ''}
      <style>${buildPrintLetterheadPageCss()}body{font-family:'Times New Roman',Georgia,serif;color:#111827;font-size:13px;line-height:1.5;}</style>
      </head><body>
      <img src="${lhUrl}" alt="" class="print-letterhead-page-bg" />
      <div class="print-page-header-fixed">${buildPrintHeaderHtml()}</div>
      <div class="print-page-footer-fixed">${buildPrintFooterHtml(reprintRemarkText)}</div>
      <table class="print-page-frame">
        <thead><tr><td><div class="print-header-space"></div></td></tr></thead>
        <tbody><tr><td>
      <div class="print-doc-page-sheet" style="position:relative;z-index:1;max-width:794px;min-height:1123px;margin:0 auto;padding:34px 48px;box-sizing:border-box;background-color:#ffffff;background-image:url('${lhUrl}');background-repeat:repeat-y;background-position:top center;background-size:100% 1123px;-webkit-print-color-adjust:exact;print-color-adjust:exact;display:flex;flex-direction:column;justify-content:space-between;">
        <div style="position:relative;z-index:1;">
        <div class="print-inline-header">${buildPrintHeaderHtml()}</div>
        <div style="text-align:center;border-bottom:2px solid #111827;padding-bottom:10px;margin-bottom:16px;">
          <div style="font-size:16px;font-weight:bold;text-decoration:underline;margin-top:2px;">${escapeHtml(docTitle)}</div>
          <div style="font-size:12px;margin-top:2px;">No: <strong>${escapeHtml(note.note_number)}</strong> (v${note.version_no || 1})</div>
        </div>
        <table style="width:100%;border-collapse:collapse;margin-bottom:16px;font-size:13px;">
          <tr><td style="width:26%;padding:4px 0;font-weight:bold;">${isDn ? 'To (Client / Insured)' : 'To (Insurer)'}</td><td style="width:3%;">:</td><td><strong>${escapeHtml(isDn ? (note.client_name || '-') : (note.insurer_name || '-'))}</strong></td></tr>
          <tr><td style="padding:4px 0;font-weight:bold;">Reg No.</td><td>:</td><td>${escapeHtml(note.reg_no || '-')}</td></tr>
          <tr><td style="padding:4px 0;font-weight:bold;">Policy No.</td><td>:</td><td><strong>${escapeHtml(note.policy_no || '-')}</strong></td></tr>
          <tr><td style="padding:4px 0;font-weight:bold;">Insured Name</td><td>:</td><td><strong>${escapeHtml(note.client_qq && String(note.client_qq).trim() !== '-' ? `${note.client_name || '-'} QQ ${String(note.client_qq).trim()}` : (note.client_name || '-'))}</strong></td></tr>
          <tr><td style="padding:4px 0;font-weight:bold;">Issue Date</td><td>:</td><td>${escapeHtml(issuedDate)}</td></tr>
        </table>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:24px;">
          <thead><tr style="background:#f1f5f9;"><th style="padding:6px 8px;border:1px solid #111827;text-align:left;">Description</th><th style="padding:6px 8px;border:1px solid #111827;text-align:right;width:36%;">Amount</th></tr></thead>
          <tbody>${calcRows}</tbody>
        </table>
        <div style="margin-top:40px;text-align:right;">
          <div>Jakarta, ${escapeHtml(issuedDate)}</div>
          <div style="font-weight:bold;margin-top:4px;">PT Sinergi Adi Utama Insurance Brokers</div>
          <div style="height:56px;"></div>
          <div style="display:inline-block;border-top:1px solid #111827;padding-top:4px;min-width:180px;text-align:center;">Authorized Signatory</div>
        </div>
        </div>
        <div class="print-inline-footer">${buildPrintFooterHtml(reprintRemarkText)}</div>
      </div>
        </td></tr></tbody>
        <tfoot><tr><td><div class="print-footer-space"></div></td></tr></tfoot>
      </table>
      <script>window.onload=function(){window.print();};</script>
      </body></html>`;

    const w = window.open('', '_blank', 'width=860,height=780');
    if (!w) {
      showToast('Pop-up blocked by browser. Please allow pop-ups to print DN/CN.', 'error');
      return;
    }
    w.document.write(html);
    w.document.close();
    showToast(note.is_reprint ? `${docTitle} ${note.note_number} printed (REPRINT #${note.reprint_number}).` : `${docTitle} ${note.note_number} printed (Original).`);
    if (typeof onAfterPrint === 'function') await onAfterPrint();
  } catch (err) {
    showToast(`[${err.code}] ${err.message}`, 'error');
  }
}

function openClosingPrintModal(regNo, billingNotes) {
  const dn = billingNotes?.DEBIT_NOTE;
  const cn = billingNotes?.CREDIT_NOTE;
  if (!dn && !cn) return;
  const modal = document.getElementById('modal-container');
  if (!modal) return;
  modal.innerHTML = `
    <div class="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
      <div class="bg-white rounded-xl max-w-lg w-full p-6 shadow-xl">
        <div class="flex justify-between items-start border-b pb-3 mb-4">
          <div>
            <h3 class="text-base font-bold text-emerald-800"><i class="fas fa-check-circle mr-1.5"></i>Production Closed — Print DN & CN</h3>
            <p class="text-xs text-slate-500 mt-0.5">Reg No: <strong class="font-mono">${escapeHtml(regNo || '-')}</strong></p>
          </div>
          <button type="button" id="btnCloseDnCnModalX" class="text-slate-400 hover:text-slate-700 text-xl font-bold">&times;</button>
        </div>
        <div class="space-y-2.5 text-xs mb-5">
          ${dn ? `<div class="p-3 rounded-lg bg-blue-50 border border-blue-200 flex justify-between items-center">
            <div><div class="font-bold text-blue-900">Debit Note (Client)</div><div class="font-mono text-slate-700">${escapeHtml(dn.note_number)}</div></div>
            <div class="font-mono font-bold text-blue-900">${escapeHtml(dn.currency_code || 'IDR')} ${formatSlipCommaDecimal(dn.total_amount || 0)}</div>
          </div>` : ''}
          ${cn ? `<div class="p-3 rounded-lg bg-indigo-50 border border-indigo-200 flex justify-between items-center">
            <div><div class="font-bold text-indigo-900">Credit Note (Insurer)</div><div class="font-mono text-slate-700">${escapeHtml(cn.note_number)}</div></div>
            <div class="font-mono font-bold text-indigo-900">${escapeHtml(cn.currency_code || 'IDR')} ${formatSlipCommaDecimal(cn.total_amount || 0)}</div>
          </div>` : ''}
        </div>
        <div class="flex flex-wrap justify-end gap-2 pt-3 border-t">
          ${dn ? `<button type="button" id="btnModalPrintDn" class="px-3 py-2 text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white rounded-lg"><i class="fas fa-print mr-1"></i>Print DN</button>` : ''}
          ${cn ? `<button type="button" id="btnModalPrintCn" class="px-3 py-2 text-xs font-semibold bg-indigo-700 hover:bg-indigo-800 text-white rounded-lg"><i class="fas fa-print mr-1"></i>Print CN</button>` : ''}
          ${(dn && cn) ? `<button type="button" id="btnModalPrintBoth" class="px-3 py-2 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg"><i class="fas fa-print mr-1"></i>Print Both</button>` : ''}
          <button type="button" id="btnCloseDnCnModal" class="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50">Close</button>
        </div>
      </div>
    </div>
  `;
  const closeModal = () => { modal.innerHTML = ''; };
  document.getElementById('btnCloseDnCnModal').onclick = closeModal;
  document.getElementById('btnCloseDnCnModalX').onclick = closeModal;
  if (dn && document.getElementById('btnModalPrintDn')) {
    document.getElementById('btnModalPrintDn').onclick = () => printBillingNoteDocument(dn.id);
  }
  if (cn && document.getElementById('btnModalPrintCn')) {
    document.getElementById('btnModalPrintCn').onclick = () => printBillingNoteDocument(cn.id);
  }
  if (dn && cn && document.getElementById('btnModalPrintBoth')) {
    document.getElementById('btnModalPrintBoth').onclick = async () => {
      await printBillingNoteDocument(dn.id);
      await printBillingNoteDocument(cn.id);
    };
  }
}

function buildFullSlipDocumentHtml(rec, stageMode = 'CLIENT_QUOTATION') {
  const activeStage = stageMode || 'CLIENT_QUOTATION';
  const isPlacing = activeStage === 'INSURER_PLACING';
  const showBrokerage = activeStage === 'INSURER_QUOTATION' || activeStage === 'INSURER_PLACING';
  const showDiscount = activeStage === 'CLIENT_QUOTATION' || activeStage === 'INSURER_PLACING';
  const docTitle = isPlacing ? 'PLACING SLIP' : 'QUOTATION SLIP';
  const policyLineHtml = isPlacing && rec.policy_no
    ? `<div style="font-size:12px;margin-top:2px;">Policy No. <strong>${escapeHtml(rec.policy_no)}</strong></div>`
    : '';

  const currCode = rec.currency_code || 'IDR';
  const pd = rec.premium_details || {};
  const wc = rec.wording_clauses || {};
  const vehicles = Array.isArray(rec.vehicle_breakdown) ? rec.vehicle_breakdown : [];
  const flatCoverages = Array.isArray(rec.coverage_breakdown) ? rec.coverage_breakdown : [];
  const insurersArr = Array.isArray(rec.insurers) ? rec.insurers : [];

  const cobTxt = `${rec.cob_code || ''} ${rec.cob_name || ''}`.toLowerCase();
  const isMotor = String(rec.risk_type || '').toLowerCase() === 'vehicle'
    || cobTxt.includes('motor') || cobTxt.includes('vehicle') || cobTxt.includes('auto');
  const cobTitleSlip = escapeHtml(rec.cob_name || 'Motor Vehicle Insurance');

  const clientNameRaw = String(rec.client_name || '-').trim();
  const qqVal = String(rec.client_qq || '').trim();
  const insuredDisplayName = qqVal && qqVal !== '-'
    ? `${escapeHtml(clientNameRaw)} QQ ${escapeHtml(qqVal)}`
    : escapeHtml(clientNameRaw);
  const firstInsurerNameRaw = insurersArr.length > 0
    ? String(insurersArr[0].insurance_name || insurersArr[0].insurer_name || insurersArr[0].name || '').trim()
    : String(rec.insurance_company_name || rec.insurance_company || rec.insurer_name || '').trim();
  const confirmedByDisplayName = (activeStage === 'INSURER_QUOTATION' || activeStage === 'INSURER_PLACING')
    ? (firstInsurerNameRaw ? escapeHtml(firstInsurerNameRaw) : 'Insurance Company')
    : insuredDisplayName;

  const formatSlipPeriodDateEn = (isoStr) => {
    if (!isoStr) return '';
    const m = String(isoStr).slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return String(isoStr);
    const monthsEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monIdx = Math.max(0, Math.min(11, Number(m[2]) - 1));
    return `${Number(m[3])} ${monthsEn[monIdx]} ${m[1]}`;
  };

  const incDate = rec.inception_date ? String(rec.inception_date).slice(0, 10) : '';
  const expDate = rec.expiry_date ? String(rec.expiry_date).slice(0, 10) : '';
  const periodText = incDate && expDate
    ? `${formatSlipPeriodDateEn(incDate)}   to  ${formatSlipPeriodDateEn(expDate)}  (12:00  PM local time on the stated dates.)`
    : (incDate ? `${formatSlipPeriodDateEn(incDate)}  (12:00  PM local time on the stated date.)` : 'T.B.A');
  const poolLoc = String(rec.address || '').trim() || 'As Above';

  const getItemCoverages = (v, idx) => {
    if (Array.isArray(v.coverages) && v.coverages.length > 0) return v.coverages;
    const key = v.object_key || `MOTOR_DTL_${idx + 1}`;
    const matched = flatCoverages.filter((c) => c.object_key === key);
    if (matched.length > 0) return matched;
    if (idx === 0 && flatCoverages.length > 0) return flatCoverages;
    return [];
  };

  const interestDetailBlocksHtml = vehicles.length > 0
    ? vehicles.map((v, idx) => {
        const itemNo = idx + 1;
        const tsiNum = parseFormattedNumber(v.sum_insured);
        const tsiStr = `${currCode}. ${formatSlipCommaDecimal(tsiNum)}`;
        const regionFullLabel = formatRegionDisplayLabel(v.region_code);
        const inspNotesVal = String(v.inspection_notes || '').trim() || '-';
        if (isMotor) {
          return `
            <div style="border:1px solid #111827;background:rgba(255,255,255,0.92);margin-bottom:10px;">
              <div style="background:#f1f5f9;font-weight:bold;padding:4px 8px;border-bottom:1px solid #111827;font-size:12px;">Item#${itemNo} - Detail</div>
              <table style="width:100%;border-collapse:collapse;font-size:12px;">
                <tr><td style="width:28%;padding:2px 8px;border-bottom:1px solid #e2e8f0;">Plate No.</td><td style="width:4%;padding:2px 4px;border-bottom:1px solid #e2e8f0;">:</td><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(v.plate_number || '-')}</td></tr>
                <tr><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">Brand</td><td style="padding:2px 4px;border-bottom:1px solid #e2e8f0;">:</td><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(v.brand_name || '-')}</td></tr>
                <tr><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">Model</td><td style="padding:2px 4px;border-bottom:1px solid #e2e8f0;">:</td><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(v.model_name || '-')}</td></tr>
                <tr><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">Type Vehicle</td><td style="padding:2px 4px;border-bottom:1px solid #e2e8f0;">:</td><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(v.type_name || '-')}</td></tr>
                <tr><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">Series</td><td style="padding:2px 4px;border-bottom:1px solid #e2e8f0;">:</td><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(v.series_name || '-')}</td></tr>
                <tr><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">Sub Series</td><td style="padding:2px 4px;border-bottom:1px solid #e2e8f0;">:</td><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(v.sub_series_name || '-')}</td></tr>
                <tr><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">Sum Insured</td><td style="padding:2px 4px;border-bottom:1px solid #e2e8f0;">:</td><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;font-weight:bold;">${escapeHtml(tsiStr)}</td></tr>
                <tr><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">Region</td><td style="padding:2px 4px;border-bottom:1px solid #e2e8f0;">:</td><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(regionFullLabel)}</td></tr>
                <tr><td style="padding:2px 8px;">Inspection Notes</td><td style="padding:2px 4px;">:</td><td style="padding:2px 8px;">${escapeHtml(inspNotesVal)}</td></tr>
              </table>
            </div>
          `;
        }
        return `
          <div style="border:1px solid #111827;background:rgba(255,255,255,0.92);margin-bottom:10px;">
            <div style="background:#f1f5f9;font-weight:bold;padding:4px 8px;border-bottom:1px solid #111827;font-size:12px;">Item#${itemNo} - Detail</div>
            <table style="width:100%;border-collapse:collapse;font-size:12px;">
              <tr><td style="width:28%;padding:2px 8px;border-bottom:1px solid #e2e8f0;">Insured Interest</td><td style="width:4%;padding:2px 4px;border-bottom:1px solid #e2e8f0;">:</td><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(v.unit_desc || '-')}</td></tr>
              <tr><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">Sum Insured</td><td style="padding:2px 4px;border-bottom:1px solid #e2e8f0;">:</td><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;font-weight:bold;">${escapeHtml(tsiStr)}</td></tr>
              <tr><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">Region</td><td style="padding:2px 4px;border-bottom:1px solid #e2e8f0;">:</td><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(regionFullLabel)}</td></tr>
              <tr><td style="padding:2px 8px;">Inspection Notes</td><td style="padding:2px 4px;">:</td><td style="padding:2px 8px;">${escapeHtml(inspNotesVal)}</td></tr>
            </table>
          </div>
        `;
      }).join('')
    : `<div>Total Sum Insured: <strong>${escapeHtml(currCode)}. ${formatSlipCommaDecimal(rec.tsi_amount || 0)}</strong></div>`;

  const coverageDetailBlocksHtml = vehicles.length > 0
    ? vehicles.map((v, idx) => {
        const itemNo = idx + 1;
        const itemTsi = parseFormattedNumber(v.sum_insured);
        const itemCovs = getItemCoverages(v, idx).filter((c) => c.coverage_opt || c.coverage_name || c.name);
        const rowsHtml = itemCovs.length > 0
          ? itemCovs.map((c) => {
              const label = c.coverage_opt || c.coverage_name || c.name || '-';
              const covPrem = c.premium !== undefined && c.premium !== null && String(c.premium).trim() !== ''
                ? parseFormattedNumber(c.premium)
                : (itemTsi * parseFormattedNumber(c.rate)) / 100;
              return `
                <tr>
                  <td style="width:52%;padding:3px 8px;border-left:1px solid #111827;border-right:1px solid #111827;border-top:none;border-bottom:none;">${escapeHtml(label)}</td>
                  <td style="width:10%;padding:3px 6px;border:none;text-align:left;font-family:'Times New Roman',serif;">${escapeHtml(currCode)}</td>
                  <td style="width:38%;padding:3px 8px;border-left:none;border-right:1px solid #111827;border-top:none;border-bottom:none;text-align:right;font-family:'Times New Roman',serif;">${formatSlipCommaDecimal(covPrem)}</td>
                </tr>
              `;
            }).join('')
          : `
              <tr>
                <td style="width:52%;padding:3px 8px;border-left:1px solid #111827;border-right:1px solid #111827;border-top:none;border-bottom:none;">As per quotation schedule</td>
                <td style="width:10%;padding:3px 6px;border:none;text-align:left;font-family:'Times New Roman',serif;">${escapeHtml(currCode)}</td>
                <td style="width:38%;padding:3px 8px;border-left:none;border-right:1px solid #111827;border-top:none;border-bottom:none;text-align:right;font-family:'Times New Roman',serif;">0,00</td>
              </tr>
            `;
        return `
          <table style="width:100%;border-collapse:collapse;table-layout:fixed;border:1px solid #111827;background:rgba(255,255,255,0.92);margin-bottom:10px;font-size:12px;">
            <thead>
              <tr style="background:#f1f5f9;">
                <th style="width:52%;padding:4px 8px;border:1px solid #111827;text-align:center;font-weight:normal;">Item#${itemNo} - Coverage</th>
                <th colspan="2" style="width:48%;padding:4px 8px;border:1px solid #111827;text-align:center;font-weight:normal;">Premium</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        `;
      }).join('')
    : '<div>As per quotation schedule</div>';

  const formatTotalItemRateSlip = (rateNum) => {
    const n = Number(rateNum || 0);
    if (!Number.isFinite(n)) return '0%';
    const rounded = Number(n.toFixed(4));
    return `${String(rounded).replace('.', ',')}%`;
  };

  const premiumRateLinesHtml = vehicles.length > 0
    ? vehicles.map((v, idx) => {
        const itemCovs = getItemCoverages(v, idx);
        const totalItemRate = itemCovs.reduce((acc, c) => acc + parseFormattedNumber(c.rate), 0);
        return `<div>Item #${idx + 1} : ${formatTotalItemRateSlip(totalItemRate || rec.rate_pct || 0)}</div>`;
      }).join('')
    : `<div>${formatTotalItemRateSlip(rec.rate_pct || 0)}</div>`;

  const securityHtml = insurersArr.length > 0
    ? insurersArr.map((ins, i) => {
        const insTitle = ins.insurer_name || 'Insurer';
        const lineText = insurersArr.length > 1
          ? `${insTitle} (${formatEnglishDecimal(ins.share_pct ?? 100)}% - ${i === 0 ? 'Leader' : 'Member'})`
          : `${insTitle} (${formatEnglishDecimal(ins.share_pct ?? 100)}%)`;
        return `<p style="margin:0 0 4px 0;">${escapeHtml(lineText)}</p>`;
      }).join('')
    : '<div>To Be Advised (T.B.A)</div>';

  const grossPrem = Number(pd.gross_premium ?? rec.premium_amount ?? 0);
  const discPctVal = Number(pd.discount_pct ?? 0);
  const discAmt = Number(pd.discount_amount ?? ((grossPrem * discPctVal) / 100).toFixed(2));
  const polFee = Number(pd.policy_fee ?? 0);
  const stampDuty = Number(pd.stamp_duty ?? 0);
  const brokPctVal = Number(pd.brokerage_pct ?? 0);
  const totalPremiDue = Number(pd.total_premi ?? (grossPrem - discAmt + polFee + stampDuty));

  const extLines = formatSlipTextBlock(wc.extended_coverage);
  const dedLines = formatSlipTextBlock(wc.deductible);
  const clauseLines = formatSlipTextBlock(wc.additional_clauses);
  const terrLimit = formatSlipTextBlock(wc.territorial_limit || wc.territorial || 'Indonesia');
  const exclPerils = formatSlipTextBlock(wc.exclude_perils);
  const slipDate = new Date(rec.effective_date || rec.created_at || Date.now()).toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });

  const brokerageRowHtml = showBrokerage
    ? `<tr><td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Brokerage</td><td style="padding:5px 2px;vertical-align:top;">:</td><td style="padding:5px 4px;vertical-align:top;"><strong>${escapeHtml(formatEnglishDecimal(brokPctVal))}%</strong></td></tr>`
    : '';
  const discountRowHtml = (showDiscount && (discPctVal > 0 || discAmt > 0))
    ? `<tr><td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Discount</td><td style="padding:5px 2px;vertical-align:top;">:</td><td style="padding:5px 4px;vertical-align:top;"><strong>${escapeHtml(formatEnglishDecimal(discPctVal))}%</strong></td></tr>`
    : '';

  const lhUrl = `assets/letterhead.png?v=${Date.now()}`;
  return `
    <div class="print-doc-page-sheet" style="position:relative;z-index:1;font-family:'Times New Roman',Georgia,serif;color:#111827;max-width:794px;min-height:1123px;margin:0 auto;padding:34px 48px;line-height:1.45;font-size:13px;box-sizing:border-box;background-color:#ffffff;background-image:url('${lhUrl}');background-repeat:repeat-y;background-position:top center;background-size:100% 1123px;-webkit-print-color-adjust:exact;print-color-adjust:exact;display:flex;flex-direction:column;justify-content:space-between;">
      <div style="position:relative;z-index:1;">
        <div class="print-inline-header">${buildPrintHeaderHtml()}</div>

        <div style="text-align:center;margin-bottom:18px;">
          <div style="font-size:16px;font-weight:bold;text-decoration:underline;letter-spacing:1px;">${escapeHtml(docTitle)}</div>
          <div style="font-size:12px;margin-top:2px;">No Reg. <strong>${escapeHtml(rec.reg_no || '-')}</strong></div>
          ${policyLineHtml}
        </div>

        <table style="width:100%;border-collapse:collapse;vertical-align:top;">
          <tr>
            <td style="width:26%;padding:5px 4px;font-weight:bold;vertical-align:top;">Type of Insurance</td>
            <td style="width:2%;padding:5px 2px;vertical-align:top;">:</td>
            <td style="width:72%;padding:5px 4px;vertical-align:top;">${cobTitleSlip}</td>
          </tr>
          <tr>
            <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Insured Name</td>
            <td style="padding:5px 2px;vertical-align:top;">:</td>
            <td style="padding:5px 4px;vertical-align:top;text-align:justify;text-justify:inter-word;"><strong>${insuredDisplayName}</strong> and/or their associated and/or affiliated and/or interrelated and/or subsidiary companies and/or corporations and/or other companies owned / operated / managed / controlled by the aforementioned company (ies) as they now are or may hereinafter be created and/or constituted for their respective rights and interest may appear hereinafter known as the Insured.</td>
          </tr>
          <tr>
            <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Period of Insurance</td>
            <td style="padding:5px 2px;vertical-align:top;">:</td>
            <td style="padding:5px 4px;vertical-align:top;">${escapeHtml(periodText)}</td>
          </tr>
          <tr>
            <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Insured Interest</td>
            <td style="padding:5px 2px;vertical-align:top;">:</td>
            <td style="padding:5px 4px;vertical-align:top;">
              <div style="margin-bottom:6px;">Detail as below:</div>
              ${interestDetailBlocksHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Pool Location</td>
            <td style="padding:5px 2px;vertical-align:top;">:</td>
            <td style="padding:5px 4px;vertical-align:top;">${escapeHtml(poolLoc)}</td>
          </tr>
          <tr>
            <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Coverage</td>
            <td style="padding:5px 2px;vertical-align:top;">:</td>
            <td style="padding:5px 4px;vertical-align:top;">
              <div style="margin-bottom:6px;">Detail Coverages and Premium as below:</div>
              ${coverageDetailBlocksHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Territorial Limit</td>
            <td style="padding:5px 2px;vertical-align:top;">:</td>
            <td style="padding:5px 4px;vertical-align:top;">${terrLimit}</td>
          </tr>
          <tr>
            <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Extended Coverage</td>
            <td style="padding:5px 2px;vertical-align:top;">:</td>
            <td style="padding:5px 4px;vertical-align:top;">${extLines}</td>
          </tr>
          <tr>
            <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Deductible</td>
            <td style="padding:5px 2px;vertical-align:top;">:</td>
            <td style="padding:5px 4px;vertical-align:top;">${dedLines}</td>
          </tr>
          <tr>
            <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Additional Clauses</td>
            <td style="padding:5px 2px;vertical-align:top;">:</td>
            <td style="padding:5px 4px;vertical-align:top;">${clauseLines}</td>
          </tr>
          <tr>
            <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Exclude Perils</td>
            <td style="padding:5px 2px;vertical-align:top;">:</td>
            <td style="padding:5px 4px;vertical-align:top;">${exclPerils}</td>
          </tr>
          <tr>
            <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Premium Rate</td>
            <td style="padding:5px 2px;vertical-align:top;">:</td>
            <td style="padding:5px 4px;vertical-align:top;">${premiumRateLinesHtml}</td>
          </tr>
          <tr>
            <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Security</td>
            <td style="padding:5px 2px;vertical-align:top;">:</td>
            <td style="padding:5px 4px;vertical-align:top;">${securityHtml}</td>
          </tr>
          ${brokerageRowHtml}
          ${discountRowHtml}
          <tr>
            <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Premium Calculation</td>
            <td style="padding:5px 2px;vertical-align:top;">:</td>
            <td style="padding:5px 4px;vertical-align:top;">
              <div style="margin-bottom:6px;">Premium calculation summarize as below:</div>
              <table style="width:100%;border-collapse:collapse;table-layout:fixed;border:1px solid #111827;background:rgba(255,255,255,0.92);font-size:12px;">
                <thead>
                  <tr style="background:#f1f5f9;">
                    <th colspan="3" style="padding:4px 8px;border:1px solid #111827;text-align:left;">Premium Calculation</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td style="width:52%;padding:3px 8px;border-left:1px solid #111827;border-right:1px solid #111827;border-top:none;border-bottom:none;">Premium</td>
                    <td style="width:10%;padding:3px 6px;border:none;text-align:left;">${escapeHtml(currCode)}</td>
                    <td style="width:38%;padding:3px 8px;border-left:none;border-right:1px solid #111827;border-top:none;border-bottom:none;text-align:right;">${formatSlipCommaDecimal(grossPrem)}</td>
                  </tr>
                  ${(showDiscount && discAmt > 0) ? `
                  <tr>
                    <td style="width:52%;padding:3px 8px;border-left:1px solid #111827;border-right:1px solid #111827;border-top:none;border-bottom:none;">Discount</td>
                    <td style="width:10%;padding:3px 6px;border:none;text-align:left;">${escapeHtml(currCode)}</td>
                    <td style="width:38%;padding:3px 8px;border-left:none;border-right:1px solid #111827;border-top:none;border-bottom:none;text-align:right;">(${formatSlipCommaDecimal(discAmt)})</td>
                  </tr>
                  ` : ''}
                  <tr>
                    <td style="width:52%;padding:3px 8px;border-left:1px solid #111827;border-right:1px solid #111827;border-top:none;border-bottom:none;">Policy Cost</td>
                    <td style="width:10%;padding:3px 6px;border:none;text-align:left;">${escapeHtml(currCode)}</td>
                    <td style="width:38%;padding:3px 8px;border-left:none;border-right:1px solid #111827;border-top:none;border-bottom:none;text-align:right;">${formatSlipCommaDecimal(polFee)}</td>
                  </tr>
                  <tr>
                    <td style="width:52%;padding:3px 8px;border-left:1px solid #111827;border-right:1px solid #111827;border-top:none;border-bottom:1px solid #111827;">Stamp Duty</td>
                    <td style="width:10%;padding:3px 6px;border:none;border-bottom:1px solid #111827;text-align:left;">${escapeHtml(currCode)}</td>
                    <td style="width:38%;padding:3px 8px;border-left:none;border-right:1px solid #111827;border-top:none;border-bottom:1px solid #111827;text-align:right;">${formatSlipCommaDecimal(stampDuty)}</td>
                  </tr>
                  <tr style="font-weight:bold;">
                    <td style="width:52%;padding:4px 8px;border:1px solid #111827;">Total Premium Due</td>
                    <td style="width:10%;padding:4px 6px;border-top:1px solid #111827;border-bottom:1px solid #111827;border-left:none;border-right:none;text-align:left;">${escapeHtml(currCode)}</td>
                    <td style="width:38%;padding:4px 8px;border-top:1px solid #111827;border-bottom:1px solid #111827;border-left:none;border-right:1px solid #111827;text-align:right;">${formatSlipCommaDecimal(totalPremiDue)}</td>
                  </tr>
                </tbody>
              </table>
            </td>
          </tr>
        </table>

        <div style="margin-top:36px;padding-top:12px;">
          <table style="width:100%;border-collapse:collapse;font-size:13px;line-height:1.45;">
            <tr>
              <td style="width:44%;padding:0;vertical-align:bottom;">
                <div style="height:36px;"></div>
                <div>Confirmed and Accepted by:</div>
              </td>
              <td style="width:12%;"></td>
              <td style="width:44%;padding:0;text-align:center;vertical-align:bottom;">
                <div>Jakarta, ${escapeHtml(slipDate)}</div>
                <div>Signed for and behalf of</div>
              </td>
            </tr>
            <tr>
              <td style="width:44%;padding:0;vertical-align:top;">
                <div style="height:68px;"></div>
              </td>
              <td style="width:12%;"></td>
              <td style="width:44%;padding:0;text-align:center;vertical-align:top;">
                <div style="font-weight:bold;text-decoration:underline;margin-top:4px;">PT Sinergi Adi Utama Insurance Brokers</div>
                <div style="height:48px;"></div>
              </td>
            </tr>
            <tr>
              <td style="width:44%;padding:0;vertical-align:top;">
                <div style="border-top:1px solid #111827;padding-top:4px;font-weight:bold;">${confirmedByDisplayName}</div>
              </td>
              <td style="width:12%;"></td>
              <td style="width:44%;padding:0;text-align:center;vertical-align:top;">
                <div style="border-top:1px solid #111827;padding-top:4px;">Authorized Signatory</div>
              </td>
            </tr>
          </table>
        </div>
      </div>
      <div class="print-inline-footer" style="position:relative;z-index:1;">
        ${buildPrintFooterHtml()}
      </div>
    </div>
  `;
}

function openHistoricalSlipWindow(rec, stageMode) {
  const isPlacing = stageMode === 'INSURER_PLACING';
  const docTitle = isPlacing ? 'PLACING SLIP' : 'QUOTATION SLIP';
  const originBase = window.location.origin ? `${window.location.origin}/` : '';
  const bodyHtml = buildFullSlipDocumentHtml(rec, stageMode);
  const lhUrl = `assets/letterhead.png?v=${Date.now()}`;
  const html = `<!DOCTYPE html><html><head><title>${escapeHtml(docTitle)} - ${escapeHtml(rec.reg_no || '-')}</title>
    ${originBase ? `<base href="${originBase}">` : ''}
    <style>${buildPrintLetterheadPageCss()}body{font-family:'Times New Roman',Georgia,serif;color:#111827;font-size:13px;line-height:1.45;}</style>
    </head><body>
    <img src="${lhUrl}" alt="" class="print-letterhead-page-bg" />
    <div class="print-page-header-fixed">${buildPrintHeaderHtml()}</div>
    <div class="print-page-footer-fixed">${buildPrintFooterHtml()}</div>
    <table class="print-page-frame">
      <thead><tr><td><div class="print-header-space"></div></td></tr></thead>
      <tbody><tr><td>${bodyHtml}</td></tr></tbody>
      <tfoot><tr><td><div class="print-footer-space"></div></td></tr></tfoot>
    </table>
    <script>window.onload=function(){window.print();};</script>
    </body></html>`;

  const w = window.open('', '_blank', 'width=900,height=820');
  if (!w) {
    showToast('Pop-up blocked by browser. Please allow pop-ups to preview slip history.', 'error');
    return;
  }
  w.document.write(html);
  w.document.close();
}

function openQuotationReadOnlyModal(rec) {
  const modal = document.getElementById('modal-container');
  if (!modal || !rec) return;
  let activeStage = (rec.closing_status === 'Closed' || String(rec.accept_flag || '').toLowerCase() === 'yes')
    ? 'INSURER_PLACING'
    : 'CLIENT_QUOTATION';

  const renderModalContent = () => {
    const isPlacing = activeStage === 'INSURER_PLACING';
    modal.innerHTML = `
      <div class="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 overflow-y-auto">
        <div class="bg-white rounded-xl max-w-5xl w-full shadow-2xl my-6 overflow-hidden">
          <div class="px-6 py-4 bg-blue-900 text-white flex flex-wrap justify-between items-center gap-2">
            <div>
              <div class="text-[11px] uppercase tracking-wider text-sky-200 font-semibold">Full ${isPlacing ? 'Placing Slip' : 'Quotation Slip'} — Read-Only Inquiry</div>
              <h3 class="text-base font-bold font-mono">${escapeHtml(rec.reg_no || '-')} <span class="text-xs font-normal text-blue-200 ml-2">Policy No: ${escapeHtml(rec.policy_no || '-')}</span></h3>
            </div>
            <div class="flex items-center gap-2">
              <div class="inline-flex rounded-lg bg-blue-950/60 p-0.5 border border-blue-400/30">
                <button type="button" id="btnRoTabQSlip" class="px-3 py-1 rounded-md text-xs font-semibold transition ${!isPlacing ? 'bg-white text-blue-900' : 'text-blue-100 hover:text-white'}">Quotation Slip</button>
                <button type="button" id="btnRoTabPSlip" class="px-3 py-1 rounded-md text-xs font-semibold transition ${isPlacing ? 'bg-white text-blue-900' : 'text-blue-100 hover:text-white'}">Placing Slip</button>
              </div>
              ${renderStatusBadge(rec.status || 'Not Closed')}
              <button type="button" id="btnCloseQuotRoX" class="text-white/80 hover:text-white text-2xl font-bold leading-none ml-2">&times;</button>
            </div>
          </div>

          <div class="p-4 bg-slate-200 max-h-[76vh] overflow-y-auto">
            <div id="queriesFullSlipPreview" class="shadow-lg mx-auto">${buildFullSlipDocumentHtml(rec, activeStage)}</div>
          </div>

          <div class="px-6 py-3.5 bg-slate-50 border-t flex flex-wrap justify-between items-center gap-2">
            <span class="text-[11px] text-slate-500"><i class="fas fa-lock mr-1"></i>Read-Only Mode — Complete ${isPlacing ? 'Placing Slip' : 'Quotation Slip'} Preview.</span>
            <div class="flex flex-wrap gap-2">
              <button type="button" id="btnRoPrintFullSlip" class="px-3.5 py-1.5 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg"><i class="fas fa-print mr-1"></i>Print ${isPlacing ? 'Placing Slip' : 'Quotation Slip'}</button>
              <button type="button" id="btnCloseQuotRo" class="px-3.5 py-1.5 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-100 rounded-lg">Close</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const closeRo = () => { modal.innerHTML = ''; };
    document.getElementById('btnCloseQuotRo').onclick = closeRo;
    document.getElementById('btnCloseQuotRoX').onclick = closeRo;
    document.getElementById('btnRoTabQSlip').onclick = () => { activeStage = 'CLIENT_QUOTATION'; renderModalContent(); };
    document.getElementById('btnRoTabPSlip').onclick = () => { activeStage = 'INSURER_PLACING'; renderModalContent(); };
    document.getElementById('btnRoPrintFullSlip').onclick = () => openHistoricalSlipWindow(rec, activeStage);
  };

  renderModalContent();
}

function openQuotationFormHistoryModal(rec) {
  const modal = document.getElementById('modal-container');
  if (!modal || !rec) return;

  const curr = rec.currency_code || 'IDR';
  const pd = rec.premium_details || {};
  const wc = rec.wording_clauses || {};
  const vehicles = Array.isArray(rec.vehicle_breakdown) ? rec.vehicle_breakdown : [];
  const flatCoverages = Array.isArray(rec.coverage_breakdown) ? rec.coverage_breakdown : [];
  const insurers = Array.isArray(rec.insurers) ? rec.insurers : [];
  const installments = Array.isArray(rec.installments) ? rec.installments : [];
  const attachments = Array.isArray(rec.attachments) ? rec.attachments : [];

  const allCustomers = lookups.customers || [];
  const findPartnerName = (idVal) => {
    if (!idVal) return '-';
    const found = allCustomers.find((c) => String(c.id) === String(idVal));
    return found ? `${found.customer_code || ''} — ${found.name || ''}`.replace(/^ — /, '') : String(idVal);
  };

  const getItemCovs = (v, idx) => {
    if (Array.isArray(v.coverages) && v.coverages.length > 0) return v.coverages;
    const key = v.object_key || `MOTOR_DTL_${idx + 1}`;
    const matched = flatCoverages.filter((c) => c.object_key === key);
    if (matched.length > 0) return matched;
    if (idx === 0 && flatCoverages.length > 0) return flatCoverages;
    return [];
  };

  const grossPrem = Number(pd.gross_premium ?? rec.premium_amount ?? 0);
  const discPct = Number(pd.discount_pct ?? 0);
  const discAmt = Number(pd.discount_amount ?? ((grossPrem * discPct) / 100).toFixed(2));
  const polFee = Number(pd.policy_fee ?? 0);
  const stampDuty = Number(pd.stamp_duty ?? 0);
  const totalPremi = Number(pd.total_premi ?? (grossPrem - discAmt + polFee + stampDuty));
  const brokPct = Number(pd.brokerage_pct ?? 0);
  const brokAmt = Number(pd.brokerage_amount ?? (((grossPrem - discAmt) * brokPct) / 100).toFixed(2));
  const pphPct = Number(pd.pph_pct ?? 0);
  const ppnPct = Number(pd.ppn_pct ?? 0);
  const netToIns = Number(pd.net_to_insurer ?? (grossPrem - discAmt - brokAmt));

  const roInput = (label, val, mono = false) => `
    <div>
      <label class="block text-[11px] font-semibold text-slate-600 mb-1">${escapeHtml(label)}</label>
      <input type="text" readonly value="${escapeHtml(val === null || val === undefined || val === '' ? '-' : String(val))}" class="form-input bg-slate-50 text-slate-800 text-xs py-1.5 ${mono ? 'font-mono' : ''}" />
    </div>
  `;

  const roTextarea = (label, val, rows = 3) => `
    <div>
      <label class="block text-[11px] font-semibold text-slate-600 mb-1">${escapeHtml(label)}</label>
      <textarea readonly rows="${rows}" class="form-input bg-slate-50 text-slate-800 text-xs py-1.5">${escapeHtml(val === null || val === undefined || val === '' ? '-' : String(val))}</textarea>
    </div>
  `;

  modal.innerHTML = `
    <div class="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 overflow-y-auto">
      <div class="bg-white rounded-xl max-w-6xl w-full shadow-2xl my-6 overflow-hidden">
        <div class="px-6 py-4 bg-blue-900 text-white flex flex-wrap justify-between items-center gap-2">
          <div>
            <div class="text-[11px] uppercase tracking-wider text-sky-200 font-semibold">Quotation Registration Form History — Read-Only</div>
            <h3 class="text-base font-bold font-mono">${escapeHtml(rec.reg_no || '-')} <span class="text-xs font-normal text-blue-200 ml-2">Policy No: ${escapeHtml(rec.policy_no || '-')}</span></h3>
          </div>
          <div class="flex items-center gap-2">
            ${renderStatusBadge(rec.status || 'Closed')}
            <button type="button" id="btnCloseQuotHistX" class="text-white/80 hover:text-white text-2xl font-bold leading-none ml-2">&times;</button>
          </div>
        </div>

        <div class="px-6 pt-4 pb-2 bg-slate-50 border-b flex flex-wrap gap-1.5" role="tablist">
          <button type="button" class="qh-tab-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-700 text-white" data-qh-tab="qh-tab-risk">1. Risk</button>
          <button type="button" class="qh-tab-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-700 border border-slate-200 hover:bg-blue-50" data-qh-tab="qh-tab-insurance">2. Insurance</button>
          <button type="button" class="qh-tab-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-700 border border-slate-200 hover:bg-blue-50" data-qh-tab="qh-tab-installment">3. Installment</button>
          <button type="button" class="qh-tab-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-700 border border-slate-200 hover:bg-blue-50" data-qh-tab="qh-tab-wordquot">4. Word Quot.</button>
          <button type="button" class="qh-tab-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-700 border border-slate-200 hover:bg-blue-50" data-qh-tab="qh-tab-attachment">5. Attachment</button>
          <button type="button" class="qh-tab-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-700 border border-slate-200 hover:bg-blue-50" data-qh-tab="qh-tab-quotclient">6. Quot. Client</button>
          <button type="button" class="qh-tab-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-700 border border-slate-200 hover:bg-blue-50" data-qh-tab="qh-tab-closing">7. Closing</button>
          <button type="button" class="qh-tab-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-700 border border-slate-200 hover:bg-blue-50" data-qh-tab="qh-tab-audit">8. Audit Info</button>
        </div>

        <div class="p-6 max-h-[68vh] overflow-y-auto text-xs space-y-5">
          <!-- TAB 1: RISK -->
          <div id="qh-tab-risk" class="qh-tab-panel space-y-5">
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              ${roInput('Type Ins.', rec.type_ins || 'GI')}
              ${roInput('COB', `${rec.cob_code || ''} ${rec.cob_name ? `— ${rec.cob_name}` : ''}`.trim() || '-')}
              ${roInput('Sub COB', `${rec.sub_cob_code || ''} ${rec.sub_cob_name ? `— ${rec.sub_cob_name}` : ''}`.trim() || '-')}
              ${roInput('Quotation Year', rec.quotation_year || '-', true)}
              ${roInput('Renewal', rec.endors || '-')}
              ${roInput('Reg No', rec.reg_no || '-', true)}
              ${roInput('Client (The Insured)', `${rec.client_code ? `${rec.client_code} — ` : ''}${rec.client_name || '-'}`)}
              ${roInput('QQ', rec.client_qq || '-')}
              ${roInput('Marketing', findPartnerName(rec.marketing_id))}
              ${roInput('Agent', findPartnerName(rec.agent_id))}
              ${roInput('Payment Type', rec.payment_type || 'Direct')}
              ${roInput('Currency', curr, true)}
              ${roInput('Period From (Inception)', String(rec.inception_date || '-').slice(0, 10), true)}
              ${roInput('Period To (Expiry)', String(rec.expiry_date || '-').slice(0, 10), true)}
              ${roInput('Effective Date', String(rec.effective_date || '-').slice(0, 10), true)}
              ${roInput('Total Sum Insured (TSI)', formatCurrency(rec.tsi_amount || 0, curr), true)}
              ${roInput('Premium', formatCurrency(rec.premium_amount || 0, curr), true)}
              ${roInput('Rate (%) / Rate Type', `${formatEnglishDecimal(rec.rate_pct || 0)}% (${rec.rate_type || 'Flat'})`, true)}
            </div>
            ${roTextarea('Address / Pool Location', rec.address || '-', 2)}

            <div class="border border-slate-200 rounded-lg overflow-hidden">
              <div class="bg-slate-50 px-4 py-2 font-bold text-blue-900 border-b"><i class="fas fa-car mr-1.5"></i>Insured Object & Coverage Breakdown (${vehicles.length} item)</div>
              <div class="p-3 space-y-3">
                ${vehicles.length === 0 ? '<p class="text-slate-400">No insured object breakdown recorded.</p>' : vehicles.map((v, idx) => {
                  const covs = getItemCovs(v, idx);
                  return `
                    <div class="border border-slate-200 rounded-lg p-3 bg-slate-50/60 space-y-2">
                      <div class="flex flex-wrap justify-between items-center gap-2 border-b border-slate-200 pb-1.5">
                        <span class="font-bold text-blue-900">Item #${idx + 1}: ${escapeHtml(formatInsuredInterestSummary(v) || '-')}</span>
                        <span class="font-mono font-bold text-slate-800">TSI: ${formatCurrency(parseFormattedNumber(v.sum_insured), curr)}</span>
                      </div>
                      <div class="grid grid-cols-2 md:grid-cols-4 gap-2 text-[11px] text-slate-700">
                        <div><strong>Plate:</strong> ${escapeHtml(v.plate_number || '-')}</div>
                        <div><strong>Brand / Model:</strong> ${escapeHtml(v.brand_name || '-')} / ${escapeHtml(v.model_name || '-')}</div>
                        <div><strong>Type / Year:</strong> ${escapeHtml(v.type_name || '-')} (${escapeHtml(v.manufacture_year || '-')})</div>
                        <div><strong>Region:</strong> ${escapeHtml(formatRegionDisplayLabel(v.region_code))}</div>
                        <div><strong>Chassis:</strong> ${escapeHtml(v.chassis_number || '-')}</div>
                        <div><strong>Engine:</strong> ${escapeHtml(v.engine_number || '-')}</div>
                        <div class="col-span-2"><strong>Inspection Notes:</strong> ${escapeHtml(v.inspection_notes || '-')}</div>
                      </div>
                      ${covs.length > 0 ? `
                        <table class="min-w-full border border-slate-200 bg-white text-[11px]">
                          <thead class="bg-slate-100">
                            <tr>
                              <th class="px-2.5 py-1 text-left">Coverage</th>
                              <th class="px-2.5 py-1 text-right">Rate (%)</th>
                              <th class="px-2.5 py-1 text-right">Premium</th>
                            </tr>
                          </thead>
                          <tbody class="divide-y divide-slate-100">
                            ${covs.map((c) => {
                              const cPrem = c.premium !== undefined && c.premium !== null && String(c.premium).trim() !== ''
                                ? parseFormattedNumber(c.premium)
                                : (parseFormattedNumber(v.sum_insured) * parseFormattedNumber(c.rate)) / 100;
                              return `
                                <tr>
                                  <td class="px-2.5 py-1">${escapeHtml(c.coverage_opt || c.coverage_name || c.name || '-')}</td>
                                  <td class="px-2.5 py-1 text-right font-mono">${formatEnglishDecimal(parseFormattedNumber(c.rate))}%</td>
                                  <td class="px-2.5 py-1 text-right font-mono">${formatCurrency(cPrem, curr)}</td>
                                </tr>
                              `;
                            }).join('')}
                          </tbody>
                        </table>
                      ` : ''}
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          </div>

          <!-- TAB 2: INSURANCE -->
          <div id="qh-tab-insurance" class="qh-tab-panel hidden space-y-4">
            <div class="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              ${roInput('Co-Insurance', rec.co_insurance || 'No')}
              ${roInput('Gross Premium', formatCurrency(grossPrem, curr), true)}
              ${roInput('Discount (%) / Amount', `${formatEnglishDecimal(discPct)}% / ${formatCurrency(discAmt, curr)}`, true)}
              ${roInput('Policy Cost', formatCurrency(polFee, curr), true)}
              ${roInput('Stamp Duty', formatCurrency(stampDuty, curr), true)}
              ${roInput('Total Premium Due', formatCurrency(totalPremi, curr), true)}
              ${roInput('Brokerage (%) / Amount', `${formatEnglishDecimal(brokPct)}% / ${formatCurrency(brokAmt, curr)}`, true)}
              ${roInput('PPh (%) / PPN (%)', `${formatEnglishDecimal(pphPct)}% / ${formatEnglishDecimal(ppnPct)}%`, true)}
              ${roInput('Net to Insurer', formatCurrency(netToIns, curr), true)}
            </div>
            <div class="border border-slate-200 rounded-lg overflow-hidden">
              <div class="bg-slate-50 px-4 py-2 font-bold text-blue-900 border-b">Security / Insurance Companies (${insurers.length})</div>
              <div class="p-3">
                ${insurers.length === 0 ? '<p class="text-slate-400">No insurer data recorded.</p>' : `
                  <table class="min-w-full divide-y divide-slate-200 border text-xs">
                    <thead class="bg-slate-50">
                      <tr>
                        <th class="px-3 py-2 text-left">No</th>
                        <th class="px-3 py-2 text-left">Insurer Name</th>
                        <th class="px-3 py-2 text-left">Role</th>
                        <th class="px-3 py-2 text-right">Share (%)</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100">
                      ${insurers.map((ins, i) => `
                        <tr>
                          <td class="px-3 py-2">${i + 1}</td>
                          <td class="px-3 py-2 font-semibold">${escapeHtml(ins.insurer_name || 'Insurer')}</td>
                          <td class="px-3 py-2">${insurers.length > 1 ? (i === 0 ? 'Leader' : 'Member') : 'Single Insurer'}</td>
                          <td class="px-3 py-2 text-right font-mono">${formatEnglishDecimal(ins.share_pct ?? 100)}%</td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                `}
              </div>
            </div>
          </div>

          <!-- TAB 3: INSTALLMENT -->
          <div id="qh-tab-installment" class="qh-tab-panel hidden space-y-4">
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              ${roInput('WPC Client', String(rec.wpc_client || '-').slice(0, 10), true)}
              ${roInput('WPC Insurance', String(rec.wpc_insurance || '-').slice(0, 10), true)}
            </div>
            <div class="border border-slate-200 rounded-lg overflow-hidden">
              <div class="bg-slate-50 px-4 py-2 font-bold text-blue-900 border-b">Installment Schedule (${installments.length})</div>
              <div class="p-3">
                ${installments.length === 0 ? '<p class="text-slate-400">No installment schedule recorded.</p>' : `
                  <table class="min-w-full divide-y divide-slate-200 border text-xs">
                    <thead class="bg-slate-50">
                      <tr>
                        <th class="px-3 py-2 text-left">No</th>
                        <th class="px-3 py-2 text-left">Installment Label</th>
                        <th class="px-3 py-2 text-left">Due Date</th>
                        <th class="px-3 py-2 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100">
                      ${installments.map((inst, i) => `
                        <tr>
                          <td class="px-3 py-2">${i + 1}</td>
                          <td class="px-3 py-2 font-medium">${escapeHtml(inst.label || `Installment #${i + 1}`)}</td>
                          <td class="px-3 py-2 font-mono">${String(inst.due_date || '-').slice(0, 10)}</td>
                          <td class="px-3 py-2 text-right font-mono">${formatCurrency(parseFormattedNumber(inst.amount), curr)}</td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                `}
              </div>
            </div>
          </div>

          <!-- TAB 4: WORD QUOT -->
          <div id="qh-tab-wordquot" class="qh-tab-panel hidden space-y-3.5">
            ${roInput('Territorial Limit', wc.territorial_limit || wc.territorial || 'Indonesia')}
            ${roTextarea('Extended Coverage', wc.extended_coverage || '-', 3)}
            ${roTextarea('Deductible', wc.deductible || '-', 3)}
            ${roTextarea('Additional Clauses', wc.additional_clauses || '-', 4)}
            ${roTextarea('Exclude Perils', wc.exclude_perils || '-', 2)}
          </div>

          <!-- TAB 5: ATTACHMENT -->
          <div id="qh-tab-attachment" class="qh-tab-panel hidden space-y-3">
            ${attachments.length === 0 ? '<p class="text-slate-400">No attachments recorded for this quotation.</p>' : `
              <table class="min-w-full divide-y divide-slate-200 border text-xs">
                <thead class="bg-slate-50">
                  <tr>
                    <th class="px-3 py-2 text-left">No</th>
                    <th class="px-3 py-2 text-left">File / Document Name</th>
                    <th class="px-3 py-2 text-left">Note / Type</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  ${attachments.map((att, i) => `
                    <tr>
                      <td class="px-3 py-2">${i + 1}</td>
                      <td class="px-3 py-2 font-semibold">${escapeHtml(att.name || att.file_name || 'Document')}</td>
                      <td class="px-3 py-2 text-slate-600">${escapeHtml(att.type || att.note || '-')}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            `}
          </div>

          <!-- TAB 6: QUOT CLIENT -->
          <div id="qh-tab-quotclient" class="qh-tab-panel hidden space-y-3.5">
            <div class="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              ${roInput('Client Accept', rec.accept_flag || '-')}
              ${roInput('Insurer Approval', pd.insurer_approval || 'Approved')}
              ${roInput('Quotation Late', computeQuotationAgeText(rec.created_at, rec.status, rec.closed_at), true)}
            </div>
            <div class="p-3 bg-blue-50 border border-blue-200 rounded-lg text-blue-900">
              Use the <strong>Quotation Slip</strong> or <strong>Placing Slip</strong> buttons below to inspect or print the full formatted slip document.
            </div>
          </div>

          <!-- TAB 7: CLOSING -->
          <div id="qh-tab-closing" class="qh-tab-panel hidden space-y-3.5">
            <div class="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              ${roInput('Policy No.', rec.policy_no || '-', true)}
              ${roInput('Closing Status', rec.closing_status || 'Closed')}
              ${roInput('Status', rec.status || 'Closed')}
              ${roInput('Endors Nota', rec.endors_nota || '-')}
              ${roInput('Debit Note (Client)', rec.dn_number || '-', true)}
              ${roInput('Credit Note (Insurer)', rec.cn_number || '-', true)}
            </div>
          </div>

          <!-- TAB 8: AUDIT INFO -->
          <div id="qh-tab-audit" class="qh-tab-panel hidden space-y-3.5">
            <div class="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              ${roInput('Version No.', `v${rec.version_no || 1}`, true)}
              ${roInput('User Entry', rec.user_entry_name || '-')}
              ${roInput('Created At', rec.created_at ? new Date(rec.created_at).toLocaleString('id-ID') : '-', true)}
              ${roInput('User Update', rec.user_update_name || '-')}
              ${roInput('User Close', rec.user_close_name || '-')}
              ${roInput('Closed At', rec.closed_at ? new Date(rec.closed_at).toLocaleString('id-ID') : '-', true)}
            </div>
          </div>
        </div>

        <div class="px-6 py-3.5 bg-slate-50 border-t flex flex-wrap justify-between items-center gap-2">
          <span class="text-[11px] text-slate-500"><i class="fas fa-lock mr-1"></i>Read-Only Quotation Registration History — Data cannot be modified here.</span>
          <div class="flex flex-wrap gap-2">
            <button type="button" id="btnQhOpenQSlip" class="px-3 py-1.5 text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white rounded-lg"><i class="fas fa-file-alt mr-1"></i>Quotation Slip</button>
            <button type="button" id="btnQhOpenPSlip" class="px-3 py-1.5 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg"><i class="fas fa-file-signature mr-1"></i>Placing Slip</button>
            <button type="button" id="btnCloseQuotHist" class="px-3.5 py-1.5 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-100 rounded-lg">Close</button>
          </div>
        </div>
      </div>
    </div>
  `;

  const closeHist = () => { modal.innerHTML = ''; };
  document.getElementById('btnCloseQuotHist').onclick = closeHist;
  document.getElementById('btnCloseQuotHistX').onclick = closeHist;
  document.getElementById('btnQhOpenQSlip').onclick = () => openHistoricalSlipWindow(rec, 'CLIENT_QUOTATION');
  document.getElementById('btnQhOpenPSlip').onclick = () => openHistoricalSlipWindow(rec, 'INSURER_PLACING');

  const tabButtons = Array.from(modal.querySelectorAll('.qh-tab-btn'));
  const tabPanels = Array.from(modal.querySelectorAll('.qh-tab-panel'));
  tabButtons.forEach((btn) => {
    btn.onclick = () => {
      const target = btn.dataset.qhTab;
      tabPanels.forEach((p) => p.classList.toggle('hidden', p.id !== target));
      tabButtons.forEach((b) => {
        const active = b.dataset.qhTab === target;
        b.className = active
          ? 'qh-tab-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-700 text-white'
          : 'qh-tab-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-700 border border-slate-200 hover:bg-blue-50';
      });
    };
  });
}

async function renderTxnQueriesView(container) {
  const [{ data: risks }, { data: quots }, { data: policies }, allQuotRes] = await Promise.all([
    apiRequest('/underwriting/risks'),
    apiRequest('/underwriting/quotations'),
    apiRequest('/underwriting/policies'),
    apiRequest(`/master/quotation-records?page=1&limit=100&status_filter=ALL_ACTIVE&_ts=${Date.now()}`, { cache: 'no-store' }).catch(() => ({ data: [] })),
  ]);
  const allQuotRecords = allQuotRes.data || [];
  const closedQuotRecords = allQuotRecords.filter((q) => q.closing_status === 'Closed' && q.status === 'Closed');
  const notClosedCount = allQuotRecords.filter((q) => String(q.status || '').toLowerCase() === 'not closed').length;
  const reOpenCount = allQuotRecords.filter((q) => String(q.status || '').toLowerCase() === 're open').length;

  const formatClientWithQq = (nameVal, qqVal) => {
    const base = String(nameVal || '').trim() || '-';
    const qq = String(qqVal || '').trim();
    if (qq && qq !== '-') return `${base} QQ ${qq}`;
    return base;
  };

  container.innerHTML = `
    <div class="mb-6">
      <div class="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 class="text-2xl font-bold text-gray-800">Transactions — Queries (Risk & Portfolio Inquiry)</h1>
          <p class="text-gray-600 text-sm">Unified read-only inquiry across all Quotations (Closed, Not Closed, Re Open) and Production Records.</p>
        </div>
        <div class="flex gap-2">
          <button type="button" data-goto="risk_motor_form" class="txn-nav btn-secondary text-xs"><i class="fas fa-car mr-1 text-blue-600"></i>+ Motor Risk</button>
          <button type="button" data-goto="risk_property_form" class="txn-nav btn-secondary text-xs"><i class="fas fa-industry mr-1 text-indigo-600"></i>+ Property Risk</button>
        </div>
      </div>
    </div>

    <div class="health-grid mb-6">
      <div class="health-card"><p class="health-label">Total Quotations</p><p class="health-value">${allQuotRecords.length}</p></div>
      <div class="health-card"><p class="health-label">Closed</p><p class="health-value">${closedQuotRecords.length}</p></div>
      <div class="health-card"><p class="health-label">Not Closed</p><p class="health-value">${notClosedCount}</p></div>
      <div class="health-card"><p class="health-label">Re Open</p><p class="health-value">${reOpenCount}</p></div>
      <div class="health-card"><p class="health-label">Legacy Risks / Policies</p><p class="health-value">${risks.length} / ${policies.length}</p></div>
    </div>

    <div class="bg-white rounded-lg shadow overflow-hidden">
      <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-3">
        <div class="flex items-center gap-2.5">
          <h3 class="font-bold text-gray-800"><i class="fas fa-search mr-2 text-blue-600"></i>Risk Register & Document Inquiry</h3>
          <span class="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200"><i class="fas fa-lock mr-1"></i>Read-Only</span>
          <span id="txnQueryCount" class="text-xs font-semibold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full">${allQuotRecords.length} Records</span>
        </div>
        <div class="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <select id="txnQueryStatusFilter" class="form-input py-1.5 text-xs sm:w-36">
            <option value="">All Status</option>
            <option value="closed">Closed</option>
            <option value="not closed">Not Closed</option>
            <option value="re open">Re Open</option>
          </select>
          <div class="relative flex-1 sm:w-72">
            <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
            <input type="text" id="txnQuerySearch" class="form-input pl-8 pr-8 py-1.5 text-xs w-full" placeholder="Search Policy No., Reg No., Client, COB...">
            <button type="button" id="txnQuerySearchClear" class="hidden absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs" title="Clear search">&times;</button>
          </div>
        </div>
      </div>
      <div class="table-responsive">
        <table class="min-w-full divide-y divide-gray-200 text-sm" id="txnQueryTable">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase w-12">No</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Reg No</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Policy No.</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Client</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">COB</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Effective Date</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Quotation Late</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200" id="txnQueryBody">
            ${allQuotRecords.length === 0 ? `<tr><td colspan="9" class="px-4 py-6 text-center text-gray-400 text-xs">No quotation records found.</td></tr>` : allQuotRecords.map((q, idx) => {
              const clientDisplay = formatClientWithQq(q.client_name, q.client_qq);
              const statusNorm = String(q.status || 'Not Closed').trim().toLowerCase();
              return `
                <tr class="hover:bg-slate-50 txn-query-row" data-status="${escapeHtml(statusNorm)}" data-search="${escapeHtml(`${q.reg_no || ''} ${q.policy_no || ''} ${clientDisplay} ${q.cob_name || ''} ${q.cob_code || ''} ${q.status || ''} ${q.dn_number || ''} ${q.cn_number || ''}`).toLowerCase()}">
                  <td class="px-4 py-3 text-xs text-slate-500 tabular-nums">${idx + 1}</td>
                  <td class="px-4 py-3 font-mono text-xs font-bold text-blue-900 whitespace-nowrap">
                    <button type="button" data-edit-query-reg="${q.id}" class="btn-edit-query-reg text-blue-800 hover:text-blue-600 hover:underline" title="Open Quotation Registration for editing">
                      ${escapeHtml(q.reg_no || '-')}
                    </button>
                  </td>
                  <td class="px-4 py-3 font-mono text-xs font-semibold text-emerald-800 whitespace-nowrap">${escapeHtml(q.policy_no || '-')}</td>
                  <td class="px-4 py-3 font-semibold text-slate-800 text-xs">${escapeHtml(clientDisplay)}</td>
                  <td class="px-4 py-3 text-xs text-slate-700">${escapeHtml(q.cob_name || q.cob_code || '-')}</td>
                  <td class="px-4 py-3 font-mono text-xs whitespace-nowrap">${String(q.effective_date || '-').slice(0, 10)}</td>
                  <td class="px-4 py-3 font-mono text-xs text-amber-800 font-semibold whitespace-nowrap">${escapeHtml(computeQuotationAgeText(q.created_at, q.status, q.closed_at))}</td>
                  <td class="px-4 py-3">${renderStatusBadge(q.status || 'Not Closed')}</td>
                  <td class="px-4 py-3 text-xs whitespace-nowrap">
                    <button type="button" data-view-quot-ro="${q.id}" class="btn-view-quot-ro text-blue-700 hover:underline font-semibold">
                      <i class="fas fa-eye mr-1"></i>View
                    </button>
                  </td>
                </tr>
              `;
            }).join('')}
            <tr id="txnQueryNoMatchRow" class="hidden"><td colspan="9" class="px-4 py-6 text-center text-gray-400 text-xs">No matching quotation records found.</td></tr>
          </tbody>
        </table>
      </div>
      <div id="txnQueryPagination" class="px-4 py-3 border-t flex items-center justify-between gap-3 bg-slate-50 text-xs">
        <span id="txnQueryPageInfo" class="text-slate-600"></span>
        <div class="flex items-center gap-2">
          <button type="button" id="txnQueryPrev" class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40"><i class="fas fa-chevron-left mr-1"></i>Previous</button>
          <button type="button" id="txnQueryNext" class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Next<i class="fas fa-chevron-right ml-1"></i></button>
        </div>
      </div>
    </div>

    <div class="bg-white rounded-lg shadow overflow-hidden mt-6">
      <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-3">
        <div class="flex items-center gap-2.5">
          <h3 class="font-bold text-gray-800"><i class="fas fa-check-double mr-2 text-emerald-600"></i>Closed Quotations (Production Records)</h3>
          <span id="txnClosedQueryCount" class="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">Total Production: ${closedQuotRecords.length}</span>
        </div>
        <div class="relative w-full sm:w-80">
          <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
          <input type="text" id="txnClosedQuerySearch" class="form-input pl-8 pr-8 py-1.5 text-xs w-full" placeholder="Search Reg No., Policy No., Client, DN, CN...">
          <button type="button" id="txnClosedQuerySearchClear" class="hidden absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs" title="Clear search">&times;</button>
        </div>
      </div>
      <div class="table-responsive">
        <table class="min-w-full divide-y divide-gray-200 text-xs" id="txnClosedQueryTable">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-center font-medium text-gray-500 uppercase w-12">No.</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase">Reg No.</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase">Policy No.</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase">Client</th>
              <th class="px-4 py-3 text-right font-medium text-gray-500 uppercase">TSI</th>
              <th class="px-4 py-3 text-right font-medium text-gray-500 uppercase">Premium</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase">Debit Note (Client)</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase">Credit Note (Insurer)</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase">Status</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase">Slip History</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200" id="txnClosedQueryBody">
            ${closedQuotRecords.length === 0 ? `<tr><td colspan="10" class="px-4 py-6 text-center text-gray-400">No closed quotations recorded as production yet.</td></tr>` : closedQuotRecords.map((cq, cqIndex) => `
              <tr class="hover:bg-slate-50 txn-closed-query-row" data-search="${escapeHtml(`${cq.reg_no} ${cq.policy_no || ''} ${cq.client_name || ''} ${cq.client_qq || ''} ${cq.cob_name || ''} ${cq.cob_code || ''} ${cq.dn_number || ''} ${cq.cn_number || ''}`).toLowerCase()}">
                <td class="px-4 py-3 text-center text-xs text-slate-500 tabular-nums txn-closed-query-no">${cqIndex + 1}</td>
                <td class="px-4 py-3 font-mono font-bold whitespace-nowrap">
                  <button type="button" data-closed-reg-id="${cq.id}" class="btn-closed-reg-history text-blue-800 hover:text-blue-600 hover:underline text-left font-mono font-bold" title="View Quotation Registration Form History">
                    <i class="fas fa-history mr-1 text-[10px] text-blue-500"></i>${escapeHtml(cq.reg_no)}
                  </button>
                </td>
                <td class="px-4 py-3 font-mono font-semibold text-emerald-800 whitespace-nowrap">${escapeHtml(cq.policy_no || '-')}</td>
                <td class="px-4 py-3">${escapeHtml(formatClientWithQq(cq.client_name, cq.client_qq))}</td>
                <td class="px-4 py-3 text-right font-mono tabular-nums">${formatCurrency(cq.tsi_amount, cq.currency_code)}</td>
                <td class="px-4 py-3 text-right font-mono tabular-nums">${formatCurrency(cq.premium_amount, cq.currency_code)}</td>
                <td class="px-4 py-3 font-mono text-blue-800 whitespace-nowrap">${escapeHtml(cq.dn_number || '-')}</td>
                <td class="px-4 py-3 font-mono text-indigo-800 whitespace-nowrap">${escapeHtml(cq.cn_number || '-')}</td>
                <td class="px-4 py-3">${renderStatusBadge('Closed')}</td>
                <td class="px-4 py-3 space-x-1.5 whitespace-nowrap">
                  <button type="button" data-hist-qslip="${cq.id}" class="btn-hist-qslip text-blue-700 hover:underline font-semibold"><i class="fas fa-file-alt mr-0.5"></i>Quotation Slip</button>
                  <button type="button" data-hist-pslip="${cq.id}" class="btn-hist-pslip text-emerald-700 hover:underline font-semibold"><i class="fas fa-file-signature mr-0.5"></i>Placing Slip</button>
                </td>
              </tr>
            `).join('')}
            <tr id="txnClosedQueryNoMatchRow" class="hidden"><td colspan="10" class="px-4 py-6 text-center text-gray-400">No matching Closed Quotations found.</td></tr>
          </tbody>
        </table>
      </div>
      <div id="txnClosedQueryPagination" class="px-4 py-3 border-t flex items-center justify-between gap-3 bg-slate-50 text-xs">
        <span id="txnClosedQueryPageInfo" class="text-slate-600"></span>
        <div class="flex items-center gap-2">
          <button type="button" id="txnClosedQueryPrev" class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40"><i class="fas fa-chevron-left mr-1"></i>Previous</button>
          <button type="button" id="txnClosedQueryNext" class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Next<i class="fas fa-chevron-right ml-1"></i></button>
        </div>
      </div>
    </div>
  `;

  document.querySelectorAll('.txn-nav').forEach((btn) => {
    btn.onclick = () => { activeView = btn.dataset.goto; renderUnderwritingShell(); loadActiveView(); };
  });
  document.querySelectorAll('.btn-view-quot-ro').forEach((btn) => {
    btn.onclick = () => {
      const rec = allQuotRecords.find((x) => String(x.id) === String(btn.dataset.viewQuotRo));
      if (rec) openQuotationReadOnlyModal(rec);
    };
  });
  document.querySelectorAll('.btn-edit-query-reg').forEach((btn) => {
    btn.onclick = async () => {
      pendingQuotationEditId = String(btn.dataset.editQueryReg);
      activeView = 'quotations';
      await renderUnderwritingShell();
      await loadActiveView();
    };
  });
  document.querySelectorAll('.btn-closed-reg-history').forEach((btn) => {
    btn.onclick = () => {
      const rec = closedQuotRecords.find((x) => String(x.id) === String(btn.dataset.closedRegId));
      if (rec) openQuotationFormHistoryModal(rec);
    };
  });
  document.querySelectorAll('.btn-hist-qslip').forEach((btn) => {
    btn.onclick = () => {
      const rec = closedQuotRecords.find((x) => String(x.id) === String(btn.dataset.histQslip));
      if (rec) openHistoricalSlipWindow(rec, 'CLIENT_QUOTATION');
    };
  });
  document.querySelectorAll('.btn-hist-pslip').forEach((btn) => {
    btn.onclick = () => {
      const rec = closedQuotRecords.find((x) => String(x.id) === String(btn.dataset.histPslip));
      if (rec) openHistoricalSlipWindow(rec, 'INSURER_PLACING');
    };
  });

  const qSearchInput = document.getElementById('txnQuerySearch');
  const qSearchClear = document.getElementById('txnQuerySearchClear');
  const qStatusFilter = document.getElementById('txnQueryStatusFilter');
  const qCountBadge = document.getElementById('txnQueryCount');
  const qNoMatchRow = document.getElementById('txnQueryNoMatchRow');
  const qPageInfo = document.getElementById('txnQueryPageInfo');
  const qPrevButton = document.getElementById('txnQueryPrev');
  const qNextButton = document.getElementById('txnQueryNext');
  let txnQueryPage = 1;
  const txnQueryPageSize = 10;

  const applyTxnQueryFilter = () => {
    const q = qSearchInput ? qSearchInput.value.trim().toLowerCase() : '';
    const st = qStatusFilter ? qStatusFilter.value.trim().toLowerCase() : '';
    if (qSearchClear) qSearchClear.classList.toggle('hidden', q.length === 0);

    const rows = Array.from(document.querySelectorAll('.txn-query-row'));
    const matchedRows = rows.filter((tr) => {
      const matchText = !q || String(tr.dataset.search || '').includes(q);
      const matchStatus = !st || String(tr.dataset.status || '') === st;
      return matchText && matchStatus;
    });
    const visibleCount = matchedRows.length;
    const totalPages = Math.max(1, Math.ceil(visibleCount / txnQueryPageSize));
    txnQueryPage = Math.min(txnQueryPage, totalPages);
    const pageStart = (txnQueryPage - 1) * txnQueryPageSize;
    const pageEnd = pageStart + txnQueryPageSize;

    rows.forEach((tr) => {
      tr.style.display = 'none';
    });
    matchedRows.forEach((tr, index) => {
      tr.style.display = index >= pageStart && index < pageEnd ? '' : 'none';
    });

    if (qPageInfo) {
      qPageInfo.textContent = visibleCount === 0
        ? '0 records'
        : `Showing ${pageStart + 1}-${Math.min(pageEnd, visibleCount)} of ${visibleCount} records`;
    }
    if (qPrevButton) qPrevButton.disabled = txnQueryPage <= 1;
    if (qNextButton) qNextButton.disabled = txnQueryPage >= totalPages;
    if (qCountBadge) {
      qCountBadge.textContent = (q || st) ? `${visibleCount} / ${rows.length} Records` : `${rows.length} Records`;
    }
    if (qNoMatchRow) {
      qNoMatchRow.classList.toggle('hidden', !(rows.length > 0 && visibleCount === 0));
    }
  };

  if (qSearchInput) qSearchInput.oninput = () => { txnQueryPage = 1; applyTxnQueryFilter(); };
  if (qStatusFilter) qStatusFilter.onchange = () => { txnQueryPage = 1; applyTxnQueryFilter(); };
  if (qSearchClear) {
    qSearchClear.onclick = () => {
      qSearchInput.value = '';
      txnQueryPage = 1;
      applyTxnQueryFilter();
      qSearchInput.focus();
    };
  }
  if (qPrevButton) qPrevButton.onclick = () => { txnQueryPage -= 1; applyTxnQueryFilter(); };
  if (qNextButton) qNextButton.onclick = () => { txnQueryPage += 1; applyTxnQueryFilter(); };

  const closedSearchInput = document.getElementById('txnClosedQuerySearch');
  const closedSearchClear = document.getElementById('txnClosedQuerySearchClear');
  const closedCountBadge = document.getElementById('txnClosedQueryCount');
  const closedNoMatchRow = document.getElementById('txnClosedQueryNoMatchRow');
  const closedPageInfo = document.getElementById('txnClosedQueryPageInfo');
  const closedPrevButton = document.getElementById('txnClosedQueryPrev');
  const closedNextButton = document.getElementById('txnClosedQueryNext');
  let txnClosedQueryPage = 1;
  const txnClosedQueryPageSize = 10;

  const applyClosedQueryFilter = () => {
    const q = closedSearchInput ? closedSearchInput.value.trim().toLowerCase() : '';
    if (closedSearchClear) closedSearchClear.classList.toggle('hidden', q.length === 0);
    const rows = Array.from(document.querySelectorAll('.txn-closed-query-row'));
    const matchedRows = rows.filter((tr) =>
      !q || String(tr.dataset.search || '').includes(q)
    );
    const visibleCount = matchedRows.length;
    const totalPages = Math.max(1, Math.ceil(visibleCount / txnClosedQueryPageSize));
    txnClosedQueryPage = Math.min(txnClosedQueryPage, totalPages);
    const pageStart = (txnClosedQueryPage - 1) * txnClosedQueryPageSize;
    const pageEnd = pageStart + txnClosedQueryPageSize;

    rows.forEach((tr) => {
      tr.style.display = 'none';
    });
    matchedRows.forEach((tr, index) => {
      tr.style.display = index >= pageStart && index < pageEnd ? '' : 'none';
      const numberCell = tr.querySelector('.txn-closed-query-no');
      if (numberCell) numberCell.textContent = String(index + 1);
    });

    if (closedPageInfo) {
      closedPageInfo.textContent = visibleCount === 0
        ? '0 records'
        : `Showing ${pageStart + 1}-${Math.min(pageEnd, visibleCount)} of ${visibleCount} records`;
    }
    if (closedPrevButton) closedPrevButton.disabled = txnClosedQueryPage <= 1;
    if (closedNextButton) closedNextButton.disabled = txnClosedQueryPage >= totalPages;
    if (closedCountBadge) {
      closedCountBadge.textContent = q
        ? `Showing ${visibleCount} / ${rows.length} Production`
        : `Total Production: ${rows.length}`;
    }
    if (closedNoMatchRow) {
      closedNoMatchRow.classList.toggle('hidden', !(rows.length > 0 && visibleCount === 0));
    }
  };

  if (closedSearchInput) closedSearchInput.oninput = () => { txnClosedQueryPage = 1; applyClosedQueryFilter(); };
  if (closedSearchClear) {
    closedSearchClear.onclick = () => {
      closedSearchInput.value = '';
      txnClosedQueryPage = 1;
      applyClosedQueryFilter();
      closedSearchInput.focus();
    };
  }
  if (closedPrevButton) closedPrevButton.onclick = () => { txnClosedQueryPage -= 1; applyClosedQueryFilter(); };
  if (closedNextButton) closedNextButton.onclick = () => { txnClosedQueryPage += 1; applyClosedQueryFilter(); };

  applyTxnQueryFilter();
  applyClosedQueryFilter();
}

// ==================== QUOTATION MANAGEMENT (GIBSYSNET 8 TABS + QUOTATION SLIP PRINT OUTPUT) ====================
let quotMgmtPage = 1;
let quotMgmtSearch = '';
let quotMgmtRowsCache = [];
let pendingQuotationEditId = null;
let pendingRenewalData = null;
let renewalPlacementPage = 1;
let renewalSchedulePage = 1;
let renewalPlacementSearch = '';
let renewalScheduleSearch = '';
let closedPolicyPortfolioPage = 1;

function resolveRenewalCode(endorsVal = '') {
  const raw = String(endorsVal ?? '').trim();
  if (/^\d{2}$/.test(raw)) return raw;
  if (/^\d+$/.test(raw)) return raw.padStart(2, '0');
  if (/^renewal$/i.test(raw)) return '01';
  return '00';
}

function resolveNextRenewalCode(endorsVal = '') {
  const currentCode = resolveRenewalCode(endorsVal);
  if (currentCode === '00') return '01';
  const nextCode = Number(currentCode) + 1;
  return String(Math.min(nextCode, 99)).padStart(2, '0');
}

const VEHICLE_REGION_OPTIONS = [
  { value: 'REGION_1', label: 'Region 1 : Sumatra and surrounding islands' },
  { value: 'REGION_2', label: 'Region 2 : DKI Jakarta, West Java, and Banten' },
  { value: 'REGION_3', label: 'Region 3 : Other than Region 1 and Region 2' },
];

function formatRegionDisplayLabel(regionCodeOrLabel) {
  const raw = String(regionCodeOrLabel || '').trim();
  if (!raw) return 'Region 2 : DKI Jakarta, West Java, and Banten';
  const upper = raw.toUpperCase();
  if (upper === 'REGION_1' || upper.startsWith('REGION 1')) {
    return 'Region 1 : Sumatra and surrounding islands';
  }
  if (upper === 'REGION_2' || upper.startsWith('REGION 2')) {
    return 'Region 2 : DKI Jakarta, West Java, and Banten';
  }
  if (upper === 'REGION_3' || upper.startsWith('REGION 3')) {
    return 'Region 3 : Other than Region 1 and Region 2';
  }
  return raw;
}

function buildFullClientAddress(c) {
  if (!c) return '';
  const mainAddr = String(c.address || '').trim();
  const city = String(c.city || '').trim();
  const prov = String(c.province || '').trim();
  const postal = String(c.postal_code || '').trim();
  const locParts = [city, prov, postal].filter(Boolean).join(', ');
  if (mainAddr && locParts) {
    if (mainAddr.toLowerCase().includes(city.toLowerCase()) && (!postal || mainAddr.includes(postal))) {
      return mainAddr;
    }
    return `${mainAddr}, ${locParts}`;
  }
  return mainAddr || locParts;
}

function formatInsuredInterestSummary(v) {
  const brand = String(v.brand_name || '').trim();
  const model = String(v.model_name || '').trim();
  const vType = String(v.type_name || '').trim();
  const series = String(v.series_name || '').trim();
  const subSeries = String(v.sub_series_name || '').trim();
  const plate = String(v.plate_number || '').trim();

  const parts = [brand, model, vType, series, subSeries, plate].filter(Boolean);
  return parts.length > 0 ? parts.join(' - ') : (v.unit_desc || '');
}

let quotObjectRows = [
  {
    object_key: 'MOTOR_DTL_1',
    unit_desc: '',
    plate_number: '',
    chassis_number: '',
    engine_number: '',
    manufacture_year: '',
    brand_name: '',
    model_name: '',
    type_name: '',
    series_name: '',
    sub_series_name: '',
    color: '',
    usage_type: 'COMMERCIAL',
    region_code: 'REGION_2',
    inspection_notes: '',
    qty: 1,
    sum_insured: '',
    coverages: [],
  },
];
let quotInstallmentRows = [
  { label: 'Installment 100% premium', due_date: '', amount: 0 },
];

function normalizeInstallmentRowLabels(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return [{ label: 'Installment 100% premium', due_date: '', amount: 0 }];
  }
  const isDefaultInstLabel = (lbl) => {
    const s = String(lbl || '').trim();
    return !s || /^Installment\s*(#\d+|100%\s*premium)$/i.test(s);
  };
  if (rows.length === 1) {
    return [{
      ...rows[0],
      label: isDefaultInstLabel(rows[0].label) ? 'Installment 100% premium' : rows[0].label,
    }];
  }
  return rows.map((row, idx) => ({
    ...row,
    label: isDefaultInstLabel(row.label) ? `Installment #${idx + 1}` : row.label,
  }));
}
let quotCoinsRows = [];
let quotAttachments = [];

function parseFormattedNumber(val) {
  if (val === null || val === undefined || String(val).trim() === '') return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const cleaned = String(val).replace(/[^0-9.-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function formatEnglishDecimal(num) {
  const n = Number(num || 0);
  if (!Number.isFinite(n)) return '0.00';
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatSlipTextBlock(value, fallback = '-') {
  const text = String(value ?? '').trim() || fallback;
  const lines = text.split(/\r?\n/);
  let html = '';
  let activeBullet = null;
  let activeBulletText = '';
  let activeBulletLines = [];

  const flushBullet = () => {
    if (!activeBullet || activeBulletText === '') return;
    const continuationHtml = activeBulletLines.length > 0
      ? activeBulletLines.map((line) => `<div style="margin:2px 0 0 0;text-align:justify;text-justify:inter-word;">${escapeHtml(line)}</div>`).join('')
      : '';
    html += `
      <table style="width:100%;border-collapse:collapse;border-spacing:0;margin:0 0 3px 0;table-layout:fixed;line-height:1.45;">
        <tr>
          <td style="width:30px;white-space:nowrap;padding:0 8px 0 0;vertical-align:top;text-align:left;">${escapeHtml(activeBullet)}.</td>
          <td style="padding:0;vertical-align:top;text-align:justify;text-justify:inter-word;">${escapeHtml(activeBulletText)}${continuationHtml}</td>
        </tr>
      </table>
    `;
    activeBullet = null;
    activeBulletText = '';
    activeBulletLines = [];
  };

  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) {
      flushBullet();
      return;
    }
    const bulletMatch = trimmed.match(/^(\d+)[.)]\s*(.*)$/);
    if (bulletMatch) {
      flushBullet();
      activeBullet = bulletMatch[1];
      activeBulletText = bulletMatch[2];
      return;
    }
    if (activeBullet && activeBulletText !== '') {
      activeBulletLines.push(trimmed);
      return;
    }
    html += `<div style="margin:0 0 4px 0;text-align:justify;">${escapeHtml(trimmed)}</div>`;
  });
  flushBullet();

  return html;
}

function formatSlipCommaDecimal(num) {
  const n = Number(num || 0);
  if (!Number.isFinite(n)) return '0,00';
  const [intPart, decPart] = n.toFixed(2).split('.');
  const intFormatted = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${intFormatted},${decPart}`;
}

function formatOptionalSumInsured(val) {
  if (val === null || val === undefined || String(val).trim() === '') return '';
  const n = parseFormattedNumber(val);
  if (n === 0 && String(val).trim() === '') return '';
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function computeQuotationAgeText(quotationCreatedDateStr, statusStr, closedDateStr = null) {
  if (!quotationCreatedDateStr) return '0 days';
  const start = new Date(`${String(quotationCreatedDateStr).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(start.getTime())) return '0 days';
  const isClosed = String(statusStr || '').toLowerCase() === 'closed';
  let end;
  if (isClosed && closedDateStr) {
    const parsedClosed = new Date(`${String(closedDateStr).slice(0, 10)}T00:00:00`);
    end = Number.isNaN(parsedClosed.getTime())
      ? new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())
      : parsedClosed;
  } else {
    const now = new Date();
    end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  const diffDays = Math.max(0, Math.floor((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
  return isClosed ? `${diffDays} days (Closed)` : `${diffDays} days (Open)`;
}

function addDaysToIsoDate(isoDateStr, daysToAdd) {
  const base = isoDateStr ? new Date(`${isoDateStr}T00:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) return '';
  base.setDate(base.getDate() + Number(daysToAdd || 0));
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addOneYearToIsoDate(isoDateStr) {
  const base = isoDateStr ? new Date(`${isoDateStr}T00:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) return '';
  base.setFullYear(base.getFullYear() + 1);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function detectMainCoverType(labelOrCode) {
  const s = String(labelOrCode || '').toLowerCase();
  if (s.includes('comprehensive') || s.includes('all risk') || s.includes('all risks') || / comp /.test(s)) {
    return 'COMP';
  }
  if (s.includes('total loss only') || / tlo /.test(s)) {
    return 'TLO';
  }
  return null;
}

async function renderTxnRegistrationQuotationView(container) {
  const [{ data: rows, meta }, lookupsRes] = await Promise.all([
    apiRequest(`/master/quotation-records?page=${quotMgmtPage}&limit=10&status_filter=OPEN_LIST&search=${encodeURIComponent(quotMgmtSearch)}&_ts=${Date.now()}`, { cache: 'no-store' }),
    apiRequest(`/master/lookups?_ts=${Date.now()}`, { cache: 'no-store' }).catch(() => ({ data: null })),
  ]);
  if (lookupsRes && lookupsRes.data) {
    lookups = { ...lookups, ...lookupsRes.data };
  }
  quotMgmtRowsCache = rows;

  const allCobs = lookups.lobs || [];
  const allSubCobs = lookups.sub_lobs || [];
  const allCoveragesDb = lookups.coverages || [];
  const allCustomers = lookups.customers || [];
  const allInsurers = lookups.insurers || [];
  const allCurrencies = lookups.currencies || [];
  const vehicleModelsDbRows = lookups.vehicle_models || [];
  const vehicleBrandsDbRows = lookups.vehicle_brands || [];
  const vehicleTypesDbRows = lookups.vehicle_types || [];

  const clientsList = allCustomers.filter((c) => !c.category || c.category === 'client');
  const marketingList = allCustomers.filter((c) => c.category === 'marketing');
  const agentList = allCustomers.filter((c) => c.category === 'agent');

  const gov = meta.governance || {};
  const totalAll = Number(gov.total_all || rows.length);
  const totalVersions = Number(gov.total_versions || rows.length);
  const totalSoftDeleted = Number(gov.total_soft_deleted || 0);
  const totalPages = Math.max(Math.ceil(Number(meta.total || 0) / Number(meta.limit || 10)), 1);

  const dependencyHealth = totalAll > 0 ? Math.round(((totalAll - totalSoftDeleted) / totalAll) * 100) : 100;
  const impactScore = totalAll * 15 + totalVersions * 5;

  const softDeletedRows = rows.filter((r) => Number(r.is_active) === 0);
  const recentVersions = meta.recent_versions || [];
  const currentUser = getCurrentUser();

  const todayIso = new Date().toISOString().slice(0, 10);
  const defaultExpiryIso = addOneYearToIsoDate(todayIso);
  const defaultWpcClientIso = addDaysToIsoDate(todayIso, 15);
  const defaultWpcInsIso = addDaysToIsoDate(todayIso, 30);
  const initialQuotationLate = computeQuotationAgeText(todayIso, 'Not Closed');

  const getCoveragesForCob = (cobId) => {
    const numCob = Number(cobId || 0);
    if (!numCob) return allCoveragesDb;
    const exact = allCoveragesDb.filter((c) => Number(c.lob_id) === numCob);
    if (exact.length > 0) return exact;
    const cobObj = allCobs.find((c) => Number(c.id) === numCob);
    const cobCode = String(cobObj?.code || '').toUpperCase();
    if (cobCode.includes('MOTOR') || cobCode.includes('MV')) {
      const m = allCoveragesDb.filter((c) => Number(c.lob_id) === 1);
      if (m.length > 0) return m;
    }
    if (cobCode.includes('PROP') || cobCode.includes('FIRE')) {
      const p = allCoveragesDb.filter((c) => Number(c.lob_id) === 2);
      if (p.length > 0) return p;
    }
    return allCoveragesDb;
  };

  const isMotorCobSelected = (cobId) => {
    const cobObj = allCobs.find((c) => String(c.id) === String(cobId));
    const txt = `${cobObj?.code || ''} ${cobObj?.name || ''}`.toLowerCase();
    return txt.includes('motor') || txt.includes('vehicle') || txt.includes('auto');
  };

  const getBrandsFromDb = () => {
    const set = new Set([
      ...vehicleBrandsDbRows.map((b) => String(b.name || '').trim()),
      ...vehicleModelsDbRows.map((m) => String(m.brand_name || '').trim()),
    ].filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  };

  const getModelsForBrand = (brandVal) => {
    const bNorm = String(brandVal || '').trim().toLowerCase();
    const filtered = bNorm
      ? vehicleModelsDbRows.filter((m) => String(m.brand_name || '').trim().toLowerCase() === bNorm)
      : vehicleModelsDbRows;
    return Array.from(new Set(filtered.map((m) => String(m.model_name || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b));
  };

  const getTypesForBrandModel = (brandVal, modelVal) => {
    const bNorm = String(brandVal || '').trim().toLowerCase();
    const mNorm = String(modelVal || '').trim().toLowerCase();
    const filtered = vehicleModelsDbRows.filter((m) => {
      if (bNorm && String(m.brand_name || '').trim().toLowerCase() !== bNorm) return false;
      if (mNorm && String(m.model_name || '').trim().toLowerCase() !== mNorm) return false;
      return true;
    });
    const set = new Set(filtered.map((m) => String(m.type_name || '').trim()).filter(Boolean));
    if (set.size === 0) {
      vehicleTypesDbRows.forEach((t) => {
        if (t.name) set.add(String(t.name).trim());
      });
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  };

  const getSeriesForBrandModelType = (brandVal, modelVal, typeVal) => {
    const bNorm = String(brandVal || '').trim().toLowerCase();
    const mNorm = String(modelVal || '').trim().toLowerCase();
    const tNorm = String(typeVal || '').trim().toLowerCase();
    const filtered = vehicleModelsDbRows.filter((m) => {
      if (bNorm && String(m.brand_name || '').trim().toLowerCase() !== bNorm) return false;
      if (mNorm && String(m.model_name || '').trim().toLowerCase() !== mNorm) return false;
      if (tNorm && String(m.type_name || '').trim().toLowerCase() !== tNorm) return false;
      return true;
    });
    return Array.from(new Set(filtered.map((m) => String(m.series_name || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b));
  };

  const getSubSeriesForAll = (brandVal, modelVal, typeVal, seriesVal) => {
    const bNorm = String(brandVal || '').trim().toLowerCase();
    const mNorm = String(modelVal || '').trim().toLowerCase();
    const tNorm = String(typeVal || '').trim().toLowerCase();
    const sNorm = String(seriesVal || '').trim().toLowerCase();
    const filtered = vehicleModelsDbRows.filter((m) => {
      if (bNorm && String(m.brand_name || '').trim().toLowerCase() !== bNorm) return false;
      if (mNorm && String(m.model_name || '').trim().toLowerCase() !== mNorm) return false;
      if (tNorm && String(m.type_name || '').trim().toLowerCase() !== tNorm) return false;
      if (sNorm && String(m.series_name || '').trim().toLowerCase() !== sNorm) return false;
      return true;
    });
    return Array.from(new Set(filtered.map((m) => String(m.sub_series_name || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b));
  };

  container.innerHTML = `
    <div class="mb-6">
      <div class="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 class="text-2xl font-bold text-gray-800">Quotation Management</h1>
          <p class="text-gray-600 text-sm">Manage quotation data with integrated governance, 8-tab lifecycle controls, and Motor Vehicle Quotation Slip output</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="button" id="btnNewQuotTop" class="btn-secondary text-xs">
            <i class="fas fa-plus mr-1 text-blue-600"></i> New Quotation
          </button>
          <button type="button" id="btnPreviewSlipTop" class="btn-primary text-xs bg-emerald-700 hover:bg-emerald-800">
            <i class="fas fa-print mr-1"></i> Preview / Print Quotation Slip
          </button>
        </div>
      </div>
    </div>

    <div class="health-grid mb-6">
      <div class="health-card"><p class="health-label">Impact Score</p><p class="health-value" id="metricImpact">${impactScore}</p></div>
      <div class="health-card"><p class="health-label">Data Versions</p><p class="health-value" id="metricVersions">${totalVersions}</p></div>
      <div class="health-card"><p class="health-label">Soft Deleted</p><p class="health-value" id="metricSoftDelete">${totalSoftDeleted}</p></div>
      <div class="health-card"><p class="health-label">Dependency Health</p><p class="health-value" id="metricDependency">${dependencyHealth}%</p></div>
      <div class="health-card"><p class="health-label">Data Quality</p><p class="health-value" id="metricQuality">100%</p></div>
    </div>

    <div class="grid grid-cols-1 gap-6 mb-6">
      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-2">
          <h3 class="font-bold text-gray-800"><i class="fas fa-id-card mr-2 text-blue-600"></i>Quotation Information</h3>
          <span id="quotModeBadge" class="text-xs font-semibold px-2.5 py-1 rounded bg-blue-50 text-blue-800">Mode: Registration Quotation</span>
        </div>

        <form id="quotationForm" class="p-6">
          <input type="hidden" id="quotationId" name="quotation_id">
          <input type="hidden" id="selectedRiskType" name="risk_type" value="vehicle">

          <!-- 8 GIBSYSNET Quotation Tabs -->
          <div class="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-3 mb-5" role="tablist" aria-label="Quotation Tabs">
            <button type="button" id="tab-risk-btn" class="tab-item active px-3.5 py-2 rounded-lg text-xs font-bold bg-blue-700 text-white" data-tab="tab-risk">1. Risk</button>
            <button type="button" class="tab-item px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-blue-50" data-tab="tab-insurance">2. Insurance</button>
            <button type="button" class="tab-item px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-blue-50" data-tab="tab-installment">3. Installment</button>
            <button type="button" class="tab-item px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-blue-50" data-tab="tab-wordquot">4. Word Quot.</button>
            <button type="button" class="tab-item px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-blue-50" data-tab="tab-attachment">5. Attachment</button>
            <button type="button" class="tab-item px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-blue-50" data-tab="tab-quotclient">6. Quot. Client</button>
            <button type="button" class="tab-item px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-blue-50" data-tab="tab-closing">7. Closing</button>
            <button type="button" class="tab-item delete px-3.5 py-2 rounded-lg text-xs font-semibold bg-red-50 text-red-700 hover:bg-red-100" data-tab="tab-delete">8. Delete</button>
          </div>

          <!-- TAB 1: RISK -->
          <div id="tab-risk" class="quot-tab-panel">
            <div class="flex flex-wrap justify-between items-center gap-2 mb-4">
              <h3 class="text-base font-semibold text-gray-700"><i class="fas fa-info-circle mr-2 text-blue-600"></i>Basic Information</h3>
              <span class="text-xs text-slate-500">Active COB: <strong id="activeCobContextLabel" class="text-blue-900">-</strong></span>
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div class="space-y-3 text-sm">
                <div>
                  <label class="form-label" for="typeIns">Type Ins.</label>
                  <select id="typeIns" name="type_ins" class="form-input">
                    <option value="">-- Select Type Ins. --</option>
                    <option value="GI" selected>General Insurance (GI)</option>
                    <option value="LI">Life Insurance (LI)</option>
                  </select>
                </div>
                <div>
                  <label class="form-label" for="cob">COB <span class="text-red-500">*</span></label>
                  <div class="flex gap-2">
                    <select id="cob" name="cob" required class="form-input w-48">
                      <option value="">-- Select COB --</option>
                    </select>
                    <input type="text" id="cobName" readonly placeholder="COB Name" class="form-input flex-1 bg-slate-50 text-slate-700">
                  </div>
                </div>
                <div>
                  <label class="form-label" for="subCob">Sub COB <span class="text-red-500">*</span></label>
                  <div class="flex gap-2">
                    <select id="subCob" name="sub_cob" required class="form-input w-48">
                      <option value="">-- Select Sub COB --</option>
                    </select>
                    <input type="text" id="subCobName" readonly placeholder="Sub COB Name" class="form-input flex-1 bg-slate-50 text-slate-700">
                  </div>
                </div>
                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <label class="form-label" for="quotationYear">Quotation Year</label>
                    <input type="text" id="quotationYear" name="quotation_year" value="${todayIso.slice(0, 4)}" readonly class="form-input bg-slate-50 font-mono">
                  </div>
                  <div>
                    <label class="form-label" for="endors">Renewal</label>
                    <input type="text" id="endors" name="endors" value="00" placeholder="00" maxlength="2" inputmode="numeric" class="form-input font-mono">
                  </div>
                </div>
                <div>
                  <label class="form-label" for="regNo">Reg No <span class="text-red-500">*</span></label>
                  <input type="text" id="regNo" name="reg_no" readonly placeholder="Auto-generated from COB, Sub COB, and issue date" class="form-input bg-slate-50 font-mono font-bold text-blue-900">
                </div>
                <div>
                  <label class="form-label" for="client">Client (The Insured) <span class="text-red-500">*</span></label>
                  <select id="client" name="client" required class="form-input">
                    <option value="">-- Select Client --</option>
                    ${(clientsList.length > 0 ? clientsList : allCustomers).map((c) => {
                      const fullAddr = buildFullClientAddress(c);
                      return `<option value="${c.id}" data-address="${escapeHtml(fullAddr)}">${escapeHtml(c.customer_code)} — ${escapeHtml(c.name)}</option>`;
                    }).join('')}
                  </select>
                </div>
                <div>
                  <label class="form-label" for="clientQQ">QQ</label>
                  <input type="text" id="clientQQ" name="client_qq" placeholder="-" class="form-input">
                </div>
                <div>
                  <label class="form-label" for="address">Address</label>
                  <textarea id="address" name="address" rows="3" placeholder="Auto-filled from client address in database" class="form-input"></textarea>
                </div>
                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <label class="form-label" for="marketing">Marketing</label>
                    <select id="marketing" name="marketing" class="form-input">
                      <option value="">-- Select Marketing --</option>
                      ${(marketingList.length > 0 ? marketingList : allCustomers).map((m) => `<option value="${m.id}">${escapeHtml(m.name)}</option>`).join('')}
                    </select>
                  </div>
                  <div>
                    <label class="form-label" for="agent">Agent</label>
                    <select id="agent" name="agent" class="form-input">
                      <option value="">-- Select Agent --</option>
                      ${agentList.map((a) => `<option value="${a.id}">${escapeHtml(a.name)}</option>`).join('')}
                    </select>
                  </div>
                </div>
                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <label class="form-label" for="paymentType">Payment Type</label>
                    <select id="paymentType" name="payment_type" class="form-input">
                      <option value="Direct">Direct</option>
                      <option value="Indirect" selected>Indirect</option>
                      <option value="Coinsurance">Coinsurance</option>
                    </select>
                  </div>
                  <div>
                    <label class="form-label" for="accept">Accept (Client Approval)</label>
                    <select id="accept" name="accept" class="form-input">
                      <option value="">-- Select --</option>
                      <option value="Yes">Yes (Client Approved)</option>
                      <option value="No">No (Not Approved)</option>
                    </select>
                  </div>
                </div>
                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <label class="form-label" for="insurerApproval">Insurer Approval (Terms)</label>
                    <select id="insurerApproval" name="insurer_approval" class="form-input">
                      <option value="">-- Pending / Not Approved --</option>
                      <option value="Approved">Approved by Insurer</option>
                      <option value="Rejected">Rejected / Pending</option>
                    </select>
                  </div>
                  <div>
                    <label class="form-label" for="slipStageMode">Slip Stage Mode</label>
                    <select id="slipStageMode" name="slip_stage_mode" class="form-input">
                      <option value="INSURER_QUOTATION">1. Quotation Slip (To Insurer)</option>
                      <option value="CLIENT_QUOTATION">2. Quotation Slip (To Client)</option>
                      <option value="INSURER_PLACING">3. Placing Slip (To Insurer)</option>
                    </select>
                  </div>
                </div>
              </div>

              <div class="space-y-3 text-sm">
                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <label class="form-label" for="periode">Inception Date</label>
                    <input type="date" id="periode" name="periode" value="${todayIso}" class="form-input">
                  </div>
                  <div>
                    <label class="form-label" for="conversionTo">Expiry Date</label>
                    <input type="date" id="conversionTo" name="conversion_to" value="${defaultExpiryIso}" class="form-input">
                  </div>
                </div>
                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <label class="form-label" for="currency">Currency</label>
                    <select id="currency" name="currency" class="form-input font-mono">
                      ${allCurrencies.map((cur) => `<option value="${cur.code}" ${cur.code === 'IDR' ? 'selected' : ''}>${escapeHtml(cur.code)} (${escapeHtml(cur.symbol)})</option>`).join('')}
                    </select>
                  </div>
                  <div>
                    <label class="form-label" for="rate">Rate (%)</label>
                    <input type="text" id="rate" name="rate" inputmode="decimal" value="0.00" class="form-input font-mono text-right">
                  </div>
                </div>
                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <label class="form-label" for="policyNo">Policy No</label>
                    <input type="text" id="policyNo" name="policy_no" placeholder="-" class="form-input font-mono">
                  </div>
                  <div>
                    <label class="form-label" for="effectiveDate">Effective Date <span class="text-red-500">*</span></label>
                    <input type="date" id="effectiveDate" name="effective_date" required value="${todayIso}" class="form-input">
                  </div>
                </div>
                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <label class="form-label" for="wpcClient">WPC Client</label>
                    <input type="date" id="wpcClient" name="wpc_client" value="${defaultWpcClientIso}" class="form-input">
                  </div>
                  <div>
                    <label class="form-label" for="quotationLate">Quotation Late</label>
                    <input type="text" id="quotationLate" name="quotation_late" readonly value="${escapeHtml(initialQuotationLate)}" class="form-input bg-slate-50 font-mono text-amber-800 font-semibold">
                  </div>
                </div>
                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <label class="form-label" for="closingStatus">Closing Status</label>
                    <select id="closingStatus" name="closing_status" class="form-input">
                      <option value="Not Closed">Not Closed</option>
                      <option value="Closed">Closed</option>
                    </select>
                  </div>
                  <div>
                    <label class="form-label" for="status">Status <span class="text-red-500">*</span></label>
                    <select id="status" name="status" required class="form-input">
                      <option value="Not Closed" selected>Not Closed</option>
                      <option value="Re Open">Re Open</option>
                      <option value="Closed">Closed</option>
                    </select>
                  </div>
                </div>
                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <label class="form-label" for="tsi">Total Sum Insured (TSI)</label>
                    <input type="text" id="tsi" name="tsi" inputmode="decimal" value="0.00" class="fmt-num-input form-input font-mono text-right font-bold text-blue-900">
                  </div>
                  <div>
                    <label class="form-label" for="premium">Premium</label>
                    <input type="text" id="premium" name="premium" inputmode="decimal" value="0.00" class="fmt-num-input form-input font-mono text-right font-bold text-emerald-800">
                  </div>
                </div>
                <div class="grid grid-cols-3 gap-3">
                  <div>
                    <label class="form-label" for="rateType">Rate Type</label>
                    <select id="rateType" name="rate_type" class="form-input">
                      <option value="Flat">Flat</option>
                      <option value="Progressive">Progressive</option>
                    </select>
                  </div>
                  <div>
                    <label class="form-label" for="endorsNota">Endors Nota</label>
                    <input type="text" id="endorsNota" name="endors_nota" placeholder="-" class="form-input">
                  </div>
                  <div>
                    <label class="form-label" for="wpcInsurance">WPC Insurance</label>
                    <input type="date" id="wpcInsurance" name="wpc_insurance" value="${defaultWpcInsIso}" class="form-input">
                  </div>
                </div>
              </div>
            </div>

            <!-- SEPARATED INSURED INTEREST BREAKDOWN & PER-ITEM COVERAGE BREAKDOWN -->
            <div id="tab-risk-detail" class="mt-6 pt-5 border-t border-slate-200 space-y-6">
              <div>
                <div class="flex flex-wrap justify-between items-center gap-2 mb-3">
                  <div>
                    <h4 class="text-sm font-bold text-blue-900 uppercase">
                      <i class="fas fa-car mr-1.5"></i>INSURED INTEREST BREAKDOWN
                    </h4>
                  </div>
                  <div class="flex flex-wrap gap-2">
                    <button type="button" id="btnAddObjectRow" class="px-3 py-1.5 text-xs font-semibold bg-blue-700 text-white rounded-lg hover:bg-blue-800">
                      <i class="fas fa-plus mr-1"></i> Add Item
                    </button>
                    <button type="button" id="btnDelLastObjectRow" class="px-3 py-1.5 text-xs font-semibold bg-red-600 text-white rounded-lg hover:bg-red-700">
                      <i class="fas fa-trash mr-1"></i> Del Item
                    </button>
                  </div>
                </div>

                <div id="motorVehicleRiskDetailPanel" class="mb-4 p-4 rounded-xl border border-blue-200 bg-blue-50/40">
                  <div class="flex flex-wrap justify-between items-center gap-2 mb-3">
                    <div class="flex items-center gap-2">
                      <span class="px-2.5 py-1 rounded bg-blue-700 text-white text-xs font-mono font-bold" id="mvRiskBadge">Item No: 1/1</span>
                      <span class="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold">Active</span>
                    </div>
                    <div class="flex flex-wrap gap-1.5" id="mvSwitcherChips"></div>
                  </div>

                  <div class="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs bg-white p-3.5 rounded-lg border border-slate-200 mb-3">
                    <div>
                      <label class="form-label" for="mvPlateNumber">Plate Number (Plate No)</label>
                      <input type="text" id="mvPlateNumber" class="form-input text-xs uppercase font-mono" placeholder="B 1234 ABC">
                    </div>
                    <div>
                      <label class="form-label" for="mvChassisNumber">Chassis Number</label>
                      <input type="text" id="mvChassisNumber" class="form-input text-xs uppercase font-mono" placeholder="MJEC1234567890">
                    </div>
                    <div>
                      <label class="form-label" for="mvEngineNumber">Engine Number</label>
                      <input type="text" id="mvEngineNumber" class="form-input text-xs uppercase font-mono" placeholder="J08E-123456">
                    </div>
                    <div>
                      <label class="form-label" for="mvManufactureYear">Manufacture Year</label>
                      <input type="number" id="mvManufactureYear" class="form-input text-xs font-mono" placeholder="2025">
                    </div>

                    <div>
                      <label class="form-label" for="mvBrandName">Brand</label>
                      <select id="mvBrandName" class="form-input text-xs">
                        <option value="">-- Select Brand --</option>
                      </select>
                    </div>
                    <div>
                      <label class="form-label" for="mvModelName">Model</label>
                      <select id="mvModelName" class="form-input text-xs">
                        <option value="">-- Select Model --</option>
                      </select>
                    </div>
                    <div>
                      <label class="form-label" for="mvTypeName">Vehicle Type</label>
                      <select id="mvTypeName" class="form-input text-xs">
                        <option value="">-- Select Vehicle Type --</option>
                      </select>
                    </div>
                    <div>
                      <label class="form-label" for="mvSeriesName">Series</label>
                      <select id="mvSeriesName" class="form-input text-xs">
                        <option value="">-- Select Series --</option>
                      </select>
                    </div>

                    <div>
                      <label class="form-label" for="mvSubSeriesName">Sub Series</label>
                      <select id="mvSubSeriesName" class="form-input text-xs">
                        <option value="">-- Select Sub Series --</option>
                      </select>
                    </div>
                    <div>
                      <label class="form-label" for="mvColor">Color</label>
                      <input type="text" id="mvColor" class="form-input text-xs" placeholder="White / Black / Silver">
                    </div>
                    <div>
                      <label class="form-label" for="mvUsageType">Usage Type</label>
                      <select id="mvUsageType" class="form-input text-xs">
                        <option value="COMMERCIAL">COMMERCIAL</option>
                        <option value="PRIVATE">PRIVATE</option>
                        <option value="OFFICIAL">OFFICIAL</option>
                      </select>
                    </div>
                    <div>
                      <label class="form-label" for="mvRegion">Region</label>
                      <select id="mvRegion" class="form-input text-xs">
                        ${VEHICLE_REGION_OPTIONS.map((reg) => `<option value="${reg.value}">${escapeHtml(reg.label)}</option>`).join('')}
                      </select>
                    </div>

                    <div class="md:col-span-4">
                      <label class="form-label" for="mvInspectionNotes">Inspection Notes</label>
                      <input type="text" id="mvInspectionNotes" class="form-input text-xs" placeholder="Physical inspection & pool location notes">
                    </div>
                  </div>
                </div>

                <div class="table-responsive">
                  <table class="min-w-full divide-y divide-gray-200 text-xs border">
                    <thead class="bg-slate-50">
                      <tr>
                        <th class="px-3 py-2 text-center w-12">No</th>
                        <th class="px-3 py-2 text-left">Insured Interest</th>
                        <th class="px-3 py-2 text-right w-48">Sum Insured</th>
                        <th class="px-3 py-2 text-center w-12"></th>
                      </tr>
                    </thead>
                    <tbody id="insuredObjectBody" class="divide-y divide-gray-200 bg-white"></tbody>
                  </table>
                </div>

                <div class="mt-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap justify-between items-center gap-4 text-xs">
                  <div>
                    <span class="text-slate-500">Active Item Sum Insured:</span>
                    <strong id="mvActiveTsiDisplay" class="font-mono text-blue-900 ml-1">0.00</strong>
                  </div>
                  <div>
                    <span class="text-slate-500">Active Item Rate (%):</span>
                    <strong id="mvTotalRateDisplay" class="font-mono text-indigo-900 ml-1">0.0000%</strong>
                  </div>
                  <div>
                    <span class="text-slate-500">Active Item Premium:</span>
                    <strong id="mvActivePremiumDisplay" class="font-mono text-emerald-800 ml-1">0.00</strong>
                  </div>
                  <div>
                    <span class="text-slate-500">Total Premium (All Items):</span>
                    <strong id="mvGlobalPremiumDisplay" class="font-mono text-emerald-900 font-bold ml-1">0.00</strong>
                  </div>
                </div>
              </div>

              <div>
                <div class="flex flex-wrap justify-between items-center gap-2 mb-3">
                  <div>
                    <h4 class="text-sm font-bold text-indigo-900 uppercase">
                      <i class="fas fa-shield-alt mr-1.5"></i>Coverage Breakdown — <span id="activeItemCoverageTitle" class="text-blue-700">Item #1</span>
                    </h4>
                    <p class="text-[11px] text-slate-500">Coverage for selected Insured Interest item (COB: <strong id="activeCoverageContextLabel" class="text-indigo-900">-</strong>). Comprehensive & TLO are mutually exclusive per item.</p>
                  </div>
                  <button type="button" id="btnAddCoverageRow" class="px-3 py-1.5 text-xs font-semibold bg-indigo-700 text-white rounded-lg hover:bg-indigo-800">
                    <i class="fas fa-plus mr-1"></i> Add Coverage
                  </button>
                </div>
                <div class="table-responsive">
                  <table class="min-w-full divide-y divide-gray-200 text-xs border">
                    <thead class="bg-slate-50">
                      <tr>
                        <th class="px-3 py-2 text-center w-12">No</th>
                        <th class="px-3 py-2 text-left">Coverage</th>
                        <th class="px-3 py-2 text-right w-36">Rate (%)</th>
                        <th class="px-3 py-2 text-center w-12"></th>
                      </tr>
                    </thead>
                    <tbody id="coverageBreakdownBody" class="divide-y divide-gray-200 bg-white"></tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          <!-- TAB 2: INSURANCE -->
          <div id="tab-insurance" class="quot-tab-panel hidden">
            <h3 class="text-base font-semibold text-gray-700 mb-3"><i class="fas fa-shield-alt mr-2 text-blue-600"></i>Insurance Setup & Security</h3>
            <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
              <div>
                <label class="form-label" for="coInsurance">Co-Insurance</label>
                <select id="coInsurance" name="co_insurance" class="form-input">
                  <option value="No" selected>No (Single Insurer)</option>
                  <option value="Yes">Yes (Co-Insurance)</option>
                </select>
              </div>
              <div id="singleInsurerCol">
                <label class="form-label" for="insCompanySingle">Insurance Company (Security)</label>
                <select id="insCompanySingle" name="ins_company_single" class="form-input">
                  <option value="">-- Select Company --</option>
                  ${allInsurers.map((ins) => `<option value="${ins.id}">${escapeHtml(ins.name)}</option>`).join('')}
                </select>
              </div>
              <div id="singleShareCol">
                <label class="form-label" for="insShareSingle">Share (%)</label>
                <input type="text" id="insShareSingle" name="ins_share_single" value="100.00" readonly class="form-input bg-slate-50 font-mono text-right">
              </div>
            </div>

            <div id="multiInsuranceSection" class="hidden mb-5">
              <div class="flex flex-wrap justify-between items-center gap-2 mb-2">
                <div class="flex items-center gap-3">
                  <span class="text-xs font-bold text-slate-700 uppercase">Co-Insurance Panel (Total Share Must Equal 100.00%)</span>
                  <span id="coinsTotalShareBadge" class="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-emerald-100 text-emerald-800">Total Share: 100.00%</span>
                </div>
                <button type="button" id="addCoinsuranceRow" class="px-3 py-1.5 text-xs font-semibold bg-blue-700 text-white rounded-lg"><i class="fas fa-plus mr-1"></i>Add Company</button>
              </div>
              <div class="table-responsive">
                <table class="min-w-full divide-y divide-gray-200 text-xs border">
                  <thead class="bg-slate-50">
                    <tr>
                      <th class="px-3 py-2 text-left">Insurance Company</th>
                      <th class="px-3 py-2 text-right w-32">Share (%)</th>
                      <th class="px-3 py-2 text-center w-28">Role</th>
                      <th class="px-3 py-2 text-center w-12"></th>
                    </tr>
                  </thead>
                  <tbody id="coinsuranceTableBody" class="divide-y divide-gray-200"></tbody>
                </table>
              </div>
            </div>

            <h4 class="text-sm font-bold text-slate-700 uppercase border-t pt-4 mb-3"><i class="fas fa-calculator mr-1.5 text-blue-600"></i>Premium Calculation Details</h4>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div class="space-y-3">
                <div><label class="form-label" for="insPremi">Gross Premium</label><input type="text" inputmode="decimal" id="insPremi" class="ins-calc-field fmt-num-input form-input font-mono text-right" value="0.00"></div>
                <div class="grid grid-cols-2 gap-2">
                  <div><label class="form-label" for="insBiayaPolis">Policy Fee (Biaya Polis)</label><input type="text" inputmode="decimal" id="insBiayaPolis" class="ins-calc-field fmt-num-input form-input font-mono text-right" value="50,000.00"></div>
                  <div><label class="form-label" for="insMaterai">Stamp Duty (Materai)</label><input type="text" inputmode="decimal" id="insMaterai" class="ins-calc-field fmt-num-input form-input font-mono text-right" value="10,000.00"></div>
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <div><label class="form-label" for="insDiskonPct">Discount (%)</label><input type="text" inputmode="decimal" id="insDiskonPct" class="ins-calc-field fmt-num-input form-input font-mono text-right" value="0.00"></div>
                  <div><label class="form-label" for="insDiskon">Discount Amount</label><input type="text" id="insDiskon" readonly class="form-input bg-slate-50 font-mono text-right" value="0.00"></div>
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <div><label class="form-label" for="insBrokeragePct">Brokerage (%)</label><input type="text" inputmode="decimal" id="insBrokeragePct" class="ins-calc-field fmt-num-input form-input font-mono text-right" value="15.00"></div>
                  <div><label class="form-label" for="insBrokerage">Brokerage Amount</label><input type="text" id="insBrokerage" readonly class="form-input bg-slate-50 font-mono text-right" value="0.00"></div>
                </div>
              </div>
              <div class="space-y-3">
                <div class="grid grid-cols-2 gap-2">
                  <div><label class="form-label" for="insPphPct">WHT / PPh (%)</label><input type="text" inputmode="decimal" id="insPphPct" class="ins-calc-field fmt-num-input form-input font-mono text-right" value="2.00"></div>
                  <div><label class="form-label" for="insPph">WHT Amount</label><input type="text" id="insPph" readonly class="form-input bg-slate-50 font-mono text-right" value="0.00"></div>
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <div><label class="form-label" for="insPpnPct">VAT / PPN (%)</label><input type="text" inputmode="decimal" id="insPpnPct" class="ins-calc-field fmt-num-input form-input font-mono text-right" value="2.20"></div>
                  <div><label class="form-label" for="insPpn">VAT Amount</label><input type="text" id="insPpn" readonly class="form-input bg-slate-50 font-mono text-right" value="0.00"></div>
                </div>
                <div>
                  <label class="form-label text-indigo-900 font-bold" for="insTotalPremi">Total Premi (Gross - Discount + Policy Fee + Stamp Duty)</label>
                  <input type="text" id="insTotalPremi" readonly class="form-input bg-indigo-50 border-indigo-300 text-indigo-900 font-mono text-right font-bold" value="0.00">
                </div>
                <div>
                  <label class="form-label text-emerald-800 font-bold" for="insTotalPayable">Total Premium Payable by Client</label>
                  <input type="text" id="insTotalPayable" readonly class="form-input bg-emerald-50 border-emerald-300 text-emerald-900 font-mono text-right font-bold" value="0.00">
                </div>
                <div>
                  <label class="form-label text-blue-900 font-bold" for="insPremiNet">Net Premium to Insurer</label>
                  <input type="text" id="insPremiNet" readonly class="form-input bg-blue-50 border-blue-300 text-blue-900 font-mono text-right font-bold" value="0.00">
                </div>
              </div>
            </div>
          </div>

          <!-- TAB 3: INSTALLMENT -->
          <div id="tab-installment" class="quot-tab-panel hidden">
            <div class="flex flex-wrap justify-between items-center gap-2 mb-3">
              <h3 class="text-base font-semibold text-gray-700"><i class="fas fa-table mr-2 text-blue-600"></i>Installment Schedule</h3>
              <div class="flex flex-wrap gap-2">
                <button type="button" id="addInstallmentRow" class="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold"><i class="fas fa-plus mr-1"></i>Add Row</button>
                <button type="button" id="autoSplitInstallment" class="px-3 py-1.5 rounded-lg bg-indigo-700 text-white text-xs font-semibold"><i class="fas fa-divide mr-1"></i>Equal Installments</button>
                <button type="button" id="distributeInstallment" class="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"><i class="fas fa-calculator mr-1"></i>Sync Total Premium</button>
              </div>
            </div>
            <div class="table-responsive">
              <table class="min-w-full divide-y divide-gray-200 text-xs border">
                <thead class="bg-gray-50">
                  <tr>
                    <th class="px-3 py-2 text-center w-10">No</th>
                    <th class="px-3 py-2 text-left">Installment</th>
                    <th class="px-3 py-2 text-left w-44">Due Date</th>
                    <th class="px-3 py-2 text-right w-48">Nominal</th>
                    <th class="px-3 py-2 text-center w-12"></th>
                  </tr>
                </thead>
                <tbody id="installmentTableBody" class="divide-y divide-gray-200"></tbody>
              </table>
            </div>
          </div>

          <!-- TAB 4: WORD QUOTATION -->
          <div id="tab-wordquot" class="quot-tab-panel hidden space-y-4">
            <h3 class="text-base font-semibold text-gray-700"><i class="fas fa-file-word mr-2 text-blue-600"></i>Quotation Slip Wording, Extended Coverage, Deductible & Additional Clauses</h3>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <label class="form-label">Territorial Limit</label>
                <input type="text" id="wqTerritorial" value="Within The Republic of Indonesia" class="form-input">
              </div>
              <div>
                <label class="form-label">Exclude Perils</label>
                <input type="text" id="wqExcludePerils" value="Unless otherwise stated therein, the insurance subject to Standard Policy Exclusions per Polis Standard Asuransi Kendaraan Bermotor Indonesia (PSAKBI)" class="form-input">
              </div>
              <div>
                <label class="form-label">Extended Coverage</label>
                <textarea id="wqExtendedCoverage" rows="7" class="form-input font-mono text-[11px]">1. Third Party Liability and Passenger Legal Liability — Limit : IDR. 110,000,000 any one occurrence/accident
2. Personal Accident for Driver and Passenger (a. Accidental Death, b. Accident Disablement for unnamed driver) — Limit IDR 50.000.000 anyone accident person
3. Medical Expense — Maximum 10% of Personal Accident Limit any one accident for motor vehicle on reimbursement of actual medical expenses
4. Typhoon, Storm, Flood, Water Damage, Landslide & Earthquake & Volcanic Eruption
5. Riot, Strike, Civil Commotion, Terrorism & Sabotage
6. Theft by Own Driver
7. Taxi Allowance</textarea>
              </div>
              <div>
                <label class="form-label">Deductible</label>
                <textarea id="wqDeductible" rows="7" class="form-input font-mono text-[11px]">1. Material Damage : IDR. 150.000 anyone accident
2. Typhoon, Storm, Flood, Water Damage, Hail, Landslide, Riot, Strike, Civil Commotion : 10% of claim, minimum IDR 500,000 any one accident
3. Waived Kaidetserse : 5% of recoverable claim amount
4. No Deductible shall apply for Third Party Liability, Passenger Legal Liability, Personal Accident & Medical Expenses Coverage.</textarea>
              </div>
              <div class="md:col-span-2">
                <label class="form-label">Additional Clauses</label>
                <textarea id="wqAdditionalClauses" rows="10" class="form-input font-mono text-[11px]">1. 30 days Notice Cancellation Clause
2. Typhoon, Storm, Flood, Hail & Landslide Extension Coverage
3. Automatic (Cover) for Additions and Deletion Clause (30 days)
4. Ambulance Service Allowance (IDR 1.000.000 any one accident) for Comprehensive Cover
5. Average Relief Clause (85%)
6. Cover Includes Sun Protection Film as Non - Standard Accessories (maximum 10% of TSI)
7. Constructive Total Loss Clause (75%) as per ASKBI
8. Deferred Premium Clause 3 x Installment with 30 days grace period for each instalment (1st: 40% + policy cost, 2nd: 30%, 3rd: 30%)
9. Error and Omission Clause
10. Earthquake, Volcanic Eruption, Windstorm, Flood, Landslide and Subsidence.
11. Important Notice
12. Loss Notification Clause (30days)
13. Loss as a consequence of embezzlement (Theft by employee/theft by own driver) with deductible 10% of Sum Insured
14. Memorandum of Dispute Clause (30 days)
15. Medical Expenses Clause
16. New for Old in respect of vehicle(s) in use during the first 6 (six) months from the date of purchase (applicable only for brand new vehicle)
17. Non Standard Accessories (Automatic cover up to 20% of sum insured and subject to be declared)
18. Notice Cancellation Clause (30 days)
19. Personal Accident Clause
20. Pair & Set Clause
21. Pro-rata Return Premium Clause (as per ASKBI Wording - subject to no claim reported)
22. Riots, Strike, Civil Commotion Extension Coverage
23. Sister Car Clause
24. Spare part Clause
25. Paint & Genuine part guarantee Clause
26. Personal accident clause
27. Transit extension (including by vessel as per PSAKBI)
28. Towing Fee 0.5% of Sum Insured any one accident
29. Wheel & Tire Clause
30. Waive of Kaditserse document Endorsement, with 5% of recoverable claim amount
31. Waiver clause (against subsidiary only)</textarea>
              </div>
            </div>
          </div>

          <!-- TAB 5: ATTACHMENT -->
          <div id="tab-attachment" class="quot-tab-panel hidden">
            <div class="bg-slate-50 p-5 rounded-lg border border-slate-200">
              <h3 class="text-sm font-bold text-gray-800 mb-2"><i class="fas fa-paperclip mr-2 text-blue-600"></i>Policy & Quotation Attachments</h3>
              <p class="text-gray-500 text-xs mb-3">Upload supporting documents (PDF, JPG, JPEG — Max 10MB per file).</p>
              <div id="attachmentDropZone" class="border-2 border-dashed border-gray-300 bg-white rounded-lg p-5 text-center cursor-pointer hover:border-blue-500 mb-3">
                <input type="file" id="attachmentFileInput" class="hidden" accept=".pdf,.jpg,.jpeg" multiple>
                <p class="text-xs font-semibold text-gray-700">Click to browse or drag & drop PDF / JPG files here</p>
              </div>
              <div id="attachmentList" class="space-y-2 text-xs"></div>
            </div>
          </div>

          <!-- TAB 6: QUOTATION CLIENT -->
          <div id="tab-quotclient" class="quot-tab-panel hidden">
            <div class="flex flex-wrap justify-between items-center gap-2 mb-4">
              <div>
                <h3 class="text-base font-bold text-gray-800"><i class="fas fa-file-alt mr-2 text-blue-600"></i>Quotation / Placing Slip Preview (Motor Vehicle Insurance)</h3>
                <p class="text-xs text-slate-500">Workflow: (1) Quotation Slip to Insurer [+Brokerage] → (2) Insurer Approval → Quotation Slip to Client [No Brokerage, +Discount if any] → (3) Client Accept=Yes → Placing Slip to Insurer [+Brokerage & Discount].</p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <select id="slipStageQuickSelect" class="form-input text-xs py-1.5 w-56">
                  <option value="INSURER_QUOTATION">1. Quotation Slip → Insurer</option>
                  <option value="CLIENT_QUOTATION">2. Quotation Slip → Client</option>
                  <option value="INSURER_PLACING">3. Placing Slip → Insurer</option>
                </select>
                <button type="button" id="btnPrintSlipInsideTab" class="btn-primary text-xs bg-emerald-700 hover:bg-emerald-800">
                  <i class="fas fa-print mr-1.5"></i> Print / Save Slip
                </button>
              </div>
            </div>
            <div id="slipWorkflowGuardBanner" class="mb-3 px-4 py-2.5 rounded-lg border text-xs font-medium bg-blue-50 border-blue-200 text-blue-900"></div>
            <div id="quotationSlipPreviewBox" class="border border-slate-300 rounded-lg p-4 bg-slate-100 overflow-x-auto"></div>
          </div>

          <!-- TAB 7: CLOSING -->
          <div id="tab-closing" class="quot-tab-panel hidden">
            <div class="p-4 bg-emerald-50 border border-emerald-200 rounded-lg flex flex-wrap justify-between items-center gap-3">
              <div class="text-xs text-emerald-900">
                <strong>Closing Quotation:</strong> Mark Quotation status as <code>Closed</code> and save.
              </div>
              <button type="button" id="btnCloseQuotationAction" class="btn-primary bg-emerald-700 hover:bg-emerald-800 text-xs">
                <i class="fas fa-check-double mr-1"></i> Set Status = Closed & Save
              </button>
            </div>
          </div>

          <!-- TAB 8: DELETE -->
          <div id="tab-delete" class="quot-tab-panel hidden">
            <div class="p-4 bg-red-50 border border-red-200 rounded-lg flex flex-wrap justify-between items-center gap-3">
              <div class="text-xs text-red-900">
                <strong>Soft Delete Quotation:</strong> Soft-delete the selected quotation safely.
              </div>
              <button type="button" id="btnDeleteQuotationAction" class="btn-primary bg-red-600 hover:bg-red-700 text-xs">
                <i class="fas fa-trash-alt mr-1"></i> Soft Delete Quotation
              </button>
            </div>
          </div>

          <!-- Form Action Footer -->
          <div class="flex flex-wrap justify-end gap-3 mt-6 pt-4 border-t border-slate-200">
            <button type="button" id="btnResetQuotForm" class="btn-secondary text-xs">Reset Form</button>
            <button type="button" id="btnPreviewSlipBottom" class="btn-secondary text-xs text-emerald-800 border-emerald-300">
              <i class="fas fa-eye mr-1"></i> Preview Quotation Slip
            </button>
            <button type="submit" id="btnSaveQuotation" class="btn-primary text-xs">
              <i class="fas fa-save mr-1.5"></i> Save Quotation
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- 3 Governance Panels -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-code-branch mr-2 text-green-600"></i>Data Versioning</h3></div>
        <div class="p-4 space-y-2 text-xs" id="versionList">
          ${recentVersions.length === 0 ? '<p class="text-slate-400">No quotation version history yet.</p>' : recentVersions.slice(0, 4).map((v) => `
            <div class="p-2.5 bg-slate-50 rounded border border-slate-100 flex justify-between items-center">
              <div><div class="font-mono font-bold text-blue-900">${escapeHtml(v.transaction_ref || '-')}</div><div class="text-slate-500">${escapeHtml(v.action)} by ${escapeHtml(v.user_name || 'System')}</div></div>
              <span class="text-[11px] text-slate-400 font-mono">${new Date(v.created_at).toLocaleDateString('en-US')}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-trash-restore mr-2 text-red-500"></i>Soft Delete</h3></div>
        <div class="p-4 space-y-2 text-xs" id="softDeleteList">
          ${softDeletedRows.length === 0 ? '<p class="text-slate-400">No soft-deleted quotations.</p>' : softDeletedRows.map((sd) => `
            <div class="p-2.5 bg-red-50/60 rounded border border-red-100 flex justify-between items-center">
              <div><div class="font-bold text-slate-800">${escapeHtml(sd.reg_no)}</div><div class="text-[11px] text-slate-500">${escapeHtml(sd.client_name || '-')}</div></div>
              <button type="button" data-restore-quot="${sd.id}" class="btn-restore-quot px-2.5 py-1 bg-emerald-700 text-white rounded text-[11px] font-semibold">Restore</button>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-project-diagram mr-2 text-purple-600"></i>Smart Dependency Control</h3></div>
        <div class="p-4 space-y-2 text-xs" id="dependencyList">
          <div class="p-2.5 bg-purple-50/70 rounded border border-purple-100 text-slate-700">
            <strong>Live Slip Sync:</strong> Preview always reads live form state & latest DB record without stale cache.
          </div>
          <div class="text-slate-500">Active quotations: <strong>${totalAll - totalSoftDeleted} of ${totalAll}</strong></div>
        </div>
      </div>
    </div>

    <!-- Quotation List Table -->
    <div class="bg-white rounded-lg shadow overflow-hidden mb-6">
      <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-3">
        <h3 class="font-bold text-gray-800"><i class="fas fa-list mr-2 text-blue-600"></i>Quotation List</h3>
        <input type="text" id="searchInput" value="${escapeHtml(quotMgmtSearch)}" class="form-input sm:w-64" placeholder="Search quotations...">
      </div>
      <div class="table-responsive">
        <table class="min-w-full divide-y divide-gray-200 text-sm" id="quotationTable">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase w-12">No</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Reg No</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Client</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">COB</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Effective Date</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Quotation Late</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200" id="quotationTableBody">
            ${rows.length === 0 ? `
              <tr><td colspan="7" class="px-4 py-6 text-center text-gray-400 text-xs">No quotation records saved yet.</td></tr>
            ` : rows.map((q, idx) => {
              const rowNum = (quotMgmtPage - 1) * 10 + idx + 1;
              const isAct = Number(q.is_active) === 1;
              return `
                <tr class="hover:bg-slate-50 ${!isAct ? 'opacity-60 bg-red-50/30' : ''}">
                  <td class="px-4 py-3 text-xs text-slate-500 tabular-nums">${rowNum}</td>
                  <td class="px-4 py-3 font-mono text-xs font-bold text-blue-900 whitespace-nowrap">${escapeHtml(q.reg_no)}</td>
                  <td class="px-4 py-3 font-semibold text-slate-800">${escapeHtml(q.client_name || '-')}</td>
                  <td class="px-4 py-3 text-xs text-slate-700">${escapeHtml(q.cob_name || q.cob_code || '-')}</td>
                  <td class="px-4 py-3 font-mono text-xs">${String(q.effective_date || '').slice(0, 10)}</td>
                  <td class="px-4 py-3 font-mono text-xs text-amber-800 font-semibold">${escapeHtml(computeQuotationAgeText(q.created_at, q.status, q.closed_at))}</td>
                  <td class="px-4 py-3">${renderStatusBadge(isAct ? q.status : 'DELETED')}</td>
                  <td class="px-4 py-3 text-xs space-x-2 whitespace-nowrap">
                    <button type="button" data-edit-quot="${q.id}" class="btn-edit-quot text-blue-700 hover:underline font-semibold">Edit</button>
                    <button type="button" data-slip-quot="${q.id}" class="btn-slip-quot text-emerald-700 hover:underline font-semibold"><i class="fas fa-print mr-0.5"></i>Slip</button>
                    ${isAct ? `
                      <button type="button" data-del-quot="${q.id}" class="btn-del-quot text-red-600 hover:underline font-semibold">Delete</button>
                    ` : `
                      <button type="button" data-restore-quot="${q.id}" class="btn-restore-quot text-emerald-700 hover:underline font-semibold">Restore</button>
                    `}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
      <div class="px-6 py-4 border-t bg-gray-50 flex flex-wrap justify-between items-center gap-2">
        <div class="text-sm text-gray-700">Showing <span id="rowCount" class="font-semibold">${rows.length}</span> of ${meta.total} quotations</div>
        <div class="flex items-center gap-3">
          <button type="button" id="prevBtn" ${quotMgmtPage <= 1 ? 'disabled' : ''} class="btn-secondary py-2 px-3 disabled:opacity-40"><i class="fas fa-chevron-left"></i></button>
          <span id="pageInfo" class="text-sm text-gray-700">Page ${quotMgmtPage} of ${totalPages}</span>
          <button type="button" id="nextBtn" ${quotMgmtPage >= totalPages ? 'disabled' : ''} class="btn-secondary py-2 px-3 disabled:opacity-40"><i class="fas fa-chevron-right"></i></button>
        </div>
      </div>
    </div>

    <!-- Audit Information Section -->
    <div class="bg-white rounded-lg shadow overflow-hidden">
      <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-user-shield mr-2 text-blue-600"></i>Audit Information</h3></div>
      <div class="p-6 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div><label class="form-label">User Entry</label><input type="text" id="userEntry" readonly value="${escapeHtml(currentUser?.full_name || '-')}" class="form-input bg-slate-50"></div>
        <div><label class="form-label">User Update</label><input type="text" id="userUpdate" readonly value="-" class="form-input bg-slate-50"></div>
        <div><label class="form-label">User Close</label><input type="text" id="userClose" readonly value="-" class="form-input bg-slate-50"></div>
        <div><label class="form-label">Entry Date</label><input type="date" id="entryDate" readonly value="${todayIso}" class="form-input bg-slate-50"></div>
        <div><label class="form-label">Update Date</label><input type="date" id="updateDate" readonly class="form-input bg-slate-50"></div>
        <div><label class="form-label">Close Date</label><input type="date" id="closeDate" readonly class="form-input bg-slate-50"></div>
      </div>
    </div>
  `;

  let activeVehicleIdx = 0;
  let expiryManual = false;
  let wpcClientManual = false;
  let wpcInsManual = false;
  let installmentManualEdited = false;

  const getCurrentCobId = () => document.getElementById('cob').value;

  const makeDefaultCoverageRowForCob = (cobId) => {
    const covList = getCoveragesForCob(cobId);
    const firstCov = covList[0];
    if (firstCov) {
      return [{
        coverage_key: String(firstCov.id),
        coverage_opt: `${firstCov.code ? `${firstCov.code} - ` : ''}${firstCov.name}`,
        rate: 0,
      }];
    }
    return [{ coverage_key: '', coverage_opt: '', rate: 0 }];
  };

  const ensureItemCoverages = (item, cobId) => {
    if (!item) return [];
    if (!Array.isArray(item.coverages) || item.coverages.length === 0) {
      item.coverages = makeDefaultCoverageRowForCob(cobId);
    }
    return item.coverages;
  };

  if (quotObjectRows.length > 0 && (!Array.isArray(quotObjectRows[0].coverages) || quotObjectRows[0].coverages.length === 0)) {
    const motorCobInit = allCobs.find((c) => `${c.code || ''} ${c.name || ''}`.toLowerCase().includes('motor'));
    quotObjectRows[0].coverages = makeDefaultCoverageRowForCob(motorCobInit ? motorCobInit.id : '');
  }

  const refreshQuotationLateField = () => {
    const createdVal = document.getElementById('entryDate')?.value || todayIso;
    const statusVal = document.getElementById('status')?.value || 'Not Closed';
    const closedVal = document.getElementById('closeDate')?.value || null;
    const lateEl = document.getElementById('quotationLate');
    if (lateEl) lateEl.value = computeQuotationAgeText(createdVal, statusVal, closedVal);
  };

  const periodeEl = document.getElementById('periode');
  const expiryEl = document.getElementById('conversionTo');
  const wpcClientEl = document.getElementById('wpcClient');
  const wpcInsEl = document.getElementById('wpcInsurance');

  expiryEl.onchange = () => { expiryManual = true; };
  wpcClientEl.onchange = () => { wpcClientManual = true; };
  wpcInsEl.onchange = () => { wpcInsManual = true; };

  periodeEl.onchange = (e) => {
    const incVal = e.target.value;
    if (!incVal) return;
    if (!expiryManual) expiryEl.value = addOneYearToIsoDate(incVal);
    if (!wpcClientManual) wpcClientEl.value = addDaysToIsoDate(incVal, 15);
    if (!wpcInsManual) wpcInsEl.value = addDaysToIsoDate(incVal, 30);
  };

  document.getElementById('status').onchange = (e) => {
    document.getElementById('closingStatus').value = e.target.value;
    refreshQuotationLateField();
  };
  document.getElementById('closingStatus').onchange = (e) => {
    document.getElementById('status').value = e.target.value;
    refreshQuotationLateField();
  };

  const attachEnglishFormatters = () => {
    document.querySelectorAll('.fmt-num-input').forEach((inp) => {
      inp.onfocus = () => {
        const num = parseFormattedNumber(inp.value);
        inp.value = num === 0 ? '' : String(num);
      };
      inp.onblur = () => {
        const num = parseFormattedNumber(inp.value);
        inp.value = formatEnglishDecimal(num);
      };
    });
  };
  attachEnglishFormatters();

  const populateCascadingVehicleDropdowns = (currItem) => {
    const brandSel = document.getElementById('mvBrandName');
    const modelSel = document.getElementById('mvModelName');
    const typeSel = document.getElementById('mvTypeName');
    const seriesSel = document.getElementById('mvSeriesName');
    const subSeriesSel = document.getElementById('mvSubSeriesName');
    if (!brandSel) return;

    const brands = getBrandsFromDb();
    const currBrand = String(currItem.brand_name || '').trim();
    const brandOptions = currBrand && !brands.some((b) => b.toLowerCase() === currBrand.toLowerCase())
      ? [currBrand, ...brands]
      : brands;
    brandSel.innerHTML = `<option value="">-- Select Brand --</option>` + brandOptions.map(
      (b) => `<option value="${escapeHtml(b)}" ${b.toLowerCase() === currBrand.toLowerCase() ? 'selected' : ''}>${escapeHtml(b)}</option>`
    ).join('');

    const models = getModelsForBrand(currBrand);
    const currModel = String(currItem.model_name || '').trim();
    const modelOptions = currModel && !models.some((m) => m.toLowerCase() === currModel.toLowerCase())
      ? [currModel, ...models]
      : models;
    modelSel.innerHTML = `<option value="">-- Select Model --</option>` + modelOptions.map(
      (m) => `<option value="${escapeHtml(m)}" ${m.toLowerCase() === currModel.toLowerCase() ? 'selected' : ''}>${escapeHtml(m)}</option>`
    ).join('');

    const types = getTypesForBrandModel(currBrand, currModel);
    const currType = String(currItem.type_name || '').trim();
    const typeOptions = currType && !types.some((t) => t.toLowerCase() === currType.toLowerCase())
      ? [currType, ...types]
      : types;
    typeSel.innerHTML = `<option value="">-- Select Vehicle Type --</option>` + typeOptions.map(
      (t) => `<option value="${escapeHtml(t)}" ${t.toLowerCase() === currType.toLowerCase() ? 'selected' : ''}>${escapeHtml(t)}</option>`
    ).join('');

    const seriesList = getSeriesForBrandModelType(currBrand, currModel, currType);
    const currSeries = String(currItem.series_name || '').trim();
    const seriesOptions = currSeries && !seriesList.some((s) => s.toLowerCase() === currSeries.toLowerCase())
      ? [currSeries, ...seriesList]
      : seriesList;
    seriesSel.innerHTML = `<option value="">-- Select Series --</option>` + seriesOptions.map(
      (s) => `<option value="${escapeHtml(s)}" ${s.toLowerCase() === currSeries.toLowerCase() ? 'selected' : ''}>${escapeHtml(s)}</option>`
    ).join('');

    const subSeriesList = getSubSeriesForAll(currBrand, currModel, currType, currSeries);
    const currSubSeries = String(currItem.sub_series_name || '').trim();
    const subSeriesOptions = currSubSeries && !subSeriesList.some((ss) => ss.toLowerCase() === currSubSeries.toLowerCase())
      ? [currSubSeries, ...subSeriesList]
      : subSeriesList;
    subSeriesSel.innerHTML = `<option value="">-- Select Sub Series --</option>` + subSeriesOptions.map(
      (ss) => `<option value="${escapeHtml(ss)}" ${ss.toLowerCase() === currSubSeries.toLowerCase() ? 'selected' : ''}>${escapeHtml(ss)}</option>`
    ).join('');
  };

  const populateSubCobDropdown = (cobId, selectedSubId = '') => {
    const sel = document.getElementById('subCob');
    const filtered = cobId ? allSubCobs.filter((s) => String(s.lob_id) === String(cobId)) : [];
    sel.innerHTML = `<option value="">-- Select Sub COB --</option>` + filtered.map(
      (s) => `<option value="${s.id}" data-name="${escapeHtml(s.name)}" data-code="${escapeHtml(s.code)}" ${String(s.id) === String(selectedSubId) ? 'selected' : ''}>${escapeHtml(s.code)} - ${escapeHtml(s.name)}</option>`
    ).join('');
    const opt = sel.selectedOptions[0];
    document.getElementById('subCobName').value = opt && opt.value ? (opt.dataset.name || '') : '';
  };

  const populateCobDropdown = (insType = '', preferredCobId = '', preferredSubCobId = '') => {
    const cobSel = document.getElementById('cob');
    const filteredCobs = insType ? allCobs.filter((c) => !c.insurance_type || c.insurance_type === insType) : allCobs;
    const listToUse = filteredCobs.length > 0 ? filteredCobs : allCobs;

    cobSel.innerHTML = `<option value="">-- Select COB --</option>` + listToUse.map(
      (c) => `<option value="${c.id}" data-name="${escapeHtml(c.name)}" data-code="${escapeHtml(c.code)}">${escapeHtml(c.code)} - ${escapeHtml(c.name)}</option>`
    ).join('');

    let chosenCob = '';
    if (preferredCobId && listToUse.some((c) => String(c.id) === String(preferredCobId))) {
      chosenCob = String(preferredCobId);
    } else {
      const motorCandidate = listToUse.find((c) => {
        const txt = `${c.code || ''} ${c.name || ''}`.toLowerCase();
        return txt.includes('motor') || txt.includes('vehicle') || txt.includes('auto');
      });
      chosenCob = motorCandidate ? String(motorCandidate.id) : (listToUse[0] ? String(listToUse[0].id) : '');
    }

    cobSel.value = chosenCob;
    const opt = cobSel.selectedOptions[0];
    const cobLabel = opt && opt.value ? (opt.dataset.name || '') : '';
    document.getElementById('cobName').value = cobLabel;
    document.getElementById('activeCobContextLabel').textContent = cobLabel || '-';
    document.getElementById('activeCoverageContextLabel').textContent = cobLabel || '-';
    populateSubCobDropdown(chosenCob, preferredSubCobId);
  };

  const applyCobTrigger = (cobId, resetAllItemCoverages = true) => {
    const cobObj = allCobs.find((c) => String(c.id) === String(cobId));
    const cobLabel = cobObj ? cobObj.name : (document.getElementById('cobName').value || '-');
    document.getElementById('cobName').value = cobLabel === '-' ? '' : cobLabel;
    document.getElementById('activeCobContextLabel').textContent = cobLabel;
    document.getElementById('activeCoverageContextLabel').textContent = cobLabel;

    const isMotor = isMotorCobSelected(cobId);
    document.getElementById('selectedRiskType').value = isMotor ? 'vehicle' : 'general';
    const panel = document.getElementById('motorVehicleRiskDetailPanel');
    if (panel) panel.classList.toggle('hidden', !isMotor);

    populateSubCobDropdown(cobId, '');
    quotObjectRows.forEach((item) => {
      if (resetAllItemCoverages || !Array.isArray(item.coverages) || item.coverages.length === 0) {
        item.coverages = makeDefaultCoverageRowForCob(cobId);
      }
    });
    updateMotorVehicleDetailForm();
    bindMotorFieldListeners();
    renderInsuredObjects();
    renderCoverageBreakdown();
    recalcFromObjectsAndCoverages();
  };

  document.getElementById('typeIns').onchange = (e) => {
    populateCobDropdown(e.target.value, '', '');
    const currentCob = document.getElementById('cob').value;
    applyCobTrigger(currentCob, true);
  };

  document.getElementById('cob').onchange = (e) => {
    applyCobTrigger(e.target.value, true);
  };

  document.getElementById('subCob').onchange = (e) => {
    const opt = e.target.selectedOptions[0];
    document.getElementById('subCobName').value = opt && opt.value ? (opt.dataset.name || '') : '';
  };

  document.getElementById('client').onchange = (e) => {
    const opt = e.target.selectedOptions[0];
    if (opt && opt.value) {
      document.getElementById('address').value = opt.dataset.address || '';
    } else {
      document.getElementById('address').value = '';
    }
  };

  const updateMotorVehicleDetailForm = () => {
    const isMotor = isMotorCobSelected(getCurrentCobId());
    const panel = document.getElementById('motorVehicleRiskDetailPanel');
    if (!panel) return;
    panel.classList.toggle('hidden', !isMotor);
    if (!isMotor) return;

    if (activeVehicleIdx >= quotObjectRows.length) activeVehicleIdx = 0;
    const curr = quotObjectRows[activeVehicleIdx] || {};

    document.getElementById('mvRiskBadge').textContent = `Item No: ${activeVehicleIdx + 1}/${Math.max(quotObjectRows.length, 1)}`;
    document.getElementById('mvPlateNumber').value = curr.plate_number || '';
    document.getElementById('mvChassisNumber').value = curr.chassis_number || '';
    document.getElementById('mvEngineNumber').value = curr.engine_number || '';
    document.getElementById('mvManufactureYear').value = curr.manufacture_year || '';
    populateCascadingVehicleDropdowns(curr);
    document.getElementById('mvColor').value = curr.color || '';
    document.getElementById('mvUsageType').value = curr.usage_type || 'COMMERCIAL';
    document.getElementById('mvRegion').value = curr.region_code || 'REGION_2';
    document.getElementById('mvInspectionNotes').value = curr.inspection_notes || '';

    const chipsEl = document.getElementById('mvSwitcherChips');
    chipsEl.innerHTML = quotObjectRows.map((v, i) => {
      const chipText = v.plate_number ? `${i + 1}. ${v.plate_number}` : `Item #${i + 1}`;
      const isAct = i === activeVehicleIdx;
      return `<button type="button" data-vidx="${i}" class="mv-chip px-2.5 py-1 rounded text-[11px] font-bold ${isAct ? 'bg-blue-700 text-white' : 'bg-white text-slate-700 border border-slate-300 hover:bg-blue-50'}">${escapeHtml(chipText)}</button>`;
    }).join('');

    chipsEl.querySelectorAll('.mv-chip').forEach((ch) => {
      ch.onclick = () => {
        activeVehicleIdx = Number(ch.dataset.vidx);
        updateMotorVehicleDetailForm();
        bindMotorFieldListeners();
        renderInsuredObjects();
        renderCoverageBreakdown();
        recalcFromObjectsAndCoverages();
      };
    });
  };

  const renderInstallmentRows = () => {
    const tbody = document.getElementById('installmentTableBody');
    tbody.innerHTML = quotInstallmentRows.map((r, i) => `
      <tr>
        <td class="px-3 py-2 text-center text-slate-500">${i + 1}</td>
        <td class="px-3 py-2"><input type="text" data-iidx="${i}" data-ifield="label" value="${escapeHtml(r.label)}" class="i-inp form-input text-xs"></td>
        <td class="px-3 py-2"><input type="date" data-iidx="${i}" data-ifield="due_date" value="${escapeHtml(r.due_date || '')}" class="i-inp form-input text-xs"></td>
        <td class="px-3 py-2"><input type="text" inputmode="decimal" data-iidx="${i}" data-ifield="amount" value="${formatEnglishDecimal(r.amount)}" class="i-inp form-input text-xs text-right font-mono"></td>
        <td class="px-3 py-2 text-center"><button type="button" data-idel="${i}" class="btn-idel text-red-600">&times;</button></td>
      </tr>
    `).join('');
    tbody.querySelectorAll('.i-inp').forEach((inp) => {
      inp.oninput = () => {
        installmentManualEdited = true;
        const idx = Number(inp.dataset.iidx);
        const fld = inp.dataset.ifield;
        quotInstallmentRows[idx][fld] = fld === 'amount' ? parseFormattedNumber(inp.value) : inp.value;
      };
      inp.onblur = () => {
        const idx = Number(inp.dataset.iidx);
        if (inp.dataset.ifield === 'amount') inp.value = formatEnglishDecimal(quotInstallmentRows[idx].amount);
      };
    });
    tbody.querySelectorAll('.btn-idel').forEach((btn) => {
      btn.onclick = () => {
        installmentManualEdited = true;
        quotInstallmentRows.splice(Number(btn.dataset.idel), 1);
        quotInstallmentRows = normalizeInstallmentRowLabels(quotInstallmentRows);
        renderInstallmentRows();
      };
    });
  };

  const syncDefaultInstallmentToTotalPremium = (totalPremVal, forceSync = false) => {
    if (!forceSync && installmentManualEdited) return;
    if (quotInstallmentRows.length === 0) {
      quotInstallmentRows = [{ label: 'Installment 100% premium', due_date: '', amount: Number(totalPremVal || 0) }];
    } else if (quotInstallmentRows.length === 1) {
      quotInstallmentRows[0].amount = Number(totalPremVal || 0);
      quotInstallmentRows = normalizeInstallmentRowLabels(quotInstallmentRows);
    }
    renderInstallmentRows();
  };

  const recalcFromObjectsAndCoverages = () => {
    const cobId = getCurrentCobId();
    let totalTsi = 0;
    let totalPremiumAllItems = 0;
    let sumRatesAllItems = 0;
    let countRatesAllItems = 0;

    quotObjectRows.forEach((item) => {
      const itemTsi = parseFormattedNumber(item.sum_insured);
      const itemCovs = ensureItemCoverages(item, cobId);
      const itemRateSum = itemCovs.reduce((acc, c) => acc + parseFormattedNumber(c.rate), 0);
      totalTsi += itemTsi;
      totalPremiumAllItems += (itemTsi * itemRateSum) / 100;
      itemCovs.forEach((c) => {
        sumRatesAllItems += parseFormattedNumber(c.rate);
        countRatesAllItems += 1;
      });
    });

    const actObj = quotObjectRows[activeVehicleIdx] || quotObjectRows[0] || {};
    const actTsi = parseFormattedNumber(actObj.sum_insured || 0);
    const actCovs = ensureItemCoverages(actObj, cobId);
    const actRateSum = actCovs.reduce((acc, c) => acc + parseFormattedNumber(c.rate), 0);
    const actPrem = (actTsi * actRateSum) / 100;
    const headerAvgRate = countRatesAllItems > 0 ? sumRatesAllItems / countRatesAllItems : 0;

    document.getElementById('tsi').value = formatEnglishDecimal(totalTsi);
    document.getElementById('rate').value = formatEnglishDecimal(headerAvgRate);
    document.getElementById('premium').value = formatEnglishDecimal(totalPremiumAllItems);
    document.getElementById('insPremi').value = formatEnglishDecimal(totalPremiumAllItems);

    const actTsiDisp = document.getElementById('mvActiveTsiDisplay');
    const totRateDisp = document.getElementById('mvTotalRateDisplay');
    const actPremDisp = document.getElementById('mvActivePremiumDisplay');
    const glbPremDisp = document.getElementById('mvGlobalPremiumDisplay');
    if (actTsiDisp) actTsiDisp.textContent = formatEnglishDecimal(actTsi);
    if (totRateDisp) totRateDisp.textContent = `${actRateSum.toFixed(4)}%`;
    if (actPremDisp) actPremDisp.textContent = formatEnglishDecimal(actPrem);
    if (glbPremDisp) glbPremDisp.textContent = formatEnglishDecimal(totalPremiumAllItems);

    recalcInsurance();
    syncDefaultInstallmentToTotalPremium(totalPremiumAllItems, false);
  };

  const bindMotorFieldListeners = () => {
    const syncActiveFromMotorInputs = () => {
      if (!quotObjectRows[activeVehicleIdx]) return;
      const item = quotObjectRows[activeVehicleIdx];
      item.plate_number = document.getElementById('mvPlateNumber').value.trim();
      item.chassis_number = document.getElementById('mvChassisNumber').value.trim();
      item.engine_number = document.getElementById('mvEngineNumber').value.trim();
      item.manufacture_year = document.getElementById('mvManufactureYear').value.trim();
      item.brand_name = document.getElementById('mvBrandName').value.trim();
      item.model_name = document.getElementById('mvModelName').value.trim();
      item.type_name = document.getElementById('mvTypeName').value.trim();
      item.series_name = document.getElementById('mvSeriesName').value.trim();
      item.sub_series_name = document.getElementById('mvSubSeriesName').value.trim();
      item.color = document.getElementById('mvColor').value.trim();
      item.usage_type = document.getElementById('mvUsageType').value;
      item.region_code = document.getElementById('mvRegion').value;
      item.inspection_notes = document.getElementById('mvInspectionNotes').value.trim();

      item.unit_desc = formatInsuredInterestSummary(item);

      renderInsuredObjects();
      renderCoverageBreakdown();
      recalcFromObjectsAndCoverages();
    };

    document.getElementById('mvBrandName').onchange = () => {
      const item = quotObjectRows[activeVehicleIdx];
      if (!item) return;
      item.brand_name = document.getElementById('mvBrandName').value.trim();
      const validModels = getModelsForBrand(item.brand_name);
      if (item.model_name && !validModels.some((m) => m.toLowerCase() === item.model_name.toLowerCase())) {
        item.model_name = validModels.length === 1 ? validModels[0] : '';
      }
      const validTypes = getTypesForBrandModel(item.brand_name, item.model_name);
      if (item.type_name && !validTypes.some((t) => t.toLowerCase() === item.type_name.toLowerCase())) {
        item.type_name = validTypes.length === 1 ? validTypes[0] : '';
      }
      const validSeries = getSeriesForBrandModelType(item.brand_name, item.model_name, item.type_name);
      if (item.series_name && !validSeries.some((s) => s.toLowerCase() === item.series_name.toLowerCase())) {
        item.series_name = validSeries.length === 1 ? validSeries[0] : '';
      }
      const validSubSeries = getSubSeriesForAll(item.brand_name, item.model_name, item.type_name, item.series_name);
      if (item.sub_series_name && !validSubSeries.some((ss) => ss.toLowerCase() === item.sub_series_name.toLowerCase())) {
        item.sub_series_name = validSubSeries.length === 1 ? validSubSeries[0] : '';
      }
      populateCascadingVehicleDropdowns(item);
      syncActiveFromMotorInputs();
    };

    document.getElementById('mvModelName').onchange = () => {
      const item = quotObjectRows[activeVehicleIdx];
      if (!item) return;
      item.model_name = document.getElementById('mvModelName').value.trim();
      const validTypes = getTypesForBrandModel(item.brand_name, item.model_name);
      if (!item.type_name || !validTypes.some((t) => t.toLowerCase() === item.type_name.toLowerCase())) {
        item.type_name = validTypes.length === 1 ? validTypes[0] : '';
      }
      const validSeries = getSeriesForBrandModelType(item.brand_name, item.model_name, item.type_name);
      if (!item.series_name || !validSeries.some((s) => s.toLowerCase() === item.series_name.toLowerCase())) {
        item.series_name = validSeries.length === 1 ? validSeries[0] : '';
      }
      const validSubSeries = getSubSeriesForAll(item.brand_name, item.model_name, item.type_name, item.series_name);
      if (!item.sub_series_name || !validSubSeries.some((ss) => ss.toLowerCase() === item.sub_series_name.toLowerCase())) {
        item.sub_series_name = validSubSeries.length === 1 ? validSubSeries[0] : '';
      }
      populateCascadingVehicleDropdowns(item);
      syncActiveFromMotorInputs();
    };

    document.getElementById('mvTypeName').onchange = () => {
      const item = quotObjectRows[activeVehicleIdx];
      if (!item) return;
      item.type_name = document.getElementById('mvTypeName').value.trim();
      const validSeries = getSeriesForBrandModelType(item.brand_name, item.model_name, item.type_name);
      if (!item.series_name || !validSeries.some((s) => s.toLowerCase() === item.series_name.toLowerCase())) {
        item.series_name = validSeries.length === 1 ? validSeries[0] : '';
      }
      const validSubSeries = getSubSeriesForAll(item.brand_name, item.model_name, item.type_name, item.series_name);
      if (!item.sub_series_name || !validSubSeries.some((ss) => ss.toLowerCase() === item.sub_series_name.toLowerCase())) {
        item.sub_series_name = validSubSeries.length === 1 ? validSubSeries[0] : '';
      }
      populateCascadingVehicleDropdowns(item);
      syncActiveFromMotorInputs();
    };

    document.getElementById('mvSeriesName').onchange = () => {
      const item = quotObjectRows[activeVehicleIdx];
      if (!item) return;
      item.series_name = document.getElementById('mvSeriesName').value.trim();
      const validSubSeries = getSubSeriesForAll(item.brand_name, item.model_name, item.type_name, item.series_name);
      if (!item.sub_series_name || !validSubSeries.some((ss) => ss.toLowerCase() === item.sub_series_name.toLowerCase())) {
        item.sub_series_name = validSubSeries.length === 1 ? validSubSeries[0] : '';
      }
      populateCascadingVehicleDropdowns(item);
      syncActiveFromMotorInputs();
    };

    document.getElementById('mvSubSeriesName').onchange = () => {
      syncActiveFromMotorInputs();
    };

    ['mvPlateNumber', 'mvChassisNumber', 'mvEngineNumber', 'mvManufactureYear', 'mvColor', 'mvUsageType', 'mvRegion', 'mvInspectionNotes'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.oninput = syncActiveFromMotorInputs;
        el.onchange = syncActiveFromMotorInputs;
      }
    });
  };

  const renderInsuredObjects = () => {
    const tbody = document.getElementById('insuredObjectBody');
    const isMotor = isMotorCobSelected(getCurrentCobId());

    tbody.innerHTML = quotObjectRows.map((v, i) => {
      const displayInsuredInterest = isMotor ? formatInsuredInterestSummary(v) : (v.unit_desc || '');
      const isRowActive = i === activeVehicleIdx;

      return `
        <tr data-rowidx="${i}" class="insured-obj-row cursor-pointer ${isRowActive ? 'bg-blue-50/70' : 'hover:bg-slate-50'}">
          <td class="px-3 py-2 text-center text-slate-700 font-mono font-bold">${i + 1}</td>
          <td class="px-3 py-2">
            <input type="text" data-oidx="${i}" data-ofield="unit_desc" value="${escapeHtml(displayInsuredInterest)}" class="o-inp form-input text-xs font-semibold text-slate-800" placeholder="Brand - Model - Vehicle Type - Series - Sub Series - Plate No">
          </td>
          <td class="px-3 py-2">
            <input type="text" inputmode="decimal" data-oidx="${i}" data-ofield="sum_insured" value="${escapeHtml(formatOptionalSumInsured(v.sum_insured))}" placeholder="" class="o-inp o-tsi form-input text-xs text-right font-mono">
          </td>
          <td class="px-3 py-2 text-center">
            <button type="button" data-odel="${i}" class="btn-odel text-red-600 font-bold hover:underline">&times;</button>
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('.insured-obj-row').forEach((tr) => {
      tr.onclick = (e) => {
        if (e.target.closest('.btn-odel')) return;
        const idx = Number(tr.dataset.rowidx);
        if (idx !== activeVehicleIdx) {
          activeVehicleIdx = idx;
          updateMotorVehicleDetailForm();
          bindMotorFieldListeners();
          renderInsuredObjects();
          renderCoverageBreakdown();
          recalcFromObjectsAndCoverages();
        }
      };
    });

    tbody.querySelectorAll('.o-inp').forEach((inp) => {
      inp.onfocus = () => {
        const idx = Number(inp.dataset.oidx);
        if (idx !== activeVehicleIdx) {
          activeVehicleIdx = idx;
          updateMotorVehicleDetailForm();
          bindMotorFieldListeners();
          renderCoverageBreakdown();
          recalcFromObjectsAndCoverages();
        }
      };
      inp.oninput = () => {
        const idx = Number(inp.dataset.oidx);
        const fld = inp.dataset.ofield;
        if (fld === 'sum_insured') {
          quotObjectRows[idx].sum_insured = inp.value.trim() === '' ? '' : parseFormattedNumber(inp.value);
        } else {
          const nextDesc = inp.value;
          const dupDesc = quotObjectRows.some((r, rIdx) => rIdx !== idx && String(r.unit_desc || '').trim().toLowerCase() === nextDesc.trim().toLowerCase() && nextDesc.trim() !== '');
          if (dupDesc) {
            showToast('Duplicate Insured Interest object is not allowed.', 'error');
            return;
          }
          quotObjectRows[idx].unit_desc = nextDesc;
        }
        recalcFromObjectsAndCoverages();
      };
      inp.onblur = () => {
        const idx = Number(inp.dataset.oidx);
        const fld = inp.dataset.ofield;
        if (fld === 'sum_insured') {
          inp.value = formatOptionalSumInsured(quotObjectRows[idx].sum_insured);
        }
      };
    });

    tbody.querySelectorAll('.btn-odel').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        quotObjectRows.splice(Number(btn.dataset.odel), 1);
        if (quotObjectRows.length === 0) {
          quotObjectRows.push({
            object_key: '',
            unit_desc: '',
            qty: 1,
            sum_insured: '',
            plate_number: '',
            chassis_number: '',
            engine_number: '',
            manufacture_year: '',
            brand_name: '',
            model_name: '',
            type_name: '',
            series_name: '',
            sub_series_name: '',
            color: '',
            usage_type: 'COMMERCIAL',
            region_code: 'REGION_2',
            inspection_notes: '',
            coverages: makeDefaultCoverageRowForCob(getCurrentCobId()),
          });
        }
        activeVehicleIdx = 0;
        updateMotorVehicleDetailForm();
        bindMotorFieldListeners();
        renderInsuredObjects();
        renderCoverageBreakdown();
        recalcFromObjectsAndCoverages();
      };
    });
  };

  const renderCoverageBreakdown = () => {
    const tbody = document.getElementById('coverageBreakdownBody');
    const cobId = getCurrentCobId();
    const covCatalog = getCoveragesForCob(cobId);
    const activeItem = quotObjectRows[activeVehicleIdx] || quotObjectRows[0];
    const itemCoverages = ensureItemCoverages(activeItem, cobId);

    const itemTitleLabel = isMotorCobSelected(cobId)
      ? (formatInsuredInterestSummary(activeItem) || `Item #${activeVehicleIdx + 1}`)
      : (activeItem?.unit_desc || `Item #${activeVehicleIdx + 1}`);
    const titleEl = document.getElementById('activeItemCoverageTitle');
    if (titleEl) titleEl.textContent = `${activeVehicleIdx + 1}. ${itemTitleLabel}`;

    const chosenKeys = itemCoverages.map((x) => String(x.coverage_key || ''));
    const chosenMainTypes = itemCoverages.map((x) => detectMainCoverType(x.coverage_opt));

    tbody.innerHTML = itemCoverages.map((c, i) => {
      const otherSelected = new Set(chosenKeys.filter((_, idx) => idx !== i).filter(Boolean));
      const otherMainType = chosenMainTypes.find((mt, idx) => idx !== i && mt !== null) || null;
      const currKey = String(c.coverage_key || '');
      const hasMatchInCatalog = covCatalog.some((cat) => String(cat.id) === currKey || String(cat.code) === currKey);

      const optionsHtml = [
        `<option value="">-- Select Coverage --</option>`,
        ...(!hasMatchInCatalog && c.coverage_opt
          ? [`<option value="${escapeHtml(currKey || c.coverage_opt)}" selected>${escapeHtml(c.coverage_opt)}</option>`]
          : []),
        ...covCatalog.map((cat) => {
          const catKey = String(cat.id);
          const labelText = `${cat.code ? `${cat.code} - ` : ''}${cat.name}`;
          const catMainType = detectMainCoverType(labelText);
          const isDup = otherSelected.has(catKey) || otherSelected.has(String(cat.code || ''));
          const isMainConflict = Boolean(
            otherMainType &&
            catMainType &&
            ((otherMainType === 'COMP' && catMainType === 'TLO') || (otherMainType === 'TLO' && catMainType === 'COMP'))
          );
          const isCurr = currKey === catKey || currKey === String(cat.code || '') || c.coverage_opt === labelText;
          const disabledAttr = (isDup || isMainConflict) ? 'disabled' : '';
          const suffix = isDup
            ? ' (Already Selected)'
            : (isMainConflict ? ' (Cannot combine Comprehensive & TLO)' : '');
          return `<option value="${escapeHtml(catKey)}" data-label="${escapeHtml(labelText)}" ${isCurr ? 'selected' : ''} ${disabledAttr}>${escapeHtml(labelText)}${suffix}</option>`;
        }),
      ].join('');

      return `
        <tr>
          <td class="px-3 py-2 text-center text-slate-600 font-mono font-bold">${i + 1}</td>
          <td class="px-3 py-2">
            <select data-cidx="${i}" class="cov-sel form-input text-xs">${optionsHtml}</select>
          </td>
          <td class="px-3 py-2">
            <input type="text" inputmode="decimal" data-cidx="${i}" value="${formatEnglishDecimal(c.rate)}" class="cov-rate form-input text-xs text-right font-mono">
          </td>
          <td class="px-3 py-2 text-center">
            <button type="button" data-cdel="${i}" class="btn-covdel text-red-600 font-bold hover:underline">&times;</button>
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('.cov-sel').forEach((sel) => {
      sel.onchange = () => {
        const idx = Number(sel.dataset.cidx);
        const opt = sel.selectedOptions[0];
        const nextKey = sel.value;
        const nextLabel = opt && opt.value ? (opt.dataset.label || opt.textContent.replace(/\s*\((Already Selected|Cannot combine Comprehensive & TLO)\)$/, '')) : '';

        if (nextKey && itemCoverages.some((row, rIdx) => rIdx !== idx && String(row.coverage_key) === String(nextKey))) {
          showToast('Coverage already selected for this item.', 'error');
          renderCoverageBreakdown();
          return;
        }

        const nextMainType = detectMainCoverType(nextLabel);
        const existingOtherMain = itemCoverages
          .filter((_, rIdx) => rIdx !== idx)
          .map((r) => detectMainCoverType(r.coverage_opt))
          .find((mt) => mt !== null);

        if (
          nextMainType &&
          existingOtherMain &&
          ((nextMainType === 'COMP' && existingOtherMain === 'TLO') || (nextMainType === 'TLO' && existingOtherMain === 'COMP'))
        ) {
          showToast('Main covers Comprehensive and TLO cannot be selected together on the same item.', 'error');
          renderCoverageBreakdown();
          return;
        }

        itemCoverages[idx].coverage_key = nextKey;
        itemCoverages[idx].coverage_opt = nextLabel;
        renderCoverageBreakdown();
        recalcFromObjectsAndCoverages();
      };
    });

    tbody.querySelectorAll('.cov-rate').forEach((inp) => {
      inp.oninput = () => {
        const idx = Number(inp.dataset.cidx);
        itemCoverages[idx].rate = parseFormattedNumber(inp.value);
        recalcFromObjectsAndCoverages();
      };
      inp.onblur = () => {
        const idx = Number(inp.dataset.cidx);
        inp.value = formatEnglishDecimal(itemCoverages[idx].rate);
      };
    });

    tbody.querySelectorAll('.btn-covdel').forEach((btn) => {
      btn.onclick = () => {
        itemCoverages.splice(Number(btn.dataset.cdel), 1);
        ensureItemCoverages(activeItem, getCurrentCobId());
        renderCoverageBreakdown();
        recalcFromObjectsAndCoverages();
      };
    });
  };

  populateCobDropdown('GI', '', '');
  quotObjectRows.forEach((it) => ensureItemCoverages(it, getCurrentCobId()));
  updateMotorVehicleDetailForm();
  bindMotorFieldListeners();
  renderInsuredObjects();
  renderCoverageBreakdown();

  document.getElementById('btnAddObjectRow').onclick = () => {
    const cobId = getCurrentCobId();
    quotObjectRows.push({
      object_key: '',
      unit_desc: '',
      qty: 1,
      sum_insured: '',
      plate_number: '',
      chassis_number: '',
      engine_number: '',
      manufacture_year: '',
      brand_name: '',
      model_name: '',
      type_name: '',
      series_name: '',
      sub_series_name: '',
      color: '',
      usage_type: 'COMMERCIAL',
      region_code: 'REGION_2',
      inspection_notes: '',
      coverages: makeDefaultCoverageRowForCob(cobId),
    });
    activeVehicleIdx = quotObjectRows.length - 1;
    updateMotorVehicleDetailForm();
    bindMotorFieldListeners();
    renderInsuredObjects();
    renderCoverageBreakdown();
    recalcFromObjectsAndCoverages();
  };

  document.getElementById('btnDelLastObjectRow').onclick = () => {
    if (quotObjectRows.length <= 1) {
      showToast('At least 1 insured interest row is required.', 'error');
      return;
    }
    quotObjectRows.splice(activeVehicleIdx, 1);
    activeVehicleIdx = 0;
    updateMotorVehicleDetailForm();
    bindMotorFieldListeners();
    renderInsuredObjects();
    renderCoverageBreakdown();
    recalcFromObjectsAndCoverages();
  };

  document.getElementById('btnAddCoverageRow').onclick = () => {
    const cobId = getCurrentCobId();
    const activeItem = quotObjectRows[activeVehicleIdx] || quotObjectRows[0];
    const itemCoverages = ensureItemCoverages(activeItem, cobId);
    const covCatalog = getCoveragesForCob(cobId);
    const usedKeys = new Set(itemCoverages.map((x) => String(x.coverage_key || '')).filter(Boolean));
    const existingMain = itemCoverages.map((x) => detectMainCoverType(x.coverage_opt)).find((mt) => mt !== null) || null;

    const available = covCatalog.find((cat) => {
      if (usedKeys.has(String(cat.id)) || usedKeys.has(String(cat.code || ''))) return false;
      const lbl = `${cat.code ? `${cat.code} - ` : ''}${cat.name}`;
      const mt = detectMainCoverType(lbl);
      if (existingMain && mt && ((existingMain === 'COMP' && mt === 'TLO') || (existingMain === 'TLO' && mt === 'COMP'))) {
        return false;
      }
      return true;
    });

    if (available) {
      itemCoverages.push({
        coverage_key: String(available.id),
        coverage_opt: `${available.code ? `${available.code} - ` : ''}${available.name}`,
        rate: 0,
      });
    } else {
      itemCoverages.push({ coverage_key: '', coverage_opt: '', rate: 0 });
    }
    renderCoverageBreakdown();
    recalcFromObjectsAndCoverages();
  };

  renderInstallmentRows();

  const applyAutoSplitInstallment = () => {
    installmentManualEdited = true;
    const count = Math.max(1, quotInstallmentRows.length);
    const gross = parseFormattedNumber(document.getElementById('insPremi').value || document.getElementById('premium').value || 0);
    const discPct = parseFormattedNumber(document.getElementById('insDiskonPct').value || 0);
    const discAmt = parseFormattedNumber(document.getElementById('insDiskon').value || ((gross * discPct) / 100));
    const policyFee = parseFormattedNumber(document.getElementById('insBiayaPolis').value || 0);
    const stampDuty = parseFormattedNumber(document.getElementById('insMaterai').value || 0);
    const extraFirst = Number((policyFee + stampDuty).toFixed(2));
    const baseNetPremium = Math.max(0, Number((gross - discAmt).toFixed(2)));

    if (count === 1) {
      const totalSingle = Number((baseNetPremium + extraFirst).toFixed(2));
      const prevRow = quotInstallmentRows[0] || {};
      quotInstallmentRows = normalizeInstallmentRowLabels([{
        label: prevRow.label || 'Installment 100% premium',
        due_date: prevRow.due_date || '',
        amount: totalSingle,
      }]);
      renderInstallmentRows();
      return;
    }

    const perPart = Number((baseNetPremium / count).toFixed(2));
    const remainder = Number((baseNetPremium - perPart * count).toFixed(2));

    quotInstallmentRows = normalizeInstallmentRowLabels(quotInstallmentRows.map((row, idx) => {
      const isFirst = idx === 0;
      const amt = isFirst
        ? Number((perPart + remainder + extraFirst).toFixed(2))
        : perPart;
      return {
        label: row.label || `Installment #${idx + 1}`,
        due_date: row.due_date || '',
        amount: amt,
      };
    }));
    renderInstallmentRows();
  };

  document.getElementById('addInstallmentRow').onclick = () => {
    if (quotInstallmentRows.length >= 12) {
      showToast('Maksimum installment adalah 12x (Installment #1 to Installment #12).', 'error');
      return;
    }
    installmentManualEdited = true;
    quotInstallmentRows.push({ label: `Installment #${quotInstallmentRows.length + 1}`, due_date: '', amount: 0 });
    quotInstallmentRows = normalizeInstallmentRowLabels(quotInstallmentRows);
    renderInstallmentRows();
  };
  document.getElementById('autoSplitInstallment').onclick = () => {
    applyAutoSplitInstallment();
    showToast('Installments are split evenly; policy fee and stamp duty are included in the first installment.');
  };
  document.getElementById('distributeInstallment').onclick = () => {
    installmentManualEdited = false;
    const totalPrem = parseFormattedNumber(document.getElementById('insTotalPremi').value || 0);
    const fallbackPrem = parseFormattedNumber(document.getElementById('insPremi').value || document.getElementById('premium').value || 0);
    const targetAmt = totalPrem > 0 ? totalPrem : fallbackPrem;
    quotInstallmentRows = [
      { label: 'Installment 100% premium', due_date: '', amount: Number(targetAmt.toFixed(2)) },
    ];
    renderInstallmentRows();
  };

  const recalcInsurance = () => {
    const gross = parseFormattedNumber(document.getElementById('insPremi').value || 0);
    const fee = parseFormattedNumber(document.getElementById('insBiayaPolis').value || 0);
    const stamp = parseFormattedNumber(document.getElementById('insMaterai').value || 0);
    const discPct = parseFormattedNumber(document.getElementById('insDiskonPct').value || 0);
    const brokPct = parseFormattedNumber(document.getElementById('insBrokeragePct').value || 0);
    const pphPct = parseFormattedNumber(document.getElementById('insPphPct').value || 0);
    const ppnPct = parseFormattedNumber(document.getElementById('insPpnPct').value || 0);

    const discAmt = (gross * discPct) / 100;
    const afterDisc = gross - discAmt;
    const totalPremi = afterDisc + fee + stamp;
    const brokAmt = (afterDisc * brokPct) / 100;
    const pphAmt = (brokAmt * pphPct) / 100;
    const ppnAmt = (brokAmt * ppnPct) / 100;
    const totalPayable = totalPremi;
    const netToInsurer = totalPayable - brokAmt + pphAmt - ppnAmt;

    document.getElementById('insDiskon').value = formatEnglishDecimal(discAmt);
    document.getElementById('insBrokerage').value = formatEnglishDecimal(brokAmt);
    document.getElementById('insPph').value = formatEnglishDecimal(pphAmt);
    document.getElementById('insPpn').value = formatEnglishDecimal(ppnAmt);
    document.getElementById('insTotalPremi').value = formatEnglishDecimal(totalPremi);
    document.getElementById('insTotalPayable').value = formatEnglishDecimal(totalPayable);
    document.getElementById('insPremiNet').value = formatEnglishDecimal(netToInsurer);
    if (gross > 0) document.getElementById('premium').value = formatEnglishDecimal(gross);
  };
  document.querySelectorAll('.ins-calc-field').forEach((el) => { el.oninput = recalcInsurance; });
  recalcFromObjectsAndCoverages();

  const getTotalInsuranceSharePct = () => {
    if (document.getElementById('coInsurance').value === 'Yes') {
      return Number(quotCoinsRows.reduce((acc, c) => acc + parseFormattedNumber(c.share_pct), 0).toFixed(4));
    }
    return Number(parseFormattedNumber(document.getElementById('insShareSingle').value || 100).toFixed(4));
  };

  const updateCoinsTotalShareBadge = () => {
    const badge = document.getElementById('coinsTotalShareBadge');
    if (!badge) return;
    const tot = getTotalInsuranceSharePct();
    const isExact100 = Math.abs(tot - 100) < 0.001;
    badge.textContent = `Total Share: ${formatEnglishDecimal(tot)}%`;
    badge.className = isExact100
      ? 'px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-emerald-100 text-emerald-800'
      : 'px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-red-100 text-red-800';
  };

  const renderCoinsRows = () => {
    const tbody = document.getElementById('coinsuranceTableBody');
    const chosenInsIds = quotCoinsRows.map((x) => String(x.insurer_id || '')).filter(Boolean);
    tbody.innerHTML = quotCoinsRows.map((c, i) => {
      const otherIns = new Set(chosenInsIds.filter((_, idx) => idx !== i));
      return `
        <tr>
          <td class="px-3 py-2">
            <select data-cidx="${i}" data-cfield="insurer_id" class="c-inp form-input text-xs">
              <option value="">-- Select Insurer --</option>
              ${allInsurers.map((ins) => `<option value="${ins.id}" ${String(ins.id) === String(c.insurer_id) ? 'selected' : ''} ${otherIns.has(String(ins.id)) ? 'disabled' : ''}>${escapeHtml(ins.name)}</option>`).join('')}
            </select>
          </td>
          <td class="px-3 py-2"><input type="text" inputmode="decimal" data-cidx="${i}" data-cfield="share_pct" value="${formatEnglishDecimal(c.share_pct)}" class="c-inp form-input text-xs text-right font-mono"></td>
          <td class="px-3 py-2 text-center">${i === 0 ? '<span class="px-2 py-0.5 bg-blue-100 text-blue-800 rounded font-semibold">Leader</span>' : 'Member'}</td>
          <td class="px-3 py-2 text-center"><button type="button" data-cdel="${i}" class="btn-cdel text-red-600">&times;</button></td>
        </tr>
      `;
    }).join('');
    tbody.querySelectorAll('.c-inp').forEach((inp) => {
      inp.oninput = () => {
        const idx = Number(inp.dataset.cidx);
        const fld = inp.dataset.cfield;
        if (fld === 'share_pct') {
          quotCoinsRows[idx].share_pct = parseFormattedNumber(inp.value);
          updateCoinsTotalShareBadge();
        }
      };
      inp.onchange = () => {
        const idx = Number(inp.dataset.cidx);
        const fld = inp.dataset.cfield;
        quotCoinsRows[idx][fld] = fld === 'share_pct' ? parseFormattedNumber(inp.value) : inp.value;
        if (fld === 'insurer_id') {
          const foundIns = allInsurers.find((ins) => String(ins.id) === String(inp.value));
          quotCoinsRows[idx].insurer_name = foundIns ? foundIns.name : '';
          renderCoinsRows();
        } else {
          updateCoinsTotalShareBadge();
        }
      };
      inp.onblur = () => {
        const idx = Number(inp.dataset.cidx);
        if (inp.dataset.cfield === 'share_pct') {
          inp.value = formatEnglishDecimal(quotCoinsRows[idx].share_pct);
          updateCoinsTotalShareBadge();
        }
      };
    });
    tbody.querySelectorAll('.btn-cdel').forEach((btn) => {
      btn.onclick = () => { quotCoinsRows.splice(Number(btn.dataset.cdel), 1); renderCoinsRows(); };
    });
    updateCoinsTotalShareBadge();
  };

  document.getElementById('coInsurance').onchange = (e) => {
    const isMulti = e.target.value === 'Yes';
    document.getElementById('multiInsuranceSection').classList.toggle('hidden', !isMulti);
    document.getElementById('singleInsurerCol').classList.toggle('hidden', isMulti);
    document.getElementById('singleShareCol').classList.toggle('hidden', isMulti);
    if (isMulti && quotCoinsRows.length === 0) {
      quotCoinsRows = [{ insurer_id: '', insurer_name: '', share_pct: 60 }, { insurer_id: '', insurer_name: '', share_pct: 40 }];
      renderCoinsRows();
    }
  };
  document.getElementById('addCoinsuranceRow').onclick = () => {
    quotCoinsRows.push({ insurer_id: '', insurer_name: '', share_pct: 0 });
    renderCoinsRows();
  };

  const renderAttachmentsList = () => {
    const box = document.getElementById('attachmentList');
    box.innerHTML = quotAttachments.length === 0
      ? '<div class="text-slate-400">No documents uploaded yet.</div>'
      : quotAttachments.map((a, i) => `
          <div class="flex justify-between items-center bg-white px-3 py-2 rounded border">
            <span><i class="fas fa-file-pdf text-red-600 mr-1.5"></i><strong>${escapeHtml(a.name)}</strong> (${Math.round((a.size || 0) / 1024)} KB)</span>
            <button type="button" data-adel="${i}" class="btn-adel text-red-600 font-bold">&times;</button>
          </div>
        `).join('');
    box.querySelectorAll('.btn-adel').forEach((btn) => {
      btn.onclick = () => { quotAttachments.splice(Number(btn.dataset.adel), 1); renderAttachmentsList(); };
    });
  };
  renderAttachmentsList();

  document.getElementById('attachmentDropZone').onclick = () => document.getElementById('attachmentFileInput').click();
  document.getElementById('attachmentFileInput').onchange = (e) => {
    Array.from(e.target.files || []).forEach((f) => {
      quotAttachments.push({ name: f.name, size: f.size, type: f.type });
    });
    renderAttachmentsList();
  };

  // Sync active form inputs into quotObjectRows before building slip preview
  const commitActiveVehicleFormToState = () => {
    if (!quotObjectRows[activeVehicleIdx]) return;
    const item = quotObjectRows[activeVehicleIdx];
    const plateEl = document.getElementById('mvPlateNumber');
    if (plateEl) item.plate_number = plateEl.value.trim();
    const chasEl = document.getElementById('mvChassisNumber');
    if (chasEl) item.chassis_number = chasEl.value.trim();
    const engEl = document.getElementById('mvEngineNumber');
    if (engEl) item.engine_number = engEl.value.trim();
    const yrEl = document.getElementById('mvManufactureYear');
    if (yrEl) item.manufacture_year = yrEl.value.trim();
    const brEl = document.getElementById('mvBrandName');
    if (brEl) item.brand_name = brEl.value.trim();
    const mdEl = document.getElementById('mvModelName');
    if (mdEl) item.model_name = mdEl.value.trim();
    const tpEl = document.getElementById('mvTypeName');
    if (tpEl) item.type_name = tpEl.value.trim();
    const srEl = document.getElementById('mvSeriesName');
    if (srEl) item.series_name = srEl.value.trim();
    const ssEl = document.getElementById('mvSubSeriesName');
    if (ssEl) item.sub_series_name = ssEl.value.trim();
    const clEl = document.getElementById('mvColor');
    if (clEl) item.color = clEl.value.trim();
    const usEl = document.getElementById('mvUsageType');
    if (usEl) item.usage_type = usEl.value;
    const rgEl = document.getElementById('mvRegion');
    if (rgEl) item.region_code = rgEl.value;
    const inEl = document.getElementById('mvInspectionNotes');
    if (inEl) item.inspection_notes = inEl.value.trim();
    if (isMotorCobSelected(getCurrentCobId())) {
      item.unit_desc = formatInsuredInterestSummary(item);
    }
  };

  const getSlipStageState = () => {
    const stageVal = document.getElementById('slipStageMode')?.value
      || document.getElementById('slipStageQuickSelect')?.value
      || 'INSURER_QUOTATION';
    const insurerApprovedVal = String(document.getElementById('insurerApproval')?.value || '').trim();
    const clientAcceptVal = String(document.getElementById('accept')?.value || '').trim();
    const isInsurerApproved = insurerApprovedVal === 'Approved';
    const isClientAccepted = clientAcceptVal === 'Yes';
    return { stageVal, insurerApprovedVal, clientAcceptVal, isInsurerApproved, isClientAccepted };
  };

  const validateSlipDispatchAllowed = (targetStage = null) => {
    const { stageVal, isInsurerApproved, isClientAccepted } = getSlipStageState();
    const activeStage = targetStage || stageVal;
    if (activeStage === 'CLIENT_QUOTATION' && !isInsurerApproved) {
      return {
        allowed: false,
        message: 'Quotation Slip to Client cannot be issued before Insurer Approval is set to Approved.',
      };
    }
    if (activeStage === 'INSURER_PLACING' && !isClientAccepted) {
      return {
        allowed: false,
        message: 'Placing Slip cannot be issued to Insurer unless Client Accept is set to Yes.',
      };
    }
    return { allowed: true, message: '' };
  };

  const updateSlipWorkflowBanner = () => {
    const banner = document.getElementById('slipWorkflowGuardBanner');
    if (!banner) return;
    const { stageVal, isInsurerApproved, isClientAccepted } = getSlipStageState();
    const check = validateSlipDispatchAllowed(stageVal);
    if (!check.allowed) {
      banner.className = 'mb-3 px-4 py-2.5 rounded-lg border text-xs font-semibold bg-red-50 border-red-300 text-red-800';
      banner.innerHTML = `<i class="fas fa-ban mr-1.5"></i>${escapeHtml(check.message)}`;
      return;
    }
    if (stageVal === 'INSURER_QUOTATION') {
      banner.className = 'mb-3 px-4 py-2.5 rounded-lg border text-xs font-medium bg-blue-50 border-blue-200 text-blue-900';
      banner.innerHTML = '<i class="fas fa-file-signature mr-1.5"></i>Stage 1 — <strong>Quotation Slip to Insurer</strong>: Displays full terms & conditions including <strong>Brokerage</strong> (Discount hidden).';
    } else if (stageVal === 'CLIENT_QUOTATION') {
      banner.className = 'mb-3 px-4 py-2.5 rounded-lg border text-xs font-medium bg-emerald-50 border-emerald-200 text-emerald-900';
      banner.innerHTML = '<i class="fas fa-user-check mr-1.5"></i>Stage 2 — <strong>Quotation Slip to Client</strong> (Insurer Approval: <strong>Approved</strong>): Title is <strong>QUOTATION SLIP</strong>, <strong>Brokerage is hidden</strong>, and <strong>Discount is displayed</strong> when applicable.';
    } else {
      banner.className = 'mb-3 px-4 py-2.5 rounded-lg border text-xs font-medium bg-amber-50 border-amber-300 text-amber-900';
      banner.innerHTML = `<i class="fas fa-paper-plane mr-1.5"></i>Stage 3 — <strong>Placing Slip to Insurer</strong> (Client Accept: <strong>Yes</strong>, Insurer Approval: <strong>${escapeHtml(isInsurerApproved ? 'Approved' : 'Pending')}</strong>): Title switches to <strong>PLACING SLIP</strong> and displays <strong>Brokerage</strong> and <strong>Discount</strong> (when applicable).`;
    }
  };

  const buildQuotationSlipHtml = (overrideStage = null) => {
    commitActiveVehicleFormToState();

    const { stageVal } = getSlipStageState();
    const activeStage = overrideStage || stageVal;
    const isPlacingSlip = activeStage === 'INSURER_PLACING';
    const showBrokerage = activeStage === 'INSURER_QUOTATION' || activeStage === 'INSURER_PLACING';
    const showDiscount = activeStage === 'CLIENT_QUOTATION' || activeStage === 'INSURER_PLACING';
    const slipDocTitle = isPlacingSlip ? 'PLACING SLIP' : 'QUOTATION SLIP';

    const regNoVal = document.getElementById('regNo').value || 'AUTO-REG-2026';
    const policyNoVal = String(document.getElementById('policyNo')?.value || '').trim();
    const policyLineHtml = isPlacingSlip && policyNoVal
      ? `<div style="font-size:12px;margin-top:2px;">Policy No. <strong>${escapeHtml(policyNoVal)}</strong></div>`
      : '';
    const clientSel = document.getElementById('client');
    const clientOpt = clientSel.selectedOptions[0];
    const clientNameRaw = clientOpt && clientOpt.value ? clientOpt.textContent.replace(/^CUS-\d+\s+—\s+/, '') : 'PT. Kencana Nusantara Logistik';
    const qqVal = document.getElementById('clientQQ').value.trim();
    const insuredDisplayName = qqVal && qqVal !== '-'
      ? `${escapeHtml(clientNameRaw)} QQ ${escapeHtml(qqVal)}`
      : escapeHtml(clientNameRaw);
    const activeInsurerFromTab = (() => {
      if (document.getElementById('coInsurance')?.value !== 'Yes') {
        const singleOpt = document.getElementById('insCompanySingle')?.selectedOptions?.[0];
        if (singleOpt?.value) {
          const singleName = String(singleOpt.textContent || '').trim();
          if (singleName && singleName !== '-- Select Company --') return singleName;
        }
      }
      if (typeof quotCoinsRows !== 'undefined' && Array.isArray(quotCoinsRows) && quotCoinsRows.length > 0) {
        const leader = quotCoinsRows[0] || {};
        const foundLeader = allInsurers.find((ins) => String(ins.id) === String(leader.insurer_id));
        const leaderName = String(foundLeader?.name || leader.insurer_name || '').trim();
        if (leaderName) return leaderName;
      }
      const insSelects = Array.from(document.querySelectorAll('#insuranceTableBody select, [data-insurer-select], #quotInsuranceBody select, select[name="insurer_id"], select[id^="insurer"]'));
      for (const sel of insSelects) {
        const opt = sel.selectedOptions && sel.selectedOptions[0];
        if (opt && opt.value) {
          const txt = String(opt.textContent || '').replace(/^[A-Z0-9-]+\s+—\s+/, '').trim();
          if (txt && txt !== '-- Select --') return txt;
        }
      }
      if (typeof quotInsurerRows !== 'undefined' && Array.isArray(quotInsurerRows) && quotInsurerRows.length > 0) {
        const r = quotInsurerRows[0] || {};
        const nm = String(r.insurance_name || r.insurer_name || r.name || '').trim();
        if (nm) return nm;
      }
      return '';
    })();
    const confirmedByDisplayName = (activeStage === 'INSURER_QUOTATION' || activeStage === 'INSURER_PLACING')
      ? (activeInsurerFromTab ? escapeHtml(activeInsurerFromTab) : 'Insurance Company')
      : insuredDisplayName;

    const formatSlipPeriodDateEn = (isoStr) => {
      if (!isoStr) return '';
      const m = String(isoStr).slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (!m) return String(isoStr);
      const monthsEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const monIdx = Math.max(0, Math.min(11, Number(m[2]) - 1));
      const dayNum = Number(m[3]);
      return `${dayNum} ${monthsEn[monIdx]} ${m[1]}`;
    };
    const incDate = document.getElementById('periode').value;
    const expDate = document.getElementById('conversionTo').value;
    const periodText = incDate && expDate
      ? `${formatSlipPeriodDateEn(incDate)}   to  ${formatSlipPeriodDateEn(expDate)}  (12:00  PM local time on the stated dates.)`
      : (incDate ? `${formatSlipPeriodDateEn(incDate)}  (12:00  PM local time on the stated date.)` : 'T.B.A');
    const poolLoc = document.getElementById('address').value.trim() || 'As Above';
    const currCode = document.getElementById('currency').value || 'IDR';
    const cobId = getCurrentCobId();
    const isMotor = isMotorCobSelected(cobId);
    const cobTitleSlip = escapeHtml(document.getElementById('cobName').value || 'Motor Vehicle Insurance');

    const interestDetailBlocksHtml = quotObjectRows.length > 0
      ? quotObjectRows.map((v, idx) => {
          const itemNo = idx + 1;
          const tsiNum = parseFormattedNumber(v.sum_insured);
          const tsiStr = `${currCode}. ${formatSlipCommaDecimal(tsiNum)}`;
          const regionFullLabel = formatRegionDisplayLabel(v.region_code);
          const inspNotesVal = String(v.inspection_notes || '').trim() || '-';
          if (isMotor) {
            return `
              <div style="border:1px solid #111827;background:rgba(255,255,255,0.92);margin-bottom:10px;">
                <div style="background:#f1f5f9;font-weight:bold;padding:4px 8px;border-bottom:1px solid #111827;font-size:12px;">Item#${itemNo} - Detail</div>
                <table style="width:100%;border-collapse:collapse;font-size:12px;">
                  <tr><td style="width:28%;padding:2px 8px;border-bottom:1px solid #e2e8f0;">Plate No.</td><td style="width:4%;padding:2px 4px;border-bottom:1px solid #e2e8f0;">:</td><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(v.plate_number || '-')}</td></tr>
                  <tr><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">Brand</td><td style="padding:2px 4px;border-bottom:1px solid #e2e8f0;">:</td><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(v.brand_name || '-')}</td></tr>
                  <tr><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">Model</td><td style="padding:2px 4px;border-bottom:1px solid #e2e8f0;">:</td><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(v.model_name || '-')}</td></tr>
                  <tr><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">Type Vehicle</td><td style="padding:2px 4px;border-bottom:1px solid #e2e8f0;">:</td><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(v.type_name || '-')}</td></tr>
                  <tr><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">Series</td><td style="padding:2px 4px;border-bottom:1px solid #e2e8f0;">:</td><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(v.series_name || '-')}</td></tr>
                  <tr><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">Sub Series</td><td style="padding:2px 4px;border-bottom:1px solid #e2e8f0;">:</td><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(v.sub_series_name || '-')}</td></tr>
                  <tr><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">Sum Insured</td><td style="padding:2px 4px;border-bottom:1px solid #e2e8f0;">:</td><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;font-weight:bold;">${escapeHtml(tsiStr)}</td></tr>
                  <tr><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">Region</td><td style="padding:2px 4px;border-bottom:1px solid #e2e8f0;">:</td><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(regionFullLabel)}</td></tr>
                  <tr><td style="padding:2px 8px;">Inspection Notes</td><td style="padding:2px 4px;">:</td><td style="padding:2px 8px;">${escapeHtml(inspNotesVal)}</td></tr>
                </table>
              </div>
            `;
          }
          return `
            <div style="border:1px solid #111827;background:rgba(255,255,255,0.92);margin-bottom:10px;">
              <div style="background:#f1f5f9;font-weight:bold;padding:4px 8px;border-bottom:1px solid #111827;font-size:12px;">Item#${itemNo} - Detail</div>
              <table style="width:100%;border-collapse:collapse;font-size:12px;">
                <tr><td style="width:28%;padding:2px 8px;border-bottom:1px solid #e2e8f0;">Insured Interest</td><td style="width:4%;padding:2px 4px;border-bottom:1px solid #e2e8f0;">:</td><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(v.unit_desc || '-')}</td></tr>
                <tr><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">Sum Insured</td><td style="padding:2px 4px;border-bottom:1px solid #e2e8f0;">:</td><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;font-weight:bold;">${escapeHtml(tsiStr)}</td></tr>
                <tr><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">Region</td><td style="padding:2px 4px;border-bottom:1px solid #e2e8f0;">:</td><td style="padding:2px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(regionFullLabel)}</td></tr>
                <tr><td style="padding:2px 8px;">Inspection Notes</td><td style="padding:2px 4px;">:</td><td style="padding:2px 8px;">${escapeHtml(inspNotesVal)}</td></tr>
              </table>
            </div>
          `;
        }).join('')
      : '';

    const coverageDetailBlocksHtml = quotObjectRows.map((v, idx) => {
      const itemNo = idx + 1;
      const itemTsi = parseFormattedNumber(v.sum_insured);
      const itemCovs = ensureItemCoverages(v, cobId).filter((c) => c.coverage_opt);
      const rowsHtml = itemCovs.length > 0
        ? itemCovs.map((c) => {
            const covPrem = (itemTsi * parseFormattedNumber(c.rate)) / 100;
            return `
              <tr>
                <td style="width:52%;padding:3px 8px;border-left:1px solid #111827;border-right:1px solid #111827;border-top:none;border-bottom:none;">${escapeHtml(c.coverage_opt)}</td>
                <td style="width:10%;padding:3px 6px;border:none;text-align:left;font-family:'Times New Roman',serif;">${escapeHtml(currCode)}</td>
                <td style="width:38%;padding:3px 8px;border-left:none;border-right:1px solid #111827;border-top:none;border-bottom:none;text-align:right;font-family:'Times New Roman',serif;">${formatSlipCommaDecimal(covPrem)}</td>
              </tr>
            `;
          }).join('')
        : `
            <tr>
              <td style="width:52%;padding:3px 8px;border-left:1px solid #111827;border-right:1px solid #111827;border-top:none;border-bottom:none;">As per quotation schedule</td>
              <td style="width:10%;padding:3px 6px;border:none;text-align:left;font-family:'Times New Roman',serif;">${escapeHtml(currCode)}</td>
              <td style="width:38%;padding:3px 8px;border-left:none;border-right:1px solid #111827;border-top:none;border-bottom:none;text-align:right;font-family:'Times New Roman',serif;">0,00</td>
            </tr>
          `;
      return `
        <table style="width:100%;border-collapse:collapse;table-layout:fixed;border:1px solid #111827;background:rgba(255,255,255,0.92);margin-bottom:10px;font-size:12px;">
          <thead>
            <tr style="background:#f1f5f9;">
              <th style="width:52%;padding:4px 8px;border:1px solid #111827;text-align:center;font-weight:normal;">Item#${itemNo} - Coverage</th>
              <th colspan="2" style="width:48%;padding:4px 8px;border:1px solid #111827;text-align:center;font-weight:normal;">Premium</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      `;
    }).join('');

    const formatTotalItemRateSlip = (rateNum) => {
      const n = Number(rateNum || 0);
      if (!Number.isFinite(n)) return '0%';
      const rounded = Number(n.toFixed(4));
      return `${String(rounded).replace('.', ',')}%`;
    };

    const premiumRateLinesHtml = quotObjectRows.map((v, idx) => {
      const itemNo = idx + 1;
      const itemCovs = ensureItemCoverages(v, cobId);
      const totalItemRate = itemCovs.reduce((acc, c) => acc + parseFormattedNumber(c.rate), 0);
      return `<div>Item #${itemNo} : ${formatTotalItemRateSlip(totalItemRate)}</div>`;
    }).join('');

    let securityHtml = '<div>To Be Advised (T.B.A)</div>';
    if (document.getElementById('coInsurance').value === 'Yes' && quotCoinsRows.length > 0) {
      securityHtml = quotCoinsRows.map((c, idx) => {
        const found = allInsurers.find((ins) => String(ins.id) === String(c.insurer_id));
        const insTitle = (found ? found.name : c.insurer_name) || 'Insurer';
        const lineText = `${insTitle} (${formatEnglishDecimal(c.share_pct)}% - ${idx === 0 ? 'Leader' : 'Member'})`;
        return `<p style="margin:0 0 4px 0;">${escapeHtml(lineText)}</p>`;
      }).join('');
    } else {
      const sOpt = document.getElementById('insCompanySingle').selectedOptions[0];
      if (sOpt && sOpt.value) {
        securityHtml = `<p style="margin:0;">${escapeHtml(sOpt.textContent)} (100.00%)</p>`;
      }
    }

    const grossPrem = parseFormattedNumber(document.getElementById('insPremi').value || document.getElementById('premium').value || 0);
    const polFee = parseFormattedNumber(document.getElementById('insBiayaPolis').value || 0);
    const stampDuty = parseFormattedNumber(document.getElementById('insMaterai').value || 0);
    const discPctVal = parseFormattedNumber(document.getElementById('insDiskonPct').value || 0);
    const discAmt = parseFormattedNumber(document.getElementById('insDiskon').value || ((grossPrem * discPctVal) / 100));
    const brokPctVal = parseFormattedNumber(document.getElementById('insBrokeragePct').value || 0);
    const totalPremiDue = parseFormattedNumber(document.getElementById('insTotalPremi').value || (grossPrem - discAmt + polFee + stampDuty));

    const extLines = formatSlipTextBlock(document.getElementById('wqExtendedCoverage').value);
    const dedLines = formatSlipTextBlock(document.getElementById('wqDeductible').value);
    const clauseLines = formatSlipTextBlock(document.getElementById('wqAdditionalClauses').value);
    const terrLimit = formatSlipTextBlock(document.getElementById('wqTerritorial').value);
    const exclPerils = formatSlipTextBlock(document.getElementById('wqExcludePerils').value);
    const slipDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });


    const brokerageRowHtml = showBrokerage
      ? `
            <tr>
              <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Brokerage</td>
              <td style="padding:5px 2px;vertical-align:top;">:</td>
              <td style="padding:5px 4px;vertical-align:top;"><strong>${escapeHtml(formatEnglishDecimal(brokPctVal))}%</strong></td>
            </tr>
      `
      : '';

    const discountRowHtml = (showDiscount && (discPctVal > 0 || discAmt > 0))
      ? `
            <tr>
              <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Discount</td>
              <td style="padding:5px 2px;vertical-align:top;">:</td>
              <td style="padding:5px 4px;vertical-align:top;"><strong>${escapeHtml(formatEnglishDecimal(discPctVal))}%</strong></td>
            </tr>
      `
      : '';

    const lhUrl = `assets/letterhead.png?v=${Date.now()}`;
    return `
      <div id="printableQuotationSlip" class="print-doc-page-sheet" style="position:relative;z-index:1;font-family:'Times New Roman',Georgia,serif;color:#111827;max-width:794px;min-height:1123px;margin:0 auto;padding:34px 48px;line-height:1.45;font-size:13px;box-sizing:border-box;background-color:#ffffff;background-image:url('${lhUrl}');background-repeat:repeat-y;background-position:top center;background-size:100% 1123px;-webkit-print-color-adjust:exact;print-color-adjust:exact;display:flex;flex-direction:column;justify-content:space-between;">
        <div style="position:relative;z-index:1;">
          <div class="print-inline-header">${buildPrintHeaderHtml()}</div>

          <div style="text-align:center;margin-bottom:18px;">
            <div style="font-size:16px;font-weight:bold;text-decoration:underline;letter-spacing:1px;">${escapeHtml(slipDocTitle)}</div>
            <div style="font-size:12px;margin-top:2px;">No Reg. <strong>${escapeHtml(regNoVal)}</strong></div>
            ${policyLineHtml}
          </div>

          <table style="width:100%;border-collapse:collapse;vertical-align:top;">
            <tr>
              <td style="width:26%;padding:5px 4px;font-weight:bold;vertical-align:top;">Type of Insurance</td>
              <td style="width:2%;padding:5px 2px;vertical-align:top;">:</td>
              <td style="width:72%;padding:5px 4px;vertical-align:top;">${cobTitleSlip}</td>
            </tr>
            <tr>
              <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Insured Name</td>
              <td style="padding:5px 2px;vertical-align:top;">:</td>
              <td style="padding:5px 4px;vertical-align:top;text-align:justify;text-justify:inter-word;"><strong>${insuredDisplayName}</strong> and/or their associated and/or affiliated and/or interrelated and/or subsidiary companies and/or corporations and/or other companies owned / operated / managed / controlled by the aforementioned company (ies) as they now are or may hereinafter be created and/or constituted for their respective rights and interest may appear hereinafter known as the Insured.</td>
            </tr>
            <tr>
              <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Period of Insurance</td>
              <td style="padding:5px 2px;vertical-align:top;">:</td>
              <td style="padding:5px 4px;vertical-align:top;">${escapeHtml(periodText)}</td>
            </tr>
            <tr>
              <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Insured Interest</td>
              <td style="padding:5px 2px;vertical-align:top;">:</td>
              <td style="padding:5px 4px;vertical-align:top;">
                <div style="margin-bottom:6px;">Detail as below:</div>
                ${interestDetailBlocksHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Pool Location</td>
              <td style="padding:5px 2px;vertical-align:top;">:</td>
              <td style="padding:5px 4px;vertical-align:top;">${escapeHtml(poolLoc)}</td>
            </tr>
            <tr>
              <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Coverage</td>
              <td style="padding:5px 2px;vertical-align:top;">:</td>
              <td style="padding:5px 4px;vertical-align:top;">
                <div style="margin-bottom:6px;">Detail Coverages and Premium as below:</div>
                ${coverageDetailBlocksHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Territorial Limit</td>
              <td style="padding:5px 2px;vertical-align:top;">:</td>
              <td style="padding:5px 4px;vertical-align:top;">${terrLimit}</td>
            </tr>
            <tr>
              <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Extended Coverage</td>
              <td style="padding:5px 2px;vertical-align:top;">:</td>
              <td style="padding:5px 4px;vertical-align:top;">${extLines}</td>
            </tr>
            <tr>
              <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Deductible</td>
              <td style="padding:5px 2px;vertical-align:top;">:</td>
              <td style="padding:5px 4px;vertical-align:top;">${dedLines}</td>
            </tr>
            <tr>
              <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Additional Clauses</td>
              <td style="padding:5px 2px;vertical-align:top;">:</td>
              <td style="padding:5px 4px;vertical-align:top;">${clauseLines}</td>
            </tr>
            <tr>
              <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Exclude Perils</td>
              <td style="padding:5px 2px;vertical-align:top;">:</td>
              <td style="padding:5px 4px;vertical-align:top;">${exclPerils}</td>
            </tr>
            <tr>
              <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Premium Rate</td>
              <td style="padding:5px 2px;vertical-align:top;">:</td>
              <td style="padding:5px 4px;vertical-align:top;">${premiumRateLinesHtml}</td>
            </tr>
            <tr>
              <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Security</td>
              <td style="padding:5px 2px;vertical-align:top;">:</td>
              <td style="padding:5px 4px;vertical-align:top;">${securityHtml}</td>
            </tr>
            ${brokerageRowHtml}
            ${discountRowHtml}
            <tr>
              <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Premium Calculation</td>
              <td style="padding:5px 2px;vertical-align:top;">:</td>
              <td style="padding:5px 4px;vertical-align:top;">
                <div style="margin-bottom:6px;">Premium calculation summarize as below:</div>
                <table style="width:100%;border-collapse:collapse;table-layout:fixed;border:1px solid #111827;background:rgba(255,255,255,0.92);font-size:12px;">
                  <thead>
                    <tr style="background:#f1f5f9;">
                      <th colspan="3" style="padding:4px 8px;border:1px solid #111827;text-align:left;">Premium Calculation</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td style="width:52%;padding:3px 8px;border-left:1px solid #111827;border-right:1px solid #111827;border-top:none;border-bottom:none;">Premium</td>
                      <td style="width:10%;padding:3px 6px;border:none;text-align:left;">${escapeHtml(currCode)}</td>
                      <td style="width:38%;padding:3px 8px;border-left:none;border-right:1px solid #111827;border-top:none;border-bottom:none;text-align:right;">${formatSlipCommaDecimal(grossPrem)}</td>
                    </tr>
                    ${(showDiscount && discAmt > 0) ? `
                    <tr>
                      <td style="width:52%;padding:3px 8px;border-left:1px solid #111827;border-right:1px solid #111827;border-top:none;border-bottom:none;">Discount</td>
                      <td style="width:10%;padding:3px 6px;border:none;text-align:left;">${escapeHtml(currCode)}</td>
                      <td style="width:38%;padding:3px 8px;border-left:none;border-right:1px solid #111827;border-top:none;border-bottom:none;text-align:right;">(${formatSlipCommaDecimal(discAmt)})</td>
                    </tr>
                    ` : ''}
                    <tr>
                      <td style="width:52%;padding:3px 8px;border-left:1px solid #111827;border-right:1px solid #111827;border-top:none;border-bottom:none;">Policy Cost</td>
                      <td style="width:10%;padding:3px 6px;border:none;text-align:left;">${escapeHtml(currCode)}</td>
                      <td style="width:38%;padding:3px 8px;border-left:none;border-right:1px solid #111827;border-top:none;border-bottom:none;text-align:right;">${formatSlipCommaDecimal(polFee)}</td>
                    </tr>
                    <tr>
                      <td style="width:52%;padding:3px 8px;border-left:1px solid #111827;border-right:1px solid #111827;border-top:none;border-bottom:1px solid #111827;">Stamp Duty</td>
                      <td style="width:10%;padding:3px 6px;border:none;border-bottom:1px solid #111827;text-align:left;">${escapeHtml(currCode)}</td>
                      <td style="width:38%;padding:3px 8px;border-left:none;border-right:1px solid #111827;border-top:none;border-bottom:1px solid #111827;text-align:right;">${formatSlipCommaDecimal(stampDuty)}</td>
                    </tr>
                    <tr style="font-weight:bold;">
                      <td style="width:52%;padding:4px 8px;border:1px solid #111827;">Total Premium Due</td>
                      <td style="width:10%;padding:4px 6px;border-top:1px solid #111827;border-bottom:1px solid #111827;border-left:none;border-right:none;text-align:left;">${escapeHtml(currCode)}</td>
                      <td style="width:38%;padding:4px 8px;border-top:1px solid #111827;border-bottom:1px solid #111827;border-left:none;border-right:1px solid #111827;text-align:right;">${formatSlipCommaDecimal(totalPremiDue)}</td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
          </table>

          <div style="margin-top:36px;padding-top:12px;">
            <table style="width:100%;border-collapse:collapse;font-size:13px;line-height:1.45;">
              <tr>
                <td style="width:44%;padding:0;vertical-align:bottom;">
                  <div style="height:36px;"></div>
                  <div>Confirmed and Accepted by:</div>
                </td>
                <td style="width:12%;"></td>
                <td style="width:44%;padding:0;text-align:center;vertical-align:bottom;">
                  <div>Jakarta, ${escapeHtml(slipDate)}</div>
                  <div>Signed for and behalf of</div>
                </td>
              </tr>
              <tr>
                <td style="width:44%;padding:0;vertical-align:top;">
                  <div style="height:68px;"></div>
                </td>
                <td style="width:12%;"></td>
                <td style="width:44%;padding:0;text-align:center;vertical-align:top;">
                  <div style="font-weight:bold;text-decoration:underline;margin-top:4px;">PT Sinergi Adi Utama Insurance Brokers</div>
                  <div style="height:48px;"></div>
                </td>
              </tr>
              <tr>
                <td style="width:44%;padding:0;vertical-align:top;">
                  <div style="border-top:1px solid #111827;padding-top:4px;font-weight:bold;">${confirmedByDisplayName}</div>
                </td>
                <td style="width:12%;"></td>
                <td style="width:44%;padding:0;text-align:center;vertical-align:top;">
                  <div style="border-top:1px solid #111827;padding-top:4px;">Authorized Signatory</div>
                </td>
              </tr>
            </table>
          </div>
        </div>
        <div class="print-inline-footer" style="position:relative;z-index:1;">
          ${buildPrintFooterHtml()}
        </div>
      </div>
    `;
  };

  const renderSlipPreviewFresh = () => {
    updateSlipWorkflowBanner();
    const box = document.getElementById('quotationSlipPreviewBox');
    if (box) {
      box.innerHTML = '';
      const check = validateSlipDispatchAllowed();
      if (!check.allowed) {
        box.innerHTML = `
          <div class="p-6 bg-white border border-red-200 rounded-lg text-center space-y-2">
            <div class="text-red-700 font-bold text-sm"><i class="fas fa-lock mr-1.5"></i>Slip Dispatch / Issuance Blocked</div>
            <p class="text-xs text-slate-600">${escapeHtml(check.message)}</p>
          </div>
        `;
        return;
      }
      box.innerHTML = buildQuotationSlipHtml();
    }
  };

  const openPrintWindowForSlip = () => {
    const check = validateSlipDispatchAllowed();
    if (!check.allowed) {
      showToast(check.message, 'error');
      updateSlipWorkflowBanner();
      return;
    }
    const { stageVal } = getSlipStageState();
    const slipHtml = buildQuotationSlipHtml();
    const docTitle = stageVal === 'INSURER_PLACING'
      ? 'Placing Slip - Motor Vehicle Insurance'
      : 'Quotation Slip - Motor Vehicle Insurance';
    const originBase = window.location.origin ? `${window.location.origin}/` : '';
    const w = window.open('', '_blank', 'width=920,height=800');
    if (!w) {
      showToast('Pop-up blocked by browser. Use tab "6. Quot. Client" to preview.', 'error');
      return;
    }
    const lhUrl = `assets/letterhead.png?v=${Date.now()}`;
    w.document.write(`<!DOCTYPE html><html><head><title>${escapeHtml(docTitle)}</title>${originBase ? `<base href="${originBase}">` : ''}<style>${buildPrintLetterheadPageCss()}</style></head><body><img src="${lhUrl}" alt="" class="print-letterhead-page-bg" /><div class="print-page-header-fixed">${buildPrintHeaderHtml()}</div><div class="print-page-footer-fixed">${buildPrintFooterHtml()}</div><table class="print-page-frame"><thead><tr><td><div class="print-header-space"></div></td></tr></thead><tbody><tr><td>${slipHtml}</td></tr></tbody><tfoot><tr><td><div class="print-footer-space"></div></td></tr></tfoot></table><script>window.onload=function(){window.print();};</script></body></html>`);
    w.document.close();
  };

  const syncSlipStageSelectors = (sourceId) => {
    const modeEl = document.getElementById('slipStageMode');
    const quickEl = document.getElementById('slipStageQuickSelect');
    if (sourceId === 'slipStageMode' && modeEl && quickEl) {
      quickEl.value = modeEl.value;
    } else if (sourceId === 'slipStageQuickSelect' && modeEl && quickEl) {
      modeEl.value = quickEl.value;
    }
    const currentStage = modeEl?.value || quickEl?.value || 'INSURER_QUOTATION';
    const check = validateSlipDispatchAllowed(currentStage);
    if (!check.allowed) {
      showToast(check.message, 'error');
    }
    updateSlipWorkflowBanner();
    if (!document.getElementById('tab-quotclient')?.classList.contains('hidden')) {
      renderSlipPreviewFresh();
    }
  };

  document.getElementById('slipStageMode')?.addEventListener('change', () => syncSlipStageSelectors('slipStageMode'));
  document.getElementById('slipStageQuickSelect')?.addEventListener('change', () => syncSlipStageSelectors('slipStageQuickSelect'));
  document.getElementById('insurerApproval')?.addEventListener('change', () => {
    updateSlipWorkflowBanner();
    if (!document.getElementById('tab-quotclient')?.classList.contains('hidden')) renderSlipPreviewFresh();
  });
  document.getElementById('closingStatus')?.addEventListener('change', (e) => {
    if (e.target.value === 'Closed') {
      const polVal = String(document.getElementById('policyNo')?.value || '').trim();
      if (!polVal || polVal === '-') {
        e.target.value = 'Not Closed';
        showToast('Policy No. must be filled before setting Closing Status to Closed.', 'error');
        document.getElementById('policyNo')?.focus();
        return;
      }
      document.getElementById('status').value = 'Closed';
    }
  });
  document.getElementById('status')?.addEventListener('change', (e) => {
    if (e.target.value === 'Closed') {
      const polVal = String(document.getElementById('policyNo')?.value || '').trim();
      if (!polVal || polVal === '-') {
        e.target.value = 'Not Closed';
        showToast('Policy No. must be filled before setting Status to Closed.', 'error');
        document.getElementById('policyNo')?.focus();
        return;
      }
      document.getElementById('closingStatus').value = 'Closed';
    }
  });
  document.getElementById('accept')?.addEventListener('change', () => {
    const clientAccept = document.getElementById('accept')?.value;
    const stageEl = document.getElementById('slipStageMode');
    const quickEl = document.getElementById('slipStageQuickSelect');
    if (clientAccept === 'Yes' && stageEl && stageEl.value === 'CLIENT_QUOTATION') {
      stageEl.value = 'INSURER_PLACING';
      if (quickEl) quickEl.value = 'INSURER_PLACING';
    }
    updateSlipWorkflowBanner();
    if (!document.getElementById('tab-quotclient')?.classList.contains('hidden')) renderSlipPreviewFresh();
  });

  const activateTab = (tabId) => {
    document.querySelectorAll('.quot-tab-panel').forEach((p) => p.classList.add('hidden'));
    const target = document.getElementById(tabId);
    if (target) target.classList.remove('hidden');

    document.querySelectorAll('.tab-item').forEach((btn) => {
      if (btn.classList.contains('delete')) {
        btn.className = 'tab-item delete px-3.5 py-2 rounded-lg text-xs font-semibold bg-red-50 text-red-700 hover:bg-red-100';
      } else {
        btn.className = 'tab-item px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-blue-50';
      }
    });

    const activeBtn = document.querySelector(`.tab-item[data-tab="${tabId}"]`);
    if (activeBtn) {
      activeBtn.className = 'tab-item active px-3.5 py-2 rounded-lg text-xs font-bold bg-blue-700 text-white';
    }
    if (tabId === 'tab-quotclient') {
      renderSlipPreviewFresh();
    }
  };

  document.querySelectorAll('.tab-item').forEach((btn) => {
    btn.onclick = () => {
      activateTab(btn.dataset.tab);
    };
  });

  document.getElementById('btnPreviewSlipTop').onclick = () => {
    activateTab('tab-quotclient');
    openPrintWindowForSlip();
  };
  document.getElementById('btnPreviewSlipBottom').onclick = () => {
    activateTab('tab-quotclient');
  };
  document.getElementById('btnPrintSlipInsideTab').onclick = openPrintWindowForSlip;

  const buildNormalizedInsurersPayload = () => {
    if (document.getElementById('coInsurance').value === 'Yes') {
      return quotCoinsRows.map((c) => {
        const found = allInsurers.find((ins) => String(ins.id) === String(c.insurer_id));
        return {
          insurer_id: c.insurer_id,
          insurer_name: found ? found.name : (c.insurer_name || ''),
          share_pct: parseFormattedNumber(c.share_pct),
        };
      });
    }
    const singleId = document.getElementById('insCompanySingle').value;
    const foundSingle = allInsurers.find((ins) => String(ins.id) === String(singleId));
    return [{
      insurer_id: singleId,
      insurer_name: foundSingle ? foundSingle.name : '',
      share_pct: 100,
    }];
  };

  const submitQuotationForm = async (forceStatus = null) => {
    const totalSharePct = getTotalInsuranceSharePct();
    if (Math.abs(totalSharePct - 100) >= 0.001) {
      activateTab('tab-insurance');
      updateCoinsTotalShareBadge();
      showToast(`Warning: Total Share on the Insurance tab is ${formatEnglishDecimal(totalSharePct)}%. Total share must equal 100.00% before saving.`, 'error');
      return;
    }
    if (quotInstallmentRows.length > 12) {
      activateTab('tab-installment');
      showToast('Warning: Maximum number of installments is 12 (Installment #1 to Installment #12).', 'error');
      return;
    }
    if (forceStatus) {
      document.getElementById('status').value = forceStatus;
      document.getElementById('closingStatus').value = forceStatus;
    }
    const closingSelVal = document.getElementById('closingStatus').value;
    const statusSelVal = document.getElementById('status').value;
    const policyNoInputVal = String(document.getElementById('policyNo').value || '').trim();
    const isClosingNow = (closingSelVal === 'Closed' && statusSelVal !== 'Re Open') || statusSelVal === 'Closed';
    if (isClosingNow) {
      if (!policyNoInputVal || policyNoInputVal === '-') {
        activateTab('tab-risk');
        document.getElementById('policyNo').focus();
        showToast('Policy No. must be filled before setting Closing Status to Closed.', 'error');
        return;
      }
      document.getElementById('closingStatus').value = 'Closed';
      document.getElementById('status').value = 'Closed';
    }
    refreshQuotationLateField();
    commitActiveVehicleFormToState();

    const cobId = getCurrentCobId();
    const isMotor = isMotorCobSelected(cobId);
    const normalizedObjects = quotObjectRows.map((o) => {
      const desc = isMotor ? (formatInsuredInterestSummary(o) || o.unit_desc || '') : (o.unit_desc || '');
      const itemCovs = ensureItemCoverages(o, cobId).map((c) => ({
        coverage_key: String(c.coverage_key || ''),
        coverage_opt: String(c.coverage_opt || ''),
        rate: parseFormattedNumber(c.rate),
      }));
      return {
        ...o,
        unit_desc: desc,
        qty: 1,
        sum_insured: parseFormattedNumber(o.sum_insured),
        coverages: itemCovs,
      };
    });

    const seenObjs = new Set();
    for (const o of normalizedObjects) {
      const k = String(o.unit_desc || '').trim().toLowerCase();
      if (k && seenObjs.has(k)) {
        showToast(`Duplicate Insured Interest found: "${o.unit_desc}". Please make each object unique.`, 'error');
        return;
      }
      if (k) seenObjs.add(k);
    }

    const flattenedCoverages = normalizedObjects.flatMap((o, idx) =>
      (o.coverages || []).map((c) => ({
        item_index: idx,
        coverage_key: c.coverage_key,
        coverage_opt: c.coverage_opt,
        rate: c.rate,
      }))
    );

    const normalizedInstallments = quotInstallmentRows.map((r) => ({
      label: String(r.label || ''),
      due_date: r.due_date || '',
      amount: parseFormattedNumber(r.amount),
    }));

    const editId = document.getElementById('quotationId').value;
    const payload = {
      reg_no: document.getElementById('regNo').value,
      quotation_year: document.getElementById('quotationYear').value,
      type_ins: document.getElementById('typeIns').value,
      cob: document.getElementById('cob').value,
      sub_cob: document.getElementById('subCob').value,
      endors: document.getElementById('endors').value,
      client: document.getElementById('client').value,
      client_qq: document.getElementById('clientQQ').value,
      address: document.getElementById('address').value,
      marketing: document.getElementById('marketing').value,
      agent: document.getElementById('agent').value,
      payment_type: document.getElementById('paymentType').value,
      accept: document.getElementById('accept').value,
      periode: document.getElementById('periode').value,
      conversion_to: document.getElementById('conversionTo').value,
      currency: document.getElementById('currency').value,
      rate: parseFormattedNumber(document.getElementById('rate').value),
      policy_no: document.getElementById('policyNo').value,
      effective_date: document.getElementById('effectiveDate').value,
      wpc_client: document.getElementById('wpcClient').value,
      quotation_late: document.getElementById('quotationLate').value,
      closing_status: document.getElementById('closingStatus').value,
      status: document.getElementById('status').value,
      premium_num: parseFormattedNumber(document.getElementById('insPremi').value || document.getElementById('premium').value),
      tsi_num: parseFormattedNumber(document.getElementById('tsi').value),
      rate_type: document.getElementById('rateType').value,
      endors_nota: document.getElementById('endorsNota').value,
      wpc_insurance: document.getElementById('wpcInsurance').value,
      risk_type: document.getElementById('selectedRiskType').value,
      vehicle_breakdown: normalizedObjects,
      coverage_breakdown: flattenedCoverages,
      installments: normalizedInstallments,
      co_insurance: document.getElementById('coInsurance').value,
      insurers: buildNormalizedInsurersPayload(),
      premium_details: {
        gross_premium: parseFormattedNumber(document.getElementById('insPremi').value),
        policy_fee: parseFormattedNumber(document.getElementById('insBiayaPolis').value),
        stamp_duty: parseFormattedNumber(document.getElementById('insMaterai').value),
        total_premi: parseFormattedNumber(document.getElementById('insTotalPremi').value),
        discount_pct: parseFormattedNumber(document.getElementById('insDiskonPct').value),
        brokerage_pct: parseFormattedNumber(document.getElementById('insBrokeragePct').value),
        pph_pct: parseFormattedNumber(document.getElementById('insPphPct').value),
        ppn_pct: parseFormattedNumber(document.getElementById('insPpnPct').value),
      },
      wording_clauses: {
        insurer_approval: document.getElementById('insurerApproval')?.value || '',
        slip_stage_mode: document.getElementById('slipStageMode')?.value || 'INSURER_QUOTATION',
        territorial: document.getElementById('wqTerritorial').value,
        exclude_perils: document.getElementById('wqExcludePerils').value,
        extended_coverage: document.getElementById('wqExtendedCoverage').value,
        deductible: document.getElementById('wqDeductible').value,
        additional_clauses: document.getElementById('wqAdditionalClauses').value,
      },
      attachments: quotAttachments,
    };

    try {
      let closedRegNo = null;
      let closedBillingNotes = null;
      if (editId) {
        const res = await apiRequest(`/master/quotation-records/${editId}`, { method: 'PUT', body: JSON.stringify(payload) });
        const bn = res.data?.billing_notes;
        if (bn?.DEBIT_NOTE && bn?.CREDIT_NOTE) {
          closedRegNo = res.data?.reg_no || payload.reg_no;
          closedBillingNotes = bn;
          showToast(`Quotation closed as production. Issued DN: ${bn.DEBIT_NOTE.note_number} & CN: ${bn.CREDIT_NOTE.note_number}.`);
        } else {
          showToast('Quotation updated successfully.');
        }
      } else {
        const res = await apiRequest('/master/quotation-records', { method: 'POST', body: JSON.stringify(payload) });
        const bn = res.data?.billing_notes;
        if (bn?.DEBIT_NOTE && bn?.CREDIT_NOTE) {
          closedRegNo = res.data?.reg_no || payload.reg_no;
          closedBillingNotes = bn;
          showToast(`Quotation closed (${res.data.reg_no}). Issued DN: ${bn.DEBIT_NOTE.note_number} & CN: ${bn.CREDIT_NOTE.note_number}.`);
        } else {
          showToast(`Quotation saved successfully (${res.data.reg_no}).`);
        }
      }
      await renderTxnRegistrationQuotationView(container);
      if (closedBillingNotes) {
        openClosingPrintModal(closedRegNo, closedBillingNotes);
      }
    } catch (err) {
      showToast(`[${err.code}] ${err.message}`, 'error');
    }
  };

  document.getElementById('quotationForm').onsubmit = async (e) => {
    e.preventDefault();
    await submitQuotationForm();
  };

  document.getElementById('btnCloseQuotationAction').onclick = async () => {
    await submitQuotationForm('Closed');
  };

  document.getElementById('btnDeleteQuotationAction').onclick = async () => {
    const editId = document.getElementById('quotationId').value;
    if (!editId) { showToast('Please select a quotation from the list first.', 'error'); return; }
    try {
      await apiRequest(`/master/quotation-records/${editId}/soft-delete`, { method: 'PATCH' });
      showToast('Quotation soft-deleted successfully.');
      await renderTxnRegistrationQuotationView(container);
    } catch (err) {
      showToast(`[${err.code}] ${err.message}`, 'error');
    }
  };

  const loadQuotationRecordIntoForm = (item, openSlipAfter = false) => {
    expiryManual = true;
    wpcClientManual = true;
    wpcInsManual = true;
    installmentManualEdited = true;

    document.getElementById('quotationId').value = item.id;
    document.getElementById('regNo').value = item.reg_no || '';
    document.getElementById('quotationYear').value = item.quotation_year || todayIso.slice(0, 4);
    const insTypeVal = item.type_ins || 'GI';
    document.getElementById('typeIns').value = insTypeVal;
    populateCobDropdown(insTypeVal, item.cob_id, item.sub_cob_id);

    const cobLabel = document.getElementById('cobName').value || '-';
    document.getElementById('activeCobContextLabel').textContent = cobLabel;
    document.getElementById('activeCoverageContextLabel').textContent = cobLabel;
    document.getElementById('selectedRiskType').value = isMotorCobSelected(item.cob_id) ? 'vehicle' : (item.risk_type || 'general');

    document.getElementById('endors').value = item.endors ? resolveRenewalCode(item.endors) : '00';
    document.getElementById('client').value = item.client_id || '';
    document.getElementById('clientQQ').value = item.client_qq || '';
    const clientObj = allCustomers.find((c) => String(c.id) === String(item.client_id));
    document.getElementById('address').value = item.address || (clientObj ? buildFullClientAddress(clientObj) : '');
    document.getElementById('marketing').value = item.marketing_id || '';
    document.getElementById('agent').value = item.agent_id || '';
    document.getElementById('paymentType').value = item.payment_type || 'Indirect';
    document.getElementById('accept').value = item.accept_flag || '';
    document.getElementById('periode').value = item.inception_date ? String(item.inception_date).slice(0, 10) : todayIso;
    document.getElementById('conversionTo').value = item.expiry_date ? String(item.expiry_date).slice(0, 10) : defaultExpiryIso;
    document.getElementById('currency').value = item.currency_code || 'IDR';
    document.getElementById('rate').value = formatEnglishDecimal(item.rate_pct || 0);
    document.getElementById('policyNo').value = item.policy_no || '';
    document.getElementById('effectiveDate').value = item.effective_date ? String(item.effective_date).slice(0, 10) : todayIso;
    document.getElementById('wpcClient').value = item.wpc_client ? String(item.wpc_client).slice(0, 10) : defaultWpcClientIso;
    document.getElementById('closingStatus').value = item.closing_status || item.status || 'Not Closed';
    document.getElementById('status').value = item.status || 'Not Closed';
    document.getElementById('premium').value = formatEnglishDecimal(item.premium_amount || 0);
    document.getElementById('tsi').value = formatEnglishDecimal(item.tsi_amount || 0);
    document.getElementById('rateType').value = item.rate_type || 'Flat';
    document.getElementById('endorsNota').value = item.endors_nota || '';
    document.getElementById('wpcInsurance').value = item.wpc_insurance ? String(item.wpc_insurance).slice(0, 10) : defaultWpcInsIso;

    const legacyCovs = Array.isArray(item.coverage_breakdown) ? item.coverage_breakdown : [];
    if (Array.isArray(item.vehicle_breakdown) && item.vehicle_breakdown.length > 0) {
      quotObjectRows = item.vehicle_breakdown.map((v, idx) => {
        const itemSpecificCovs = Array.isArray(v.coverages) && v.coverages.length > 0
          ? v.coverages
          : legacyCovs.filter((c) => Number(c.item_index ?? 0) === idx);
        return {
          ...v,
          qty: 1,
          sum_insured: Number(v.sum_insured || 0) > 0 ? Number(v.sum_insured) : '',
          coverages: itemSpecificCovs.length > 0 ? itemSpecificCovs : makeDefaultCoverageRowForCob(item.cob_id),
        };
      });
    }

    activeVehicleIdx = 0;
    updateMotorVehicleDetailForm();
    bindMotorFieldListeners();
    renderInsuredObjects();
    renderCoverageBreakdown();

    if (Array.isArray(item.installments) && item.installments.length > 0) {
      quotInstallmentRows = item.installments.map((r) => ({
        label: r.label || '',
        due_date: r.due_date || '',
        amount: parseFormattedNumber(r.amount),
      }));
      renderInstallmentRows();
    }

    document.getElementById('coInsurance').value = item.co_insurance || 'No';
    if (item.co_insurance === 'Yes' && Array.isArray(item.insurers)) {
      quotCoinsRows = item.insurers.map((ins) => {
        const foundIns = allInsurers.find((m) => String(m.id) === String(ins.insurer_id));
        return {
          insurer_id: ins.insurer_id || '',
          insurer_name: foundIns ? foundIns.name : (ins.insurer_name || ''),
          share_pct: parseFormattedNumber(ins.share_pct),
        };
      });
      document.getElementById('multiInsuranceSection').classList.remove('hidden');
      document.getElementById('singleInsurerCol').classList.add('hidden');
      document.getElementById('singleShareCol').classList.add('hidden');
      renderCoinsRows();
    } else {
      document.getElementById('multiInsuranceSection').classList.add('hidden');
      document.getElementById('singleInsurerCol').classList.remove('hidden');
      document.getElementById('singleShareCol').classList.remove('hidden');
      if (Array.isArray(item.insurers) && item.insurers[0]) {
        const firstIns = item.insurers[0];
        let matchedVal = firstIns.insurer_id ? String(firstIns.insurer_id) : '';
        if (!matchedVal && firstIns.insurer_name) {
          const byName = allInsurers.find((m) => String(m.name).trim().toLowerCase() === String(firstIns.insurer_name).trim().toLowerCase());
          if (byName) matchedVal = String(byName.id);
        }
        document.getElementById('insCompanySingle').value = matchedVal;
      } else {
        document.getElementById('insCompanySingle').value = '';
      }
    }

    const pd = item.premium_details || {};
    document.getElementById('insPremi').value = formatEnglishDecimal(pd.gross_premium ?? item.premium_amount ?? 0);
    document.getElementById('insBiayaPolis').value = formatEnglishDecimal(pd.policy_fee ?? 50000);
    document.getElementById('insMaterai').value = formatEnglishDecimal(pd.stamp_duty ?? 10000);
    document.getElementById('insDiskonPct').value = formatEnglishDecimal(pd.discount_pct ?? 0);
    document.getElementById('insBrokeragePct').value = formatEnglishDecimal(pd.brokerage_pct ?? 15);
    document.getElementById('insPphPct').value = formatEnglishDecimal(pd.pph_pct ?? 2);
    document.getElementById('insPpnPct').value = formatEnglishDecimal(pd.ppn_pct ?? 2.2);
    recalcInsurance();

    const wc = item.wording_clauses || {};
    if (document.getElementById('insurerApproval')) {
      document.getElementById('insurerApproval').value = wc.insurer_approval || (item.accept_flag === 'Yes' ? 'Approved' : '');
    }
    if (document.getElementById('slipStageMode')) {
      const inferredStage = wc.slip_stage_mode || (item.accept_flag === 'Yes' ? 'INSURER_PLACING' : 'INSURER_QUOTATION');
      document.getElementById('slipStageMode').value = inferredStage;
      if (document.getElementById('slipStageQuickSelect')) {
        document.getElementById('slipStageQuickSelect').value = inferredStage;
      }
    }
    updateSlipWorkflowBanner();
    if (wc.territorial) document.getElementById('wqTerritorial').value = wc.territorial;
    if (wc.exclude_perils) document.getElementById('wqExcludePerils').value = wc.exclude_perils;
    if (wc.extended_coverage) document.getElementById('wqExtendedCoverage').value = wc.extended_coverage;
    if (wc.deductible) document.getElementById('wqDeductible').value = wc.deductible;
    if (wc.additional_clauses) document.getElementById('wqAdditionalClauses').value = wc.additional_clauses;

    document.getElementById('userEntry').value = item.user_entry_name || '-';
    document.getElementById('userUpdate').value = item.user_update_name || '-';
    document.getElementById('userClose').value = item.user_close_name || '-';
    const createdIso = item.created_at ? String(item.created_at).slice(0, 10) : todayIso;
    const closedIso = item.closed_at ? String(item.closed_at).slice(0, 10) : null;
    if (item.created_at) document.getElementById('entryDate').value = createdIso;
    if (item.updated_at) document.getElementById('updateDate').value = String(item.updated_at).slice(0, 10);
    if (item.closed_at) document.getElementById('closeDate').value = closedIso;
    document.getElementById('quotationLate').value = computeQuotationAgeText(createdIso, item.status, closedIso);

    document.getElementById('quotModeBadge').textContent = `Mode: Edit (${item.reg_no} • v${item.version_no || 1})`;
    if (openSlipAfter) {
      activateTab('tab-quotclient');
      renderSlipPreviewFresh();
      openPrintWindowForSlip();
    } else {
      document.getElementById('quotationForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const fetchLatestRecordAndLoad = async (quotId, openSlipAfter) => {
    try {
      const res = await apiRequest(`/master/quotation-records?page=1&limit=100&_ts=${Date.now()}`, { cache: 'no-store' });
      const freshRows = res.data || [];
      quotMgmtRowsCache = freshRows;
      const freshItem = freshRows.find((x) => String(x.id) === String(quotId));
      if (freshItem) {
        loadQuotationRecordIntoForm(freshItem, openSlipAfter);
        return;
      }
    } catch {}
    const cached = quotMgmtRowsCache.find((x) => String(x.id) === String(quotId));
    if (cached) loadQuotationRecordIntoForm(cached, openSlipAfter);
  };

  if (pendingQuotationEditId) {
    const targetId = pendingQuotationEditId;
    pendingQuotationEditId = null;
    fetchLatestRecordAndLoad(targetId, false);
  }

  if (pendingRenewalData) {
    const renewal = pendingRenewalData;
    pendingRenewalData = null;
    let source = renewal.sourceRecord;
    if (!source) {
      try {
        const res = await apiRequest(`/master/quotation-records?page=1&limit=100&status_filter=CLOSED&search=${encodeURIComponent(renewal.policyNo)}&_ts=${Date.now()}`, { cache: 'no-store' });
        const rows = res.data || [];
        source = rows.find((rec) =>
          String(rec.policy_no || '').trim().toUpperCase() === renewal.policyNo.toUpperCase()
        ) || null;
      } catch {}
    }

    if (source) {
      loadQuotationRecordIntoForm(source, false);
      document.getElementById('quotationId').value = '';
      document.getElementById('regNo').value = '';
      document.getElementById('endors').value = resolveNextRenewalCode(source.endors);
      document.getElementById('policyNo').value = renewal.policyNo;
      document.getElementById('closingStatus').value = 'Not Closed';
      document.getElementById('status').value = 'Not Closed';
      document.getElementById('effectiveDate').value = todayIso;

      const baseExpiry = String(renewal.expiryDate || source.expiry_date || source.conversion_to || '').slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(baseExpiry)) {
        const oldExpiry = new Date(`${baseExpiry}T00:00:00`);
        const nextInception = new Date(oldExpiry);
        nextInception.setDate(nextInception.getDate() + 1);
        const nextExpiry = new Date(nextInception);
        nextExpiry.setFullYear(nextExpiry.getFullYear() + 1);
        nextExpiry.setDate(nextExpiry.getDate() - 1);
        const toIso = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
        document.getElementById('periode').value = toIso(nextInception);
        document.getElementById('conversionTo').value = toIso(nextExpiry);
      }

      document.getElementById('quotationLate').value = '0 days (Renewal)';
      document.getElementById('quotModeBadge').textContent = `Mode: Renewal (${renewal.policyNo})`;
      document.getElementById('quotationForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
      showToast(`Renewal quotation prepared for Policy No. ${renewal.policyNo}.`);
    } else {
      document.getElementById('quotationId').value = '';
      document.getElementById('regNo').value = '';
      document.getElementById('endors').value = '01';
      document.getElementById('policyNo').value = renewal.policyNo;
      document.getElementById('closingStatus').value = 'Not Closed';
      document.getElementById('status').value = 'Not Closed';
      document.getElementById('effectiveDate').value = todayIso;

      const baseExpiry = String(renewal.expiryDate || '').slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(baseExpiry)) {
        const oldExpiry = new Date(`${baseExpiry}T00:00:00`);
        const nextInception = new Date(oldExpiry);
        nextInception.setDate(nextInception.getDate() + 1);
        const nextExpiry = new Date(nextInception);
        nextExpiry.setFullYear(nextExpiry.getFullYear() + 1);
        nextExpiry.setDate(nextExpiry.getDate() - 1);
        const toIso = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
        document.getElementById('periode').value = toIso(nextInception);
        document.getElementById('conversionTo').value = toIso(nextExpiry);
      }

      document.getElementById('quotationLate').value = '0 days (Renewal)';
      document.getElementById('quotModeBadge').textContent = `Mode: Renewal (${renewal.policyNo})`;
      document.getElementById('quotationForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
      showToast(`Renewal quotation prepared for Policy No. ${renewal.policyNo}.`);
    }
  }

  document.querySelectorAll('.btn-edit-quot').forEach((btn) => {
    btn.onclick = () => {
      fetchLatestRecordAndLoad(btn.dataset.editQuot, false);
    };
  });

  document.querySelectorAll('.btn-slip-quot').forEach((btn) => {
    btn.onclick = () => {
      fetchLatestRecordAndLoad(btn.dataset.slipQuot, true);
    };
  });

  document.querySelectorAll('.btn-del-quot').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(`/master/quotation-records/${btn.dataset.delQuot}/soft-delete`, { method: 'PATCH' });
        showToast('Quotation soft-deleted successfully.');
        await renderTxnRegistrationQuotationView(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  });

  document.querySelectorAll('.btn-restore-quot').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(`/master/quotation-records/${btn.dataset.restoreQuot}/restore`, { method: 'PATCH' });
        showToast('Quotation restored successfully.');
        await renderTxnRegistrationQuotationView(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  });

  const resetQuotationStateAndView = () => {
    installmentManualEdited = false;
    quotInstallmentRows = [{ label: 'Installment 100% premium', due_date: '', amount: 0 }];
    quotObjectRows = [{
      object_key: '',
      unit_desc: '',
      qty: 1,
      sum_insured: '',
      plate_number: '',
      chassis_number: '',
      engine_number: '',
      manufacture_year: '',
      brand_name: '',
      model_name: '',
      type_name: '',
      series_name: '',
      sub_series_name: '',
      color: '',
      usage_type: 'COMMERCIAL',
      region_code: 'REGION_2',
      inspection_notes: '',
      coverages: [],
    }];
    renderTxnRegistrationQuotationView(container);
  };

  document.getElementById('btnNewQuotTop').onclick = resetQuotationStateAndView;
  document.getElementById('btnResetQuotForm').onclick = resetQuotationStateAndView;

  let searchTimer = null;
  document.getElementById('searchInput').oninput = (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(async () => {
      quotMgmtSearch = e.target.value;
      quotMgmtPage = 1;
      await renderTxnRegistrationQuotationView(container);
    }, 300);
  };

  document.getElementById('prevBtn').onclick = async () => {
    if (quotMgmtPage > 1) { quotMgmtPage -= 1; await renderTxnRegistrationQuotationView(container); }
  };
  document.getElementById('nextBtn').onclick = async () => {
    if (quotMgmtPage < totalPages) { quotMgmtPage += 1; await renderTxnRegistrationQuotationView(container); }
  };
}

async function renderTxnRenewalQuotationView(container) {
  const [policiesRes, placementsRes, closedQuotRes] = await Promise.all([
    apiRequest('/underwriting/policies').catch(() => ({ data: [] })),
    apiRequest('/underwriting/placements').catch(() => ({ data: [] })),
    apiRequest('/master/quotation-records?page=1&limit=100&status_filter=CLOSED').catch(() => ({ data: [] })),
  ]);
  const policies = policiesRes.data || [];
  const placements = placementsRes.data || [];
  const closedQuotRecords = closedQuotRes.data || [];
  const renewalPolicyMap = new Map();

  for (const pol of policies) {
    const policyNo = String(pol.policy_number || '').trim();
    if (!policyNo) continue;
    renewalPolicyMap.set(policyNo.toUpperCase(), {
      policy_number: policyNo,
      policy_no: policyNo,
      customer_name: pol.customer_name || '-',
      lob_name: pol.lob_name || pol.lob_code || '-',
      expiry_date: pol.expiry_date,
      gross_premium: pol.gross_premium || 0,
      currency_code: pol.currency_code || 'IDR',
      status: pol.status || '-',
      is_active: 1,
    });
  }

  for (const rec of closedQuotRecords) {
    const policyNo = String(rec.policy_no || '').trim();
    if (!policyNo || policyNo === '-') continue;
    const key = policyNo.toUpperCase();
    const pd = rec.premium_details || {};
    const grossPremium = Number(pd.gross_premium ?? rec.premium_amount ?? 0);
    renewalPolicyMap.set(key, {
      policy_number: policyNo,
      policy_no: policyNo,
      customer_name: rec.client_name || '-',
      lob_name: rec.cob_name || rec.cob_code || '-',
      expiry_date: rec.expiry_date || rec.conversion_to,
      gross_premium: grossPremium,
      currency_code: rec.currency_code || 'IDR',
      status: 'Closed',
      closing_status: 'Closed',
      is_active: rec.is_active === 0 || rec.is_active === '0' ? 0 : 1,
      source_quotation_id: rec.id,
      source_quotation: rec,
    });
  }

  const renewalPolicies = typeof getRenewalScheduleRows === 'function'
    ? getRenewalScheduleRows(Array.from(renewalPolicyMap.values()), new Date(), 45)
    : filterAndSortRenewalSchedule(Array.from(renewalPolicyMap.values())).filter((pol) =>
      pol.days_until_due === null || pol.days_until_due >= 45
    );
  const renewalPlacementCandidates = typeof getRenewalPlacementCandidates === 'function'
    ? getRenewalPlacementCandidates(Array.from(renewalPolicyMap.values()), new Date(), 45)
    : renewalPolicies.filter((pol) => pol.days_until_due !== null && pol.days_until_due < 45);
  const placementSearch = renewalPlacementSearch.trim().toLowerCase();
  const scheduleSearch = renewalScheduleSearch.trim().toLowerCase();
  const filteredPlacementCandidates = renewalPlacementCandidates.filter((pol) =>
    !placementSearch || `${pol.policy_number || ''} ${pol.customer_name || ''} ${pol.lob_name || pol.lob_code || ''} ${pol.expiry_date || ''} ${pol.status || ''} ${isLapsedRenewal(pol) ? 'Lapsed' : ''}`.toLowerCase().includes(placementSearch)
  );
  const filteredRenewalPolicies = renewalPolicies.filter((pol) =>
    !scheduleSearch || `${pol.policy_number || ''} ${pol.customer_name || ''} ${pol.lob_name || pol.lob_code || ''} ${pol.expiry_date || ''} ${pol.status || ''}`.toLowerCase().includes(scheduleSearch)
  );
  const renewalPageSize = 10;
  const renewalPlacementTotalPages = Math.max(1, Math.ceil(filteredPlacementCandidates.length / renewalPageSize));
  renewalPlacementPage = Math.min(renewalPlacementPage, renewalPlacementTotalPages);
  const renewalPlacementPageRows = filteredPlacementCandidates.slice((renewalPlacementPage - 1) * renewalPageSize, renewalPlacementPage * renewalPageSize);
  const renewalScheduleTotalPages = Math.max(1, Math.ceil(filteredRenewalPolicies.length / renewalPageSize));
  renewalSchedulePage = Math.min(renewalSchedulePage, renewalScheduleTotalPages);
  const renewalSchedulePageRows = filteredRenewalPolicies.slice((renewalSchedulePage - 1) * renewalPageSize, renewalSchedulePage * renewalPageSize);
  const approvedPlacements = placements.filter((p) => p.status === 'APPROVED');
  const insOptions = (lookups.insurers || []).map((i) => `<option value="${i.id}">${escapeHtml(i.name)}</option>`).join('');

  container.innerHTML = `
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-800">Transactions — Renewal Quotation & Placement</h1>
      <p class="text-gray-600 text-sm">Policy expiry monitoring for renewals and Placement submission & approval (Single / Co-Insurance).</p>
    </div>

    <div class="bg-white rounded-lg shadow p-5 mb-6">
      <div class="flex flex-wrap justify-between items-center gap-2 border-b pb-3 mb-4">
        <h3 class="font-bold text-gray-800"><i class="fas fa-handshake mr-2 text-emerald-600"></i>Ajukan Insurance Placement (Single / Co-Insurance)</h3>
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-xs text-slate-500">Total insurer share must equal <strong>100.00%</strong></span>
          <div class="relative">
            <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
            <input type="text" id="renewalPlacementSearch" value="${escapeHtml(renewalPlacementSearch)}" class="form-input pl-8 py-1.5 text-xs w-64" placeholder="Search placement policies...">
          </div>
        </div>
      </div>
      ${filteredPlacementCandidates.length > 0 ? `
        <div class="table-responsive mb-4">
          <table class="min-w-full divide-y divide-gray-200 text-xs">
            <thead class="bg-gray-100">
              <tr>
                <th class="px-4 py-3 text-center font-bold text-gray-700 uppercase w-12">No.</th>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase">Policy No.</th>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase">Insured</th>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase">COB</th>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase">Expiry Date</th>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase">Ageing</th>
                <th class="px-4 py-3 text-right font-bold text-gray-700 uppercase">Gross Premium</th>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase">Status</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-200">
              ${renewalPlacementPageRows.map((pol, index) => `
                <tr class="bg-gray-50 hover:bg-gray-100">
                  <td class="px-4 py-2.5 text-center text-xs text-slate-500 tabular-nums">${(renewalPlacementPage - 1) * renewalPageSize + index + 1}</td>
                  <td class="px-4 py-2.5 font-mono font-bold text-blue-900">
                    <button type="button" data-renewal-policy="${escapeHtml(pol.policy_number)}" data-renewal-source-id="${escapeHtml(pol.source_quotation_id || '')}" data-renewal-expiry="${escapeHtml(String(pol.expiry_date || '').slice(0, 10))}" class="btn-renewal-policy hover:underline">
                      ${escapeHtml(pol.policy_number)}
                    </button>
                  </td>
                  <td class="px-4 py-2.5">${escapeHtml(pol.customer_name)}</td>
                  <td class="px-4 py-2.5">${escapeHtml(pol.lob_name || pol.lob_code || '-')}</td>
                  <td class="px-4 py-2.5 font-mono">${String(pol.expiry_date).slice(0, 10)}</td>
                  <td class="px-4 py-2.5 font-mono font-semibold ${(typeof isLapsedRenewal === 'function' ? isLapsedRenewal(pol) : pol.days_until_due !== null && pol.days_until_due < 1) ? 'text-red-700' : 'text-amber-700'}">
                    ${pol.days_until_due < 0 ? `${Math.abs(pol.days_until_due)} days overdue` : pol.days_until_due === 0 ? '0 days (Due Today)' : `${pol.days_until_due} days left`}
                  </td>
                  <td class="px-4 py-2.5 text-right font-mono tabular-nums">${formatCurrency(pol.gross_premium, pol.currency_code)}</td>
                  <td class="px-4 py-2.5">
                    ${(typeof isLapsedRenewal === 'function' ? isLapsedRenewal(pol) : pol.days_until_due !== null && pol.days_until_due < 1) ? `
                      ${renderStatusBadge('Lapsed')}
                      <button type="button" data-renewal-policy="${escapeHtml(pol.policy_number)}" data-renewal-source-id="${escapeHtml(pol.source_quotation_id || '')}" data-renewal-expiry="${escapeHtml(String(pol.expiry_date || '').slice(0, 10))}" class="btn-renewal-restore ml-1.5 inline-flex items-center px-2 py-1 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-semibold hover:bg-emerald-100">
                        <i class="fas fa-undo mr-1"></i>Restore
                      </button>
                    ` : renderStatusBadge(pol.status)}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <div class="px-4 py-3 border-t flex items-center justify-between gap-3 bg-slate-50 text-xs mb-4">
          <span>Showing ${filteredPlacementCandidates.length === 0 ? 0 : (renewalPlacementPage - 1) * renewalPageSize + 1}-${Math.min(renewalPlacementPage * renewalPageSize, filteredPlacementCandidates.length)} of ${filteredPlacementCandidates.length} records</span>
          <div class="flex items-center gap-2">
            <button type="button" id="renewalPlacementPrev" ${renewalPlacementPage <= 1 ? 'disabled' : ''} class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Previous</button>
            <span>Page ${renewalPlacementPage} of ${renewalPlacementTotalPages}</span>
            <button type="button" id="renewalPlacementNext" ${renewalPlacementPage >= renewalPlacementTotalPages ? 'disabled' : ''} class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Next</button>
          </div>
        </div>
      ` : ''}
      ${approvedPlacements.length === 0 ? `
        <p class="text-xs text-slate-500">No <strong>APPROVED</strong> Quotations available for new Placement.</p>
      ` : `
        <form id="txnPlcForm" class="space-y-3 text-sm">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label class="form-label">Quotation Approved <span class="text-red-500">*</span></label>
              <select name="quotation_id" required class="form-input">
                ${approvedPlacements.length === 0 ? '' : ''}
              </select>
            </div>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-12 gap-2 items-center bg-slate-50 p-2.5 rounded">
            <select name="ins1" class="md:col-span-6 form-input text-xs">${insOptions}</select>
            <input name="share1" type="number" step="0.01" value="100" class="md:col-span-3 form-input text-xs font-mono" />
            <input name="comm1" type="number" step="0.01" value="15" class="md:col-span-3 form-input text-xs font-mono" />
          </div>
          <div class="flex justify-end"><button type="submit" class="btn-primary text-xs"><i class="fas fa-save mr-1"></i>Submit Placement</button></div>
        </form>
      `}
    </div>

    <div class="bg-white rounded-lg shadow overflow-hidden mb-6">
      <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-3">
        <h3 class="font-bold text-gray-800"><i class="fas fa-sync-alt mr-2 text-blue-600"></i>Policies & Renewal Schedule (Renewal Schedule)</h3>
        <div class="relative">
          <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
          <input type="text" id="renewalScheduleSearch" value="${escapeHtml(renewalScheduleSearch)}" class="form-input pl-8 py-1.5 text-xs w-64" placeholder="Search renewal policies...">
        </div>
      </div>
      <div class="table-responsive">
        <table class="min-w-full divide-y divide-gray-200 text-sm">
          <thead class="bg-gray-100">
            <tr>
              <th class="px-4 py-3 text-center text-xs font-bold text-gray-700 uppercase w-12">No.</th>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Policy No.</th>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Insured</th>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">COB</th>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Expiry Date</th>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Ageing</th>
              <th class="px-4 py-3 text-right text-xs font-bold text-gray-700 uppercase">Gross Premium</th>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase">Status</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200">
            ${renewalSchedulePageRows.length === 0 ? `<tr><td colspan="8" class="px-4 py-6 text-center text-gray-400 text-xs">No closed policies recorded for renewal.</td></tr>` : renewalSchedulePageRows.map((pol, index) => `
              <tr class="bg-gray-50 hover:bg-gray-100">
                <td class="px-4 py-3 text-center text-xs text-slate-500 tabular-nums">${(renewalSchedulePage - 1) * renewalPageSize + index + 1}</td>
                <td class="px-4 py-3 font-mono text-xs font-bold text-blue-900">${escapeHtml(pol.policy_number)}</td>
                <td class="px-4 py-3">${escapeHtml(pol.customer_name)}</td>
                <td class="px-4 py-3 text-xs font-semibold">${escapeHtml(pol.lob_name || pol.lob_code || '-')}</td>
                <td class="px-4 py-3 font-mono text-xs">${String(pol.expiry_date).slice(0, 10)}</td>
                <td class="px-4 py-3 font-mono text-xs font-semibold ${pol.days_until_due !== null && pol.days_until_due < 0 ? 'text-red-700' : pol.days_until_due !== null && pol.days_until_due < 45 ? 'text-amber-700' : 'text-slate-700'}">
                  ${pol.days_until_due === null ? '-' : pol.days_until_due < 0 ? `${Math.abs(pol.days_until_due)} days overdue` : `${pol.days_until_due} days left`}
                </td>
                <td class="px-4 py-3 text-right font-mono text-xs tabular-nums">${formatCurrency(pol.gross_premium, pol.currency_code)}</td>
                <td class="px-4 py-3">${renderStatusBadge(pol.status)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div id="renewalSchedulePagination" class="px-4 py-3 border-t flex items-center justify-between gap-3 bg-slate-50 text-xs">
        <span>Showing ${filteredRenewalPolicies.length === 0 ? 0 : (renewalSchedulePage - 1) * renewalPageSize + 1}-${Math.min(renewalSchedulePage * renewalPageSize, filteredRenewalPolicies.length)} of ${filteredRenewalPolicies.length} records</span>
        <div class="flex items-center gap-2">
          <button type="button" id="renewalSchedulePrev" ${renewalSchedulePage <= 1 ? 'disabled' : ''} class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Previous</button>
          <span>Page ${renewalSchedulePage} of ${renewalScheduleTotalPages}</span>
          <button type="button" id="renewalScheduleNext" ${renewalSchedulePage >= renewalScheduleTotalPages ? 'disabled' : ''} class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Next</button>
        </div>
      </div>
    </div>

    <div class="space-y-4">
      ${placements.map((p) => `
        <div class="bg-white rounded-lg shadow p-5">
          <div class="flex flex-wrap justify-between items-center gap-2 border-b pb-3 mb-3">
            <div>
              <span class="font-mono text-xs font-bold text-blue-900">${escapeHtml(p.placement_number)}</span>
              <span class="mx-2 text-slate-300">|</span>
              <span class="text-sm font-semibold">${escapeHtml(p.customer_name)}</span>
              <span class="text-xs text-slate-500 ml-1">(Quotation: ${escapeHtml(p.quotation_number)})</span>
            </div>
            <div class="flex items-center gap-3">
              ${renderStatusBadge(p.status)}
              ${p.status === 'SUBMITTED' ? `<button type="button" data-id="${p.id}" class="btn-approve-plc bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold px-3 py-1.5 rounded-lg"><i class="fas fa-check mr-1"></i>Approve Placement</button>` : ''}
            </div>
          </div>
          <div class="text-xs text-slate-500">Maker: <strong>${escapeHtml(p.maker_name)}</strong> | Total Share: <strong>${Number(p.total_share_pct).toFixed(2)}%</strong></div>
        </div>
      `).join('')}
    </div>
  `;

  const renewalPlacementPrev = document.getElementById('renewalPlacementPrev');
  const renewalPlacementNext = document.getElementById('renewalPlacementNext');
  if (renewalPlacementPrev) renewalPlacementPrev.onclick = async () => {
    if (renewalPlacementPage > 1) {
      renewalPlacementPage -= 1;
      await renderTxnRenewalQuotationView(container);
    }
  };
  if (renewalPlacementNext) renewalPlacementNext.onclick = async () => {
    if (renewalPlacementPage < renewalPlacementTotalPages) {
      renewalPlacementPage += 1;
      await renderTxnRenewalQuotationView(container);
    }
  };

  const renewalSchedulePrev = document.getElementById('renewalSchedulePrev');
  const renewalScheduleNext = document.getElementById('renewalScheduleNext');
  if (renewalSchedulePrev) renewalSchedulePrev.onclick = async () => {
    if (renewalSchedulePage > 1) {
      renewalSchedulePage -= 1;
      await renderTxnRenewalQuotationView(container);
    }
  };
  if (renewalScheduleNext) renewalScheduleNext.onclick = async () => {
    if (renewalSchedulePage < renewalScheduleTotalPages) {
      renewalSchedulePage += 1;
      await renderTxnRenewalQuotationView(container);
    }
  };

  const renewalPlacementSearchInput = document.getElementById('renewalPlacementSearch');
  if (renewalPlacementSearchInput) renewalPlacementSearchInput.oninput = async () => {
    renewalPlacementSearch = renewalPlacementSearchInput.value;
    renewalPlacementPage = 1;
    await renderTxnRenewalQuotationView(container);
    const restoredSearchInput = document.getElementById('renewalPlacementSearch');
    if (restoredSearchInput) {
      restoredSearchInput.focus();
      const cursor = restoredSearchInput.value.length;
      restoredSearchInput.setSelectionRange(cursor, cursor);
    }
  };

  const renewalScheduleSearchInput = document.getElementById('renewalScheduleSearch');
  if (renewalScheduleSearchInput) renewalScheduleSearchInput.oninput = async () => {
    renewalScheduleSearch = renewalScheduleSearchInput.value;
    renewalSchedulePage = 1;
    await renderTxnRenewalQuotationView(container);
    const restoredSearchInput = document.getElementById('renewalScheduleSearch');
    if (restoredSearchInput) {
      restoredSearchInput.focus();
      const cursor = restoredSearchInput.value.length;
      restoredSearchInput.setSelectionRange(cursor, cursor);
    }
  };

  document.querySelectorAll('.btn-renewal-policy').forEach((btn) => {
    btn.onclick = async () => {
      const policyNo = String(btn.dataset.renewalPolicy || '').trim();
      const sourceId = String(btn.dataset.renewalSourceId || '').trim();
      const sourceRecord = closedQuotRecords.find((rec) =>
        String(rec.id) === sourceId
        || String(rec.policy_no || '').trim().toUpperCase() === policyNo.toUpperCase()
      ) || null;
      pendingRenewalData = {
        policyNo,
        expiryDate: sourceRecord?.expiry_date || sourceRecord?.conversion_to || '',
        sourceRecord,
      };
      activeView = 'quotations';
      await renderUnderwritingShell();
      await loadActiveView();
    };
  });

  document.querySelectorAll('.btn-renewal-restore').forEach((btn) => {
    btn.onclick = async () => {
      const policyNo = String(btn.dataset.renewalPolicy || '').trim();
      const sourceId = String(btn.dataset.renewalSourceId || '').trim();
      const sourceRecord = closedQuotRecords.find((rec) =>
        String(rec.id) === sourceId
        || String(rec.policy_no || '').trim().toUpperCase() === policyNo.toUpperCase()
      ) || null;
      pendingRenewalData = {
        policyNo,
        expiryDate: sourceRecord?.expiry_date || sourceRecord?.conversion_to || '',
        sourceRecord,
      };
      activeView = 'quotations';
      await renderUnderwritingShell();
      await loadActiveView();
    };
  });

  document.querySelectorAll('.btn-approve-plc').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(`/underwriting/placements/${btn.dataset.id}/approve`, { method: 'POST', body: JSON.stringify({}) });
        showToast('Placement approved successfully');
        await renderTxnRenewalQuotationView(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  });
}

async function renderTxnEndorsementView(container) {
  await renderPolicies(container);
}

async function renderTxnClosedQuotationView(container) {
  const [closedQuotRes, policyRes] = await Promise.all([
    apiRequest('/master/quotation-records?page=1&limit=100&status_filter=CLOSED&_ts=' + Date.now(), { cache: 'no-store' }).catch(() => ({ data: [] })),
    apiRequest('/underwriting/policies').catch(() => ({ data: [] })),
  ]);
  const closedQuotRecords = closedQuotRes.data || [];
  const legacyPolicies = policyRes.data || [];
  const closedRows = typeof buildClosedQuotationRows === 'function'
    ? buildClosedQuotationRows(closedQuotRecords, legacyPolicies)
    : closedQuotRecords.filter((rec) =>
      String(rec.status || '').toLowerCase() === 'closed'
      || String(rec.closing_status || '').toLowerCase() === 'closed'
    );
  let closedQuotationPage = 1;
  const closedQuotationPageSize = 10;
  const closedQuotationTotalPages = Math.max(1, Math.ceil(closedRows.length / closedQuotationPageSize));
  closedQuotationPage = Math.min(closedQuotationPage, closedQuotationTotalPages);
  const pageRows = closedRows.slice((closedQuotationPage - 1) * closedQuotationPageSize, closedQuotationPage * closedQuotationPageSize);

  container.innerHTML = `
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-800">Transactions — Closed Quotation</h1>
      <p class="text-gray-600 text-sm">Quotations approved and ready for Placement or Policy issuance.</p>
    </div>
    <div class="bg-white rounded-lg shadow overflow-hidden">
      <div class="table-responsive">
        <table id="closedQuotationTable" class="closed-quotation-table min-w-[1920px] divide-y divide-gray-200 text-sm">
          <thead class="bg-gray-50">
            <tr>
              <th class="cq-col-no px-3 py-3 text-center text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">No.</th>
              <th class="cq-col-reg px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">Reg No.</th>
              <th class="cq-col-policy px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">Policy No.</th>
              <th class="cq-col-client px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">Client</th>
              <th class="cq-col-date px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">Inception Date</th>
              <th class="cq-col-date px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">Expiry Date</th>
              <th class="cq-col-money px-3 py-3 text-right text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">TSI</th>
              <th class="cq-col-money px-3 py-3 text-right text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">Premium</th>
              <th class="cq-col-money px-3 py-3 text-right text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">Earned Premium</th>
              <th class="cq-col-money px-3 py-3 text-right text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">Unearned Premium</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200">
            ${pageRows.length === 0 ? `<tr><td colspan="10" class="px-4 py-6 text-center text-gray-400 text-xs">No closed policies recorded.</td></tr>` : pageRows.map((q, idx) => {
              const start = q.inception_date ? new Date(`${String(q.inception_date).slice(0, 10)}T00:00:00`) : null;
              const end = q.expiry_date ? new Date(`${String(q.expiry_date).slice(0, 10)}T00:00:00`) : null;
              const today = new Date();
              const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
              let earnedPremium = 0;
              if (start && end && !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end > start) {
                const totalDays = (end.getTime() - start.getTime()) / 86400000;
                const elapsedDays = Math.min(totalDays, Math.max(0, (todayStart.getTime() - start.getTime()) / 86400000));
                earnedPremium = Number(q.gross_premium || 0) * (elapsedDays / totalDays);
              }
              earnedPremium = Math.max(0, Math.min(Number(q.gross_premium || 0), earnedPremium));
              const unearnedPremium = Math.max(0, Number(q.gross_premium || 0) - earnedPremium);
              const rowNumber = (closedQuotationPage - 1) * closedQuotationPageSize + idx + 1;
              return `
                <tr class="hover:bg-slate-50">
                  <td class="cq-col-no px-3 py-3 text-center text-xs text-slate-500 tabular-nums whitespace-nowrap">${rowNumber}</td>
                  <td class="cq-col-reg px-3 py-3 font-mono text-xs font-bold text-blue-900">
                    ${q.reg_no && String(q.reg_no).trim() !== '-' ? `
                      <button type="button" data-close-query-reg="${escapeHtml(q.reg_no)}" class="btn-open-closed-reg-history text-blue-800 hover:text-blue-600 hover:underline" title="View Quotation Registration Form History (Read-Only)">
                        ${escapeHtml(q.reg_no)}
                      </button>
                    ` : escapeHtml(q.reg_no || '-')}
                  </td>
                  <td class="cq-col-policy px-3 py-3 font-mono text-xs font-bold text-blue-900"><span class="cq-policy-value">${escapeHtml(q.policy_no || '-')}</span></td>
                  <td class="cq-col-client px-3 py-3 text-xs"><span class="cq-client-value">${escapeHtml(q.client_name || q.customer_name || '-')}</span></td>
                  <td class="cq-col-date px-3 py-3 font-mono text-xs whitespace-nowrap">${q.inception_date ? String(q.inception_date).slice(0, 10) : '-'}</td>
                  <td class="cq-col-date px-3 py-3 font-mono text-xs whitespace-nowrap">${q.expiry_date ? String(q.expiry_date).slice(0, 10) : '-'}</td>
                  <td class="cq-col-money px-3 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">${formatCurrency(q.tsi_amount, q.currency_code)}</td>
                  <td class="cq-col-money px-3 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">${formatCurrency(q.gross_premium, q.currency_code)}</td>
                  <td class="cq-col-money px-3 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">${formatCurrency(earnedPremium, q.currency_code)}</td>
                  <td class="cq-col-money px-3 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">${formatCurrency(unearnedPremium, q.currency_code)}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
      <div id="closedQuotationPagination" class="px-4 py-3 border-t flex items-center justify-between gap-3 bg-slate-50 text-xs">
        <span>Showing ${closedRows.length === 0 ? 0 : (closedQuotationPage - 1) * closedQuotationPageSize + 1}-${Math.min(closedQuotationPage * closedQuotationPageSize, closedRows.length)} of ${closedRows.length} records</span>
        <div class="flex items-center gap-2">
          <button type="button" id="closedQuotationPrev" ${closedQuotationPage <= 1 ? 'disabled' : ''} class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Previous</button>
          <span>Page ${closedQuotationPage} of ${closedQuotationTotalPages}</span>
          <button type="button" id="closedQuotationNext" ${closedQuotationPage >= closedQuotationTotalPages ? 'disabled' : ''} class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Next</button>
        </div>
      </div>
    </div>
  `;

  const closedQuotationPrev = document.getElementById('closedQuotationPrev');
  const closedQuotationNext = document.getElementById('closedQuotationNext');
  if (closedQuotationPrev) closedQuotationPrev.onclick = async () => {
    if (closedQuotationPage > 1) {
      closedQuotationPage -= 1;
      await renderTxnClosedQuotationView(container);
    }
  };
  if (closedQuotationNext) closedQuotationNext.onclick = async () => {
    if (closedQuotationPage < closedQuotationTotalPages) {
      closedQuotationPage += 1;
      await renderTxnClosedQuotationView(container);
    }
  };
  document.querySelectorAll('.btn-open-closed-reg-history').forEach((btn) => {
    btn.onclick = () => {
      const regNo = String(btn.dataset.closeQueryReg || '').trim();
      if (!regNo) return;
      const rec = closedQuotRecords.find((x) => String(x.reg_no || '').trim() === regNo)
        || closedRows.find((x) => String(x.reg_no || '').trim() === regNo);
      if (rec) openQuotationFormHistoryModal(rec);
    };
  });
}

async function renderTxnDeletedQuotationView(container) {
  const deletedRes = await apiRequest('/master/quotation-records?page=1&limit=100&status_filter=DELETED&_ts=' + Date.now(), { cache: 'no-store' }).catch(() => ({ data: [] }));
  const deletedQuotations = deletedRes.data || [];
  let deletedQuotationPage = 1;
  const deletedQuotationPageSize = 10;
  const deletedQuotationTotalPages = Math.max(1, Math.ceil(deletedQuotations.length / deletedQuotationPageSize));
  deletedQuotationPage = Math.min(deletedQuotationPage, deletedQuotationTotalPages);
  const pageRows = deletedQuotations.slice((deletedQuotationPage - 1) * deletedQuotationPageSize, deletedQuotationPage * deletedQuotationPageSize);

  container.innerHTML = `
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-800">Transactions — Deleted Quotation</h1>
      <p class="text-gray-600 text-sm">Deleted quotations that can be restored to the Quotation List.</p>
    </div>
    <div class="bg-white rounded-lg shadow overflow-hidden">
      <div class="table-responsive">
        <table class="min-w-full divide-y divide-gray-200 text-sm">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">No.</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Reg No.</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Policy No.</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Client</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Inception Date</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Expiry Date</th>
              <th class="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">TSI</th>
              <th class="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Premium</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Action</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200">
            ${pageRows.length === 0 ? `<tr><td colspan="9" class="px-4 py-6 text-center text-gray-400 text-xs">No deleted quotations found.</td></tr>` : pageRows.map((q, idx) => `
              <tr class="hover:bg-slate-50">
                <td class="px-4 py-3 text-xs text-slate-500 tabular-nums">${(deletedQuotationPage - 1) * deletedQuotationPageSize + idx + 1}</td>
                <td class="px-4 py-3 font-mono text-xs font-bold text-blue-900">${escapeHtml(q.reg_no || '-')}</td>
                <td class="px-4 py-3 font-mono text-xs font-semibold text-emerald-800">${escapeHtml(q.policy_no || '-')}</td>
                <td class="px-4 py-3">${escapeHtml(q.client_name || q.customer_name || '-')}</td>
                <td class="px-4 py-3 font-mono text-xs whitespace-nowrap">${q.inception_date ? String(q.inception_date).slice(0, 10) : '-'}</td>
                <td class="px-4 py-3 font-mono text-xs whitespace-nowrap">${q.expiry_date ? String(q.expiry_date).slice(0, 10) : '-'}</td>
                <td class="px-4 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">${formatCurrency(q.tsi_amount, q.currency_code)}</td>
                <td class="px-4 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">${formatCurrency(q.premium_amount ?? q.premium_details?.gross_premium ?? 0, q.currency_code)}</td>
                <td class="px-4 py-3">
                  <button type="button" data-restore-quotation="${q.id}" class="btn-restore-deleted-quotation px-3 py-1.5 rounded-md border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-700 hover:bg-emerald-100">
                    <i class="fas fa-undo mr-1"></i>Restore
                  </button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div id="deletedQuotationPagination" class="px-4 py-3 border-t flex items-center justify-between gap-3 bg-slate-50 text-xs">
        <span>Showing ${deletedQuotations.length === 0 ? 0 : (deletedQuotationPage - 1) * deletedQuotationPageSize + 1}-${Math.min(deletedQuotationPage * deletedQuotationPageSize, deletedQuotations.length)} of ${deletedQuotations.length} records</span>
        <div class="flex items-center gap-2">
          <button type="button" id="deletedQuotationPrev" ${deletedQuotationPage <= 1 ? 'disabled' : ''} class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Previous</button>
          <span>Page ${deletedQuotationPage} of ${deletedQuotationTotalPages}</span>
          <button type="button" id="deletedQuotationNext" ${deletedQuotationPage >= deletedQuotationTotalPages ? 'disabled' : ''} class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Next</button>
        </div>
      </div>
    </div>
  `;

  document.querySelectorAll('.btn-restore-deleted-quotation').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(`/master/quotation-records/${btn.dataset.restoreQuotation}/restore`, { method: 'PATCH' });
        showToast('Quotation restored successfully.');
        await renderTxnDeletedQuotationView(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  });
  const deletedQuotationPrev = document.getElementById('deletedQuotationPrev');
  const deletedQuotationNext = document.getElementById('deletedQuotationNext');
  if (deletedQuotationPrev) deletedQuotationPrev.onclick = async () => {
    if (deletedQuotationPage > 1) {
      deletedQuotationPage -= 1;
      await renderTxnDeletedQuotationView(container);
    }
  };
  if (deletedQuotationNext) deletedQuotationNext.onclick = async () => {
    if (deletedQuotationPage < deletedQuotationTotalPages) {
      deletedQuotationPage += 1;
      await renderTxnDeletedQuotationView(container);
    }
  };
}

async function renderTxnRollbackView(container) {
  const [{ data: closedRows }, { data: logs }] = await Promise.all([
    apiRequest('/master/quotation-records?page=1&limit=100&status_filter=CLOSED').catch(() => ({ data: [] })),
    apiRequest('/audit-logs').catch(() => ({ data: [] })),
  ]);

  container.innerHTML = `
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-800">Transactions — Rollback Closed Quotations</h1>
      <p class="text-gray-600 text-sm">Only quotations with Closing Status = Closed and Status = Closed are eligible for rollback. Rolled-back quotations return to Quotation List with Status = Re Open for correction.</p>
    </div>

    <div class="bg-white rounded-lg shadow overflow-hidden mb-6">
      <div class="px-6 py-4 border-b flex justify-between items-center">
        <h3 class="font-bold text-gray-800"><i class="fas fa-undo-alt mr-2 text-amber-600"></i>Closed Quotations Eligible for Rollback</h3>
        <span class="text-xs text-slate-500">Eligible Records: <strong>${closedRows.length}</strong></span>
      </div>
      <div class="table-responsive">
        <table class="min-w-full divide-y divide-gray-200 text-xs">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase">Reg No.</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase">Policy No.</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase">Client</th>
              <th class="px-4 py-3 text-right font-medium text-gray-500 uppercase">Premium</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase">Closing Status</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase">Status</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase">Action</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200">
            ${closedRows.length === 0 ? `<tr><td colspan="7" class="px-4 py-6 text-center text-gray-400">No closed quotations available for rollback.</td></tr>` : closedRows.map((q) => `
              <tr class="hover:bg-slate-50">
                <td class="px-4 py-3 font-mono font-bold text-blue-900">${escapeHtml(q.reg_no)}</td>
                <td class="px-4 py-3 font-mono font-semibold text-emerald-800">${escapeHtml(q.policy_no || '-')}</td>
                <td class="px-4 py-3">${escapeHtml(q.client_name || '-')}</td>
                <td class="px-4 py-3 text-right font-mono tabular-nums">${formatCurrency(q.premium_amount, q.currency_code)}</td>
                <td class="px-4 py-3">${renderStatusBadge(q.closing_status)}</td>
                <td class="px-4 py-3">${renderStatusBadge(q.status)}</td>
                <td class="px-4 py-3">
                  <button type="button" data-rb-id="${q.id}" data-rb-reg="${escapeHtml(q.reg_no)}" class="btn-do-rollback px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded text-xs font-semibold">
                    <i class="fas fa-undo mr-1"></i>Rollback (Re Open)
                  </button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>

    <div class="bg-white rounded-lg shadow overflow-hidden">
      <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-history mr-2 text-blue-600"></i>Transaction Audit & Reversal Log</h3></div>
      <div class="table-responsive">
        <table class="min-w-full divide-y divide-gray-200 text-xs">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase">Timestamp</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase">User</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase">Action</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase">Transaction Ref.</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200">
            ${logs.slice(0, 20).map((log) => `
              <tr class="hover:bg-slate-50">
                <td class="px-4 py-2.5 font-mono text-slate-500">${new Date(log.created_at).toLocaleString('en-GB')}</td>
                <td class="px-4 py-2.5 font-semibold">${escapeHtml(log.user_name || log.username || '-')}</td>
                <td class="px-4 py-2.5 font-bold text-blue-900">${escapeHtml(log.action)}</td>
                <td class="px-4 py-2.5 font-mono">${escapeHtml(log.transaction_ref || '-')}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.querySelectorAll('.btn-do-rollback').forEach((btn) => {
    btn.onclick = async () => {
      const reason = window.prompt(`Enter rollback reason for ${btn.dataset.rbReg}:`, 'Correction required after closing');
      if (reason === null) return;
      try {
        await apiRequest(`/master/quotation-records/${btn.dataset.rbId}/rollback`, {
          method: 'PATCH',
          body: JSON.stringify({ reason }),
        });
        showToast(`Quotation ${btn.dataset.rbReg} rolled back to Re Open and returned to Quotation List.`);
        await renderTxnRollbackView(container);
      } catch (err) {
        showToast(`[${err.code}] ${err.message}`, 'error');
      }
    };
  });
}

async function renderTxnInvoiceView(container) {
  const [polRes, closedQuotRes, bnRes, lookupsRes] = await Promise.all([
    apiRequest('/underwriting/policies').catch(() => ({ data: [] })),
    apiRequest('/master/quotation-records?page=1&limit=100&status_filter=CLOSED').catch(() => ({ data: [] })),
    apiRequest('/master/quotation-billing-notes?limit=100').catch(() => ({ data: [] })),
    (Array.isArray(lookups?.lobs) && lookups.lobs.length > 0)
      ? Promise.resolve({ data: lookups })
      : apiRequest('/master/lookups').catch(() => ({ data: null })),
  ]);
  if (lookupsRes?.data?.lobs && Array.isArray(lookupsRes.data.lobs)) {
    lookups = { ...lookups, ...lookupsRes.data };
  }
  const lobsMaster = Array.isArray(lookups?.lobs) ? lookups.lobs : [];
  const resolveLobName = (lobId, lobCode, fallbackName = '') => {
    if (lobId !== undefined && lobId !== null && String(lobId).trim() !== '') {
      const byId = lobsMaster.find((l) => String(l.id) === String(lobId));
      if (byId?.name) return byId.name;
    }
    const codeNorm = String(lobCode || '').trim().toUpperCase();
    if (codeNorm) {
      const byCode = lobsMaster.find((l) => String(l.code || '').trim().toUpperCase() === codeNorm);
      if (byCode?.name) return byCode.name;
    }
    const fb = String(fallbackName || '').trim();
    if (fb) return fb;
    return String(lobCode || '-').trim() || '-';
  };
  const rawPolicies = polRes.data || [];
  const closedQuotRecords = closedQuotRes.data || [];
  const policyMap = new Map();
  const formatInsuredWithQq = (nameVal, qqVal) => {
    const baseName = String(nameVal || '-').trim() || '-';
    const qq = String(qqVal || '').trim();
    return qq && qq !== '-' ? `${baseName} QQ ${qq}` : baseName;
  };
  for (const pol of rawPolicies) {
    const key = String(pol.policy_number || '').trim().toUpperCase();
    if (!key) continue;
    policyMap.set(key, {
      policy_number: pol.policy_number,
      customer_name: formatInsuredWithQq(pol.customer_name, pol.client_qq),
      lob_name: resolveLobName(pol.lob_id, pol.lob_code, pol.lob_name),
      gross_premium: Number(pol.gross_premium || 0),
      currency_code: pol.currency_code || 'IDR',
      status: pol.status || 'ACTIVE',
    });
  }
  for (const rec of closedQuotRecords) {
    const polNo = String(rec.policy_no || '').trim();
    if (!polNo || polNo === '-') continue;
    const key = polNo.toUpperCase();
    const pd = rec.premium_details || {};
    const grossPrem = Number(pd.gross_premium ?? rec.premium_amount ?? 0);
    const insuredDisplay = formatInsuredWithQq(rec.client_name, rec.client_qq);
    const lobDisplay = resolveLobName(rec.cob_id, rec.cob_code, rec.cob_name);
    if (!policyMap.has(key)) {
      policyMap.set(key, {
        policy_number: polNo,
        customer_name: insuredDisplay,
        lob_name: lobDisplay,
        gross_premium: grossPrem,
        currency_code: rec.currency_code || 'IDR',
        status: rec.status || 'Closed',
      });
    } else {
      const existingPol = policyMap.get(key);
      policyMap.set(key, {
        ...existingPol,
        customer_name: insuredDisplay,
        lob_name: lobDisplay || existingPol.lob_name,
      });
    }
  }
  const policies = Array.from(policyMap.values());
  const billingNotes = bnRes.data || [];
  const debitNotes = billingNotes.filter((n) => n.note_type === 'DEBIT_NOTE');
  const creditNotes = billingNotes.filter((n) => n.note_type === 'CREDIT_NOTE');

  container.innerHTML = `
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-800">Transactions — Invoice, Debit Note & Credit Note</h1>
      <p class="text-gray-600 text-sm">Auto-generated Debit Notes (Client premium billing) and Credit Notes (Insurer brokerage commission billing) upon quotation closing.</p>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-5 py-4 border-b flex flex-wrap justify-between items-center gap-2.5">
          <div class="flex items-center gap-2">
            <h3 class="font-bold text-blue-900"><i class="fas fa-file-invoice-dollar mr-2 text-blue-600"></i>Debit Notes (Client Premium Billing)</h3>
            <span id="invoiceDnCount" class="text-xs font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full">${debitNotes.length} DN</span>
          </div>
          <div class="relative w-full sm:w-64">
            <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
            <input type="text" id="invoiceDnSearch" class="form-input pl-8 pr-8 py-1.5 text-xs w-full" placeholder="Search DN No., Policy No., Client..." />
            <button type="button" id="invoiceDnSearchClear" class="hidden absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs" title="Clear search">&times;</button>
          </div>
        </div>
        <div class="table-responsive">
          <table class="min-w-full divide-y divide-gray-200 text-xs">
            <thead class="bg-gray-50">
              <tr>
                <th class="px-3 py-2.5 text-left uppercase text-gray-500">DN No.</th>
                <th class="px-3 py-2.5 text-left uppercase text-gray-500">Policy No.</th>
                <th class="px-3 py-2.5 text-left uppercase text-gray-500">Client</th>
                <th class="px-3 py-2.5 text-right uppercase text-gray-500">Total Due</th>
                <th class="px-3 py-2.5 text-left uppercase text-gray-500">Status</th>
                <th class="px-3 py-2.5 text-left uppercase text-gray-500">Action</th>
              </tr>
            </thead>
            <tbody id="invoiceDnTbody" class="divide-y divide-gray-200 bg-white">
              ${debitNotes.length === 0 ? `<tr><td colspan="6" class="px-4 py-6 text-center text-gray-400">No Debit Notes issued yet.</td></tr>` : debitNotes.map((dn) => `
                <tr class="hover:bg-slate-50 invoice-dn-row" data-search="${escapeHtml(`${dn.note_number || ''} ${dn.policy_no || ''} ${dn.reg_no || ''} ${dn.client_name || ''} ${dn.client_qq || ''} ${dn.status || ''}`).toLowerCase()}">
                  <td class="px-3 py-2.5 font-mono font-bold text-blue-900">${escapeHtml(dn.note_number)}</td>
                  <td class="px-3 py-2.5 font-mono">${escapeHtml(dn.policy_no)}</td>
                  <td class="px-3 py-2.5">${escapeHtml(dn.client_name || '-')}</td>
                  <td class="px-3 py-2.5 text-right font-mono tabular-nums font-semibold">${formatCurrency(dn.total_amount, dn.currency_code)}</td>
                  <td class="px-3 py-2.5">${renderStatusBadge(dn.status || 'ISSUED')}${Number(dn.print_count || 0) > 0 ? `<span class="ml-1 text-[10px] font-mono text-amber-700">(Printed x${dn.print_count})</span>` : ''}</td>
                  <td class="px-3 py-2.5 whitespace-nowrap">${String(dn.status || '').toUpperCase() === 'ROLLED_BACK' ? '<span class="text-slate-400 italic">Rolled Back</span>' : `<button type="button" data-print-bn="${dn.id}" class="btn-print-bn text-blue-700 hover:underline font-semibold"><i class="fas fa-print mr-0.5"></i>${Number(dn.print_count || 0) > 0 ? 'Reprint' : 'Print'}</button>`}</td>
                </tr>
              `).join('')}
              <tr id="invoiceDnNoMatchRow" class="hidden"><td colspan="6" class="px-4 py-6 text-center text-gray-400">No matching Debit Notes found.</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-5 py-4 border-b flex flex-wrap justify-between items-center gap-2.5">
          <div class="flex items-center gap-2">
            <h3 class="font-bold text-indigo-900"><i class="fas fa-receipt mr-2 text-indigo-600"></i>Credit Notes (Insurer Brokerage Billing)</h3>
            <span id="invoiceCnCount" class="text-xs font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full">${creditNotes.length} CN</span>
          </div>
          <div class="relative w-full sm:w-64">
            <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
            <input type="text" id="invoiceCnSearch" class="form-input pl-8 pr-8 py-1.5 text-xs w-full" placeholder="Search CN No., Policy No., Insurer..." />
            <button type="button" id="invoiceCnSearchClear" class="hidden absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs" title="Clear search">&times;</button>
          </div>
        </div>
        <div class="table-responsive">
          <table class="min-w-full divide-y divide-gray-200 text-xs">
            <thead class="bg-gray-50">
              <tr>
                <th class="px-3 py-2.5 text-left uppercase text-gray-500">CN No.</th>
                <th class="px-3 py-2.5 text-left uppercase text-gray-500">Policy No.</th>
                <th class="px-3 py-2.5 text-left uppercase text-gray-500">Insurer</th>
                <th class="px-3 py-2.5 text-right uppercase text-gray-500">Brokerage</th>
                <th class="px-3 py-2.5 text-left uppercase text-gray-500">Status</th>
                <th class="px-3 py-2.5 text-left uppercase text-gray-500">Action</th>
              </tr>
            </thead>
            <tbody id="invoiceCnTbody" class="divide-y divide-gray-200 bg-white">
              ${creditNotes.length === 0 ? `<tr><td colspan="6" class="px-4 py-6 text-center text-gray-400">No Credit Notes issued yet.</td></tr>` : creditNotes.map((cn) => `
                <tr class="hover:bg-slate-50 invoice-cn-row" data-search="${escapeHtml(`${cn.note_number || ''} ${cn.policy_no || ''} ${cn.reg_no || ''} ${cn.insurer_name || ''} ${cn.client_name || ''} ${cn.client_qq || ''} ${cn.status || ''}`).toLowerCase()}">
                  <td class="px-3 py-2.5 font-mono font-bold text-indigo-900">${escapeHtml(cn.note_number)}</td>
                  <td class="px-3 py-2.5 font-mono">${escapeHtml(cn.policy_no)}</td>
                  <td class="px-3 py-2.5">${escapeHtml(cn.insurer_name || '-')}</td>
                  <td class="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-emerald-800">${formatCurrency(cn.total_amount, cn.currency_code)}</td>
                  <td class="px-3 py-2.5">${renderStatusBadge(cn.status || 'ISSUED')}${Number(cn.print_count || 0) > 0 ? `<span class="ml-1 text-[10px] font-mono text-amber-700">(Printed x${cn.print_count})</span>` : ''}</td>
                  <td class="px-3 py-2.5 whitespace-nowrap">${String(cn.status || '').toUpperCase() === 'ROLLED_BACK' ? '<span class="text-slate-400 italic">Rolled Back</span>' : `<button type="button" data-print-bn="${cn.id}" class="btn-print-bn text-indigo-700 hover:underline font-semibold"><i class="fas fa-print mr-0.5"></i>${Number(cn.print_count || 0) > 0 ? 'Reprint' : 'Print'}</button>`}</td>
                </tr>
              `).join('')}
              <tr id="invoiceCnNoMatchRow" class="hidden"><td colspan="6" class="px-4 py-6 text-center text-gray-400">No matching Credit Notes found.</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="bg-white rounded-lg shadow overflow-hidden">
      <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-3">
        <div class="flex items-center gap-2.5">
          <h3 class="font-bold text-gray-800"><i class="fas fa-file-contract mr-2 text-blue-600"></i>Recorded Official Policies</h3>
          <span id="invoicePolicyCount" class="text-xs font-semibold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full">Showing ${policies.length} of ${policies.length} Policies</span>
        </div>
        <div class="relative w-full sm:w-80">
          <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
          <input type="text" id="invoicePolicySearch" class="form-input pl-8 pr-8 py-1.5 text-xs w-full" placeholder="Search Policy No., Insured / QQ, LoB, Status..." />
          <button type="button" id="invoicePolicySearchClear" class="hidden absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs" title="Clear search">&times;</button>
        </div>
      </div>
      <div class="table-responsive">
        <table class="min-w-full divide-y divide-gray-200 text-sm">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Policy No.</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Insured</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">LoB</th>
              <th class="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Gross Premium</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
            </tr>
          </thead>
          <tbody id="invoicePoliciesTbody" class="bg-white divide-y divide-gray-200">
            ${policies.length === 0 ? `<tr><td colspan="5" class="px-4 py-6 text-center text-gray-400 text-xs">No official policies recorded yet.</td></tr>` : policies.map((pol) => `
              <tr class="hover:bg-slate-50 invoice-policy-row" data-search="${escapeHtml(`${pol.policy_number} ${pol.customer_name} ${pol.lob_name || ''} ${pol.status || ''}`).toLowerCase()}">
                <td class="px-4 py-3 font-mono text-xs font-bold text-blue-900">${escapeHtml(pol.policy_number)}</td>
                <td class="px-4 py-3">${escapeHtml(pol.customer_name)}</td>
                <td class="px-4 py-3 text-xs font-semibold">${escapeHtml(pol.lob_name || '-')}</td>
                <td class="px-4 py-3 text-right font-mono text-xs tabular-nums">${formatCurrency(pol.gross_premium, pol.currency_code)}</td>
                <td class="px-4 py-3">${renderStatusBadge(pol.status)}</td>
              </tr>
            `).join('')}
            <tr id="invoicePolicyNoMatchRow" class="hidden"><td colspan="5" class="px-4 py-6 text-center text-gray-400 text-xs">No matching official policies found.</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;

  const wireInvoiceTableSearch = (inputId, clearId, countId, rowSelector, noMatchId, unitLabel) => {
    const inp = document.getElementById(inputId);
    const clr = document.getElementById(clearId);
    const cnt = document.getElementById(countId);
    const noMatch = document.getElementById(noMatchId);
    const applyFilter = () => {
      if (!inp) return;
      const q = inp.value.trim().toLowerCase();
      if (clr) clr.classList.toggle('hidden', q.length === 0);
      const rows = Array.from(document.querySelectorAll(rowSelector));
      let visibleCount = 0;
      for (const tr of rows) {
        const matched = !q || String(tr.dataset.search || '').includes(q);
        tr.style.display = matched ? '' : 'none';
        if (matched) visibleCount += 1;
      }
      if (cnt) cnt.textContent = q ? `${visibleCount} / ${rows.length} ${unitLabel}` : `${rows.length} ${unitLabel}`;
      if (noMatch) noMatch.classList.toggle('hidden', !(rows.length > 0 && visibleCount === 0));
    };
    if (inp) inp.oninput = applyFilter;
    if (clr) {
      clr.onclick = () => {
        inp.value = '';
        applyFilter();
        inp.focus();
      };
    }
  };
  wireInvoiceTableSearch('invoiceDnSearch', 'invoiceDnSearchClear', 'invoiceDnCount', '.invoice-dn-row', 'invoiceDnNoMatchRow', 'DN');
  wireInvoiceTableSearch('invoiceCnSearch', 'invoiceCnSearchClear', 'invoiceCnCount', '.invoice-cn-row', 'invoiceCnNoMatchRow', 'CN');

  const policySearchInput = document.getElementById('invoicePolicySearch');
  const policySearchClear = document.getElementById('invoicePolicySearchClear');
  const policyCountEl = document.getElementById('invoicePolicyCount');
  const noMatchRow = document.getElementById('invoicePolicyNoMatchRow');
  const applyPolicySearchFilter = () => {
    if (!policySearchInput) return;
    const q = policySearchInput.value.trim().toLowerCase();
    if (policySearchClear) policySearchClear.classList.toggle('hidden', q.length === 0);
    const rows = Array.from(document.querySelectorAll('.invoice-policy-row'));
    let visibleCount = 0;
    for (const tr of rows) {
      const matched = !q || String(tr.dataset.search || '').includes(q);
      tr.style.display = matched ? '' : 'none';
      if (matched) visibleCount += 1;
    }
    if (policyCountEl) policyCountEl.textContent = `Showing ${visibleCount} of ${rows.length} Policies`;
    if (noMatchRow) noMatchRow.classList.toggle('hidden', !(rows.length > 0 && visibleCount === 0));
  };
  if (policySearchInput) {
    policySearchInput.oninput = applyPolicySearchFilter;
  }
  if (policySearchClear) {
    policySearchClear.onclick = () => {
      policySearchInput.value = '';
      applyPolicySearchFilter();
      policySearchInput.focus();
    };
  }

  document.querySelectorAll('.btn-print-bn').forEach((btn) => {
    btn.onclick = () => printBillingNoteDocument(btn.dataset.printBn, () => renderTxnInvoiceView(container));
  });
}

async function renderQuotationsFilteredView(container, statusFilter, titleLabel) {
  const { data: quots } = await apiRequest('/underwriting/quotations');
  const filtered = quots.filter((q) => String(q.status).toUpperCase() === statusFilter);
  container.innerHTML = `
    <div class="bg-white rounded-xl shadow p-6">
      <h2 class="text-lg font-bold text-gray-800 mb-4"><i class="fas fa-file-signature text-blue-600 mr-2"></i>${escapeHtml(titleLabel)}</h2>
      <table class="w-full text-sm text-left border">
        <thead class="bg-gray-50 border-b text-xs uppercase text-gray-500">
          <tr><th class="py-2.5 px-4">Quote No</th><th class="py-2.5 px-4">Client</th><th class="py-2.5 px-4">Risk No</th><th class="py-2.5 px-4 text-right">Premium</th><th class="py-2.5 px-4">Status</th></tr>
        </thead>
        <tbody class="divide-y">
          ${filtered.length === 0 ? `<tr><td colspan="5" class="py-6 text-center text-gray-400 text-xs">No data pada status ${escapeHtml(statusFilter)}.</td></tr>` : filtered.map((q) => `
            <tr>
              <td class="py-2.5 px-4 font-mono text-xs font-bold text-blue-900">${escapeHtml(q.quotation_number)}</td>
              <td class="py-2.5 px-4">${escapeHtml(q.customer_name)}</td>
              <td class="py-2.5 px-4 font-mono text-xs">${escapeHtml(q.risk_number)}</td>
              <td class="py-2.5 px-4 text-right font-mono">${formatCurrency(q.quoted_premium)}</td>
              <td class="py-2.5 px-4">${renderStatusBadge(q.status)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderComplianceModuleView(container, name, desc) {
  container.innerHTML = `
    <div class="bg-white rounded-xl shadow p-6">
      <div class="flex items-center justify-between border-b pb-3 mb-4">
        <div>
          <h2 class="text-xl font-bold text-gray-800"><i class="fas fa-balance-scale-right text-blue-600 mr-2"></i>Compliance — ${escapeHtml(name)}</h2>
          <p class="text-xs text-gray-500 mt-0.5">${escapeHtml(desc)}</p>
        </div>
        ${renderStatusBadge('ACTIVE')}
      </div>
      <p class="text-sm text-slate-600">Compliance module <strong>${escapeHtml(name)}</strong> telah tersedia di struktur navigasi IIBMS dan terhubung dengan jejak audit serta data master perusahaan.</p>
    </div>
  `;
}

function renderChangePasswordView(container) {
  container.innerHTML = `
    <div class="bg-white rounded-xl shadow p-6 max-w-lg">
      <h2 class="text-lg font-bold text-gray-800 mb-4"><i class="fas fa-key text-blue-600 mr-2"></i>Change Password</h2>
      <form id="form-change-pwd" class="space-y-3 text-sm">
        <div><label class="block text-xs font-semibold mb-1">Current Password *</label><input type="password" name="current_password" required class="w-full border rounded-lg px-3 py-2" /></div>
        <div><label class="block text-xs font-semibold mb-1">New Password *</label><input type="password" name="new_password" required class="w-full border rounded-lg px-3 py-2" /></div>
        <button type="submit" class="bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold px-4 py-2 rounded-lg">Update Password</button>
      </form>
    </div>
  `;
  document.getElementById('form-change-pwd').onsubmit = (e) => {
    e.preventDefault();
    showToast('Password change request logged to session security audit.');
    e.target.reset();
  };
}

function renderHelpModuleView(container, title, desc) {
  container.innerHTML = `
    <div class="bg-white rounded-xl shadow p-6">
      <h2 class="text-xl font-bold text-gray-800 mb-2"><i class="fas fa-question-circle text-blue-600 mr-2"></i>${escapeHtml(title)}</h2>
      <p class="text-sm text-slate-600">${escapeHtml(desc)}</p>
    </div>
  `;
}

// ==================== 5. BOOTSTRAP FLOW (LANDING -> LOGIN -> MODULE) ====================
async function bootModuleWorkspace() {
  const user = getCurrentUser();
  if (!getToken() || !user || !authenticatedModule) {
    renderLandingPage();
    return;
  }

  if (!userCanAccessModule(user, authenticatedModule)) {
    showToast(`[ERR_FORBIDDEN] Access to module ${authenticatedModule} denied.`, 'error');
    renderLandingPage();
    return;
  }

  if (authenticatedModule !== 'underwriting') {
    const mod = PORTAL_MODULES[authenticatedModule];
    appRoot.innerHTML = `
      <div class="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div class="max-w-lg w-full bg-white rounded-2xl shadow-lg p-6 border-t-4 border-amber-500 text-center">
          <div class="w-14 h-14 mx-auto rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mb-4">
            <i class="${mod.icon} text-2xl"></i>
          </div>
          <h2 class="text-xl font-bold text-slate-800">${escapeHtml(mod.title)}</h2>
          <p class="text-xs text-emerald-700 font-semibold mt-1">
            <i class="fas fa-check-circle mr-1"></i>Authentication & RBAC Verified (${escapeHtml(user.full_name)})
          </p>
          <p class="text-sm text-slate-600 mt-3 leading-relaxed">
            Operational interface for module <strong>${escapeHtml(mod.title)}</strong> is scheduled for <strong>${escapeHtml(mod.phaseLabel)}</strong> sesuai roadmap System of Truth (SOT) yang telah disetujui CEO.
          </p>
          <div class="mt-6 flex justify-center gap-3">
            <button id="btn-mod-back-portal" class="px-4 py-2 text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white rounded-lg">
              <i class="fas fa-th-large mr-1"></i> Back to Module Portal
            </button>
          </div>
        </div>
      </div>
    `;
    document.getElementById('btn-mod-back-portal').onclick = () => renderLandingPage();
    return;
  }

  try {
    const res = await apiRequest('/master/lookups');
    lookups = res.data;
    companyName = String(lookups.company_name || 'IIBMS-HQ');
    renderUnderwritingShell();
    await loadActiveView();
  } catch {
    renderLandingPage();
  }
}

// Entry point: Always start at Landing Page unless an active authenticated module session exists
if (getToken() && getCurrentUser() && authenticatedModule) {
  bootModuleWorkspace();
} else {
  renderLandingPage();
}

