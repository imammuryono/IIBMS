/**
 * IIBMS v2.27.0 — Targeted Patcher for Report -> Renewal Reminder (Policy Expiry & Renewal Monitoring)
 * Updates renderReportRenewals in frontend/js/app.js ONLY for activeView === 'report_renewals'.
 * Keeps Report -> Renewal Notice and all other modules completely intact.
 */
import fs from 'node:fs';
import path from 'node:path';

const targetPath = path.resolve(process.cwd(), 'frontend', 'js', 'app.js');
if (!fs.existsSync(targetPath)) {
  console.error(`[ERROR] File not found: ${targetPath}`);
  process.exit(1);
}

const original = fs.readFileSync(targetPath, 'utf8');
const newline = original.includes('\r\n') ? '\r\n' : '\n';
const norm = (s) => s.replace(/\r\n/g, '\n');
let work = norm(original);

const oldFn = `async function renderReportRenewals(container) {
  const { data: policies } = await apiRequest('/underwriting/policies');
  container.innerHTML = \`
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
          \${policies.length === 0 ? \`<tr><td colspan="6" class="py-6 text-center text-gray-400">No policies recorded.</td></tr>\` : policies.map((pol) => \`
            <tr>
              <td class="py-2.5 px-4 font-mono text-xs font-bold text-blue-900">\${escapeHtml(pol.policy_number)}</td>
              <td class="py-2.5 px-4">\${escapeHtml(pol.customer_name)}</td>
              <td class="py-2.5 px-4 text-xs">\${escapeHtml(pol.lob_code)}</td>
              <td class="py-2.5 px-4 font-mono text-xs">\${String(pol.expiry_date).slice(0, 10)}</td>
              <td class="py-2.5 px-4 text-right font-mono tabular-nums">\${formatCurrency(pol.gross_premium, pol.currency_code)}</td>
              <td class="py-2.5 px-4">\${renderStatusBadge(pol.status)}</td>
            </tr>
          \`).join('')}
        </tbody>
      </table>
    </div>
  \`;
}`;

const newFn = `async function renderReportRenewals(container) {
  if (activeView !== 'report_renewals') {
    const { data: policies } = await apiRequest('/underwriting/policies');
    container.innerHTML = \`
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
            \${policies.length === 0 ? \`<tr><td colspan="6" class="py-6 text-center text-gray-400">No policies recorded.</td></tr>\` : policies.map((pol) => \`
              <tr>
                <td class="py-2.5 px-4 font-mono text-xs font-bold text-blue-900">\${escapeHtml(pol.policy_number)}</td>
                <td class="py-2.5 px-4">\${escapeHtml(pol.customer_name)}</td>
                <td class="py-2.5 px-4 text-xs">\${escapeHtml(pol.lob_code)}</td>
                <td class="py-2.5 px-4 font-mono text-xs">\${String(pol.expiry_date).slice(0, 10)}</td>
                <td class="py-2.5 px-4 text-right font-mono tabular-nums">\${formatCurrency(pol.gross_premium, pol.currency_code)}</td>
                <td class="py-2.5 px-4">\${renderStatusBadge(pol.status)}</td>
              </tr>
            \`).join('')}
          </tbody>
        </table>
      </div>
    \`;
    return;
  }

  const [polRes, closedQuotRes] = await Promise.all([
    apiRequest('/underwriting/policies').catch(() => ({ data: [] })),
    apiRequest('/master/quotation-records?page=1&limit=100&status_filter=CLOSED&_ts=' + Date.now(), { cache: 'no-store' }).catch(() => ({ data: [] })),
  ]);
  const rawPolicies = polRes.data || [];
  const closedQuots = closedQuotRes.data || [];

  const mergedMap = new Map();
  for (const pol of rawPolicies) {
    const policyNo = String(pol.policy_number || '').trim();
    if (!policyNo) continue;
    mergedMap.set(policyNo.toUpperCase(), {
      reg_no: pol.reg_no || pol.quotation_number || '-',
      policy_number: policyNo,
      client_name: String(pol.customer_name || '-').replace(/\\s+QQ\\s+[\\s\\S]*$/i, '').trim() || '-',
      qq_name: String(pol.client_qq || '').trim() || '-',
      cob: pol.cob_name || pol.lob_name || pol.lob_code || '-',
      inception_date: pol.inception_date || null,
      expiry_date: pol.expiry_date || null,
      gross_premium: Number(pol.gross_premium || 0),
      currency_code: pol.currency_code || 'IDR',
    });
  }

  for (const rec of closedQuots) {
    if (rec.transaction_type === 'ENDORSEMENT') continue;
    const policyNo = String(rec.policy_no || '').trim();
    if (!policyNo || policyNo === '-') continue;
    const key = policyNo.toUpperCase();
    const pd = rec.premium_details || {};
    const grossPrem = Number(pd.gross_premium ?? rec.premium_amount ?? 0);
    const existing = mergedMap.get(key) || {};
    mergedMap.set(key, {
      reg_no: rec.reg_no || existing.reg_no || '-',
      policy_number: policyNo,
      client_name: String(rec.client_name || existing.client_name || '-').replace(/\\s+QQ\\s+[\\s\\S]*$/i, '').trim() || '-',
      qq_name: String(rec.client_qq || existing.qq_name || '').trim() || '-',
      cob: rec.cob_name || rec.cob_code || existing.cob || '-',
      inception_date: rec.inception_date || existing.inception_date || null,
      expiry_date: rec.expiry_date || rec.conversion_to || existing.expiry_date || null,
      gross_premium: grossPrem || existing.gross_premium || 0,
      currency_code: rec.currency_code || existing.currency_code || 'IDR',
    });
  }

  const formatDmy = (val) => {
    if (!val) return '-';
    const m = String(val).slice(0, 10).match(/^(\\d{4})-(\\d{2})-(\\d{2})$/);
    if (!m) return String(val).slice(0, 10);
    return \`\${m[3]}/\${m[2]}/\${m[1]}\`;
  };

  const today = new Date();
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const computeDaysLeft = (expVal) => {
    const m = String(expVal || '').slice(0, 10).match(/^(\\d{4})-(\\d{2})-(\\d{2})$/);
    if (!m) return null;
    const expUtc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return Math.round((expUtc - todayUtc) / 86400000);
  };

  const allRows = Array.from(mergedMap.values()).map((row) => {
    const daysLeft = computeDaysLeft(row.expiry_date);
    let bucket = 'gt120';
    if (daysLeft === null) bucket = 'gt120';
    else if (daysLeft < 0) bucket = 'overdue';
    else if (daysLeft <= 30) bucket = 'd0_30';
    else if (daysLeft <= 60) bucket = 'd31_60';
    else if (daysLeft <= 90) bucket = 'd61_90';
    else if (daysLeft <= 120) bucket = 'd91_120';
    else bucket = 'gt120';
    return { ...row, daysLeft, bucket };
  }).sort((a, b) => {
    if (a.daysLeft === null && b.daysLeft === null) return 0;
    if (a.daysLeft === null) return 1;
    if (b.daysLeft === null) return -1;
    return a.daysLeft - b.daysLeft;
  });

  const state = { search: '', page: 1 };
  const pageSize = 10;

  container.innerHTML = \`
    <div class="bg-white rounded-xl shadow p-6">
      <div class="flex flex-wrap justify-between items-center gap-3 mb-4">
        <div>
          <h2 class="text-lg font-bold text-gray-800 mb-1"><i class="fas fa-clock text-purple-600 mr-2"></i>Policy Expiry & Renewal Monitoring</h2>
          <p class="text-xs text-gray-500">Ageing monitoring of recorded policies by remaining days until expiry.</p>
        </div>
        <div class="relative w-full sm:w-80">
          <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
          <input type="text" id="renewalReminderSearchV2270" class="form-input pl-8 pr-8 py-1.5 text-xs w-full" placeholder="Search Reg No, Policy No., Client, QQ, COB..." />
          <button type="button" id="renewalReminderClearV2270" class="hidden absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs" title="Clear search">&times;</button>
        </div>
      </div>

      <div class="table-responsive overflow-x-auto border border-slate-200 rounded-lg">
        <table id="renewalReminderAgeingTable" class="min-w-full divide-y divide-gray-200 text-xs">
          <thead class="bg-gray-50 text-gray-700">
            <tr>
              <th rowspan="2" class="py-2.5 px-3 text-center font-semibold border border-gray-300 whitespace-nowrap w-12">No</th>
              <th rowspan="2" class="py-2.5 px-3 text-left font-semibold border border-gray-300 whitespace-nowrap">Reg No</th>
              <th rowspan="2" class="py-2.5 px-3 text-left font-semibold border border-gray-300 whitespace-nowrap">Policy No.</th>
              <th rowspan="2" class="py-2.5 px-3 text-left font-semibold border border-gray-300 whitespace-nowrap">Client</th>
              <th rowspan="2" class="py-2.5 px-3 text-left font-semibold border border-gray-300 whitespace-nowrap">QQ Name</th>
              <th rowspan="2" class="py-2.5 px-3 text-left font-semibold border border-gray-300 whitespace-nowrap">COB</th>
              <th rowspan="2" class="py-2.5 px-3 text-center font-semibold border border-gray-300 whitespace-nowrap">Inception date</th>
              <th rowspan="2" class="py-2.5 px-3 text-center font-semibold border border-gray-300 whitespace-nowrap">Expiry date</th>
              <th colspan="6" class="py-2 px-3 text-center font-semibold border border-gray-300 whitespace-nowrap">Ageing (days)</th>
            </tr>
            <tr>
              <th class="py-2 px-3 text-right font-semibold border border-gray-300 whitespace-nowrap text-red-700">Overdue</th>
              <th class="py-2 px-3 text-right font-semibold border border-gray-300 whitespace-nowrap">0-30</th>
              <th class="py-2 px-3 text-right font-semibold border border-gray-300 whitespace-nowrap">31-60</th>
              <th class="py-2 px-3 text-right font-semibold border border-gray-300 whitespace-nowrap">61-90</th>
              <th class="py-2 px-3 text-right font-semibold border border-gray-300 whitespace-nowrap">91-120</th>
              <th class="py-2 px-3 text-right font-semibold border border-gray-300 whitespace-nowrap">&gt; 120</th>
            </tr>
          </thead>
          <tbody id="renewalReminderTbodyV2270" class="bg-white divide-y divide-gray-200"></tbody>
          <tfoot id="renewalReminderTfootV2270" class="bg-slate-100 font-bold text-slate-800"></tfoot>
        </table>
      </div>

      <div id="renewalReminderPaginationV2270" class="px-4 py-3 border-t flex flex-wrap items-center justify-between gap-3 bg-slate-50 text-xs mt-0 rounded-b-lg"></div>
    </div>
  \`;

  const renderTable = () => {
    const q = state.search.trim().toLowerCase();
    const filtered = allRows.filter((r) => {
      if (!q) return true;
      const hay = \`\${r.reg_no} \${r.policy_number} \${r.client_name} \${r.qq_name} \${r.cob}\`.toLowerCase();
      return hay.includes(q);
    });

    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    state.page = Math.min(Math.max(1, state.page), totalPages);
    const start = (state.page - 1) * pageSize;
    const pageRows = filtered.slice(start, start + pageSize);

    const totals = { overdue: 0, d0_30: 0, d31_60: 0, d61_90: 0, d91_120: 0, gt120: 0 };
    for (const r of filtered) {
      if (totals[r.bucket] !== undefined) totals[r.bucket] += Number(r.gross_premium || 0);
    }

    const tbody = document.getElementById('renewalReminderTbodyV2270');
    const tfoot = document.getElementById('renewalReminderTfootV2270');
    const pag = document.getElementById('renewalReminderPaginationV2270');

    if (tbody) {
      tbody.innerHTML = pageRows.length === 0
        ? \`<tr><td colspan="14" class="py-6 text-center text-gray-400">No policies recorded for renewal monitoring.</td></tr>\`
        : pageRows.map((row, idx) => {
            const no = start + idx + 1;
            const premStr = formatCurrency(row.gross_premium, row.currency_code);
            return \`
              <tr class="hover:bg-slate-50">
                <td class="py-2.5 px-3 text-center text-slate-600 tabular-nums border border-gray-200">\${no}</td>
                <td class="py-2.5 px-3 font-mono font-semibold text-blue-800 whitespace-nowrap border border-gray-200">\${escapeHtml(row.reg_no)}</td>
                <td class="py-2.5 px-3 font-mono font-semibold text-emerald-800 whitespace-nowrap border border-gray-200">\${escapeHtml(row.policy_number)}</td>
                <td class="py-2.5 px-3 font-semibold text-slate-900 border border-gray-200">\${escapeHtml(row.client_name)}</td>
                <td class="py-2.5 px-3 text-slate-700 border border-gray-200">\${escapeHtml(row.qq_name)}</td>
                <td class="py-2.5 px-3 text-slate-700 border border-gray-200">\${escapeHtml(row.cob)}</td>
                <td class="py-2.5 px-3 text-center font-mono whitespace-nowrap border border-gray-200">\${escapeHtml(formatDmy(row.inception_date))}</td>
                <td class="py-2.5 px-3 text-center font-mono whitespace-nowrap border border-gray-200">\${escapeHtml(formatDmy(row.expiry_date))}</td>
                <td class="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap text-red-700 border border-gray-200">\${row.bucket === 'overdue' ? premStr : ''}</td>
                <td class="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap border border-gray-200">\${row.bucket === 'd0_30' ? premStr : ''}</td>
                <td class="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap border border-gray-200">\${row.bucket === 'd31_60' ? premStr : ''}</td>
                <td class="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap border border-gray-200">\${row.bucket === 'd61_90' ? premStr : ''}</td>
                <td class="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap border border-gray-200">\${row.bucket === 'd91_120' ? premStr : ''}</td>
                <td class="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap border border-gray-200">\${row.bucket === 'gt120' ? premStr : ''}</td>
              </tr>
            \`;
          }).join('');
    }

    if (tfoot) {
      tfoot.innerHTML = \`
        <tr>
          <td colspan="8" class="py-2.5 px-3 text-left border border-gray-300">Total</td>
          <td class="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap text-red-700 border border-gray-300">\${formatCurrency(totals.overdue, 'IDR')}</td>
          <td class="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap border border-gray-300">\${formatCurrency(totals.d0_30, 'IDR')}</td>
          <td class="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap border border-gray-300">\${formatCurrency(totals.d31_60, 'IDR')}</td>
          <td class="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap border border-gray-300">\${formatCurrency(totals.d61_90, 'IDR')}</td>
          <td class="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap border border-gray-300">\${formatCurrency(totals.d91_120, 'IDR')}</td>
          <td class="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap border border-gray-300">\${formatCurrency(totals.gt120, 'IDR')}</td>
        </tr>
      \`;
    }

    if (pag) {
      const from = filtered.length === 0 ? 0 : start + 1;
      const to = Math.min(start + pageSize, filtered.length);
      pag.innerHTML = \`
        <span>Showing \${from}-\${to} of \${filtered.length} records</span>
        <div class="flex items-center gap-2">
          <button type="button" id="renewalReminderPrevV2270" \${state.page <= 1 ? 'disabled' : ''} class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Previous</button>
          <span>Page \${state.page} of \${totalPages}</span>
          <button type="button" id="renewalReminderNextV2270" \${state.page >= totalPages ? 'disabled' : ''} class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Next</button>
        </div>
      \`;
      document.getElementById('renewalReminderPrevV2270')?.addEventListener('click', () => {
        if (state.page > 1) { state.page -= 1; renderTable(); }
      });
      document.getElementById('renewalReminderNextV2270')?.addEventListener('click', () => {
        if (state.page < totalPages) { state.page += 1; renderTable(); }
      });
    }
  };

  const searchInput = document.getElementById('renewalReminderSearchV2270');
  const clearBtn = document.getElementById('renewalReminderClearV2270');
  searchInput?.addEventListener('input', (e) => {
    state.search = e.currentTarget.value;
    state.page = 1;
    clearBtn?.classList.toggle('hidden', !state.search);
    renderTable();
  });
  clearBtn?.addEventListener('click', () => {
    if (searchInput) searchInput.value = '';
    state.search = '';
    state.page = 1;
    clearBtn.classList.add('hidden');
    renderTable();
    searchInput?.focus();
  });

  renderTable();
}`;

if (!work.includes(norm(oldFn))) {
  if (work.includes('id="renewalReminderAgeingTable"')) {
    console.log('[OK] Renewal Reminder Ageing table (v2.27.0) is already applied.');
    process.exit(0);
  }
  console.error('[ERROR] Anchor renderReportRenewals not found in frontend/js/app.js');
  process.exit(1);
}

const backupPath = `${targetPath}.bak_v2270`;
fs.writeFileSync(backupPath, original, 'utf8');
work = work.replace(norm(oldFn), norm(newFn));
const finalOutput = newline === '\r\n' ? work.replace(/\n/g, '\r\n') : work;
fs.writeFileSync(targetPath, finalOutput, 'utf8');
console.log(`[SUCCESS] Patched renderReportRenewals in ${targetPath}. Backup saved at ${backupPath}`);
