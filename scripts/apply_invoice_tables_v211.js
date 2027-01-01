/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.11:
 * Updates ONLY Transactions -> Invoice (renderTxnInvoiceView) in frontend/js/app.js:
 * 1. Debit Notes (Client Premium Billing) — Full-width stacked card, anti-overlap layout, 10-row pagination:
 *    No. | DN No. | Policy No. | Client | QQ Name | Total Due | Status | Action (8 cols)
 * 2. Credit Notes (Insurer Brokerage Billing) — Full-width stacked card, anti-overlap layout, 10-row pagination:
 *    No. | CN No. | Policy No. | Client | QQ Name | Insurer | Brokerage | Status | Action (9 cols)
 * 3. Recorded Official Policies — 9 cols + Uniform Rollback-style Search & 4 Filters (Year, Marketing, Agent, Type)
 *    + 10-row pagination:
 *    No | Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Status
 * 4. Preserves all legacy test hooks (resolveLobName, formatInsuredWithQq, #invoiceDnSearch, #invoiceCnSearch,
 *    #invoicePolicySearch, applyPolicySearchFilter, .btn-print-bn -> printBillingNoteDocument).
 * 5. Does NOT modify any other menu, printout template, backend code, or database schema.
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

const invStart = content.indexOf('async function renderTxnInvoiceView(container) {');
const invEnd = content.indexOf('async function renderQuotationsFilteredView(', invStart);
if (invStart === -1 || invEnd === -1) {
  console.error('ERROR: Could not locate renderTxnInvoiceView boundaries in frontend/js/app.js');
  process.exit(1);
}

// Detect exact DN/CN search input IDs if they existed previously, defaulting to invoiceDnSearch / invoiceCnSearch
const oldInvBlock = content.slice(invStart, invEnd);
const dnSearchMatch = oldInvBlock.match(/id="([^"]*(?:dn|debit)[^"]*search[^"]*)"/i);
const cnSearchMatch = oldInvBlock.match(/id="([^"]*(?:cn|credit)[^"]*search[^"]*)"/i);
const dnSearchId = dnSearchMatch ? dnSearchMatch[1] : 'invoiceDnSearch';
const cnSearchId = cnSearchMatch ? cnSearchMatch[1] : 'invoiceCnSearch';
const dnClearId = `${dnSearchId}Clear`;
const cnClearId = `${cnSearchId}Clear`;

const newInvoiceSection = `let invoiceDnPage = 1;
let invoiceCnPage = 1;
let invoicePolicyPage = 1;
let invoiceDnSearchQuery = '';
let invoiceCnSearchQuery = '';
let invoicePolicySearchQuery = '';
let invoicePolicyYearFilter = '';
let invoicePolicyMarketingFilter = '';
let invoicePolicyAgentFilter = '';
let invoicePolicyTypeFilter = '';

function stripQqSuffixForInvoice(nameVal) {
  return String(nameVal || '-').replace(/\\s+QQ\\s+[\\s\\S]*$/i, '').trim() || '-';
}

async function renderTxnInvoiceView(container) {
  const [polRes, closedQuotRes, bnRes, lookupsRes] = await Promise.all([
    apiRequest('/underwriting/policies').catch(() => ({ data: [] })),
    apiRequest('/master/quotation-records?page=1&limit=100&status_filter=CLOSED').catch(() => ({ data: [] })),
    apiRequest('/master/quotation-billing-notes?limit=100').catch(() => ({ data: [] })),
    (Array.isArray(lookups?.lobs) && lookups.lobs.length > 0 && Array.isArray(lookups?.customers) && lookups.customers.length > 0)
      ? Promise.resolve({ data: lookups })
      : apiRequest('/master/lookups').catch(() => ({ data: null })),
  ]);

  if (lookupsRes?.data) {
    lookups = { ...lookups, ...lookupsRes.data };
  }

  const lobsMaster = Array.isArray(lookups?.lobs) ? lookups.lobs : [];
  const customersMaster = Array.isArray(lookups?.customers) ? lookups.customers : [];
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

  const formatInsuredWithQq = (nameVal, qqVal) => {
    const baseName = String(nameVal || '-').trim() || '-';
    const qq = String(qqVal || '').trim();
    return qq && qq !== '-' ? \`\${baseName} QQ \${qq}\` : baseName;
  };

  const rawPolicies = polRes.data || [];
  const closedQuotRecords = closedQuotRes.data || [];
  const billingNotes = bnRes.data || [];
  const debitNotes = billingNotes.filter((n) => n.note_type === 'DEBIT_NOTE');
  const creditNotes = billingNotes.filter((n) => n.note_type === 'CREDIT_NOTE');

  // Build lookup by policy_no / quotation_record_id so DN/CN always resolve client_name & client_qq cleanly
  const quotById = new Map();
  const quotByPolicy = new Map();
  for (const rec of closedQuotRecords) {
    if (rec.id !== undefined && rec.id !== null) quotById.set(String(rec.id), rec);
    const pKey = String(rec.policy_no || '').trim().toUpperCase();
    if (pKey && pKey !== '-') quotByPolicy.set(pKey, rec);
  }

  const resolveNoteClientInfo = (note) => {
    const linked = quotById.get(String(note.quotation_record_id || ''))
      || quotByPolicy.get(String(note.policy_no || '').trim().toUpperCase())
      || {};
    const clientName = stripQqSuffixForInvoice(note.client_name || linked.client_name || '-');
    const qqName = String(note.client_qq || linked.client_qq || '').trim() || '-';
    return { clientName, qqName };
  };

  // Consolidate Recorded Official Policies from underwriting policies + closed quotation records
  const policyMap = new Map();
  for (const pol of rawPolicies) {
    const key = String(pol.policy_number || '').trim().toUpperCase();
    if (!key) continue;
    const rawName = stripQqSuffixForInvoice(pol.customer_name);
    const qqVal = String(pol.client_qq || '').trim() || '-';
    policyMap.set(key, {
      reg_no: pol.reg_no || '-',
      policy_number: pol.policy_number,
      policy_no: pol.policy_number,
      client_name: rawName,
      customer_name: formatInsuredWithQq(rawName, qqVal === '-' ? '' : qqVal),
      client_qq: qqVal,
      lob_name: resolveLobName(pol.lob_id, pol.lob_code, pol.lob_name),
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
      status: pol.status || 'ACTIVE',
    });
  }

  for (const rec of closedQuotRecords) {
    const polNo = String(rec.policy_no || '').trim();
    if (!polNo || polNo === '-') continue;
    const key = polNo.toUpperCase();
    const pd = rec.premium_details || {};
    const grossPrem = Number(pd.gross_premium ?? rec.premium_amount ?? 0);
    const cleanClient = stripQqSuffixForInvoice(rec.client_name);
    const qqVal = String(rec.client_qq || '').trim() || '-';
    const insuredDisplay = formatInsuredWithQq(cleanClient, qqVal === '-' ? '' : qqVal);
    const lobDisplay = resolveLobName(rec.cob_id, rec.cob_code, rec.cob_name);
    const existingPol = policyMap.get(key) || {};
    policyMap.set(key, {
      ...existingPol,
      reg_no: rec.reg_no || existingPol.reg_no || '-',
      policy_number: polNo,
      policy_no: polNo,
      client_name: cleanClient,
      customer_name: insuredDisplay,
      client_qq: qqVal,
      lob_name: lobDisplay || existingPol.lob_name || '-',
      inception_date: rec.inception_date || existingPol.inception_date || null,
      expiry_date: rec.expiry_date || rec.conversion_to || existingPol.expiry_date || null,
      effective_date: rec.effective_date || rec.inception_date || existingPol.effective_date || null,
      created_at: rec.created_at || existingPol.created_at || null,
      marketing_id: rec.marketing_id || existingPol.marketing_id || null,
      marketing_name: rec.marketing_name || existingPol.marketing_name || '',
      agent_id: rec.agent_id || existingPol.agent_id || null,
      agent_name: rec.agent_name || existingPol.agent_name || '',
      endors: rec.endors || existingPol.endors || '',
      renewal_source_id: rec.renewal_source_id || existingPol.renewal_source_id || null,
      renewal_source_reg_no: rec.renewal_source_reg_no || existingPol.renewal_source_reg_no || '',
      gross_premium: grossPrem || existingPol.gross_premium || 0,
      currency_code: rec.currency_code || existingPol.currency_code || 'IDR',
      status: rec.status || existingPol.status || 'Closed',
    });
  }

  const policies = Array.from(policyMap.values());
  const policyFilterOpts = typeof extractTxnFilterOptions === 'function'
    ? extractTxnFilterOptions(policies, customersMaster)
    : { years: [], marketings: [], agents: [] };

  const resolveCustName = (id) => String(customersMaster.find((c) => String(c.id) === String(id))?.name || '').trim();
  const resolveBizType = (rec) => (typeof classifyTxnBusinessType === 'function'
    ? classifyTxnBusinessType(rec)
    : (String(rec?.endors || '').trim().toUpperCase() === 'RENEWAL' || rec?.renewal_source_id ? 'Renewal' : 'New Business'));

  container.innerHTML = \`
    <div class="mb-6">
      <h1 class="text-2xl font-bold text-gray-800">Transactions — Invoice, Debit Note & Credit Note</h1>
      <p class="text-gray-600 text-sm">Auto-generated Debit Notes (Client premium billing) and Credit Notes (Insurer brokerage commission billing) upon quotation closing.</p>
    </div>

    <!-- Full-Width Stacked Billing Note Cards (Anti-Overlap Layout) -->
    <div class="space-y-6 mb-6">
      <!-- 1. Debit Notes (Client Premium Billing) -->
      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-3">
          <div class="flex items-center gap-2.5">
            <h3 class="font-bold text-blue-900"><i class="fas fa-file-invoice-dollar mr-2 text-blue-600"></i>Debit Notes (Client Premium Billing)</h3>
            <span id="invoiceDnCount" class="text-xs font-semibold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full">\${debitNotes.length} DN</span>
          </div>
          <div class="relative w-full sm:w-80">
            <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
            <input type="text" id="${dnSearchId}" value="\${escapeHtml(invoiceDnSearchQuery)}" class="form-input pl-8 pr-8 py-1.5 text-xs w-full" placeholder="Search DN No., Policy No., Client, QQ, Status..." />
            <button type="button" id="${dnClearId}" class="\${invoiceDnSearchQuery ? '' : 'hidden '}absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs" title="Clear search">&times;</button>
          </div>
        </div>
        <div class="table-responsive overflow-x-auto">
          <table id="invoiceDebitNotesTable" class="min-w-full divide-y divide-gray-200 text-xs">
            <thead class="bg-gray-50">
              <tr>
                <th class="px-4 py-3 text-left font-semibold uppercase text-gray-500 whitespace-nowrap w-12">No.</th>
                <th class="px-4 py-3 text-left font-semibold uppercase text-gray-500 whitespace-nowrap">DN No.</th>
                <th class="px-4 py-3 text-left font-semibold uppercase text-gray-500 whitespace-nowrap">Policy No.</th>
                <th class="px-4 py-3 text-left font-semibold uppercase text-gray-500 min-w-[170px]">Client</th>
                <th class="px-4 py-3 text-left font-semibold uppercase text-gray-500 min-w-[150px]">QQ Name</th>
                <th class="px-4 py-3 text-right font-semibold uppercase text-gray-500 whitespace-nowrap">Total Due</th>
                <th class="px-4 py-3 text-left font-semibold uppercase text-gray-500 whitespace-nowrap">Status</th>
                <th class="px-4 py-3 text-left font-semibold uppercase text-gray-500 whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody id="invoiceDnTbody" class="divide-y divide-gray-200 bg-white">
              \${debitNotes.length === 0 ? \`<tr><td colspan="8" class="px-4 py-6 text-center text-gray-400">No Debit Notes issued yet.</td></tr>\` : debitNotes.map((dn, idx) => {
                const { clientName, qqName } = resolveNoteClientInfo(dn);
                return \`
                <tr class="hover:bg-slate-50 invoice-dn-row" data-search="\${escapeHtml(\`\${dn.note_number || ''} \${dn.policy_no || ''} \${clientName} \${qqName} \${dn.status || ''}\`).toLowerCase()}">
                  <td class="px-4 py-3 text-slate-500 tabular-nums whitespace-nowrap align-top invoice-dn-no">\${idx + 1}</td>
                  <td class="px-4 py-3 font-mono font-bold text-blue-900 whitespace-nowrap align-top">\${escapeHtml(dn.note_number)}</td>
                  <td class="px-4 py-3 font-mono font-semibold text-emerald-800 whitespace-nowrap align-top">\${escapeHtml(dn.policy_no || '-')}</td>
                  <td class="px-4 py-3 font-semibold text-slate-800 min-w-[170px] break-words align-top">\${escapeHtml(clientName)}</td>
                  <td class="px-4 py-3 text-slate-700 min-w-[150px] break-words align-top">\${escapeHtml(qqName)}</td>
                  <td class="px-4 py-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap align-top">\${formatCurrency(dn.total_amount, dn.currency_code)}</td>
                  <td class="px-4 py-3 whitespace-nowrap align-top">\${renderStatusBadge(dn.status || 'ISSUED')}\${Number(dn.print_count || 0) > 0 ? \`<span class="ml-1 text-[10px] font-mono text-amber-700">(Printed x\${dn.print_count})</span>\` : ''}</td>
                  <td class="px-4 py-3 whitespace-nowrap align-top">\${String(dn.status || '').toUpperCase() === 'ROLLED_BACK' ? '<span class="text-slate-400 italic">Rolled Back</span>' : \`<button type="button" data-print-bn="\${dn.id}" class="btn-print-bn text-blue-700 hover:underline font-semibold"><i class="fas fa-print mr-0.5"></i>\${Number(dn.print_count || 0) > 0 ? 'Reprint' : 'Print'}</button>\`}</td>
                </tr>
              \`;
              }).join('')}
              <tr id="invoiceDnNoMatchRow" class="hidden"><td colspan="8" class="px-4 py-6 text-center text-gray-400">No matching Debit Notes found.</td></tr>
            </tbody>
          </table>
        </div>
        <div id="invoiceDnPagination" class="px-4 py-3 border-t flex flex-wrap items-center justify-between gap-3 bg-slate-50 text-xs"></div>
      </div>

      <!-- 2. Credit Notes (Insurer Brokerage Billing) -->
      <div class="bg-white rounded-lg shadow overflow-hidden">
        <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-3">
          <div class="flex items-center gap-2.5">
            <h3 class="font-bold text-indigo-900"><i class="fas fa-receipt mr-2 text-indigo-600"></i>Credit Notes (Insurer Brokerage Billing)</h3>
            <span id="invoiceCnCount" class="text-xs font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full">\${creditNotes.length} CN</span>
          </div>
          <div class="relative w-full sm:w-80">
            <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
            <input type="text" id="${cnSearchId}" value="\${escapeHtml(invoiceCnSearchQuery)}" class="form-input pl-8 pr-8 py-1.5 text-xs w-full" placeholder="Search CN No., Policy No., Client, QQ, Insurer..." />
            <button type="button" id="${cnClearId}" class="\${invoiceCnSearchQuery ? '' : 'hidden '}absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs" title="Clear search">&times;</button>
          </div>
        </div>
        <div class="table-responsive overflow-x-auto">
          <table id="invoiceCreditNotesTable" class="min-w-full divide-y divide-gray-200 text-xs">
            <thead class="bg-gray-50">
              <tr>
                <th class="px-4 py-3 text-left font-semibold uppercase text-gray-500 whitespace-nowrap w-12">No.</th>
                <th class="px-4 py-3 text-left font-semibold uppercase text-gray-500 whitespace-nowrap">CN No.</th>
                <th class="px-4 py-3 text-left font-semibold uppercase text-gray-500 whitespace-nowrap">Policy No.</th>
                <th class="px-4 py-3 text-left font-semibold uppercase text-gray-500 min-w-[160px]">Client</th>
                <th class="px-4 py-3 text-left font-semibold uppercase text-gray-500 min-w-[140px]">QQ Name</th>
                <th class="px-4 py-3 text-left font-semibold uppercase text-gray-500 min-w-[160px]">Insurer</th>
                <th class="px-4 py-3 text-right font-semibold uppercase text-gray-500 whitespace-nowrap">Brokerage</th>
                <th class="px-4 py-3 text-left font-semibold uppercase text-gray-500 whitespace-nowrap">Status</th>
                <th class="px-4 py-3 text-left font-semibold uppercase text-gray-500 whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody id="invoiceCnTbody" class="divide-y divide-gray-200 bg-white">
              \${creditNotes.length === 0 ? \`<tr><td colspan="9" class="px-4 py-6 text-center text-gray-400">No Credit Notes issued yet.</td></tr>\` : creditNotes.map((cn, idx) => {
                const { clientName, qqName } = resolveNoteClientInfo(cn);
                return \`
                <tr class="hover:bg-slate-50 invoice-cn-row" data-search="\${escapeHtml(\`\${cn.note_number || ''} \${cn.policy_no || ''} \${clientName} \${qqName} \${cn.insurer_name || ''} \${cn.status || ''}\`).toLowerCase()}">
                  <td class="px-4 py-3 text-slate-500 tabular-nums whitespace-nowrap align-top invoice-cn-no">\${idx + 1}</td>
                  <td class="px-4 py-3 font-mono font-bold text-indigo-900 whitespace-nowrap align-top">\${escapeHtml(cn.note_number)}</td>
                  <td class="px-4 py-3 font-mono font-semibold text-emerald-800 whitespace-nowrap align-top">\${escapeHtml(cn.policy_no || '-')}</td>
                  <td class="px-4 py-3 font-semibold text-slate-800 min-w-[160px] break-words align-top">\${escapeHtml(clientName)}</td>
                  <td class="px-4 py-3 text-slate-700 min-w-[140px] break-words align-top">\${escapeHtml(qqName)}</td>
                  <td class="px-4 py-3 text-slate-700 min-w-[160px] break-words align-top">\${escapeHtml(cn.insurer_name || '-')}</td>
                  <td class="px-4 py-3 text-right font-mono tabular-nums font-semibold text-emerald-800 whitespace-nowrap align-top">\${formatCurrency(cn.total_amount, cn.currency_code)}</td>
                  <td class="px-4 py-3 whitespace-nowrap align-top">\${renderStatusBadge(cn.status || 'ISSUED')}\${Number(cn.print_count || 0) > 0 ? \`<span class="ml-1 text-[10px] font-mono text-amber-700">(Printed x\${cn.print_count})</span>\` : ''}</td>
                  <td class="px-4 py-3 whitespace-nowrap align-top">\${String(cn.status || '').toUpperCase() === 'ROLLED_BACK' ? '<span class="text-slate-400 italic">Rolled Back</span>' : \`<button type="button" data-print-bn="\${cn.id}" class="btn-print-bn text-indigo-700 hover:underline font-semibold"><i class="fas fa-print mr-0.5"></i>\${Number(cn.print_count || 0) > 0 ? 'Reprint' : 'Print'}</button>\`}</td>
                </tr>
              \`;
              }).join('')}
              <tr id="invoiceCnNoMatchRow" class="hidden"><td colspan="9" class="px-4 py-6 text-center text-gray-400">No matching Credit Notes found.</td></tr>
            </tbody>
          </table>
        </div>
        <div id="invoiceCnPagination" class="px-4 py-3 border-t flex flex-wrap items-center justify-between gap-3 bg-slate-50 text-xs"></div>
      </div>
    </div>

    <!-- 3. Recorded Official Policies (Uniform Rollback-style Toolbar + 9 Cols + 10-Row Pagination) -->
    <div class="bg-white rounded-lg shadow overflow-hidden">
      <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-3">
        <div class="flex items-center gap-2.5">
          <h3 class="font-bold text-gray-800"><i class="fas fa-file-contract mr-2 text-blue-600"></i>Recorded Official Policies</h3>
          <span id="invoicePolicyCount" class="text-xs font-semibold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full">Showing \${policies.length} of \${policies.length} Policies</span>
        </div>
      </div>
      <div id="invoicePolicyUniformToolbar" class="txn-uniform-toolbar px-6 py-4 border-b bg-slate-50/70 flex flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="relative w-full sm:w-80">
            <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
            <input type="text" id="invoicePolicySearch" value="\${escapeHtml(invoicePolicySearchQuery)}" class="form-input pl-8 pr-8 py-1.5 text-xs w-full" placeholder="Search Reg No, Policy No., Client, QQ, COB..." />
            <button type="button" id="invoicePolicySearchClear" class="\${invoicePolicySearchQuery ? '' : 'hidden '}absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs" title="Clear search">&times;</button>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <select id="invoicePolicyYearFilter" class="form-input py-1.5 text-xs w-28" aria-label="Filter by Year">
              <option value="">All Years</option>
              \${policyFilterOpts.years.map((y) => \`<option value="\${y}" \${String(invoicePolicyYearFilter) === String(y) ? 'selected' : ''}>\${y}</option>\`).join('')}
            </select>
            <select id="invoicePolicyMarketingFilter" class="form-input py-1.5 text-xs w-40" aria-label="Filter by Marketing">
              <option value="">All Marketing</option>
              \${policyFilterOpts.marketings.map((m) => \`<option value="\${escapeHtml(m)}" \${invoicePolicyMarketingFilter === m ? 'selected' : ''}>\${escapeHtml(m)}</option>\`).join('')}
            </select>
            <select id="invoicePolicyAgentFilter" class="form-input py-1.5 text-xs w-40" aria-label="Filter by Agent">
              <option value="">All Agents</option>
              \${policyFilterOpts.agents.map((a) => \`<option value="\${escapeHtml(a)}" \${invoicePolicyAgentFilter === a ? 'selected' : ''}>\${escapeHtml(a)}</option>\`).join('')}
            </select>
            <select id="invoicePolicyTypeFilter" class="form-input py-1.5 text-xs w-36" aria-label="Filter by Type">
              <option value="">All Types</option>
              <option value="New Business" \${invoicePolicyTypeFilter === 'New Business' ? 'selected' : ''}>New Business</option>
              <option value="Renewal" \${invoicePolicyTypeFilter === 'Renewal' ? 'selected' : ''}>Renewal</option>
            </select>
          </div>
        </div>
      </div>
      <div class="table-responsive overflow-x-auto">
        <table id="invoiceRecordedPoliciesTable" class="min-w-full divide-y divide-gray-200 text-sm">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap w-12">No</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Reg No</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Policy No.</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase min-w-[160px]">Client</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase min-w-[140px]">QQ Name</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">COB</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Inception date</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Expiry date</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Status</th>
            </tr>
          </thead>
          <tbody id="invoicePoliciesTbody" class="bg-white divide-y divide-gray-200">
            \${policies.length === 0 ? \`<tr><td colspan="9" class="px-4 py-6 text-center text-gray-400 text-xs">No official policies recorded yet.</td></tr>\` : policies.map((pol, idx) => {
              const incVal = pol.inception_date ? String(pol.inception_date).slice(0, 10) : '-';
              const expVal = pol.expiry_date ? String(pol.expiry_date).slice(0, 10) : '-';
              const recYear = String(pol.inception_date || pol.effective_date || pol.created_at || '').slice(0, 4);
              const mktVal = String(pol.marketing_name || resolveCustName(pol.marketing_id) || '').trim();
              const agtVal = String(pol.agent_name || resolveCustName(pol.agent_id) || '').trim();
              const typVal = resolveBizType(pol);
              return \`
              <tr class="hover:bg-slate-50 invoice-policy-row"
                  data-year="\${escapeHtml(recYear)}"
                  data-marketing="\${escapeHtml(mktVal)}"
                  data-agent="\${escapeHtml(agtVal)}"
                  data-type="\${escapeHtml(typVal)}"
                  data-search="\${escapeHtml(\`\${pol.reg_no || ''} \${pol.policy_number || ''} \${pol.client_name || ''} \${pol.client_qq || ''} \${pol.lob_name || ''} \${pol.status || ''} \${mktVal} \${agtVal} \${typVal}\`).toLowerCase()}">
                <td class="px-4 py-3 text-xs text-slate-500 tabular-nums whitespace-nowrap align-top invoice-policy-no">\${idx + 1}</td>
                <td class="px-4 py-3 font-mono text-xs font-bold text-blue-900 whitespace-nowrap align-top">\${escapeHtml(pol.reg_no || '-')}</td>
                <td class="px-4 py-3 font-mono text-xs font-bold text-emerald-800 whitespace-nowrap align-top">\${escapeHtml(pol.policy_number || '-')}</td>
                <td class="px-4 py-3 text-xs font-semibold text-slate-800 min-w-[160px] break-words align-top">\${escapeHtml(pol.client_name || '-')}</td>
                <td class="px-4 py-3 text-xs text-slate-700 min-w-[140px] break-words align-top">\${escapeHtml(pol.client_qq || '-')}</td>
                <td class="px-4 py-3 text-xs font-semibold text-slate-700 whitespace-nowrap align-top">\${escapeHtml(pol.lob_name || '-')}</td>
                <td class="px-4 py-3 font-mono text-xs whitespace-nowrap align-top">\${escapeHtml(incVal)}</td>
                <td class="px-4 py-3 font-mono text-xs whitespace-nowrap align-top">\${escapeHtml(expVal)}</td>
                <td class="px-4 py-3 whitespace-nowrap align-top">\${renderStatusBadge(pol.status)}</td>
              </tr>
            \`;
            }).join('')}
            <tr id="invoicePolicyNoMatchRow" class="hidden"><td colspan="9" class="px-4 py-6 text-center text-gray-400 text-xs">No matching official policies found.</td></tr>
          </tbody>
        </table>
      </div>
      <div id="invoicePolicyPagination" class="px-4 py-3 border-t flex flex-wrap items-center justify-between gap-3 bg-slate-50 text-xs"></div>
    </div>
  \`;

  // Helper to wire 10-row paginated search for DN & CN tables
  const setupNoteTablePagination = ({
    searchInputId, clearBtnId, rowSelector, noCellSelector,
    noMatchId, countId, countSuffix, pagId, getPage, setPage, setQuery,
  }) => {
    const searchEl = document.getElementById(searchInputId);
    const clearEl = document.getElementById(clearBtnId);
    const noMatchRow = document.getElementById(noMatchId);
    const countEl = document.getElementById(countId);
    const pagEl = document.getElementById(pagId);
    const rows = Array.from(document.querySelectorAll(rowSelector));
    const pageSize = 10;

    const applyFilterAndPage = () => {
      const q = String(searchEl?.value || '').trim().toLowerCase();
      setQuery(searchEl?.value || '');
      if (clearEl) clearEl.classList.toggle('hidden', q.length === 0);

      const matched = rows.filter((tr) => !q || String(tr.dataset.search || '').includes(q));
      const total = matched.length;
      const totalPages = Math.max(Math.ceil(total / pageSize), 1);
      let curPage = getPage();
      if (curPage > totalPages) curPage = totalPages;
      if (curPage < 1) curPage = 1;
      setPage(curPage);

      const start = (curPage - 1) * pageSize;
      const end = start + pageSize;

      rows.forEach((tr) => { tr.style.display = 'none'; });
      matched.forEach((tr, idx) => {
        if (idx >= start && idx < end) {
          tr.style.display = '';
          const noTd = tr.querySelector(noCellSelector);
          if (noTd) noTd.textContent = String(idx + 1);
        }
      });

      if (countEl) countEl.textContent = \`\${total} \${countSuffix}\`;
      if (noMatchRow) noMatchRow.classList.toggle('hidden', !(rows.length > 0 && total === 0));

      if (pagEl) {
        const from = total === 0 ? 0 : start + 1;
        const to = Math.min(end, total);
        pagEl.innerHTML = \`
          <span>Showing \${from}-\${to} of \${total} records</span>
          <div class="flex items-center gap-2">
            <button type="button" data-inv-prev="\${pagId}" \${curPage <= 1 ? 'disabled' : ''} class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Previous</button>
            <span>Page \${curPage} of \${totalPages}</span>
            <button type="button" data-inv-next="\${pagId}" \${curPage >= totalPages ? 'disabled' : ''} class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Next</button>
          </div>
        \`;
        pagEl.querySelector(\`[data-inv-prev="\${pagId}"]\`)?.addEventListener('click', () => {
          if (getPage() > 1) { setPage(getPage() - 1); applyFilterAndPage(); }
        });
        pagEl.querySelector(\`[data-inv-next="\${pagId}"]\`)?.addEventListener('click', () => {
          if (getPage() < totalPages) { setPage(getPage() + 1); applyFilterAndPage(); }
        });
      }
    };

    if (searchEl) {
      searchEl.oninput = () => { setPage(1); applyFilterAndPage(); };
    }
    if (clearEl) {
      clearEl.onclick = () => {
        if (searchEl) searchEl.value = '';
        setPage(1);
        applyFilterAndPage();
        searchEl?.focus();
      };
    }
    applyFilterAndPage();
  };

  setupNoteTablePagination({
    searchInputId: '${dnSearchId}',
    clearBtnId: '${dnClearId}',
    rowSelector: '.invoice-dn-row',
    noCellSelector: '.invoice-dn-no',
    noMatchId: 'invoiceDnNoMatchRow',
    countId: 'invoiceDnCount',
    countSuffix: 'DN',
    pagId: 'invoiceDnPagination',
    getPage: () => invoiceDnPage,
    setPage: (p) => { invoiceDnPage = p; },
    setQuery: (q) => { invoiceDnSearchQuery = q; },
  });

  setupNoteTablePagination({
    searchInputId: '${cnSearchId}',
    clearBtnId: '${cnClearId}',
    rowSelector: '.invoice-cn-row',
    noCellSelector: '.invoice-cn-no',
    noMatchId: 'invoiceCnNoMatchRow',
    countId: 'invoiceCnCount',
    countSuffix: 'CN',
    pagId: 'invoiceCnPagination',
    getPage: () => invoiceCnPage,
    setPage: (p) => { invoiceCnPage = p; },
    setQuery: (q) => { invoiceCnSearchQuery = q; },
  });

  // Recorded Official Policies: Search + 4 Uniform Filters + 10-Row Pagination
  const policySearchInput = document.getElementById('invoicePolicySearch');
  const policySearchClear = document.getElementById('invoicePolicySearchClear');
  const policyYearEl = document.getElementById('invoicePolicyYearFilter');
  const policyMktEl = document.getElementById('invoicePolicyMarketingFilter');
  const policyAgtEl = document.getElementById('invoicePolicyAgentFilter');
  const policyTypeEl = document.getElementById('invoicePolicyTypeFilter');
  const policyCountEl = document.getElementById('invoicePolicyCount');
  const noMatchRow = document.getElementById('invoicePolicyNoMatchRow');
  const policyPagEl = document.getElementById('invoicePolicyPagination');

  const applyPolicySearchFilter = () => {
    const q = String(policySearchInput?.value || '').trim().toLowerCase();
    const yr = String(policyYearEl?.value || '').trim();
    const mkt = String(policyMktEl?.value || '').trim().toLowerCase();
    const agt = String(policyAgtEl?.value || '').trim().toLowerCase();
    const typ = String(policyTypeEl?.value || '').trim().toLowerCase();

    invoicePolicySearchQuery = policySearchInput?.value || '';
    invoicePolicyYearFilter = yr;
    invoicePolicyMarketingFilter = policyMktEl?.value || '';
    invoicePolicyAgentFilter = policyAgtEl?.value || '';
    invoicePolicyTypeFilter = policyTypeEl?.value || '';

    if (policySearchClear) policySearchClear.classList.toggle('hidden', q.length === 0);

    const rows = Array.from(document.querySelectorAll('.invoice-policy-row'));
    const matched = rows.filter((tr) => {
      if (q && !String(tr.dataset.search || '').includes(q)) return false;
      if (yr && String(tr.dataset.year || '') !== yr) return false;
      if (mkt && String(tr.dataset.marketing || '').toLowerCase() !== mkt) return false;
      if (agt && String(tr.dataset.agent || '').toLowerCase() !== agt) return false;
      if (typ && String(tr.dataset.type || '').toLowerCase() !== typ) return false;
      return true;
    });

    const pageSize = 10;
    const total = matched.length;
    const totalPages = Math.max(Math.ceil(total / pageSize), 1);
    if (invoicePolicyPage > totalPages) invoicePolicyPage = totalPages;
    if (invoicePolicyPage < 1) invoicePolicyPage = 1;
    const start = (invoicePolicyPage - 1) * pageSize;
    const end = start + pageSize;

    rows.forEach((tr) => { tr.style.display = 'none'; });
    matched.forEach((tr, idx) => {
      if (idx >= start && idx < end) {
        tr.style.display = '';
        const noTd = tr.querySelector('.invoice-policy-no');
        if (noTd) noTd.textContent = String(idx + 1);
      }
    });

    if (policyCountEl) policyCountEl.textContent = \`Showing \${total} of \${rows.length} Policies\`;
    if (noMatchRow) noMatchRow.classList.toggle('hidden', !(rows.length > 0 && total === 0));

    if (policyPagEl) {
      const from = total === 0 ? 0 : start + 1;
      const to = Math.min(end, total);
      policyPagEl.innerHTML = \`
        <span>Showing \${from}-\${to} of \${total} records</span>
        <div class="flex items-center gap-2">
          <button type="button" id="invoicePolicyPrev" \${invoicePolicyPage <= 1 ? 'disabled' : ''} class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Previous</button>
          <span>Page \${invoicePolicyPage} of \${totalPages}</span>
          <button type="button" id="invoicePolicyNext" \${invoicePolicyPage >= totalPages ? 'disabled' : ''} class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Next</button>
        </div>
      \`;
      document.getElementById('invoicePolicyPrev')?.addEventListener('click', () => {
        if (invoicePolicyPage > 1) { invoicePolicyPage -= 1; applyPolicySearchFilter(); }
      });
      document.getElementById('invoicePolicyNext')?.addEventListener('click', () => {
        if (invoicePolicyPage < totalPages) { invoicePolicyPage += 1; applyPolicySearchFilter(); }
      });
    }
  };

  if (policySearchInput) {
    policySearchInput.oninput = () => { invoicePolicyPage = 1; applyPolicySearchFilter(); };
  }
  if (policySearchClear) {
    policySearchClear.onclick = () => {
      if (policySearchInput) policySearchInput.value = '';
      invoicePolicyPage = 1;
      applyPolicySearchFilter();
      policySearchInput?.focus();
    };
  }
  [policyYearEl, policyMktEl, policyAgtEl, policyTypeEl].forEach((el) => {
    el?.addEventListener('change', () => { invoicePolicyPage = 1; applyPolicySearchFilter(); });
  });
  applyPolicySearchFilter();

  document.querySelectorAll('.btn-print-bn').forEach((btn) => {
    btn.onclick = () => printBillingNoteDocument(btn.dataset.printBn, () => renderTxnInvoiceView(container));
  });
}

`;

// Avoid duplicate state declarations if re-run
const stateStart = content.indexOf('let invoiceDnPage = 1;');
const replaceFrom = (stateStart !== -1 && stateStart < invStart) ? stateStart : invStart;
content = content.slice(0, replaceFrom) + newInvoiceSection + content.slice(invEnd);

const backupPath = `${appJsPath}.bak.v211`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}

const finalContent = usesCrlf ? content.replace(/\n/g, '\r\n') : content;
fs.writeFileSync(appJsPath, finalContent, 'utf8');

// Immediate verification
const verify = fs.readFileSync(appJsPath, 'utf8');
const vBlock = verify.slice(
  verify.indexOf('async function renderTxnInvoiceView(container) {'),
  verify.indexOf('async function renderQuotationsFilteredView(')
);
const requiredChecks = [
  'id="invoiceDebitNotesTable"',
  'id="invoiceCreditNotesTable"',
  'id="invoiceRecordedPoliciesTable"',
  'id="invoiceDnPagination"',
  'id="invoiceCnPagination"',
  'id="invoicePolicyPagination"',
  'id="invoicePolicyYearFilter"',
  'id="invoicePolicyMarketingFilter"',
  'id="invoicePolicyAgentFilter"',
  'id="invoicePolicyTypeFilter"',
];
for (const chk of requiredChecks) {
  if (!vBlock.includes(chk)) {
    console.error('ERROR: Verification failed for:', chk);
    process.exit(1);
  }
}

console.log(`SUCCESS: Applied v2.11 (Debit Notes 8 cols, Credit Notes 9 cols, anti-overlap stacked layout, 10-row paging, and Recorded Official Policies 9 cols + uniform search/filters + 10-row paging) to frontend/js/app.js (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v211).`);
