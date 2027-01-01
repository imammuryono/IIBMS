/**
 * IIBMS v2.27.3 — Report -> Renewal Reminder:
 * 1) Landscape A4 Print Output with Standard Letterhead, Header, Footer, Transparent Table,
 *    and Quotation-Slip-style Signature Block (Confirmed and Accepted by + Signed for and on behalf of + QR Sign)
 * 2) Clickable Reg No opening Read-Only Quotation Registration History & Audit Info modal (openQuotationFormHistoryModal)
 * Safely updates ONLY renderReportRenewals (activeView === 'report_renewals') in frontend/js/app.js.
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
let work = original.replace(/\r\n/g, '\n');

const startMarker = 'async function renderReportRenewals(container) {';
const endMarker = '\nasync function renderAdminOverview(container) {';

const startIdx = work.indexOf(startMarker);
const endIdx = work.indexOf(endMarker, startIdx);

if (startIdx === -1 || endIdx === -1) {
  console.error('[ERROR] Could not locate renderReportRenewals boundaries in frontend/js/app.js');
  process.exit(1);
}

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

  const [polRes, closedQuotRes, lookupsRes] = await Promise.all([
    apiRequest('/underwriting/policies').catch(() => ({ data: [] })),
    apiRequest('/master/quotation-records?page=1&limit=100&status_filter=CLOSED&_ts=' + Date.now(), { cache: 'no-store' }).catch(() => ({ data: [] })),
    (Array.isArray(lookups?.customers) && lookups.customers.length > 0)
      ? Promise.resolve({ data: lookups })
      : apiRequest('/master/lookups').catch(() => ({ data: null })),
  ]);
  if (lookupsRes?.data && Array.isArray(lookupsRes.data.customers)) {
    lookups = { ...lookups, ...lookupsRes.data };
  }
  const customersMaster = Array.isArray(lookups?.customers) ? lookups.customers : [];
  const rawPolicies = polRes.data || [];
  const closedQuots = closedQuotRes.data || [];

  const mergedMap = new Map();
  for (const pol of rawPolicies) {
    const policyNo = String(pol.policy_number || '').trim();
    if (!policyNo) continue;
    mergedMap.set(policyNo.toUpperCase(), {
      reg_no: pol.reg_no || pol.quotation_number || '-',
      policy_number: policyNo,
      policy_no: policyNo,
      client_name: String(pol.customer_name || '-').replace(/\\s+QQ\\s+[\\s\\S]*$/i, '').trim() || '-',
      client_qq: String(pol.client_qq || '').trim() || '-',
      qq_name: String(pol.client_qq || '').trim() || '-',
      cob: pol.cob_name || pol.lob_name || pol.lob_code || '-',
      cob_name: pol.cob_name || pol.lob_name || pol.lob_code || '-',
      inception_date: pol.inception_date || null,
      expiry_date: pol.expiry_date || null,
      effective_date: pol.effective_date || pol.inception_date || null,
      created_at: pol.created_at || null,
      marketing_id: pol.marketing_id || null,
      marketing_name: pol.marketing_name || '',
      agent_id: pol.agent_id || null,
      agent_name: pol.agent_name || '',
      endors: pol.endors || '',
      renewal_source_id: pol.renewal_source_id || null,
      renewal_source_reg_no: pol.renewal_source_reg_no || '',
      gross_premium: Number(pol.gross_premium || 0),
      currency_code: pol.currency_code || 'IDR',
      insurers: pol.insurers || [],
      source_quotation: null,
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
    const qqVal = String(rec.client_qq || existing.qq_name || '').trim() || '-';
    const cobVal = rec.cob_name || rec.cob_code || existing.cob || '-';
    mergedMap.set(key, {
      ...existing,
      reg_no: rec.reg_no || existing.reg_no || '-',
      policy_number: policyNo,
      policy_no: policyNo,
      client_name: String(rec.client_name || existing.client_name || '-').replace(/\\s+QQ\\s+[\\s\\S]*$/i, '').trim() || '-',
      client_qq: qqVal,
      qq_name: qqVal,
      cob: cobVal,
      cob_name: cobVal,
      inception_date: rec.inception_date || existing.inception_date || null,
      expiry_date: rec.expiry_date || rec.conversion_to || existing.expiry_date || null,
      effective_date: rec.effective_date || rec.inception_date || existing.effective_date || null,
      created_at: rec.created_at || existing.created_at || null,
      marketing_id: rec.marketing_id || existing.marketing_id || null,
      marketing_name: rec.marketing_name || existing.marketing_name || '',
      agent_id: rec.agent_id || existing.agent_id || null,
      agent_name: rec.agent_name || existing.agent_name || '',
      endors: rec.endors || existing.endors || '',
      renewal_source_id: rec.renewal_source_id || existing.renewal_source_id || null,
      renewal_source_reg_no: rec.renewal_source_reg_no || existing.renewal_source_reg_no || '',
      gross_premium: grossPrem || existing.gross_premium || 0,
      currency_code: rec.currency_code || existing.currency_code || 'IDR',
      insurers: rec.insurers || existing.insurers || [],
      source_quotation: rec,
    });
  }

  const formatDmy = (val) => {
    if (!val) return '-';
    const m = String(val).slice(0, 10).match(/^(\\d{4})-(\\d{2})-(\\d{2})$/);
    if (!m) return String(val).slice(0, 10);
    return \`\${m[3]}/\${m[2]}/\${m[1]}\`;
  };

  const formatEnDateShort = (dateObj) => {
    const dt = dateObj instanceof Date ? dateObj : new Date(dateObj || Date.now());
    const monthsEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return \`\${dt.getDate()} \${monthsEn[dt.getMonth()] || ''} \${dt.getFullYear()}\`;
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

  const filterOpts = typeof extractTxnFilterOptions === 'function'
    ? extractTxnFilterOptions(allRows, customersMaster)
    : { years: [], marketings: [], agents: [] };

  const state = { search: '', year: '', marketing: '', agent: '', type: '', page: 1 };
  const pageSize = 10;

  const getFilteredRows = () => {
    if (typeof filterTxnRecordsUniform === 'function') {
      return filterTxnRecordsUniform(allRows, customersMaster, state);
    }
    const q = state.search.trim().toLowerCase();
    return allRows.filter((r) => !q || \`\${r.reg_no} \${r.policy_number} \${r.client_name} \${r.qq_name} \${r.cob}\`.toLowerCase().includes(q));
  };

  container.innerHTML = \`
    <div class="bg-white rounded-xl shadow overflow-hidden">
      <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 class="text-lg font-bold text-gray-800 mb-0.5"><i class="fas fa-clock text-purple-600 mr-2"></i>Policy Expiry & Renewal Monitoring</h2>
          <p class="text-xs text-gray-500">Ageing monitoring of recorded policies by remaining days until expiry.</p>
        </div>
        <button type="button" id="renewalReminderPrintV2272" class="btn-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5">
          <i class="fas fa-print"></i>Print
        </button>
      </div>

      <div id="renewalReminderUniformToolbarV2272" class="px-6 py-4 border-b bg-slate-50/70 flex flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="relative w-full sm:w-80">
            <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
            <input type="text" id="renewalReminderSearchV2270" class="form-input pl-8 pr-8 py-1.5 text-xs w-full" placeholder="Search Reg No, Policy No., Client, QQ, COB..." />
            <button type="button" id="renewalReminderClearV2270" class="hidden absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs" title="Clear search">&times;</button>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <select id="renewalReminderYearV2272" class="form-input py-1.5 text-xs w-28" aria-label="Filter by Year">
              <option value="">All Years</option>
              \${filterOpts.years.map((y) => \`<option value="\${y}">\${y}</option>\`).join('')}
            </select>
            <select id="renewalReminderMarketingV2272" class="form-input py-1.5 text-xs w-40" aria-label="Filter by Marketing">
              <option value="">All Marketing</option>
              \${filterOpts.marketings.map((m) => \`<option value="\${escapeHtml(m)}">\${escapeHtml(m)}</option>\`).join('')}
            </select>
            <select id="renewalReminderAgentV2272" class="form-input py-1.5 text-xs w-40" aria-label="Filter by Agent">
              <option value="">All Agents</option>
              \${filterOpts.agents.map((a) => \`<option value="\${escapeHtml(a)}">\${escapeHtml(a)}</option>\`).join('')}
            </select>
            <select id="renewalReminderTypeV2272" class="form-input py-1.5 text-xs w-36" aria-label="Filter by Type">
              <option value="">All Types</option>
              <option value="New Business">New Business</option>
              <option value="Renewal">Renewal</option>
            </select>
          </div>
        </div>
      </div>

      <div class="p-6">
        <div class="table-responsive overflow-x-auto border border-slate-200 rounded-lg shadow-sm">
          <table id="renewalReminderAgeingTable" class="w-max min-w-full table-auto border-collapse text-xs">
            <thead class="bg-slate-100/90 text-slate-700">
              <tr>
                <th rowspan="2" class="py-3 px-3.5 text-center font-bold border border-slate-200 whitespace-nowrap w-12">No</th>
                <th rowspan="2" class="py-3 px-3.5 text-left font-bold border border-slate-200 whitespace-nowrap">Reg No</th>
                <th rowspan="2" class="py-3 px-3.5 text-left font-bold border border-slate-200 whitespace-nowrap">Policy No.</th>
                <th rowspan="2" class="py-3 px-3.5 text-left font-bold border border-slate-200 whitespace-nowrap">Client</th>
                <th rowspan="2" class="py-3 px-3.5 text-left font-bold border border-slate-200 whitespace-nowrap">QQ Name</th>
                <th rowspan="2" class="py-3 px-3.5 text-left font-bold border border-slate-200 whitespace-nowrap">COB</th>
                <th rowspan="2" class="py-3 px-3.5 text-center font-bold border border-slate-200 whitespace-nowrap">Inception date</th>
                <th rowspan="2" class="py-3 px-3.5 text-center font-bold border border-slate-200 whitespace-nowrap">Expiry date</th>
                <th colspan="6" class="py-2 px-3 text-center font-bold border border-slate-200 whitespace-nowrap bg-indigo-50/70 text-indigo-950">Ageing (days)</th>
              </tr>
              <tr class="bg-slate-50">
                <th class="py-2 px-3.5 text-right font-semibold border border-slate-200 whitespace-nowrap w-auto text-red-700 bg-red-50/40">Overdue</th>
                <th class="py-2 px-3.5 text-right font-semibold border border-slate-200 whitespace-nowrap w-auto">0-30</th>
                <th class="py-2 px-3.5 text-right font-semibold border border-slate-200 whitespace-nowrap w-auto">31-60</th>
                <th class="py-2 px-3.5 text-right font-semibold border border-slate-200 whitespace-nowrap w-auto">61-90</th>
                <th class="py-2 px-3.5 text-right font-semibold border border-slate-200 whitespace-nowrap w-auto">91-120</th>
                <th class="py-2 px-3.5 text-right font-semibold border border-slate-200 whitespace-nowrap w-auto">&gt; 120</th>
              </tr>
            </thead>
            <tbody id="renewalReminderTbodyV2270" class="bg-white divide-y divide-slate-200"></tbody>
            <tfoot id="renewalReminderTfootV2270" class="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-300"></tfoot>
          </table>
        </div>

        <div id="renewalReminderPaginationV2270" class="px-4 py-3 border-t flex flex-wrap items-center justify-between gap-3 bg-slate-50 text-xs mt-0 rounded-b-lg"></div>
      </div>
    </div>
  \`;

  const computeTotals = (rows) => {
    const totals = { overdue: 0, d0_30: 0, d31_60: 0, d61_90: 0, d91_120: 0, gt120: 0 };
    for (const r of rows) {
      if (totals[r.bucket] !== undefined) totals[r.bucket] += Number(r.gross_premium || 0);
    }
    return totals;
  };

  const renderTable = () => {
    const filtered = getFilteredRows();
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    state.page = Math.min(Math.max(1, state.page), totalPages);
    const start = (state.page - 1) * pageSize;
    const pageRows = filtered.slice(start, start + pageSize);
    const totals = computeTotals(filtered);

    const tbody = document.getElementById('renewalReminderTbodyV2270');
    const tfoot = document.getElementById('renewalReminderTfootV2270');
    const pag = document.getElementById('renewalReminderPaginationV2270');

    if (tbody) {
      tbody.innerHTML = pageRows.length === 0
        ? \`<tr><td colspan="14" class="py-6 text-center text-gray-400">No policies recorded for renewal monitoring.</td></tr>\`
        : pageRows.map((row, idx) => {
            const no = start + idx + 1;
            const premStr = formatCurrency(row.gross_premium, row.currency_code);
            const hasRegNo = row.reg_no && String(row.reg_no).trim() !== '-';
            return \`
              <tr class="odd:bg-white even:bg-slate-50/50 hover:bg-blue-50/40 transition-colors">
                <td class="py-2.5 px-3.5 text-center text-slate-500 tabular-nums align-middle whitespace-nowrap border border-slate-200">\${no}</td>
                <td class="py-2.5 px-3.5 font-mono font-semibold text-blue-800 align-middle whitespace-nowrap border border-slate-200">
                  \${hasRegNo ? \`
                    <button type="button" data-rr-reg-no="\${escapeHtml(row.reg_no)}" data-rr-policy-no="\${escapeHtml(row.policy_number)}" class="btn-rr-reg-history text-blue-800 hover:text-blue-600 hover:underline text-left font-mono font-semibold" title="View Quotation Registration Form History &amp; Audit Info (Read-Only)">
                      \${escapeHtml(row.reg_no)}
                    </button>
                  \` : escapeHtml(row.reg_no)}
                </td>
                <td class="py-2.5 px-3.5 font-mono font-semibold text-emerald-800 align-middle whitespace-nowrap border border-slate-200">\${escapeHtml(row.policy_number)}</td>
                <td class="py-2.5 px-3.5 font-semibold text-slate-900 align-middle whitespace-nowrap border border-slate-200">\${escapeHtml(row.client_name)}</td>
                <td class="py-2.5 px-3.5 text-slate-700 align-middle whitespace-nowrap border border-slate-200">\${escapeHtml(row.qq_name)}</td>
                <td class="py-2.5 px-3.5 text-slate-700 align-middle whitespace-nowrap border border-slate-200">\${escapeHtml(row.cob)}</td>
                <td class="py-2.5 px-3.5 text-center font-mono text-slate-700 align-middle whitespace-nowrap border border-slate-200">\${escapeHtml(formatDmy(row.inception_date))}</td>
                <td class="py-2.5 px-3.5 text-center font-mono text-slate-700 align-middle whitespace-nowrap border border-slate-200">\${escapeHtml(formatDmy(row.expiry_date))}</td>
                <td class="py-2.5 px-3.5 text-right font-mono tabular-nums align-middle whitespace-nowrap w-auto text-red-700 font-semibold bg-red-50/20 border border-slate-200">\${row.bucket === 'overdue' ? premStr : ''}</td>
                <td class="py-2.5 px-3.5 text-right font-mono tabular-nums align-middle whitespace-nowrap w-auto border border-slate-200">\${row.bucket === 'd0_30' ? premStr : ''}</td>
                <td class="py-2.5 px-3.5 text-right font-mono tabular-nums align-middle whitespace-nowrap w-auto border border-slate-200">\${row.bucket === 'd31_60' ? premStr : ''}</td>
                <td class="py-2.5 px-3.5 text-right font-mono tabular-nums align-middle whitespace-nowrap w-auto border border-slate-200">\${row.bucket === 'd61_90' ? premStr : ''}</td>
                <td class="py-2.5 px-3.5 text-right font-mono tabular-nums align-middle whitespace-nowrap w-auto border border-slate-200">\${row.bucket === 'd91_120' ? premStr : ''}</td>
                <td class="py-2.5 px-3.5 text-right font-mono tabular-nums align-middle whitespace-nowrap w-auto border border-slate-200">\${row.bucket === 'gt120' ? premStr : ''}</td>
              </tr>
            \`;
          }).join('');

      tbody.querySelectorAll('.btn-rr-reg-history').forEach((btn) => {
        btn.onclick = () => {
          const regVal = String(btn.dataset.rrRegNo || '').trim();
          const polVal = String(btn.dataset.rrPolicyNo || '').trim().toUpperCase();
          const rec = closedQuots.find((x) =>
            (regVal && String(x.reg_no || '').trim() === regVal)
            || (polVal && String(x.policy_no || '').trim().toUpperCase() === polVal)
          );
          if (rec && typeof openQuotationFormHistoryModal === 'function') {
            openQuotationFormHistoryModal(rec);
          } else {
            showToast('Quotation Registration history record not found for this policy.', 'error');
          }
        };
      });
    }

    if (tfoot) {
      tfoot.innerHTML = \`
        <tr>
          <td colspan="8" class="py-3 px-3.5 text-left uppercase tracking-wide text-[11px] border border-slate-300">Total</td>
          <td class="py-3 px-3.5 text-right font-mono tabular-nums whitespace-nowrap w-auto text-red-700 border border-slate-300">\${formatCurrency(totals.overdue, 'IDR')}</td>
          <td class="py-3 px-3.5 text-right font-mono tabular-nums whitespace-nowrap w-auto border border-slate-300">\${formatCurrency(totals.d0_30, 'IDR')}</td>
          <td class="py-3 px-3.5 text-right font-mono tabular-nums whitespace-nowrap w-auto border border-slate-300">\${formatCurrency(totals.d31_60, 'IDR')}</td>
          <td class="py-3 px-3.5 text-right font-mono tabular-nums whitespace-nowrap w-auto border border-slate-300">\${formatCurrency(totals.d61_90, 'IDR')}</td>
          <td class="py-3 px-3.5 text-right font-mono tabular-nums whitespace-nowrap w-auto border border-slate-300">\${formatCurrency(totals.d91_120, 'IDR')}</td>
          <td class="py-3 px-3.5 text-right font-mono tabular-nums whitespace-nowrap w-auto border border-slate-300">\${formatCurrency(totals.gt120, 'IDR')}</td>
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

  const printRenewalReminderTable = async () => {
    const filtered = getFilteredRows();
    const totals = computeTotals(filtered);
    const grandTotalAmt = totals.overdue + totals.d0_30 + totals.d31_60 + totals.d61_90 + totals.d91_120 + totals.gt120;
    const printedAt = new Date().toLocaleString('en-GB');
    const signDateEn = formatEnDateShort(new Date());
    const filterSummary = [
      state.year ? \`Year: \${state.year}\` : 'Year: All',
      state.marketing ? \`Marketing: \${state.marketing}\` : 'Marketing: All',
      state.agent ? \`Agent: \${state.agent}\` : 'Agent: All',
      state.type ? \`Type: \${state.type}\` : 'Type: All',
      state.search ? \`Search: "\${state.search}"\` : '',
    ].filter(Boolean).join(' | ');

    const firstInsurerFromRows = filtered
      .map((r) => Array.isArray(r.insurers) && r.insurers[0] ? (r.insurers[0].insurer_name || r.insurers[0].name || '') : '')
      .find((nm) => String(nm || '').trim() !== '');
    const confirmedByDisplay = String(
      firstInsurerFromRows
      || (Array.isArray(lookups?.insurers) && lookups.insurers[0]?.name)
      || 'PT. Asuransi Bhakti Bhayangkara'
    ).trim();

    const w = window.open('', '_blank', 'width=1180,height=780');
    if (!w) {
      showToast('Pop-up blocked by browser. Please allow pop-ups to print Renewal Reminder.', 'error');
      return;
    }
    w.document.write('<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;padding:24px;color:#334155;">Preparing Policy Expiry &amp; Renewal Monitoring printout...</body></html>');

    const sigBundle = typeof fetchDocumentSignatureBundle === 'function'
      ? await fetchDocumentSignatureBundle({
          doc_type: 'RENEWAL_REMINDER',
          doc_no: \`RR-\${new Date().toISOString().slice(0, 10)}\`,
          policy_no: \`\${filtered.length} Policies\`,
          party_name: confirmedByDisplay,
          currency_code: 'IDR',
          total_amount: grandTotalAmt,
          doc_year: new Date().getFullYear(),
          version_no: 1,
        })
      : { qr_data_url: \`assets/authorized_signature_qr.png?v=\${Date.now()}\`, security_code: '' };

    const ts = Date.now();
    const lhUrl = \`assets/letterhead.png?v=\${ts}\`;
    const originBase = typeof window !== 'undefined' && window.location.origin ? \`\${window.location.origin}/\` : '';
    const headerHtml = typeof buildPrintHeaderHtml === 'function' ? buildPrintHeaderHtml() : '';
    const footerHtml = typeof buildPrintFooterHtml === 'function' ? buildPrintFooterHtml() : '';
    const basePrintCss = typeof buildPrintLetterheadPageCss === 'function' ? buildPrintLetterheadPageCss() : '';
    const qrHtml = typeof buildAuthorizedSignatureQrHtml === 'function' ? buildAuthorizedSignatureQrHtml(sigBundle) : '';

    const rowsHtml = filtered.length === 0
      ? '<tr><td colspan="14" style="text-align:center;padding:12px;">No policies recorded for renewal monitoring.</td></tr>'
      : filtered.map((row, idx) => {
          const premStr = formatCurrency(row.gross_premium, row.currency_code);
          return \`
            <tr>
              <td style="text-align:center;">\${idx + 1}</td>
              <td style="font-family:monospace;color:#1e40af;font-weight:bold;">\${escapeHtml(row.reg_no)}</td>
              <td style="font-family:monospace;color:#065f46;font-weight:bold;">\${escapeHtml(row.policy_number)}</td>
              <td style="font-weight:bold;">\${escapeHtml(row.client_name)}</td>
              <td>\${escapeHtml(row.qq_name)}</td>
              <td>\${escapeHtml(row.cob)}</td>
              <td style="text-align:center;font-family:monospace;">\${escapeHtml(formatDmy(row.inception_date))}</td>
              <td style="text-align:center;font-family:monospace;">\${escapeHtml(formatDmy(row.expiry_date))}</td>
              <td style="text-align:right;font-family:monospace;color:#b91c1c;font-weight:bold;">\${row.bucket === 'overdue' ? premStr : ''}</td>
              <td style="text-align:right;font-family:monospace;">\${row.bucket === 'd0_30' ? premStr : ''}</td>
              <td style="text-align:right;font-family:monospace;">\${row.bucket === 'd31_60' ? premStr : ''}</td>
              <td style="text-align:right;font-family:monospace;">\${row.bucket === 'd61_90' ? premStr : ''}</td>
              <td style="text-align:right;font-family:monospace;">\${row.bucket === 'd91_120' ? premStr : ''}</td>
              <td style="text-align:right;font-family:monospace;">\${row.bucket === 'gt120' ? premStr : ''}</td>
            </tr>
          \`;
        }).join('');

    const html = \`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Policy Expiry & Renewal Monitoring</title>
      \${originBase ? \`<base href="\${originBase}">\` : ''}
      <style>
        \${basePrintCss}
        @page { size: A4 landscape; margin: 0; }
        body { font-family: 'Times New Roman', Georgia, serif; color: #111827; font-size: 10.5px; line-height: 1.4; }
        .rr-print-sheet table.rr-data-table,
        .rr-print-sheet table.rr-data-table thead,
        .rr-print-sheet table.rr-data-table tbody,
        .rr-print-sheet table.rr-data-table tfoot,
        .rr-print-sheet table.rr-data-table tr,
        .rr-print-sheet table.rr-data-table th,
        .rr-print-sheet table.rr-data-table td {
          background: transparent !important;
          background-color: transparent !important;
        }
        .rr-data-table { width: 100%; border-collapse: collapse; table-layout: auto; font-family: Arial, Helvetica, sans-serif; font-size: 8.8px; }
        .rr-data-table th, .rr-data-table td { border: 1px solid #334155; padding: 4px 5px; white-space: nowrap; }
        .rr-data-table thead th { font-weight: bold; }
        .rr-data-table tfoot td { font-weight: bold; border-top: 1.5px solid #111827; }
        .rr-sign-block { margin-top: 24px; break-inside: avoid; }
        @media print {
          .print-letterhead-page-bg {
            width: 297mm !important;
            height: 210mm !important;
          }
          .print-page-header-fixed { padding: 18px 36px 0 36px !important; }
          .print-page-footer-fixed { padding: 0 36px 0 36px !important; }
          .print-page-header-spacer { height: 106px !important; }
          .print-page-footer-spacer { height: 82px !important; }
          table.print-page-frame .rr-print-sheet { padding: 0 36px 0 36px !important; }
        }
      </style></head><body>
      <img src="\${lhUrl}" alt="" class="print-letterhead-page-bg" />
      <div class="print-page-header-fixed">\${headerHtml}</div>
      <div class="print-page-footer-fixed">\${footerHtml}</div>
      <table class="print-page-frame">
        <thead class="print-page-header-spacer-group"><tr><td class="print-page-header-spacer">&nbsp;</td></tr></thead>
        <tbody><tr><td style="padding:0;border:none;vertical-align:top;">
          <div class="print-doc-page-sheet rr-print-sheet" style="position:relative;z-index:1;max-width:1123px;min-height:794px;margin:0 auto;padding:22px 36px 0 36px;box-sizing:border-box;background-color:#ffffff;background-image:url('\${lhUrl}');background-repeat:repeat-y;background-position:top center;background-size:100% 794px;-webkit-print-color-adjust:exact;print-color-adjust:exact;display:flex;flex-direction:column;justify-content:space-between;">
            <div style="position:relative;z-index:1;">
              <div class="print-inline-header">\${headerHtml}</div>
              <div style="text-align:center;margin-bottom:10px;">
                <div style="font-size:15px;font-weight:bold;text-decoration:underline;letter-spacing:0.8px;">POLICY EXPIRY &amp; RENEWAL MONITORING</div>
                <div style="font-size:10px;color:#334155;margin-top:2px;font-family:Arial,Helvetica,sans-serif;">\${escapeHtml(filterSummary)} &nbsp;|&nbsp; Printed: \${escapeHtml(printedAt)}</div>
              </div>
              <table class="rr-data-table">
                <thead>
                  <tr>
                    <th rowspan="2" style="text-align:center;">No</th>
                    <th rowspan="2" style="text-align:left;">Reg No</th>
                    <th rowspan="2" style="text-align:left;">Policy No.</th>
                    <th rowspan="2" style="text-align:left;">Client</th>
                    <th rowspan="2" style="text-align:left;">QQ Name</th>
                    <th rowspan="2" style="text-align:left;">COB</th>
                    <th rowspan="2" style="text-align:center;">Inception date</th>
                    <th rowspan="2" style="text-align:center;">Expiry date</th>
                    <th colspan="6" style="text-align:center;">Ageing (days)</th>
                  </tr>
                  <tr>
                    <th style="text-align:right;color:#b91c1c;">Overdue</th>
                    <th style="text-align:right;">0-30</th>
                    <th style="text-align:right;">31-60</th>
                    <th style="text-align:right;">61-90</th>
                    <th style="text-align:right;">91-120</th>
                    <th style="text-align:right;">&gt; 120</th>
                  </tr>
                </thead>
                <tbody>\${rowsHtml}</tbody>
                <tfoot>
                  <tr>
                    <td colspan="8" style="text-align:left;">TOTAL (\${filtered.length} records)</td>
                    <td style="text-align:right;font-family:monospace;color:#b91c1c;">\${formatCurrency(totals.overdue, 'IDR')}</td>
                    <td style="text-align:right;font-family:monospace;">\${formatCurrency(totals.d0_30, 'IDR')}</td>
                    <td style="text-align:right;font-family:monospace;">\${formatCurrency(totals.d31_60, 'IDR')}</td>
                    <td style="text-align:right;font-family:monospace;">\${formatCurrency(totals.d61_90, 'IDR')}</td>
                    <td style="text-align:right;font-family:monospace;">\${formatCurrency(totals.d91_120, 'IDR')}</td>
                    <td style="text-align:right;font-family:monospace;">\${formatCurrency(totals.gt120, 'IDR')}</td>
                  </tr>
                </tfoot>
              </table>

              <div class="rr-sign-block">
                <table style="width:100%;border-collapse:collapse;font-size:12px;line-height:1.45;background:transparent!important;">
                  <tr>
                    <td style="width:44%;padding:0;vertical-align:bottom;border:none;">
                      <div style="height:32px;"></div>
                      <div>Confirmed and Accepted by:</div>
                    </td>
                    <td style="width:12%;border:none;"></td>
                    <td style="width:44%;padding:0;text-align:center;vertical-align:bottom;border:none;">
                      <div>Jakarta, \${escapeHtml(signDateEn)}</div>
                      <div>Signed for and on behalf of</div>
                    </td>
                  </tr>
                  <tr>
                    <td style="width:44%;padding:0;vertical-align:top;border:none;">
                      <div style="height:64px;"></div>
                    </td>
                    <td style="width:12%;border:none;"></td>
                    <td style="width:44%;padding:0;text-align:center;vertical-align:top;border:none;">
                      <div style="font-weight:bold;text-decoration:underline;margin-top:4px;">PT. Sinergi Adi Utama Insurance Brokers</div>
                      \${qrHtml}
                    </td>
                  </tr>
                  <tr>
                    <td style="width:44%;padding:0;vertical-align:top;border:none;">
                      <div style="border-top:1px solid #111827;padding-top:4px;font-weight:bold;">\${escapeHtml(confirmedByDisplay)}</div>
                    </td>
                    <td style="width:12%;border:none;"></td>
                    <td style="width:44%;padding:0;text-align:center;vertical-align:top;border:none;">
                      <div style="border-top:1px solid #111827;padding-top:4px;">Authorized Signatory</div>
                    </td>
                  </tr>
                </table>
              </div>
            </div>
            <div class="print-inline-footer" style="position:relative;z-index:1;">\${footerHtml}</div>
          </div>
        </td></tr></tbody>
        <tfoot class="print-page-footer-spacer-group"><tr><td class="print-page-footer-spacer">&nbsp;</td></tr></tfoot>
      </table>
      <script>window.onload=function(){window.print();};</script>
    </body></html>\`;

    w.document.open();
    w.document.write(html);
    w.document.close();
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

  [
    ['renewalReminderYearV2272', 'year'],
    ['renewalReminderMarketingV2272', 'marketing'],
    ['renewalReminderAgentV2272', 'agent'],
    ['renewalReminderTypeV2272', 'type'],
  ].forEach(([id, key]) => {
    document.getElementById(id)?.addEventListener('change', (e) => {
      state[key] = e.currentTarget.value;
      state.page = 1;
      renderTable();
    });
  });

  document.getElementById('renewalReminderPrintV2272')?.addEventListener('click', printRenewalReminderTable);

  renderTable();
}`;

const backupPath = `${targetPath}.bak_v2273`;
fs.writeFileSync(backupPath, original, 'utf8');
work = work.slice(0, startIdx) + newFn + '\n' + work.slice(endIdx);
const finalOutput = newline === '\r\n' ? work.replace(/\n/g, '\r\n') : work;
fs.writeFileSync(targetPath, finalOutput, 'utf8');
console.log(`[SUCCESS] Patched renderReportRenewals (v2.27.3) in ${targetPath}. Backup saved at ${backupPath}`);
