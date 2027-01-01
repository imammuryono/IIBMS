/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.08:
 * Updates ONLY Transactions -> Rollback (renderTxnRollbackView) in frontend/js/app.js:
 * 1. Removes the text "Closed Quotations Eligible for Rollback".
 * 2. Standardizes #rollbackQuotationTable to 12 exact columns:
 *    No | Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Quotation Late | Status | Reason | Actions
 *    (Client shows pure client name without duplicated QQ; Reason provides inline input + fallback prompt).
 * 3. Adds Search tool (#rollbackSearchInput) and 4 Filters:
 *    - Year (#rollbackYearFilter)
 *    - Marketing (#rollbackMarketingFilter)
 *    - Agent (#rollbackAgentFilter)
 *    - Type (#rollbackTypeFilter: All Types / New Business / Renewal)
 * 4. Adds 10-row pagination (#rollbackQuotationPagination) with continuous numbering.
 * 5. Preserves Read-Only Form History modal on Reg No click, Rollback API workflow
 *    (PATCH /master/quotation-records/:id/rollback + DN/CN ROLLED_BACK + audit_logs),
 *    and the Transaction Audit & Reversal Log section below.
 * 6. Syncs tests/unit/underwriting_governance_v207.test.js so npm test remains 0 fail.
 */
const fs = require('node:fs');
const path = require('node:path');

const cwd = process.cwd();
const appJsPath = path.join(cwd, 'frontend', 'js', 'app.js');

if (!fs.existsSync(appJsPath)) {
  console.error('ERROR: frontend/js/app.js not found at', appJsPath);
  process.exit(1);
}

const original = fs.readFileSync(appJsPath, 'utf8');
const usesCrlf = original.includes('\r\n');
let content = original.replace(/\r\n/g, '\n');

const rbStart = content.indexOf('async function renderTxnRollbackView(container) {');
const rbEnd = content.indexOf('async function renderTxnInvoiceView(container) {', rbStart);
if (rbStart === -1 || rbEnd === -1) {
  console.error('ERROR: Could not locate renderTxnRollbackView boundaries in frontend/js/app.js');
  process.exit(1);
}

const newRollbackSection = `let rollbackQuotationPage = 1;
let rollbackSearchQuery = '';
let rollbackYearFilter = '';
let rollbackMarketingFilter = '';
let rollbackAgentFilter = '';
let rollbackTypeFilter = '';

function classifyRollbackBusinessType(rec) {
  if (!rec) return 'New Business';
  const endorsVal = String(rec.endors || '').trim().toUpperCase();
  const hasRenewalSource = rec.renewal_source_id !== null && rec.renewal_source_id !== undefined && String(rec.renewal_source_id).trim() !== '';
  const hasRenewalReg = String(rec.renewal_source_reg_no || '').trim() !== '';
  if (endorsVal === 'RENEWAL' || hasRenewalSource || hasRenewalReg || Boolean(rec.is_renewal)) {
    return 'Renewal';
  }
  return 'New Business';
}

function filterRollbackQuotations(records = [], customersMaster = [], filters = {}) {
  const {
    search = '',
    year = '',
    marketing = '',
    agent = '',
    type = '',
  } = filters;
  const custById = new Map();
  (Array.isArray(customersMaster) ? customersMaster : []).forEach((c) => {
    if (c && c.id !== undefined && c.id !== null) custById.set(String(c.id), c);
  });
  const qNorm = String(search || '').trim().toLowerCase();

  return (Array.isArray(records) ? records : []).filter((r) => {
    const recYear = String(r.inception_date || r.effective_date || r.created_at || '').slice(0, 4);
    const mktName = String(r.marketing_name || custById.get(String(r.marketing_id))?.name || '').trim();
    const agtName = String(r.agent_name || custById.get(String(r.agent_id))?.name || '').trim();
    const bizType = classifyRollbackBusinessType(r);

    if (year && recYear !== String(year)) return false;
    if (marketing && mktName !== String(marketing)) return false;
    if (agent && agtName !== String(agent)) return false;
    if (type && bizType !== String(type)) return false;

    if (qNorm) {
      const hay = [
        r.reg_no,
        r.policy_no,
        r.client_name,
        r.client_qq,
        r.cob_name,
        r.cob_code,
        r.status,
        r.rollback_reason,
        mktName,
        agtName,
        bizType,
      ].map((v) => String(v || '')).join(' ').toLowerCase();
      if (!hay.includes(qNorm)) return false;
    }
    return true;
  });
}

async function renderTxnRollbackView(container) {
  const [closedRes, logsRes, lookupsRes] = await Promise.all([
    apiRequest(\`/master/quotation-records?page=1&limit=100&status_filter=CLOSED&_ts=\${Date.now()}\`, { cache: 'no-store' }).catch(() => ({ data: [] })),
    apiRequest(\`/audit-logs?_ts=\${Date.now()}\`, { cache: 'no-store' }).catch(() => ({ data: [] })),
    (Array.isArray(lookups?.customers) && lookups.customers.length > 0)
      ? Promise.resolve({ data: lookups })
      : apiRequest(\`/master/lookups?_ts=\${Date.now()}\`, { cache: 'no-store' }).catch(() => ({ data: null })),
  ]);

  if (lookupsRes?.data && Array.isArray(lookupsRes.data.customers)) {
    lookups = { ...lookups, ...lookupsRes.data };
  }

  const allCustomers = Array.isArray(lookups?.customers) ? lookups.customers : [];
  const closedQuots = (closedRes.data || []).filter((q) => {
    const isAct = q.is_active === undefined || q.is_active === null || Number(q.is_active) === 1;
    const isClosed = String(q.status || '').trim().toLowerCase() === 'closed'
      || String(q.closing_status || '').trim().toLowerCase() === 'closed';
    return isAct && isClosed;
  });
  const logs = logsRes.data || [];

  const yearOptions = Array.from(new Set(
    closedQuots
      .map((r) => String(r.inception_date || r.effective_date || r.created_at || '').slice(0, 4))
      .filter((y) => /^\\d{4}$/.test(y))
  )).sort((a, b) => Number(b) - Number(a));

  const marketingOptions = Array.from(new Set(
    closedQuots
      .map((r) => String(r.marketing_name || allCustomers.find((c) => String(c.id) === String(r.marketing_id))?.name || '').trim())
      .filter(Boolean)
  )).sort();

  const agentOptions = Array.from(new Set(
    closedQuots
      .map((r) => String(r.agent_name || allCustomers.find((c) => String(c.id) === String(r.agent_id))?.name || '').trim())
      .filter(Boolean)
  )).sort();

  const filteredQuots = filterRollbackQuotations(closedQuots, allCustomers, {
    search: rollbackSearchQuery,
    year: rollbackYearFilter,
    marketing: rollbackMarketingFilter,
    agent: rollbackAgentFilter,
    type: rollbackTypeFilter,
  });

  const pageSize = 10;
  const totalFiltered = filteredQuots.length;
  const totalPages = Math.max(Math.ceil(totalFiltered / pageSize), 1);
  if (rollbackQuotationPage > totalPages) rollbackQuotationPage = totalPages;
  if (rollbackQuotationPage < 1) rollbackQuotationPage = 1;
  const startIdx = (rollbackQuotationPage - 1) * pageSize;
  const pageRows = filteredQuots.slice(startIdx, startIdx + pageSize);
  const showingFrom = totalFiltered === 0 ? 0 : startIdx + 1;
  const showingTo = Math.min(startIdx + pageSize, totalFiltered);

  container.innerHTML = \`
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-800">Transactions — Rollback Closed Quotations</h1>
      <p class="text-gray-600 text-sm">Re-open closed quotations for controlled correction. Linked Debit/Credit Notes are marked ROLLED_BACK and every action is recorded in the audit trail.</p>
    </div>

    <div class="bg-white rounded-lg shadow overflow-hidden mb-6">
      <div class="px-6 py-4 border-b bg-slate-50/70 flex flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="relative w-full sm:w-80">
            <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
            <input type="text" id="rollbackSearchInput" value="\${escapeHtml(rollbackSearchQuery)}" class="form-input pl-8 pr-8 py-1.5 text-xs w-full" placeholder="Search Reg No, Policy No., Client, QQ, COB..." />
            <button type="button" id="rollbackSearchClear" class="\${rollbackSearchQuery ? '' : 'hidden '}absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs" title="Clear search">&times;</button>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <select id="rollbackYearFilter" class="form-input py-1.5 text-xs w-28" aria-label="Filter by Year">
              <option value="">All Years</option>
              \${yearOptions.map((y) => \`<option value="\${y}" \${String(rollbackYearFilter) === String(y) ? 'selected' : ''}>\${y}</option>\`).join('')}
            </select>
            <select id="rollbackMarketingFilter" class="form-input py-1.5 text-xs w-40" aria-label="Filter by Marketing">
              <option value="">All Marketing</option>
              \${marketingOptions.map((m) => \`<option value="\${escapeHtml(m)}" \${rollbackMarketingFilter === m ? 'selected' : ''}>\${escapeHtml(m)}</option>\`).join('')}
            </select>
            <select id="rollbackAgentFilter" class="form-input py-1.5 text-xs w-40" aria-label="Filter by Agent">
              <option value="">All Agents</option>
              \${agentOptions.map((a) => \`<option value="\${escapeHtml(a)}" \${rollbackAgentFilter === a ? 'selected' : ''}>\${escapeHtml(a)}</option>\`).join('')}
            </select>
            <select id="rollbackTypeFilter" class="form-input py-1.5 text-xs w-36" aria-label="Filter by Type">
              <option value="">All Types</option>
              <option value="New Business" \${rollbackTypeFilter === 'New Business' ? 'selected' : ''}>New Business</option>
              <option value="Renewal" \${rollbackTypeFilter === 'Renewal' ? 'selected' : ''}>Renewal</option>
            </select>
          </div>
        </div>
      </div>

      <div class="table-responsive">
        <table id="rollbackQuotationTable" class="min-w-full divide-y divide-gray-200 text-sm">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap w-12">No</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Reg No</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Policy No.</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Client</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">QQ Name</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">COB</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Inception date</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Expiry date</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Quotation Late</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Status</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Reason</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200">
            \${pageRows.length === 0 ? \`<tr><td colspan="12" class="px-4 py-6 text-center text-gray-400 text-xs">No closed quotations available for rollback.</td></tr>\` : pageRows.map((q, idx) => {
              const rowNo = startIdx + idx + 1;
              const rawClientVal = q.client_name || q.customer_name || '-';
              const clientVal = String(rawClientVal).replace(/\\s+QQ\\s+[\\s\\S]*$/i, '').trim() || '-';
              const qqVal = String(q.client_qq || '').trim() || '-';
              const cobVal = q.cob_name || q.cob_code || '-';
              const incVal = q.inception_date ? String(q.inception_date).slice(0, 10) : '-';
              const expVal = (q.expiry_date || q.conversion_to) ? String(q.expiry_date || q.conversion_to).slice(0, 10) : '-';
              const lateVal = q.created_at ? computeQuotationAgeText(q.created_at, q.status || 'Closed', q.closed_at) : '-';
              const defaultReasonVal = String(q.rollback_reason || '').trim();
              return \`
              <tr class="hover:bg-slate-50">
                <td class="px-4 py-3 text-xs text-slate-500 tabular-nums">\${rowNo}</td>
                <td class="px-4 py-3 font-mono text-xs font-bold text-blue-900 whitespace-nowrap">
                  <button type="button" data-rb-reg-id="\${q.id}" class="btn-rb-reg-history text-blue-800 hover:underline font-mono font-bold" title="View Closed Quotation History (Read-Only)">
                    \${escapeHtml(q.reg_no || '-')}
                  </button>
                </td>
                <td class="px-4 py-3 font-mono text-xs font-semibold text-emerald-800 whitespace-nowrap">\${escapeHtml(q.policy_no || '-')}</td>
                <td class="px-4 py-3 text-xs font-semibold text-slate-800">\${escapeHtml(clientVal)}</td>
                <td class="px-4 py-3 text-xs text-slate-700">\${escapeHtml(qqVal)}</td>
                <td class="px-4 py-3 text-xs text-slate-700">\${escapeHtml(cobVal)}</td>
                <td class="px-4 py-3 font-mono text-xs whitespace-nowrap">\${escapeHtml(incVal)}</td>
                <td class="px-4 py-3 font-mono text-xs whitespace-nowrap">\${escapeHtml(expVal)}</td>
                <td class="px-4 py-3 font-mono text-xs text-amber-800 font-semibold whitespace-nowrap">\${escapeHtml(lateVal)}</td>
                <td class="px-4 py-3">\${renderStatusBadge(q.status || 'Closed')}</td>
                <td class="px-4 py-3 min-w-[180px]">
                  <input type="text" data-rollback-reason-id="\${q.id}" value="\${escapeHtml(defaultReasonVal)}" class="rollback-reason-input form-input py-1 px-2 text-xs w-full" placeholder="Enter rollback reason..." />
                </td>
                <td class="px-4 py-3 whitespace-nowrap">
                  <button type="button" data-rollback-quot="\${q.id}" data-rollback-reg="\${escapeHtml(q.reg_no || '')}" class="btn-rollback-quot px-3 py-1.5 rounded-md border border-amber-200 bg-amber-50 text-xs font-semibold text-amber-800 hover:bg-amber-100">
                    <i class="fas fa-undo-alt mr-1"></i>Rollback
                  </button>
                </td>
              </tr>
              \`;
            }).join('')}
          </tbody>
        </table>
      </div>

      <div id="rollbackQuotationPagination" class="px-4 py-3 border-t flex flex-wrap items-center justify-between gap-3 bg-slate-50 text-xs">
        <span>Showing \${showingFrom}-\${showingTo} of \${totalFiltered} records</span>
        <div class="flex items-center gap-2">
          <button type="button" id="rollbackQuotationPrev" \${rollbackQuotationPage <= 1 ? 'disabled' : ''} class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Previous</button>
          <span>Page \${rollbackQuotationPage} of \${totalPages}</span>
          <button type="button" id="rollbackQuotationNext" \${rollbackQuotationPage >= totalPages ? 'disabled' : ''} class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Next</button>
        </div>
      </div>
    </div>

    <div class="bg-white rounded-lg shadow overflow-hidden">
      <div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-history mr-2 text-amber-600"></i>Transaction Audit & Reversal Log</h3></div>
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
            \${logs.length === 0 ? \`<tr><td colspan="4" class="px-4 py-6 text-center text-gray-400">No audit entries found.</td></tr>\` : logs.slice(0, 25).map((log) => \`
              <tr class="hover:bg-slate-50">
                <td class="px-4 py-2.5 font-mono text-slate-500">\${new Date(log.created_at).toLocaleString('en-GB')}</td>
                <td class="px-4 py-2.5 font-semibold">\${escapeHtml(log.user_name || log.username || '-')}</td>
                <td class="px-4 py-2.5 font-bold text-blue-900">\${escapeHtml(log.action)}</td>
                <td class="px-4 py-2.5 font-mono">\${escapeHtml(log.transaction_ref || '-')}</td>
              </tr>
            \`).join('')}
          </tbody>
        </table>
      </div>
    </div>
  \`;

  const searchInputEl = document.getElementById('rollbackSearchInput');
  const searchClearEl = document.getElementById('rollbackSearchClear');
  if (searchInputEl) {
    searchInputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        rollbackSearchQuery = searchInputEl.value;
        rollbackQuotationPage = 1;
        renderTxnRollbackView(container);
      }
    });
    let rbSearchTimer = null;
    searchInputEl.addEventListener('input', () => {
      clearTimeout(rbSearchTimer);
      rbSearchTimer = setTimeout(() => {
        rollbackSearchQuery = searchInputEl.value;
        rollbackQuotationPage = 1;
        renderTxnRollbackView(container);
      }, 250);
    });
  }
  if (searchClearEl) {
    searchClearEl.onclick = () => {
      rollbackSearchQuery = '';
      rollbackQuotationPage = 1;
      renderTxnRollbackView(container);
    };
  }

  document.getElementById('rollbackYearFilter')?.addEventListener('change', (e) => {
    rollbackYearFilter = e.target.value;
    rollbackQuotationPage = 1;
    renderTxnRollbackView(container);
  });
  document.getElementById('rollbackMarketingFilter')?.addEventListener('change', (e) => {
    rollbackMarketingFilter = e.target.value;
    rollbackQuotationPage = 1;
    renderTxnRollbackView(container);
  });
  document.getElementById('rollbackAgentFilter')?.addEventListener('change', (e) => {
    rollbackAgentFilter = e.target.value;
    rollbackQuotationPage = 1;
    renderTxnRollbackView(container);
  });
  document.getElementById('rollbackTypeFilter')?.addEventListener('change', (e) => {
    rollbackTypeFilter = e.target.value;
    rollbackQuotationPage = 1;
    renderTxnRollbackView(container);
  });

  document.getElementById('rollbackQuotationPrev')?.addEventListener('click', () => {
    if (rollbackQuotationPage > 1) {
      rollbackQuotationPage -= 1;
      renderTxnRollbackView(container);
    }
  });
  document.getElementById('rollbackQuotationNext')?.addEventListener('click', () => {
    if (rollbackQuotationPage < totalPages) {
      rollbackQuotationPage += 1;
      renderTxnRollbackView(container);
    }
  });

  document.querySelectorAll('.btn-rb-reg-history').forEach((btn) => {
    btn.onclick = () => {
      const rec = closedQuots.find((x) => String(x.id) === String(btn.dataset.rbRegId));
      if (rec) openQuotationFormHistoryModal(rec);
    };
  });

  document.querySelectorAll('.btn-rollback-quot').forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.dataset.rollbackQuot;
      const regNo = btn.dataset.rollbackReg || '';
      const reasonInput = document.querySelector(\`.rollback-reason-input[data-rollback-reason-id="\${id}"]\`);
      let reason = String(reasonInput?.value || '').trim();
      if (!reason) {
        reason = String(window.prompt(\`Enter rollback reason for \${regNo || '#' + id}:\`, '') || '').trim();
        if (!reason) {
          showToast('Rollback reason is required.', 'error');
          if (reasonInput) reasonInput.focus();
          return;
        }
      }
      try {
        await apiRequest(\`/master/quotation-records/\${id}/rollback\`, {
          method: 'PATCH',
          body: JSON.stringify({ reason }),
        });
        showToast(\`Quotation \${regNo} rolled back to Re Open.\`);
        await renderTxnRollbackView(container);
      } catch (err) {
        showToast(\`[\${err.code || 'ERR'}] \${err.message || 'Rollback failed.'}\`, 'error');
      }
    };
  });
}

`;

// Avoid duplicate helper insertion if re-run
const helperStart = content.indexOf('let rollbackQuotationPage = 1;');
const replaceFrom = (helperStart !== -1 && helperStart < rbStart) ? helperStart : rbStart;
content = content.slice(0, replaceFrom) + newRollbackSection + content.slice(rbEnd);

const backupPath = `${appJsPath}.bak.v208`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}

const finalContent = usesCrlf ? content.replace(/\n/g, '\r\n') : content;
fs.writeFileSync(appJsPath, finalContent, 'utf8');

// Immediate verification
const verify = fs.readFileSync(appJsPath, 'utf8');
const vStart = verify.indexOf('async function renderTxnRollbackView(container) {');
const vEnd = verify.indexOf('async function renderTxnInvoiceView(container) {', vStart);
const vBlock = verify.slice(vStart, vEnd);
if (
  vBlock.includes('Closed Quotations Eligible for Rollback') ||
  !vBlock.includes('id="rollbackQuotationTable"') ||
  !vBlock.includes('id="rollbackSearchInput"') ||
  !vBlock.includes('id="rollbackTypeFilter"') ||
  !vBlock.includes('id="rollbackQuotationPagination"') ||
  !vBlock.includes('>Reason</th>') ||
  !vBlock.includes('colspan="12"')
) {
  console.error('ERROR: Verification failed for renderTxnRollbackView in frontend/js/app.js');
  process.exit(1);
}
console.log(`SUCCESS: Updated Transactions -> Rollback Closed Quotations in frontend/js/app.js for v2.08 (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v208).`);

// Sync tests/unit/underwriting_governance_v207.test.js so its #rollbackQuotationTable check expects 12 columns (with Reason)
const v207TestPath = path.join(cwd, 'tests', 'unit', 'underwriting_governance_v207.test.js');
if (fs.existsSync(v207TestPath)) {
  const orig207 = fs.readFileSync(v207TestPath, 'utf8');
  const oldRbAssert = `'Inception date', 'Expiry date', 'Quotation Late', 'Status', 'Actions',`;
  const newRbAssert = `'Inception date', 'Expiry date', 'Quotation Late', 'Status', 'Reason', 'Actions',`;
  if (orig207.includes(oldRbAssert)) {
    const bak207 = `${v207TestPath}.bak.v208`;
    if (!fs.existsSync(bak207)) fs.writeFileSync(bak207, orig207, 'utf8');
    const updated207 = orig207
      .replace(oldRbAssert, newRbAssert)
      .replace('Rollback (11 cols with No)', 'Rollback (12 cols with No & Reason)');
    fs.writeFileSync(v207TestPath, updated207, 'utf8');
    console.log('SUCCESS: Synced tests/unit/underwriting_governance_v207.test.js for v2.08 12-column Rollback table.');
  }
}
