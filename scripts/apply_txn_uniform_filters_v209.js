/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.09:
 * 1. Transactions -> Rollback: Removes the "Transaction Audit & Reversal Log" table card.
 * 2. Transactions -> Queries -> Risk Register & Document Inquiry (#txnQueryTable):
 *    Adds Year, Marketing, Agent, Type (New Business / Renewal) filters alongside existing Status filter,
 *    using the uniform Rollback toolbar layout.
 * 3. Transactions -> Queries -> Closed Quotations (Production Records) (#txnClosedQueryTable):
 *    Adds Year, Marketing, Agent, Type filters using the uniform Rollback toolbar layout.
 * 4. Transactions -> Registration Quotation -> Quotation List (#quotationTable):
 *    Adds Year, Marketing, Agent, Type filters + strict 10-row pagination (frontend + backend query params).
 * 5. Transactions -> Renewal Quotation -> Submit Renewal Quotation to Insurer (top table):
 *    Adds Year, Marketing, Agent, Type filters + 10-row pagination using the uniform toolbar layout.
 * 6. Transactions -> Renewal Quotation -> Policies & Renewal Schedule (bottom table):
 *    Adds Year, Marketing, Agent, Type filters + 10-row pagination using the uniform toolbar layout.
 * 7. Transactions -> Closed Quotation (#closedQuotationTable):
 *    Adds Search + Year, Marketing, Agent, Type filters + 10-row pagination (independent of Dual Pie Chart filters).
 * 8. Transactions -> Deleted Quotation (#deletedQuotationTable):
 *    Adds Search + Year, Marketing, Agent, Type filters + 10-row pagination using the uniform toolbar layout.
 * 9. Uniform toolbar placement matching Transactions — Rollback Closed Quotations (v2.08).
 */
const fs = require('node:fs');
const path = require('node:path');

const cwd = process.cwd();

function readNormalized(filePath) {
  if (!fs.existsSync(filePath)) {
    console.error('ERROR: File not found:', filePath);
    process.exit(1);
  }
  const original = fs.readFileSync(filePath, 'utf8');
  return {
    original,
    usesCrlf: original.includes('\r\n'),
    text: original.replace(/\r\n/g, '\n'),
  };
}

function writeWithBackup(filePath, original, usesCrlf, updatedText) {
  const backupPath = `${filePath}.bak.v209`;
  if (!fs.existsSync(backupPath)) {
    fs.writeFileSync(backupPath, original, 'utf8');
  }
  const finalContent = usesCrlf ? updatedText.replace(/\n/g, '\r\n') : updatedText;
  fs.writeFileSync(filePath, finalContent, 'utf8');
}

// ============================================================================
// PART A: BACKEND — backend/modules/underwriting/quotation_slip.service.js
// Add optional year, marketing, agent, business_type filters to listQuotationRecords
// ============================================================================
const qsPath = path.join(cwd, 'backend', 'modules', 'underwriting', 'quotation_slip.service.js');
{
  const { original, usesCrlf, text } = readNormalized(qsPath);
  let code = text;

  if (!code.includes('business_type = \'\'')) {
    code = code.replace(
      /async function listQuotationRecords\(companyId,\s*\{\s*page = 1,\s*limit = \d+,\s*search = '',\s*status_filter = ''\s*\}\)/,
      "async function listQuotationRecords(companyId, { page = 1, limit = 10, search = '', status_filter = '', year = '', marketing = '', agent = '', business_type = '' })"
    );

    const filterInsertAnchor = "  if (search) {";
    const extraFiltersSql = `  if (year && /^\\d{4}$/.test(String(year).trim())) {
    where += ' AND YEAR(COALESCE(qr.inception_date, qr.effective_date, qr.created_at)) = ?';
    params.push(Number(year));
  }
  if (marketing && String(marketing).trim()) {
    where += ' AND m.name = ?';
    params.push(String(marketing).trim());
  }
  if (agent && String(agent).trim()) {
    where += ' AND a.name = ?';
    params.push(String(agent).trim());
  }
  if (business_type && String(business_type).trim()) {
    const bt = String(business_type).trim().toUpperCase();
    if (bt === 'RENEWAL') {
      where += " AND (UPPER(COALESCE(qr.endors, '')) = 'RENEWAL' OR qr.renewal_source_id IS NOT NULL)";
    } else if (bt === 'NEW BUSINESS') {
      where += " AND (UPPER(COALESCE(qr.endors, '')) <> 'RENEWAL' AND qr.renewal_source_id IS NULL)";
    }
  }
`;
    if (code.includes(filterInsertAnchor)) {
      code = code.replace(filterInsertAnchor, extraFiltersSql + filterInsertAnchor);
    }

    // Ensure COUNT query also joins marketing (m) and agent (a) so WHERE m.name / a.name never fails
    const countJoinAnchor = `     FROM quotation_records qr
     LEFT JOIN customers c ON c.id = qr.client_id
     LEFT JOIN lines_of_business l ON l.id = qr.cob_id
     \${where}`;
    const countJoinExpanded = `     FROM quotation_records qr
     LEFT JOIN customers c ON c.id = qr.client_id
     LEFT JOIN lines_of_business l ON l.id = qr.cob_id
     LEFT JOIN customers m ON m.id = qr.marketing_id
     LEFT JOIN customers a ON a.id = qr.agent_id
     \${where}`;
    if (code.includes(countJoinAnchor)) {
      code = code.replace(countJoinAnchor, countJoinExpanded);
    }
  }

  writeWithBackup(qsPath, original, usesCrlf, code);
  console.log('SUCCESS: Updated backend/modules/underwriting/quotation_slip.service.js with optional Year/Marketing/Agent/Type filters (v2.09)');
}

// ============================================================================
// PART B: FRONTEND — frontend/js/app.js
// ============================================================================
const appPath = path.join(cwd, 'frontend', 'js', 'app.js');
{
  const { original, usesCrlf, text } = readNormalized(appPath);
  let code = text;

  // B0. Insert shared v2.09 uniform filter/toolbar/pagination helpers right before v2.07 helpers
  if (!code.includes('function buildUniformTxnToolbarHtml(')) {
    const v209SharedHelpers = `// ==================== UNIFORM TXN FILTER & TOOLBAR HELPERS (v2.09) ====================
let txnQueryYearFilter = '';
let txnQueryMarketingFilter = '';
let txnQueryAgentFilter = '';
let txnQueryTypeFilter = '';
let txnQueryPageV209 = 1;

let txnClosedQueryYearFilter = '';
let txnClosedQueryMarketingFilter = '';
let txnClosedQueryAgentFilter = '';
let txnClosedQueryTypeFilter = '';
let txnClosedQueryPageV209 = 1;

let quotMgmtYear = '';
let quotMgmtMarketing = '';
let quotMgmtAgent = '';
let quotMgmtType = '';

let renewalSubmitSearchV209 = '';
let renewalSubmitYearFilter = '';
let renewalSubmitMarketingFilter = '';
let renewalSubmitAgentFilter = '';
let renewalSubmitTypeFilter = '';

let renewalSchedSearchV209 = '';
let renewalSchedYearFilter = '';
let renewalSchedMarketingFilter = '';
let renewalSchedAgentFilter = '';
let renewalSchedTypeFilter = '';

let closedTableSearch = '';
let closedTableYearFilter = '';
let closedTableMarketingFilter = '';
let closedTableAgentFilter = '';
let closedTableTypeFilter = '';

let deletedTableSearch = '';
let deletedTableYearFilter = '';
let deletedTableMarketingFilter = '';
let deletedTableAgentFilter = '';
let deletedTableTypeFilter = '';

function classifyTxnBusinessType(rec) {
  if (!rec) return 'New Business';
  const endorsVal = String(rec.endors || '').trim().toUpperCase();
  const hasRenId = rec.renewal_source_id !== null && rec.renewal_source_id !== undefined && String(rec.renewal_source_id).trim() !== '';
  const hasRenReg = String(rec.renewal_source_reg_no || '').trim() !== '';
  if (endorsVal === 'RENEWAL' || hasRenId || hasRenReg || Boolean(rec.is_renewal)) {
    return 'Renewal';
  }
  return 'New Business';
}

function extractTxnFilterOptions(records = [], customersMaster = []) {
  const custById = new Map();
  (Array.isArray(customersMaster) ? customersMaster : []).forEach((c) => {
    if (c && c.id !== undefined && c.id !== null) custById.set(String(c.id), c);
  });
  const years = new Set();
  const marketings = new Set();
  const agents = new Set();

  (Array.isArray(records) ? records : []).forEach((r) => {
    const y = String(r.inception_date || r.effective_date || r.created_at || '').slice(0, 4);
    if (/^\\d{4}$/.test(y)) years.add(y);
    const m = String(r.marketing_name || custById.get(String(r.marketing_id))?.name || '').trim();
    if (m) marketings.add(m);
    const a = String(r.agent_name || custById.get(String(r.agent_id))?.name || '').trim();
    if (a) agents.add(a);
  });

  // Also include master marketing & agent lists so dropdowns are always populated
  (Array.isArray(customersMaster) ? customersMaster : []).forEach((c) => {
    if (c?.category === 'marketing' && c.name) marketings.add(String(c.name).trim());
    if (c?.category === 'agent' && c.name) agents.add(String(c.name).trim());
  });

  return {
    years: Array.from(years).sort((a, b) => Number(b) - Number(a)),
    marketings: Array.from(marketings).sort(),
    agents: Array.from(agents).sort(),
  };
}

function filterTxnRecordsUniform(records = [], customersMaster = [], filters = {}) {
  const { search = '', year = '', marketing = '', agent = '', type = '' } = filters;
  const custById = new Map();
  (Array.isArray(customersMaster) ? customersMaster : []).forEach((c) => {
    if (c && c.id !== undefined && c.id !== null) custById.set(String(c.id), c);
  });
  const qNorm = String(search || '').trim().toLowerCase();

  return (Array.isArray(records) ? records : []).filter((r) => {
    const recYear = String(r.inception_date || r.effective_date || r.created_at || '').slice(0, 4);
    const mktName = String(r.marketing_name || custById.get(String(r.marketing_id))?.name || '').trim();
    const agtName = String(r.agent_name || custById.get(String(r.agent_id))?.name || '').trim();
    const bizType = classifyTxnBusinessType(r);

    if (year && recYear !== String(year)) return false;
    if (marketing && mktName !== String(marketing)) return false;
    if (agent && agtName !== String(agent)) return false;
    if (type && bizType !== String(type)) return false;

    if (qNorm) {
      const hay = [
        r.reg_no, r.policy_no, r.policy_number, r.client_name, r.customer_name,
        r.client_qq, r.cob_name, r.cob_code, r.lob_name, r.lob_code,
        r.status, r.delete_reason, mktName, agtName, bizType,
      ].map((v) => String(v || '')).join(' ').toLowerCase();
      if (!hay.includes(qNorm)) return false;
    }
    return true;
  });
}

function buildUniformTxnToolbarHtml(cfg) {
  const {
    toolbarId = '',
    searchId,
    clearId,
    searchVal = '',
    searchPlaceholder = 'Search Reg No, Policy No., Client, QQ, COB...',
    yearId,
    yearVal = '',
    yearOptions = [],
    marketingId,
    marketingVal = '',
    marketingOptions = [],
    agentId,
    agentVal = '',
    agentOptions = [],
    typeId,
    typeVal = '',
    extraRightHtml = '',
  } = cfg;

  return \`
      <div \${toolbarId ? \`id="\${toolbarId}"\` : ''} class="txn-uniform-toolbar px-6 py-4 border-b bg-slate-50/70 flex flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="relative w-full sm:w-80">
            <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
            <input type="text" id="\${searchId}" value="\${escapeHtml(searchVal)}" class="form-input pl-8 pr-8 py-1.5 text-xs w-full" placeholder="\${escapeHtml(searchPlaceholder)}" />
            <button type="button" id="\${clearId}" class="\${searchVal ? '' : 'hidden '}absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs" title="Clear search">&times;</button>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            \${extraRightHtml}
            <select id="\${yearId}" class="form-input py-1.5 text-xs w-28" aria-label="Filter by Year">
              <option value="">All Years</option>
              \${yearOptions.map((y) => \`<option value="\${y}" \${String(yearVal) === String(y) ? 'selected' : ''}>\${y}</option>\`).join('')}
            </select>
            <select id="\${marketingId}" class="form-input py-1.5 text-xs w-40" aria-label="Filter by Marketing">
              <option value="">All Marketing</option>
              \${marketingOptions.map((m) => \`<option value="\${escapeHtml(m)}" \${marketingVal === m ? 'selected' : ''}>\${escapeHtml(m)}</option>\`).join('')}
            </select>
            <select id="\${agentId}" class="form-input py-1.5 text-xs w-40" aria-label="Filter by Agent">
              <option value="">All Agents</option>
              \${agentOptions.map((a) => \`<option value="\${escapeHtml(a)}" \${agentVal === a ? 'selected' : ''}>\${escapeHtml(a)}</option>\`).join('')}
            </select>
            <select id="\${typeId}" class="form-input py-1.5 text-xs w-36" aria-label="Filter by Type">
              <option value="">All Types</option>
              <option value="New Business" \${typeVal === 'New Business' ? 'selected' : ''}>New Business</option>
              <option value="Renewal" \${typeVal === 'Renewal' ? 'selected' : ''}>Renewal</option>
            </select>
          </div>
        </div>
      </div>\`;
}

function wireQueriesTableUniformFilters(cfg) {
  const {
    tableId, rowSelector, noMatchId, paginationId,
    yearId, marketingId, agentId, typeId,
    searchId, statusId, pageSize = 10,
  } = cfg;
  const tbl = document.getElementById(tableId);
  if (!tbl) return;
  const rows = Array.from(tbl.querySelectorAll(rowSelector));
  const noMatchRow = document.getElementById(noMatchId);
  const pagEl = document.getElementById(paginationId);
  let curPage = 1;

  const applyAll = () => {
    const q = String(document.getElementById(searchId)?.value || '').trim().toLowerCase();
    const st = statusId ? String(document.getElementById(statusId)?.value || '').trim().toLowerCase() : '';
    const yr = String(document.getElementById(yearId)?.value || '').trim();
    const mkt = String(document.getElementById(marketingId)?.value || '').trim().toLowerCase();
    const agt = String(document.getElementById(agentId)?.value || '').trim().toLowerCase();
    const typ = String(document.getElementById(typeId)?.value || '').trim().toLowerCase();

    const matched = rows.filter((tr) => {
      if (q && !String(tr.dataset.search || '').includes(q)) return false;
      if (st && st !== 'all' && String(tr.dataset.status || '').toLowerCase() !== st) return false;
      if (yr && String(tr.dataset.year || '') !== yr) return false;
      if (mkt && String(tr.dataset.marketing || '').toLowerCase() !== mkt) return false;
      if (agt && String(tr.dataset.agent || '').toLowerCase() !== agt) return false;
      if (typ && String(tr.dataset.type || '').toLowerCase() !== typ) return false;
      return true;
    });

    const total = matched.length;
    const totalPages = Math.max(Math.ceil(total / pageSize), 1);
    if (curPage > totalPages) curPage = totalPages;
    if (curPage < 1) curPage = 1;
    const start = (curPage - 1) * pageSize;
    const end = start + pageSize;

    rows.forEach((tr) => { tr.style.display = 'none'; });
    matched.forEach((tr, idx) => {
      if (idx >= start && idx < end) {
        tr.style.display = '';
        const noCell = tr.querySelector('td:first-child');
        if (noCell) noCell.textContent = String(idx + 1);
      }
    });

    if (noMatchRow) noMatchRow.classList.toggle('hidden', !(rows.length > 0 && total === 0));
    if (pagEl) {
      const from = total === 0 ? 0 : start + 1;
      const to = Math.min(end, total);
      pagEl.innerHTML = \`
        <span>Showing \${from}-\${to} of \${total} records</span>
        <div class="flex items-center gap-2">
          <button type="button" data-qpag-prev="\${tableId}" \${curPage <= 1 ? 'disabled' : ''} class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Previous</button>
          <span>Page \${curPage} of \${totalPages}</span>
          <button type="button" data-qpag-next="\${tableId}" \${curPage >= totalPages ? 'disabled' : ''} class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Next</button>
        </div>
      \`;
      pagEl.querySelector(\`[data-qpag-prev="\${tableId}"]\`)?.addEventListener('click', () => {
        if (curPage > 1) { curPage -= 1; applyAll(); }
      });
      pagEl.querySelector(\`[data-qpag-next="\${tableId}"]\`)?.addEventListener('click', () => {
        if (curPage < totalPages) { curPage += 1; applyAll(); }
      });
    }
  };

  [yearId, marketingId, agentId, typeId, statusId].filter(Boolean).forEach((id) => {
    document.getElementById(id)?.addEventListener('change', () => { curPage = 1; applyAll(); });
  });
  if (searchId) {
    document.getElementById(searchId)?.addEventListener('input', () => { curPage = 1; applyAll(); });
  }
  applyAll();
}

`;
    const anchor = 'let closedChartYearFilter = ';
    if (!code.includes(anchor)) {
      console.error('ERROR: Could not locate v2.07 anchor in frontend/js/app.js');
      process.exit(1);
    }
    code = code.replace(anchor, v209SharedHelpers + anchor);
  }

  // ============================================================================
  // B1. Requirement 1 — Transactions -> Rollback: Remove "Transaction Audit & Reversal Log" table card
  // ============================================================================
  {
    const rbStart = code.indexOf('async function renderTxnRollbackView(container) {');
    const rbEnd = code.indexOf('async function renderTxnInvoiceView(container) {', rbStart);
    if (rbStart === -1 || rbEnd === -1) {
      console.error('ERROR: Could not locate renderTxnRollbackView boundaries.');
      process.exit(1);
    }
    let rbBlock = code.slice(rbStart, rbEnd);
    const auditCardRegex = /\n\s*<div class="bg-white rounded-lg shadow overflow-hidden">\s*<div class="px-6 py-4 border-b"><h3 class="font-bold text-gray-800"><i class="fas fa-history mr-2 text-amber-600"><\/i>Transaction Audit & Reversal Log<\/h3><\/div>[\s\S]*?<\/table>\s*<\/div>\s*<\/div>/;
    if (auditCardRegex.test(rbBlock)) {
      rbBlock = rbBlock.replace(auditCardRegex, '');
    }
    code = code.slice(0, rbStart) + rbBlock + code.slice(rbEnd);
  }

  // ============================================================================
  // B2. Requirements 2 & 3 — Transactions -> Queries (Risk Register & Closed Quotations)
  // ============================================================================
  {
    const qStart = code.indexOf('async function renderTxnQueriesView(container) {');
    const qEnd = code.indexOf('// ==================== QUOTATION MANAGEMENT', qStart);
    if (qStart === -1 || qEnd === -1) {
      console.error('ERROR: Could not locate renderTxnQueriesView boundaries.');
      process.exit(1);
    }
    let qBlock = code.slice(qStart, qEnd);

    if (!qBlock.includes('id="txnQueryYearFilter"')) {
      // Compute filter options right before container.innerHTML =
      const qHtmlAnchor = '  container.innerHTML = `';
      const qOptsSnippet = `  const v209QueryCusts = Array.isArray(lookups?.customers) ? lookups.customers : [];
  const v209RiskOpts = extractTxnFilterOptions(allQuotRecords, v209QueryCusts);
  const v209ClosedQOpts = extractTxnFilterOptions(closedQuotRecords, v209QueryCusts);
  const v209ResolveCustName = (id) => String(v209QueryCusts.find((c) => String(c.id) === String(id))?.name || '').trim();
`;
      if (qBlock.includes(qHtmlAnchor)) {
        qBlock = qBlock.replace(qHtmlAnchor, qOptsSnippet + qHtmlAnchor);
      }

      // Enrich .txn-query-row with data-year, data-marketing, data-agent, data-type
      qBlock = qBlock.replace(
        '<tr class="hover:bg-slate-50 txn-query-row" data-status="${escapeHtml(statusNorm)}"',
        '<tr class="hover:bg-slate-50 txn-query-row" data-status="${escapeHtml(statusNorm)}" data-year="${escapeHtml(String(q.inception_date || q.effective_date || q.created_at || \'\').slice(0, 4))}" data-marketing="${escapeHtml(q.marketing_name || v209ResolveCustName(q.marketing_id))}" data-agent="${escapeHtml(q.agent_name || v209ResolveCustName(q.agent_id))}" data-type="${escapeHtml(classifyTxnBusinessType(q))}"'
      );

      // Enrich .txn-closed-query-row with data-year, data-marketing, data-agent, data-type
      qBlock = qBlock.replace(
        '<tr class="hover:bg-slate-50 txn-closed-query-row" data-search=',
        '<tr class="hover:bg-slate-50 txn-closed-query-row" data-year="${escapeHtml(String(cq.inception_date || cq.effective_date || cq.created_at || \'\').slice(0, 4))}" data-marketing="${escapeHtml(cq.marketing_name || v209ResolveCustName(cq.marketing_id))}" data-agent="${escapeHtml(cq.agent_name || v209ResolveCustName(cq.agent_id))}" data-type="${escapeHtml(classifyTxnBusinessType(cq))}" data-search='
      );

      // Insert uniform filter strip directly above #txnQueryTable (preserving existing search & status filter)
      const riskTableAnchor = '<div class="table-responsive">\n        <table class="min-w-full divide-y divide-gray-200 text-sm" id="txnQueryTable">';
      const riskFilterStrip = `<div id="txnQueryUniformToolbar" class="txn-uniform-toolbar px-6 py-3 border-b bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
        <div id="txnQueryToolbarSearchSlot" class="relative w-full sm:w-80"></div>
        <div id="txnQueryToolbarFilterSlot" class="flex flex-wrap items-center gap-2">
          <select id="txnQueryYearFilter" class="form-input py-1.5 text-xs w-28" aria-label="Filter by Year">
            <option value="">All Years</option>
            \${v209RiskOpts.years.map((y) => \`<option value="\${y}">\${y}</option>\`).join('')}
          </select>
          <select id="txnQueryMarketingFilter" class="form-input py-1.5 text-xs w-40" aria-label="Filter by Marketing">
            <option value="">All Marketing</option>
            \${v209RiskOpts.marketings.map((m) => \`<option value="\${escapeHtml(m)}">\${escapeHtml(m)}</option>\`).join('')}
          </select>
          <select id="txnQueryAgentFilter" class="form-input py-1.5 text-xs w-40" aria-label="Filter by Agent">
            <option value="">All Agents</option>
            \${v209RiskOpts.agents.map((a) => \`<option value="\${escapeHtml(a)}">\${escapeHtml(a)}</option>\`).join('')}
          </select>
          <select id="txnQueryTypeFilter" class="form-input py-1.5 text-xs w-36" aria-label="Filter by Type">
            <option value="">All Types</option>
            <option value="New Business">New Business</option>
            <option value="Renewal">Renewal</option>
          </select>
        </div>
      </div>
      `;
      if (qBlock.includes(riskTableAnchor)) {
        qBlock = qBlock.replace(riskTableAnchor, riskFilterStrip + riskTableAnchor);
      }

      // Insert uniform filter strip directly above #txnClosedQueryTable
      const closedQTableAnchor = '<div class="table-responsive">\n        <table class="min-w-full divide-y divide-gray-200 text-xs" id="txnClosedQueryTable">';
      const closedQFilterStrip = `<div id="txnClosedQueryUniformToolbar" class="txn-uniform-toolbar px-6 py-3 border-b bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
        <div id="txnClosedQueryToolbarSearchSlot" class="relative w-full sm:w-80"></div>
        <div class="flex flex-wrap items-center gap-2">
          <select id="txnClosedQueryYearFilter" class="form-input py-1.5 text-xs w-28" aria-label="Filter by Year">
            <option value="">All Years</option>
            \${v209ClosedQOpts.years.map((y) => \`<option value="\${y}">\${y}</option>\`).join('')}
          </select>
          <select id="txnClosedQueryMarketingFilter" class="form-input py-1.5 text-xs w-40" aria-label="Filter by Marketing">
            <option value="">All Marketing</option>
            \${v209ClosedQOpts.marketings.map((m) => \`<option value="\${escapeHtml(m)}">\${escapeHtml(m)}</option>\`).join('')}
          </select>
          <select id="txnClosedQueryAgentFilter" class="form-input py-1.5 text-xs w-40" aria-label="Filter by Agent">
            <option value="">All Agents</option>
            \${v209ClosedQOpts.agents.map((a) => \`<option value="\${escapeHtml(a)}">\${escapeHtml(a)}</option>\`).join('')}
          </select>
          <select id="txnClosedQueryTypeFilter" class="form-input py-1.5 text-xs w-36" aria-label="Filter by Type">
            <option value="">All Types</option>
            <option value="New Business">New Business</option>
            <option value="Renewal">Renewal</option>
          </select>
        </div>
      </div>
      `;
      if (qBlock.includes(closedQTableAnchor)) {
        qBlock = qBlock.replace(closedQTableAnchor, closedQFilterStrip + closedQTableAnchor);
      }

      // Move existing search & status controls into the uniform Rollback-style toolbar slots and wire filters
      const qLastBrace = qBlock.lastIndexOf('}');
      const qWireHook = `
  // v2.09 Uniform toolbar alignment & 4-filter wiring for Queries tables
  (() => {
    const riskSearch = document.getElementById('txnQuerySearch');
    const riskStatus = document.getElementById('txnQueryStatusFilter');
    const riskSearchSlot = document.getElementById('txnQueryToolbarSearchSlot');
    const riskFilterSlot = document.getElementById('txnQueryToolbarFilterSlot');
    if (riskSearch && riskSearchSlot) {
      const wrap = riskSearch.closest('.relative') || riskSearch;
      riskSearchSlot.replaceWith(wrap);
    }
    if (riskStatus && riskFilterSlot) {
      riskFilterSlot.prepend(riskStatus);
    }
    wireQueriesTableUniformFilters({
      tableId: 'txnQueryTable',
      rowSelector: '.txn-query-row',
      noMatchId: 'txnQueryNoMatchRow',
      paginationId: 'txnQueryPagination',
      searchId: 'txnQuerySearch',
      statusId: 'txnQueryStatusFilter',
      yearId: 'txnQueryYearFilter',
      marketingId: 'txnQueryMarketingFilter',
      agentId: 'txnQueryAgentFilter',
      typeId: 'txnQueryTypeFilter',
      pageSize: 10,
    });

    const cqSearch = document.getElementById('txnClosedQuerySearch');
    const cqSearchSlot = document.getElementById('txnClosedQueryToolbarSearchSlot');
    if (cqSearch && cqSearchSlot) {
      const wrap = cqSearch.closest('.relative') || cqSearch;
      cqSearchSlot.replaceWith(wrap);
    }
    wireQueriesTableUniformFilters({
      tableId: 'txnClosedQueryTable',
      rowSelector: '.txn-closed-query-row',
      noMatchId: 'txnClosedQueryNoMatchRow',
      paginationId: 'txnClosedQueryPagination',
      searchId: 'txnClosedQuerySearch',
      yearId: 'txnClosedQueryYearFilter',
      marketingId: 'txnClosedQueryMarketingFilter',
      agentId: 'txnClosedQueryAgentFilter',
      typeId: 'txnClosedQueryTypeFilter',
      pageSize: 10,
    });
  })();
`;
      qBlock = qBlock.slice(0, qLastBrace) + qWireHook + qBlock.slice(qLastBrace);
    }

    code = code.slice(0, qStart) + qBlock + code.slice(qEnd);
  }

  // ============================================================================
  // B3. Requirement 4 — Registration Quotation -> Quotation List (#quotationTable)
  //     Add Year, Marketing, Agent, Type filters + strict 10-row pagination + uniform toolbar
  // ============================================================================
  {
    const regStart = code.indexOf('async function renderTxnRegistrationQuotationView(container) {');
    const regEnd = code.indexOf('async function renderTxnRenewalQuotationView(container) {', regStart);
    if (regStart === -1 || regEnd === -1) {
      console.error('ERROR: Could not locate renderTxnRegistrationQuotationView boundaries.');
      process.exit(1);
    }
    let regBlock = code.slice(regStart, regEnd);

    if (!regBlock.includes('id="quotListYearFilter"')) {
      // Pass year, marketing, agent, business_type query params and enforce limit=10
      regBlock = regBlock.replace(
        /\/master\/quotation-records\?page=\$\{quotMgmtPage\}&limit=\d+&search=\$\{encodeURIComponent\(quotMgmtSearch\)\}/,
        '/master/quotation-records?page=${quotMgmtPage}&limit=10&search=${encodeURIComponent(quotMgmtSearch)}&year=${encodeURIComponent(quotMgmtYear)}&marketing=${encodeURIComponent(quotMgmtMarketing)}&agent=${encodeURIComponent(quotMgmtAgent)}&business_type=${encodeURIComponent(quotMgmtType)}'
      );

      // Insert uniform toolbar right above #quotationTable
      const qListTableAnchor = '<div class="table-responsive">\n        <table class="min-w-full divide-y divide-gray-200 text-sm" id="quotationTable">';
      const qListToolbar = `<div id="quotListUniformToolbar" class="txn-uniform-toolbar px-6 py-4 border-b bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
        <div id="quotListSearchSlot" class="relative w-full sm:w-80"></div>
        <div class="flex flex-wrap items-center gap-2">
          <select id="quotListYearFilter" class="form-input py-1.5 text-xs w-28" aria-label="Filter by Year">
            <option value="">All Years</option>
            \${extractTxnFilterOptions(rows, allCustomers).years.map((y) => \`<option value="\${y}" \${String(quotMgmtYear) === String(y) ? 'selected' : ''}>\${y}</option>\`).join('')}
          </select>
          <select id="quotListMarketingFilter" class="form-input py-1.5 text-xs w-40" aria-label="Filter by Marketing">
            <option value="">All Marketing</option>
            \${extractTxnFilterOptions(rows, allCustomers).marketings.map((m) => \`<option value="\${escapeHtml(m)}" \${quotMgmtMarketing === m ? 'selected' : ''}>\${escapeHtml(m)}</option>\`).join('')}
          </select>
          <select id="quotListAgentFilter" class="form-input py-1.5 text-xs w-40" aria-label="Filter by Agent">
            <option value="">All Agents</option>
            \${extractTxnFilterOptions(rows, allCustomers).agents.map((a) => \`<option value="\${escapeHtml(a)}" \${quotMgmtAgent === a ? 'selected' : ''}>\${escapeHtml(a)}</option>\`).join('')}
          </select>
          <select id="quotListTypeFilter" class="form-input py-1.5 text-xs w-36" aria-label="Filter by Type">
            <option value="">All Types</option>
            <option value="New Business" \${quotMgmtType === 'New Business' ? 'selected' : ''}>New Business</option>
            <option value="Renewal" \${quotMgmtType === 'Renewal' ? 'selected' : ''}>Renewal</option>
          </select>
        </div>
      </div>
      `;
      if (regBlock.includes(qListTableAnchor)) {
        regBlock = regBlock.replace(qListTableAnchor, qListToolbar + qListTableAnchor);
      }

      const regLastBrace = regBlock.lastIndexOf('}');
      const regWireHook = `
  // v2.09 Uniform toolbar alignment & 4-filter wiring for Quotation List
  (() => {
    const searchEl = document.getElementById('searchInput');
    const slotEl = document.getElementById('quotListSearchSlot');
    if (searchEl && slotEl) {
      searchEl.classList.add('w-full', 'py-1.5', 'text-xs');
      slotEl.replaceWith(searchEl);
    }
    document.getElementById('quotListYearFilter')?.addEventListener('change', (e) => {
      quotMgmtYear = e.target.value;
      quotMgmtPage = 1;
      renderTxnRegistrationQuotationView(container);
    });
    document.getElementById('quotListMarketingFilter')?.addEventListener('change', (e) => {
      quotMgmtMarketing = e.target.value;
      quotMgmtPage = 1;
      renderTxnRegistrationQuotationView(container);
    });
    document.getElementById('quotListAgentFilter')?.addEventListener('change', (e) => {
      quotMgmtAgent = e.target.value;
      quotMgmtPage = 1;
      renderTxnRegistrationQuotationView(container);
    });
    document.getElementById('quotListTypeFilter')?.addEventListener('change', (e) => {
      quotMgmtType = e.target.value;
      quotMgmtPage = 1;
      renderTxnRegistrationQuotationView(container);
    });
  })();
`;
      regBlock = regBlock.slice(0, regLastBrace) + regWireHook + regBlock.slice(regLastBrace);
    }

    code = code.slice(0, regStart) + regBlock + code.slice(regEnd);
  }

  // ============================================================================
  // B4. Requirements 5 & 6 — Renewal Quotation (Submit Renewal Quotation to Insurer + Policies & Renewal Schedule)
  // ============================================================================
  {
    const renStart = code.indexOf('async function renderTxnRenewalQuotationView(container) {');
    const renEnd = code.indexOf('async function renderTxnEndorsementView(container) {', renStart);
    if (renStart === -1 || renEnd === -1) {
      console.error('ERROR: Could not locate renderTxnRenewalQuotationView boundaries.');
      process.exit(1);
    }
    let renBlock = code.slice(renStart, renEnd);

    if (!renBlock.includes('id="renewalSubmitYearFilter"')) {
      // Carry marketing, agent, endors, renewal_source into renewalPolicyMap
      renBlock = renBlock.replace(
        'source_quotation: rec,',
        `source_quotation: rec,
      marketing_id: rec.marketing_id || null,
      marketing_name: rec.marketing_name || '',
      agent_id: rec.agent_id || null,
      agent_name: rec.agent_name || '',
      endors: rec.endors || '',
      renewal_source_id: rec.renewal_source_id || null,
      renewal_source_reg_no: rec.renewal_source_reg_no || '',`
      );

      // Apply 4 uniform filters to top table (v207ActiveSubmitRows) and bottom table (v206ScheduleRows)
      renBlock = renBlock.replace(
        'const v207ActiveSubmitRows = v206SubmitRows.filter((pol) => !pol.has_renewal_draft);',
        `const v209RenCusts = Array.isArray(lookups?.customers) ? lookups.customers : [];
  const v209SubmitOpts = extractTxnFilterOptions(v206SubmitRows, v209RenCusts);
  const v209SchedOpts = extractTxnFilterOptions(v206ScheduleRows, v209RenCusts);
  const v207ActiveSubmitRows = filterTxnRecordsUniform(
    v206SubmitRows.filter((pol) => !pol.has_renewal_draft),
    v209RenCusts,
    {
      search: renewalSubmitSearchV209,
      year: renewalSubmitYearFilter,
      marketing: renewalSubmitMarketingFilter,
      agent: renewalSubmitAgentFilter,
      type: renewalSubmitTypeFilter,
    }
  );
  const v209FilteredScheduleSource = filterTxnRecordsUniform(
    v206ScheduleRows,
    v209RenCusts,
    {
      search: renewalSchedSearchV209,
      year: renewalSchedYearFilter,
      marketing: renewalSchedMarketingFilter,
      agent: renewalSchedAgentFilter,
      type: renewalSchedTypeFilter,
    }
  );`
      );

      // Route bottom table filter through v209FilteredScheduleSource
      renBlock = renBlock.replace(/v206ScheduleRows\.filter\(/g, 'v209FilteredScheduleSource.filter(');

      // Insert uniform toolbar above Top Table (Submit Renewal Quotation to Insurer)
      const topTblAnchor = '<table class="min-w-full divide-y divide-gray-200 text-xs">';
      const topToolbar = `\${buildUniformTxnToolbarHtml({
        toolbarId: 'renewalSubmitUniformToolbar',
        searchId: 'renewalSubmitSearchInput',
        clearId: 'renewalSubmitSearchClear',
        searchVal: renewalSubmitSearchV209,
        yearId: 'renewalSubmitYearFilter',
        yearVal: renewalSubmitYearFilter,
        yearOptions: v209SubmitOpts.years,
        marketingId: 'renewalSubmitMarketingFilter',
        marketingVal: renewalSubmitMarketingFilter,
        marketingOptions: v209SubmitOpts.marketings,
        agentId: 'renewalSubmitAgentFilter',
        agentVal: renewalSubmitAgentFilter,
        agentOptions: v209SubmitOpts.agents,
        typeId: 'renewalSubmitTypeFilter',
        typeVal: renewalSubmitTypeFilter,
      })}
          `;
      if (renBlock.includes(topTblAnchor)) {
        renBlock = renBlock.replace(topTblAnchor, topToolbar + topTblAnchor);
      }

      // Insert uniform toolbar above Bottom Table (Policies & Renewal Schedule)
      const botTblAnchor = '<table class="min-w-full divide-y divide-gray-200 text-sm">';
      const botToolbar = `\${buildUniformTxnToolbarHtml({
        toolbarId: 'renewalSchedUniformToolbar',
        searchId: 'renewalSchedSearchInput',
        clearId: 'renewalSchedSearchClear',
        searchVal: renewalSchedSearchV209,
        yearId: 'renewalSchedYearFilter',
        yearVal: renewalSchedYearFilter,
        yearOptions: v209SchedOpts.years,
        marketingId: 'renewalSchedMarketingFilter',
        marketingVal: renewalSchedMarketingFilter,
        marketingOptions: v209SchedOpts.marketings,
        agentId: 'renewalSchedAgentFilter',
        agentVal: renewalSchedAgentFilter,
        agentOptions: v209SchedOpts.agents,
        typeId: 'renewalSchedTypeFilter',
        typeVal: renewalSchedTypeFilter,
      })}
        `;
      if (renBlock.includes(botTblAnchor)) {
        renBlock = renBlock.replace(botTblAnchor, botToolbar + botTblAnchor);
      }

      // Wire listeners for both Renewal tables
      const renLastBrace = renBlock.lastIndexOf('}');
      const renWireHook = `
  // v2.09 Uniform search & 4-filter listeners for both Renewal Quotation tables
  (() => {
    const bindInput = (id, clearId, setter, pageReset) => {
      const el = document.getElementById(id);
      if (el) {
        let t = null;
        el.addEventListener('input', () => {
          clearTimeout(t);
          t = setTimeout(() => { setter(el.value); pageReset(); renderTxnRenewalQuotationView(container); }, 250);
        });
      }
      document.getElementById(clearId)?.addEventListener('click', () => {
        setter(''); pageReset(); renderTxnRenewalQuotationView(container);
      });
    };
    bindInput('renewalSubmitSearchInput', 'renewalSubmitSearchClear', (v) => { renewalSubmitSearchV209 = v; }, () => { if (typeof renewalPlacementPage !== 'undefined') renewalPlacementPage = 1; });
    bindInput('renewalSchedSearchInput', 'renewalSchedSearchClear', (v) => { renewalSchedSearchV209 = v; }, () => { if (typeof renewalSchedulePage !== 'undefined') renewalSchedulePage = 1; });

    document.getElementById('renewalSubmitYearFilter')?.addEventListener('change', (e) => { renewalSubmitYearFilter = e.target.value; if (typeof renewalPlacementPage !== 'undefined') renewalPlacementPage = 1; renderTxnRenewalQuotationView(container); });
    document.getElementById('renewalSubmitMarketingFilter')?.addEventListener('change', (e) => { renewalSubmitMarketingFilter = e.target.value; if (typeof renewalPlacementPage !== 'undefined') renewalPlacementPage = 1; renderTxnRenewalQuotationView(container); });
    document.getElementById('renewalSubmitAgentFilter')?.addEventListener('change', (e) => { renewalSubmitAgentFilter = e.target.value; if (typeof renewalPlacementPage !== 'undefined') renewalPlacementPage = 1; renderTxnRenewalQuotationView(container); });
    document.getElementById('renewalSubmitTypeFilter')?.addEventListener('change', (e) => { renewalSubmitTypeFilter = e.target.value; if (typeof renewalPlacementPage !== 'undefined') renewalPlacementPage = 1; renderTxnRenewalQuotationView(container); });

    document.getElementById('renewalSchedYearFilter')?.addEventListener('change', (e) => { renewalSchedYearFilter = e.target.value; if (typeof renewalSchedulePage !== 'undefined') renewalSchedulePage = 1; renderTxnRenewalQuotationView(container); });
    document.getElementById('renewalSchedMarketingFilter')?.addEventListener('change', (e) => { renewalSchedMarketingFilter = e.target.value; if (typeof renewalSchedulePage !== 'undefined') renewalSchedulePage = 1; renderTxnRenewalQuotationView(container); });
    document.getElementById('renewalSchedAgentFilter')?.addEventListener('change', (e) => { renewalSchedAgentFilter = e.target.value; if (typeof renewalSchedulePage !== 'undefined') renewalSchedulePage = 1; renderTxnRenewalQuotationView(container); });
    document.getElementById('renewalSchedTypeFilter')?.addEventListener('change', (e) => { renewalSchedTypeFilter = e.target.value; if (typeof renewalSchedulePage !== 'undefined') renewalSchedulePage = 1; renderTxnRenewalQuotationView(container); });
  })();
`;
      renBlock = renBlock.slice(0, renLastBrace) + renWireHook + renBlock.slice(renLastBrace);
    }

    code = code.slice(0, renStart) + renBlock + code.slice(renEnd);
  }

  // ============================================================================
  // B5. Requirement 7 — Transactions -> Closed Quotation (#closedQuotationTable)
  //     Uniform Search + 4 Filters (independent from Dual Pie Chart) + 10-row Pagination
  // ============================================================================
  {
    const clStart = code.indexOf('async function renderTxnClosedQuotationView(container) {');
    const clEnd = code.indexOf('async function renderTxnDeletedQuotationView(container) {', clStart);
    if (clStart === -1 || clEnd === -1) {
      console.error('ERROR: Could not locate renderTxnClosedQuotationView boundaries.');
      process.exit(1);
    }
    let clBlock = code.slice(clStart, clEnd);

    if (!clBlock.includes('id="closedTableYearFilter"')) {
      const sliceMatch = clBlock.match(/const\s+pageRows\s*=\s*([a-zA-Z_$][\w$]*)\.slice\(/);
      if (sliceMatch) {
        const srcArrVar = sliceMatch[1];
        const filterSnippet = `  const v209ClosedTableCusts = Array.isArray(lookups?.customers) ? lookups.customers : [];
  const v209ClosedTableOpts = extractTxnFilterOptions(${srcArrVar}, v209ClosedTableCusts);
  const v209FilteredClosedRows = filterTxnRecordsUniform(${srcArrVar}, v209ClosedTableCusts, {
    search: closedTableSearch,
    year: closedTableYearFilter,
    marketing: closedTableMarketingFilter,
    agent: closedTableAgentFilter,
    type: closedTableTypeFilter,
  });
  const v209ClosedTotalPages = Math.max(Math.ceil(v209FilteredClosedRows.length / 10), 1);
  if (typeof closedQuotationPage !== 'undefined' && closedQuotationPage > v209ClosedTotalPages) closedQuotationPage = v209ClosedTotalPages;
  const pageRows = v209FilteredClosedRows.slice(((typeof closedQuotationPage !== 'undefined' ? closedQuotationPage : 1) - 1) * 10, (typeof closedQuotationPage !== 'undefined' ? closedQuotationPage : 1) * 10);`;

        clBlock = clBlock.replace(
          new RegExp(`const\\s+pageRows\\s*=\\s*${srcArrVar}\\.slice\\([^;]+;`),
          filterSnippet
        );
      }

      const clTblAnchor = '<table id="closedQuotationTable"';
      const clToolbar = `\${buildUniformTxnToolbarHtml({
        toolbarId: 'closedTableUniformToolbar',
        searchId: 'closedTableSearchInput',
        clearId: 'closedTableSearchClear',
        searchVal: closedTableSearch,
        yearId: 'closedTableYearFilter',
        yearVal: closedTableYearFilter,
        yearOptions: v209ClosedTableOpts.years,
        marketingId: 'closedTableMarketingFilter',
        marketingVal: closedTableMarketingFilter,
        marketingOptions: v209ClosedTableOpts.marketings,
        agentId: 'closedTableAgentFilter',
        agentVal: closedTableAgentFilter,
        agentOptions: v209ClosedTableOpts.agents,
        typeId: 'closedTableTypeFilter',
        typeVal: closedTableTypeFilter,
      })}
      `;
      if (clBlock.includes(clTblAnchor)) {
        clBlock = clBlock.replace(clTblAnchor, clToolbar + clTblAnchor);
      }

      const clLastBrace = clBlock.lastIndexOf('}');
      const clWireHook = `
  // v2.09 Uniform search & 4-filter listeners for Closed Quotation table (independent of pie charts)
  (() => {
    const sEl = document.getElementById('closedTableSearchInput');
    if (sEl) {
      let t = null;
      sEl.addEventListener('input', () => {
        clearTimeout(t);
        t = setTimeout(() => { closedTableSearch = sEl.value; if (typeof closedQuotationPage !== 'undefined') closedQuotationPage = 1; renderTxnClosedQuotationView(container); }, 250);
      });
    }
    document.getElementById('closedTableSearchClear')?.addEventListener('click', () => { closedTableSearch = ''; if (typeof closedQuotationPage !== 'undefined') closedQuotationPage = 1; renderTxnClosedQuotationView(container); });
    document.getElementById('closedTableYearFilter')?.addEventListener('change', (e) => { closedTableYearFilter = e.target.value; if (typeof closedQuotationPage !== 'undefined') closedQuotationPage = 1; renderTxnClosedQuotationView(container); });
    document.getElementById('closedTableMarketingFilter')?.addEventListener('change', (e) => { closedTableMarketingFilter = e.target.value; if (typeof closedQuotationPage !== 'undefined') closedQuotationPage = 1; renderTxnClosedQuotationView(container); });
    document.getElementById('closedTableAgentFilter')?.addEventListener('change', (e) => { closedTableAgentFilter = e.target.value; if (typeof closedQuotationPage !== 'undefined') closedQuotationPage = 1; renderTxnClosedQuotationView(container); });
    document.getElementById('closedTableTypeFilter')?.addEventListener('change', (e) => { closedTableTypeFilter = e.target.value; if (typeof closedQuotationPage !== 'undefined') closedQuotationPage = 1; renderTxnClosedQuotationView(container); });
  })();
`;
      clBlock = clBlock.slice(0, clLastBrace) + clWireHook + clBlock.slice(clLastBrace);
    }

    code = code.slice(0, clStart) + clBlock + code.slice(clEnd);
  }

  // ============================================================================
  // B6. Requirement 8 — Transactions -> Deleted Quotation (#deletedQuotationTable)
  //     Uniform Search + 4 Filters + 10-row Pagination
  // ============================================================================
  {
    const delStart = code.indexOf('async function renderTxnDeletedQuotationView(container) {');
    const delEnd = code.indexOf('let rollbackQuotationPage = 1;', delStart);
    if (delStart === -1 || delEnd === -1) {
      console.error('ERROR: Could not locate renderTxnDeletedQuotationView boundaries.');
      process.exit(1);
    }
    let delBlock = code.slice(delStart, delEnd);

    if (!delBlock.includes('id="deletedTableYearFilter"')) {
      const sliceMatch = delBlock.match(/const\s+pageRows\s*=\s*([a-zA-Z_$][\w$]*)\.slice\(/);
      if (sliceMatch) {
        const srcArrVar = sliceMatch[1];
        const filterSnippet = `  const v209DelCusts = Array.isArray(lookups?.customers) ? lookups.customers : [];
  const v209DelOpts = extractTxnFilterOptions(${srcArrVar}, v209DelCusts);
  const v209FilteredDeletedRows = filterTxnRecordsUniform(${srcArrVar}, v209DelCusts, {
    search: deletedTableSearch,
    year: deletedTableYearFilter,
    marketing: deletedTableMarketingFilter,
    agent: deletedTableAgentFilter,
    type: deletedTableTypeFilter,
  });
  const v209DelTotalPages = Math.max(Math.ceil(v209FilteredDeletedRows.length / 10), 1);
  if (typeof deletedQuotationPage !== 'undefined' && deletedQuotationPage > v209DelTotalPages) deletedQuotationPage = v209DelTotalPages;
  const pageRows = v209FilteredDeletedRows.slice(((typeof deletedQuotationPage !== 'undefined' ? deletedQuotationPage : 1) - 1) * 10, (typeof deletedQuotationPage !== 'undefined' ? deletedQuotationPage : 1) * 10);`;

        delBlock = delBlock.replace(
          new RegExp(`const\\s+pageRows\\s*=\\s*${srcArrVar}\\.slice\\([^;]+;`),
          filterSnippet
        );
      }

      const delTblAnchor = '<table class="min-w-full divide-y divide-gray-200 text-sm" id="deletedQuotationTable">';
      const delToolbar = `\${buildUniformTxnToolbarHtml({
        toolbarId: 'deletedTableUniformToolbar',
        searchId: 'deletedTableSearchInput',
        clearId: 'deletedTableSearchClear',
        searchVal: deletedTableSearch,
        yearId: 'deletedTableYearFilter',
        yearVal: deletedTableYearFilter,
        yearOptions: v209DelOpts.years,
        marketingId: 'deletedTableMarketingFilter',
        marketingVal: deletedTableMarketingFilter,
        marketingOptions: v209DelOpts.marketings,
        agentId: 'deletedTableAgentFilter',
        agentVal: deletedTableAgentFilter,
        agentOptions: v209DelOpts.agents,
        typeId: 'deletedTableTypeFilter',
        typeVal: deletedTableTypeFilter,
      })}
      `;
      if (delBlock.includes(delTblAnchor)) {
        delBlock = delBlock.replace(delTblAnchor, delToolbar + delTblAnchor);
      }

      const delLastBrace = delBlock.lastIndexOf('}');
      const delWireHook = `
  // v2.09 Uniform search & 4-filter listeners for Deleted Quotation table
  (() => {
    const sEl = document.getElementById('deletedTableSearchInput');
    if (sEl) {
      let t = null;
      sEl.addEventListener('input', () => {
        clearTimeout(t);
        t = setTimeout(() => { deletedTableSearch = sEl.value; if (typeof deletedQuotationPage !== 'undefined') deletedQuotationPage = 1; renderTxnDeletedQuotationView(container); }, 250);
      });
    }
    document.getElementById('deletedTableSearchClear')?.addEventListener('click', () => { deletedTableSearch = ''; if (typeof deletedQuotationPage !== 'undefined') deletedQuotationPage = 1; renderTxnDeletedQuotationView(container); });
    document.getElementById('deletedTableYearFilter')?.addEventListener('change', (e) => { deletedTableYearFilter = e.target.value; if (typeof deletedQuotationPage !== 'undefined') deletedQuotationPage = 1; renderTxnDeletedQuotationView(container); });
    document.getElementById('deletedTableMarketingFilter')?.addEventListener('change', (e) => { deletedTableMarketingFilter = e.target.value; if (typeof deletedQuotationPage !== 'undefined') deletedQuotationPage = 1; renderTxnDeletedQuotationView(container); });
    document.getElementById('deletedTableAgentFilter')?.addEventListener('change', (e) => { deletedTableAgentFilter = e.target.value; if (typeof deletedQuotationPage !== 'undefined') deletedQuotationPage = 1; renderTxnDeletedQuotationView(container); });
    document.getElementById('deletedTableTypeFilter')?.addEventListener('change', (e) => { deletedTableTypeFilter = e.target.value; if (typeof deletedQuotationPage !== 'undefined') deletedQuotationPage = 1; renderTxnDeletedQuotationView(container); });
  })();
`;
      delBlock = delBlock.slice(0, delLastBrace) + delWireHook + delBlock.slice(delLastBrace);
    }

    code = code.slice(0, delStart) + delBlock + code.slice(delEnd);
  }

  writeWithBackup(appPath, original, usesCrlf, code);

  // Immediate verification
  const verify = fs.readFileSync(appPath, 'utf8');
  const rbSlice = verify.slice(
    verify.indexOf('async function renderTxnRollbackView(container) {'),
    verify.indexOf('async function renderTxnInvoiceView(container) {')
  );
  const mustHave = [
    'id="txnQueryYearFilter"',
    'id="txnClosedQueryYearFilter"',
    'id="quotListYearFilter"',
    "yearId: 'renewalSubmitYearFilter'",
    "yearId: 'renewalSchedYearFilter'",
    "yearId: 'closedTableYearFilter'",
    "yearId: 'deletedTableYearFilter'",
  ];
  for (const m of mustHave) {
    if (!verify.includes(m)) {
      console.error('ERROR: Verification failed for:', m);
      process.exit(1);
    }
  }
  if (rbSlice.includes('Transaction Audit & Reversal Log')) {
    console.error('ERROR: Transaction Audit & Reversal Log was not removed from Rollback view.');
    process.exit(1);
  }
  console.log(`SUCCESS: Applied v2.09 uniform filters (Year, Marketing, Agent, Type), 10-row paging, and Rollback log removal in frontend/js/app.js (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v209).`);
}
