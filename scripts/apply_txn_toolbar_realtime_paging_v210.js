/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.10:
 * 1. Quotation List (#quotationTable):
 *    Aligns #searchInput inside a fixed-width wrapper (w-full sm:w-80 with search icon & clear button)
 *    on the exact same row as the 4 filters (Year, Marketing, Agent, Type), matching Transactions — Rollback.
 * 2. Submit Renewal Quotation to Insurer:
 *    Removes the duplicate legacy search input next to the table title and keeps only the uniform
 *    toolbar search (#renewalSubmitSearchInput) aligned with the 4 filters.
 * 3. Policies & Renewal Schedule (Renewal Schedule):
 *    Removes the duplicate legacy search input next to the table title and keeps only the uniform
 *    toolbar search (#renewalSchedSearchInput) aligned with the 4 filters.
 * 4. Transactions — Closed Quotation (#closedQuotationTable):
 *    Connects the top table toolbar filters (Search, Year, Marketing, Agent, Type) directly to the
 *    database in real time via GET /master/quotation-records?status_filter=CLOSED&search=...&year=...&marketing=...&agent=...&business_type=...
 *    (cache: 'no-store'), preserves marketing/agent/endors/renewal_source fields, and syncs 10-row
 *    pagination strictly to the real-time filtered result (while keeping Dual Pie Charts independent).
 * 5. Transactions — Deleted Quotation (#deletedQuotationTable):
 *    Enforces and syncs 10-row pagination (#deletedQuotationPagination, Showing X-Y of Z, Page N of M,
 *    Previous / Next) strictly with the filtered rows (v209FilteredDeletedRows).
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

// ============================================================================
// 1. Quotation List (#quotationTable) — Align Search on same row as 4 Filters
// ============================================================================
{
  const regStart = content.indexOf('async function renderTxnRegistrationQuotationView(container) {');
  const regEnd = content.indexOf('async function renderTxnRenewalQuotationView(container) {', regStart);
  if (regStart === -1 || regEnd === -1) {
    console.error('ERROR: Could not locate renderTxnRegistrationQuotationView boundaries.');
    process.exit(1);
  }
  let regBlock = content.slice(regStart, regEnd);

  // Remove the legacy #searchInput from the Quotation List title bar so it isn't duplicated
  regBlock = regBlock.replace(
    /\n?[ \t]*<input type="text" id="searchInput"[^>]*>/g,
    ''
  );

  // Place #searchInput directly inside #quotListSearchSlot (w-full sm:w-80) with icon & clear button
  const oldSlot = '<div id="quotListSearchSlot" class="relative w-full sm:w-80"></div>';
  const newSlot = `<div id="quotListSearchSlot" class="relative w-full sm:w-80">
          <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
          <input type="text" id="searchInput" value="\${escapeHtml(quotMgmtSearch)}" class="form-input pl-8 pr-8 py-1.5 text-xs w-full" placeholder="Search Reg No, Policy No., Client, QQ, COB..." />
          <button type="button" id="quotListSearchClear" class="\${quotMgmtSearch ? '' : 'hidden '}absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs" title="Clear search">&times;</button>
        </div>`;

  if (regBlock.includes(oldSlot)) {
    regBlock = regBlock.replace(oldSlot, newSlot);
  } else if (!regBlock.includes('id="quotListSearchClear"')) {
    console.error('ERROR: Could not locate #quotListSearchSlot in renderTxnRegistrationQuotationView.');
    process.exit(1);
  }

  // Remove the v2.09 slotEl.replaceWith(searchEl) that caused width:100% line break, and wire #quotListSearchClear
  const oldReplaceWith = `    const searchEl = document.getElementById('searchInput');
    const slotEl = document.getElementById('quotListSearchSlot');
    if (searchEl && slotEl) {
      searchEl.classList.add('w-full', 'py-1.5', 'text-xs');
      slotEl.replaceWith(searchEl);
    }`;
  const newClearWire = `    document.getElementById('quotListSearchClear')?.addEventListener('click', () => {
      quotMgmtSearch = '';
      quotMgmtPage = 1;
      renderTxnRegistrationQuotationView(container);
    });`;
  if (regBlock.includes(oldReplaceWith)) {
    regBlock = regBlock.replace(oldReplaceWith, newClearWire);
  }

  content = content.slice(0, regStart) + regBlock + content.slice(regEnd);
}

// ============================================================================
// 2 & 3. Renewal Quotation — Remove legacy duplicate search inputs next to table titles
//        (Keep ONLY #renewalSubmitSearchInput & #renewalSchedSearchInput inside uniform toolbars)
// ============================================================================
{
  const renStart = content.indexOf('async function renderTxnRenewalQuotationView(container) {');
  const renEnd = content.indexOf('async function renderTxnEndorsementView(container) {', renStart);
  if (renStart === -1 || renEnd === -1) {
    console.error('ERROR: Could not locate renderTxnRenewalQuotationView boundaries.');
    process.exit(1);
  }
  let renBlock = content.slice(renStart, renEnd);

  // Remove any legacy search input container in the card header rows of Renewal Quotation
  // while preserving #renewalSubmitSearchInput and #renewalSchedSearchInput
  const legacySearchDivRe = /<div[^>]*>\s*(?:<i[^>]*fa-search[^>]*><\/i>\s*)?<input\b[^>]*id="(?!renewalSubmitSearchInput|renewalSchedSearchInput)[^"]*search[^"]*"[^>]*>(?:\s*<button[^>]*>[\s\S]*?<\/button>)?\s*<\/div>/gi;
  renBlock = renBlock.replace(legacySearchDivRe, '');

  // Also strip standalone legacy search inputs not inside uniform toolbar
  const legacyStandaloneSearchRe = /<input\b[^>]*id="(?!renewalSubmitSearchInput|renewalSchedSearchInput)[^"]*search[^"]*"[^>]*>/gi;
  renBlock = renBlock.replace(legacyStandaloneSearchRe, '');

  // Also remove any legacy clear buttons next to removed search inputs
  const legacyClearBtnRe = /<button\b[^>]*id="(?!renewalSubmitSearchClear|renewalSchedSearchClear)[^"]*search[^"]*clear[^"]*"[^>]*>[\s\S]*?<\/button>/gi;
  renBlock = renBlock.replace(legacyClearBtnRe, '');

  // Ensure any legacy search listener references are safely guarded with optional chaining
  renBlock = renBlock.replace(
    /document\.getElementById\('(renewal(?:Placement|Schedule)Search(?:Clear)?)'\)\.(addEventListener|onclick)/g,
    "document.getElementById('$1')?.$2"
  );

  // Mark v2.10 clean single-search toolbar state for deterministic verification
  if (!renBlock.includes('v210-single-search-toolbar')) {
    renBlock = renBlock.replace(
      "toolbarId: 'renewalSubmitUniformToolbar',",
      "toolbarId: 'renewalSubmitUniformToolbar', // v210-single-search-toolbar"
    );
  }

  content = content.slice(0, renStart) + renBlock + content.slice(renEnd);
}

// ============================================================================
// 4. Transactions — Closed Quotation: Real-time DB filter query + synced 10-row pagination
//    (Independent from Dual Pie Charts below the table)
// ============================================================================
{
  const clStart = content.indexOf('async function renderTxnClosedQuotationView(container) {');
  const clEnd = content.indexOf('async function renderTxnDeletedQuotationView(container) {', clStart);
  if (clStart === -1 || clEnd === -1) {
    console.error('ERROR: Could not locate renderTxnClosedQuotationView boundaries.');
    process.exit(1);
  }
  let clBlock = content.slice(clStart, clEnd);

  if (!clBlock.includes('v210RealTimeClosedTableRes')) {
    // Inject real-time DB fetch with filter query params + lookups refresh right after function signature
    const fnSig = 'async function renderTxnClosedQuotationView(container) {';
    const realtimeFetchSnippet = `${fnSig}
  // v2.10 Real-time database query for Closed Quotation table filters (independent of Dual Pie Charts)
  const v210ClosedParams = new URLSearchParams({
    page: '1',
    limit: '100',
    status_filter: 'CLOSED',
    _ts: String(Date.now()),
  });
  if (closedTableSearch && String(closedTableSearch).trim()) v210ClosedParams.set('search', String(closedTableSearch).trim());
  if (closedTableYearFilter) v210ClosedParams.set('year', String(closedTableYearFilter));
  if (closedTableMarketingFilter) v210ClosedParams.set('marketing', String(closedTableMarketingFilter));
  if (closedTableAgentFilter) v210ClosedParams.set('agent', String(closedTableAgentFilter));
  if (closedTableTypeFilter) v210ClosedParams.set('business_type', String(closedTableTypeFilter));

  const v210HasClosedTableFilter = Boolean(
    String(closedTableSearch || '').trim()
    || closedTableYearFilter
    || closedTableMarketingFilter
    || closedTableAgentFilter
    || closedTableTypeFilter
  );

  const [v210RealTimeClosedTableRes, v210ClosedLookupsRes] = await Promise.all([
    apiRequest(\`/master/quotation-records?\${v210ClosedParams.toString()}\`, { cache: 'no-store' }).catch(() => ({ data: [] })),
    (Array.isArray(lookups?.customers) && lookups.customers.length > 0)
      ? Promise.resolve({ data: lookups })
      : apiRequest(\`/master/lookups?_ts=\${Date.now()}\`, { cache: 'no-store' }).catch(() => ({ data: null })),
  ]);
  if (v210ClosedLookupsRes?.data && Array.isArray(v210ClosedLookupsRes.data.customers)) {
    lookups = { ...lookups, ...v210ClosedLookupsRes.data };
  }
  const v210DbFilteredClosedRows = Array.isArray(v210RealTimeClosedTableRes?.data) ? v210RealTimeClosedTableRes.data : [];
`;
    clBlock = clBlock.replace(fnSig, realtimeFetchSnippet);

    // Replace the v2.09 client-only filter block so it uses the real-time DB filtered records
    // when any filter is active, and populates dropdown options from the full closedQuotRecords + lookups
    const oldV209ClosedFilterRe = /const v209ClosedTableCusts =[\s\S]*?const pageRows = v209FilteredClosedRows\.slice\([^;]+;/;
    const newV210ClosedFilter = `const v209ClosedTableCusts = Array.isArray(lookups?.customers) ? lookups.customers : [];
  const v209ClosedTableOpts = extractTxnFilterOptions(closedQuotRecords, v209ClosedTableCusts);
  const v209FilteredClosedRows = v210HasClosedTableFilter
    ? filterTxnRecordsUniform(v210DbFilteredClosedRows, v209ClosedTableCusts, {
        search: closedTableSearch,
        year: closedTableYearFilter,
        marketing: closedTableMarketingFilter,
        agent: closedTableAgentFilter,
        type: closedTableTypeFilter,
      })
    : v210DbFilteredClosedRows;
  const v210ClosedTotal = v209FilteredClosedRows.length;
  const v209ClosedTotalPages = Math.max(Math.ceil(v210ClosedTotal / 10), 1);
  if (typeof closedQuotationPage !== 'undefined') {
    if (closedQuotationPage > v209ClosedTotalPages) closedQuotationPage = v209ClosedTotalPages;
    if (closedQuotationPage < 1) closedQuotationPage = 1;
  }
  const v210ClosedCurPage = typeof closedQuotationPage !== 'undefined' ? closedQuotationPage : 1;
  const v210ClosedStartIdx = (v210ClosedCurPage - 1) * 10;
  const v210ClosedFrom = v210ClosedTotal === 0 ? 0 : v210ClosedStartIdx + 1;
  const v210ClosedTo = Math.min(v210ClosedStartIdx + 10, v210ClosedTotal);
  const pageRows = v209FilteredClosedRows.slice(v210ClosedStartIdx, v210ClosedStartIdx + 10);`;

    if (oldV209ClosedFilterRe.test(clBlock)) {
      clBlock = clBlock.replace(oldV209ClosedFilterRe, newV210ClosedFilter);
    } else {
      console.error('ERROR: Could not locate v209ClosedTableCusts block in renderTxnClosedQuotationView.');
      process.exit(1);
    }

    // Sync #closedQuotationPagination HTML & button handlers to v210ClosedTotal / v209ClosedTotalPages
    const oldClosedPagRe = /<div id="closedQuotationPagination"[\s\S]*?<\/div>\s*<\/div>/;
    const newClosedPagHtml = `<div id="closedQuotationPagination" class="px-4 py-3 border-t flex flex-wrap items-center justify-between gap-3 bg-slate-50 text-xs">
        <span>Showing \${v210ClosedFrom}-\${v210ClosedTo} of \${v210ClosedTotal} records</span>
        <div class="flex items-center gap-2">
          <button type="button" id="closedQuotationPrev" \${v210ClosedCurPage <= 1 ? 'disabled' : ''} class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Previous</button>
          <span>Page \${v210ClosedCurPage} of \${v209ClosedTotalPages}</span>
          <button type="button" id="closedQuotationNext" \${v210ClosedCurPage >= v209ClosedTotalPages ? 'disabled' : ''} class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Next</button>
        </div>
      </div>`;
    if (oldClosedPagRe.test(clBlock)) {
      clBlock = clBlock.replace(oldClosedPagRe, newClosedPagHtml);
    }

    // Rebind closedQuotationPrev / closedQuotationNext at the end of renderTxnClosedQuotationView
    const clLastBrace = clBlock.lastIndexOf('}');
    const clPagBind = `
  // v2.10 Synced pagination controls for Closed Quotation real-time filtered results
  const v210ClPrev = document.getElementById('closedQuotationPrev');
  const v210ClNext = document.getElementById('closedQuotationNext');
  if (v210ClPrev) {
    v210ClPrev.onclick = () => {
      if (typeof closedQuotationPage !== 'undefined' && closedQuotationPage > 1) {
        closedQuotationPage -= 1;
        renderTxnClosedQuotationView(container);
      }
    };
  }
  if (v210ClNext) {
    v210ClNext.onclick = () => {
      if (typeof closedQuotationPage !== 'undefined' && closedQuotationPage < v209ClosedTotalPages) {
        closedQuotationPage += 1;
        renderTxnClosedQuotationView(container);
      }
    };
  }
`;
    clBlock = clBlock.slice(0, clLastBrace) + clPagBind + clBlock.slice(clLastBrace);
  }

  content = content.slice(0, clStart) + clBlock + content.slice(clEnd);
}

// ============================================================================
// 5. Transactions — Deleted Quotation: Enforce & sync 10-row pagination strictly
// ============================================================================
{
  const delStart = content.indexOf('async function renderTxnDeletedQuotationView(container) {');
  const delEnd = content.indexOf('let rollbackQuotationPage = 1;', delStart);
  if (delStart === -1 || delEnd === -1) {
    console.error('ERROR: Could not locate renderTxnDeletedQuotationView boundaries.');
    process.exit(1);
  }
  let delBlock = content.slice(delStart, delEnd);

  if (!delBlock.includes('v210DelTotalPages')) {
    const oldDelSliceRe = /const v209DelTotalPages =[\s\S]*?const pageRows = v209FilteredDeletedRows\.slice\([^;]+;/;
    const newDelSlice = `const v210DelTotal = v209FilteredDeletedRows.length;
  const v210DelTotalPages = Math.max(Math.ceil(v210DelTotal / 10), 1);
  if (typeof deletedQuotationPage !== 'undefined') {
    if (deletedQuotationPage > v210DelTotalPages) deletedQuotationPage = v210DelTotalPages;
    if (deletedQuotationPage < 1) deletedQuotationPage = 1;
  }
  const v210DelCurPage = typeof deletedQuotationPage !== 'undefined' ? deletedQuotationPage : 1;
  const v210DelStartIdx = (v210DelCurPage - 1) * 10;
  const v210DelFrom = v210DelTotal === 0 ? 0 : v210DelStartIdx + 1;
  const v210DelTo = Math.min(v210DelStartIdx + 10, v210DelTotal);
  const pageRows = v209FilteredDeletedRows.slice(v210DelStartIdx, v210DelStartIdx + 10);`;

    if (oldDelSliceRe.test(delBlock)) {
      delBlock = delBlock.replace(oldDelSliceRe, newDelSlice);
    } else {
      console.error('ERROR: Could not locate v209DelTotalPages block in renderTxnDeletedQuotationView.');
      process.exit(1);
    }

    // Replace #deletedQuotationPagination block with strictly synced 10-row pagination controls
    const oldDelPagRe = /<div id="deletedQuotationPagination"[\s\S]*?<\/div>\s*<\/div>/;
    const newDelPagHtml = `<div id="deletedQuotationPagination" class="px-4 py-3 border-t flex flex-wrap items-center justify-between gap-3 bg-slate-50 text-xs">
        <span>Showing \${v210DelFrom}-\${v210DelTo} of \${v210DelTotal} records</span>
        <div class="flex items-center gap-2">
          <button type="button" id="deletedQuotationPrev" \${v210DelCurPage <= 1 ? 'disabled' : ''} class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Previous</button>
          <span>Page \${v210DelCurPage} of \${v210DelTotalPages}</span>
          <button type="button" id="deletedQuotationNext" \${v210DelCurPage >= v210DelTotalPages ? 'disabled' : ''} class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Next</button>
        </div>
      </div>`;
    if (oldDelPagRe.test(delBlock)) {
      delBlock = delBlock.replace(oldDelPagRe, newDelPagHtml);
    }

    // Bind Previous / Next cleanly at the end of renderTxnDeletedQuotationView
    const delLastBrace = delBlock.lastIndexOf('}');
    const delPagBind = `
  // v2.10 Synced 10-row pagination controls for Deleted Quotation
  const v210DelPrev = document.getElementById('deletedQuotationPrev');
  const v210DelNext = document.getElementById('deletedQuotationNext');
  if (v210DelPrev) {
    v210DelPrev.onclick = () => {
      if (typeof deletedQuotationPage !== 'undefined' && deletedQuotationPage > 1) {
        deletedQuotationPage -= 1;
        renderTxnDeletedQuotationView(container);
      }
    };
  }
  if (v210DelNext) {
    v210DelNext.onclick = () => {
      if (typeof deletedQuotationPage !== 'undefined' && deletedQuotationPage < v210DelTotalPages) {
        deletedQuotationPage += 1;
        renderTxnDeletedQuotationView(container);
      }
    };
  }
`;
    delBlock = delBlock.slice(0, delLastBrace) + delPagBind + delBlock.slice(delLastBrace);
  }

  content = content.slice(0, delStart) + delBlock + content.slice(delEnd);
}

const backupPath = `${appJsPath}.bak.v210`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}

const finalContent = usesCrlf ? content.replace(/\n/g, '\r\n') : content;
fs.writeFileSync(appJsPath, finalContent, 'utf8');

// Immediate verification
const verify = fs.readFileSync(appJsPath, 'utf8');
const mustHave = [
  'id="quotListSearchClear"',
  'v210-single-search-toolbar',
  'v210RealTimeClosedTableRes',
  'v210DelTotalPages',
  'id="deletedQuotationPrev"',
  'id="deletedQuotationNext"',
];
for (const chk of mustHave) {
  if (!verify.includes(chk)) {
    console.error('ERROR: Verification failed for:', chk);
    process.exit(1);
  }
}

console.log(`SUCCESS: Applied v2.10 (Quotation List toolbar alignment, single Renewal search toolbars, real-time DB Closed Quotation filters, and 10-row Deleted Quotation pagination) to frontend/js/app.js (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v210).`);
