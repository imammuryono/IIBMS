/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.06:
 * 1. Transactions -> Queries -> Closed Quotations (Production Records) (#txnClosedQueryTable):
 *    Adds "No" before "Reg No" (10 cols: No | Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Status | Actions), colspan="10".
 * 2. Transactions -> Registration Quotation -> Quotation List (#quotationTable):
 *    Adds "No" before "Reg No" (11 cols: No | Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Quotation Late | Status | Actions), colspan="11".
 * 3. Transactions -> Renewal Quotation -> Top table:
 *    Renames "Ajukan Insurance Placement (Single / Co-Insurance)" to "Submit Renewal Quotation to Insurer",
 *    adds "No" before "Reg No", replaces "Quotation Late" with "Renewal Due" (no "(Closed)"), 11 cols.
 * 4. Transactions -> Renewal Quotation -> Bottom table (Policies & Renewal Schedule):
 *    Adds "No" before "Reg No", replaces "Quotation Late" with "Renewal Due" (no "(Closed)"), 11 cols, colspan="11".
 * 5. Renewal Due inclusive countdown & exclusive < 45 days split:
 *    - calculateRenewalDueDays(expiryDateStr, currentDate): inclusive of currentDate and expiryDate when not expired ((expiry - today) + 1); negative days when overdue.
 *    - Policies with Renewal Due < 45 days move exclusively to "Submit Renewal Quotation to Insurer" and are removed from "Policies & Renewal Schedule".
 * 6. Transactions -> Closed Quotation (#closedQuotationTable):
 *    Adds "No" before "Reg No" (10 cols: No | Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Status | Actions), colspan="10",
 *    and ensures the "Client" column displays ONLY the client name (strips any appended "QQ ...") so QQ Name is never duplicated.
 * 7. Syncs affected legacy unit tests (queries_closed_search_history_v174.test.js & renewal_schedule_v183.test.js).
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

function replaceBetween(source, startMarker, endMarker, replacement, label) {
  const sIdx = source.indexOf(startMarker);
  if (sIdx === -1) {
    console.error(`ERROR: Could not find start anchor for [${label}]`);
    process.exit(1);
  }
  const eIdx = source.indexOf(endMarker, sIdx);
  if (eIdx === -1) {
    console.error(`ERROR: Could not find end anchor for [${label}]`);
    process.exit(1);
  }
  return source.slice(0, sIdx) + replacement + source.slice(eIdx);
}

// ============================================================================
// 0. Insert Renewal Due helpers right before renderTxnRenewalQuotationView
// ============================================================================
const renewalHelpers = `function calculateRenewalDueDays(expiryDateStr, currentDate = new Date()) {
  const match = String(expiryDateStr || '').slice(0, 10).match(/^(\\d{4})-(\\d{2})-(\\d{2})$/);
  if (!match) return null;
  const now = currentDate instanceof Date ? currentDate : new Date(currentDate);
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const expiryUtc = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const diffDays = Math.round((expiryUtc - todayUtc) / 86400000);
  // Inclusive of both current date and expiry date when not yet lapsed
  return diffDays >= 0 ? diffDays + 1 : diffDays;
}

function formatRenewalDueText(dueDays) {
  if (dueDays === null || dueDays === undefined || Number.isNaN(Number(dueDays))) return '-';
  const n = Number(dueDays);
  if (n < 0) {
    const abs = Math.abs(n);
    return \`\${abs} \${abs === 1 ? 'day' : 'days'} overdue\`;
  }
  return \`\${n} \${n === 1 ? 'day' : 'days'} left\`;
}

function splitRenewalSchedulePolicies(policies = [], currentDate = new Date()) {
  const enriched = (Array.isArray(policies) ? policies : []).map((pol) => {
    const exp = pol.expiry_date || pol.conversion_to || pol.end_date || pol.due_date || null;
    const dueDays = calculateRenewalDueDays(exp, currentDate);
    return {
      ...pol,
      days_until_due: dueDays,
    };
  });
  const sortByDueAsc = (a, b) => {
    if (a.days_until_due === null && b.days_until_due === null) return 0;
    if (a.days_until_due === null) return 1;
    if (b.days_until_due === null) return -1;
    return a.days_until_due - b.days_until_due;
  };
  const submitToInsurerRows = enriched
    .filter((pol) => pol.days_until_due !== null && pol.days_until_due < 45)
    .sort(sortByDueAsc);
  const renewalScheduleRows = enriched
    .filter((pol) => pol.days_until_due === null || pol.days_until_due >= 45)
    .sort(sortByDueAsc);
  return { submitToInsurerRows, renewalScheduleRows };
}

`;

if (!content.includes('function calculateRenewalDueDays(')) {
  const renFnAnchor = 'async function renderTxnRenewalQuotationView(container) {';
  if (!content.includes(renFnAnchor)) {
    console.error('ERROR: Could not locate renderTxnRenewalQuotationView in frontend/js/app.js');
    process.exit(1);
  }
  content = content.replace(renFnAnchor, renewalHelpers + renFnAnchor);
}

// ============================================================================
// 1. Transactions -> Queries -> Closed Quotations (Production Records) (#txnClosedQueryTable)
//    10 cols: No | Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Status | Actions
// ============================================================================
const newTxnClosedQueryTable = `<table class="min-w-full divide-y divide-gray-200 text-xs" id="txnClosedQueryTable">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase whitespace-nowrap w-12">No</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase whitespace-nowrap">Reg No</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase whitespace-nowrap">Policy No.</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase whitespace-nowrap">Client</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase whitespace-nowrap">QQ Name</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase whitespace-nowrap">COB</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase whitespace-nowrap">Inception date</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase whitespace-nowrap">Expiry date</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase whitespace-nowrap">Status</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200" id="txnClosedQueryBody">
            \${closedQuotRecords.length === 0 ? \`<tr><td colspan="10" class="px-4 py-6 text-center text-gray-400">No closed quotations recorded as production yet.</td></tr>\` : closedQuotRecords.map((cq, idx) => {
              const qqDisplay = String(cq.client_qq || '').trim() || '-';
              const incDisplay = cq.inception_date ? String(cq.inception_date).slice(0, 10) : '-';
              const expDisplay = (cq.expiry_date || cq.conversion_to) ? String(cq.expiry_date || cq.conversion_to).slice(0, 10) : '-';
              return \`
              <tr class="hover:bg-slate-50 txn-closed-query-row" data-search="\${escapeHtml(\`\${cq.reg_no} \${cq.policy_no || ''} \${cq.client_name || ''} \${cq.client_qq || ''} \${cq.cob_name || ''} \${cq.cob_code || ''} \${cq.dn_number || ''} \${cq.cn_number || ''}\`).toLowerCase()}">
                <td class="px-4 py-3 text-slate-500 tabular-nums txn-closed-query-no">\${idx + 1}</td>
                <td class="px-4 py-3 font-mono font-bold whitespace-nowrap">
                  <button type="button" data-closed-reg-id="\${cq.id}" class="btn-closed-reg-history text-blue-800 hover:text-blue-600 hover:underline text-left font-mono font-bold" title="View Quotation Registration Form History">
                    <i class="fas fa-history mr-1 text-[10px] text-blue-500"></i>\${escapeHtml(cq.reg_no)}
                  </button>
                </td>
                <td class="px-4 py-3 font-mono font-semibold text-emerald-800 whitespace-nowrap">\${escapeHtml(cq.policy_no || '-')}</td>
                <td class="px-4 py-3 font-semibold text-slate-800">\${escapeHtml(cq.client_name || '-')}</td>
                <td class="px-4 py-3 text-slate-700">\${escapeHtml(qqDisplay)}</td>
                <td class="px-4 py-3 text-slate-700">\${escapeHtml(cq.cob_name || cq.cob_code || '-')}</td>
                <td class="px-4 py-3 font-mono whitespace-nowrap">\${escapeHtml(incDisplay)}</td>
                <td class="px-4 py-3 font-mono whitespace-nowrap">\${escapeHtml(expDisplay)}</td>
                <td class="px-4 py-3">\${renderStatusBadge('Closed')}</td>
                <td class="px-4 py-3 space-x-1.5 whitespace-nowrap">
                  <button type="button" data-hist-qslip="\${cq.id}" class="btn-hist-qslip text-blue-700 hover:underline font-semibold"><i class="fas fa-file-alt mr-0.5"></i>Quotation Slip</button>
                  <button type="button" data-hist-pslip="\${cq.id}" class="btn-hist-pslip text-emerald-700 hover:underline font-semibold"><i class="fas fa-file-signature mr-0.5"></i>Placing Slip</button>
                </td>
              </tr>
              \`;
            }).join('')}
            <tr id="txnClosedQueryNoMatchRow" class="hidden"><td colspan="10" class="px-4 py-6 text-center text-gray-400">No matching Closed Quotations found.</td></tr>
          </tbody>
        </table>`;

content = replaceBetween(
  content,
  '<table class="min-w-full divide-y divide-gray-200 text-xs" id="txnClosedQueryTable">',
  '\n      </div>\n      <div id="txnClosedQueryPagination"',
  newTxnClosedQueryTable,
  'Table 1: Queries -> Closed Quotations (Production Records)'
);

// ============================================================================
// 2. Transactions -> Registration Quotation -> Quotation List (#quotationTable)
//    11 cols: No | Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Quotation Late | Status | Actions
// ============================================================================
const newQuotationListTable = `<table class="min-w-full divide-y divide-gray-200 text-sm" id="quotationTable">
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
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200" id="quotationTableBody">
            \${rows.length === 0 ? \`
              <tr><td colspan="11" class="px-4 py-6 text-center text-gray-400 text-xs">No quotation records saved yet.</td></tr>
            \` : rows.map((q, idx) => {
              const rowNum = (quotMgmtPage - 1) * Number(meta.limit || 10) + idx + 1;
              const isAct = Number(q.is_active) === 1;
              const qqDisplay = String(q.client_qq || '').trim() || '-';
              const incDisplay = q.inception_date ? String(q.inception_date).slice(0, 10) : '-';
              const expDisplay = (q.expiry_date || q.conversion_to) ? String(q.expiry_date || q.conversion_to).slice(0, 10) : '-';
              return \`
                <tr class="hover:bg-slate-50 \${!isAct ? 'opacity-60 bg-red-50/30' : ''}">
                  <td class="px-4 py-3 text-xs text-slate-500 tabular-nums">\${rowNum}</td>
                  <td class="px-4 py-3 font-mono text-xs font-bold text-blue-900 whitespace-nowrap">\${escapeHtml(q.reg_no)}</td>
                  <td class="px-4 py-3 font-mono text-xs font-semibold text-emerald-800 whitespace-nowrap">\${escapeHtml(q.policy_no || '-')}</td>
                  <td class="px-4 py-3 font-semibold text-slate-800 text-xs">\${escapeHtml(q.client_name || '-')}</td>
                  <td class="px-4 py-3 text-xs text-slate-700">\${escapeHtml(qqDisplay)}</td>
                  <td class="px-4 py-3 text-xs text-slate-700">\${escapeHtml(q.cob_name || q.cob_code || '-')}</td>
                  <td class="px-4 py-3 font-mono text-xs whitespace-nowrap">\${escapeHtml(incDisplay)}</td>
                  <td class="px-4 py-3 font-mono text-xs whitespace-nowrap">\${escapeHtml(expDisplay)}</td>
                  <td class="px-4 py-3 font-mono text-xs text-amber-800 font-semibold whitespace-nowrap">\${escapeHtml(computeQuotationAgeText(q.created_at, q.status, q.closed_at))}</td>
                  <td class="px-4 py-3">\${renderStatusBadge(isAct ? q.status : 'DELETED')}</td>
                  <td class="px-4 py-3 text-xs space-x-2 whitespace-nowrap">
                    <button type="button" data-edit-quot="\${q.id}" class="btn-edit-quot text-blue-700 hover:underline font-semibold">Edit</button>
                    <button type="button" data-slip-quot="\${q.id}" class="btn-slip-quot text-emerald-700 hover:underline font-semibold"><i class="fas fa-print mr-0.5"></i>Slip</button>
                    \${isAct ? \`
                      <button type="button" data-del-quot="\${q.id}" class="btn-del-quot text-red-600 hover:underline font-semibold">Delete</button>
                    \` : \`
                      <button type="button" data-restore-quot="\${q.id}" class="btn-restore-quot text-emerald-700 hover:underline font-semibold">Restore</button>
                    \`}
                  </td>
                </tr>
              \`;
            }).join('')}
          </tbody>
        </table>`;

content = replaceBetween(
  content,
  '<table class="min-w-full divide-y divide-gray-200 text-sm" id="quotationTable">',
  '\n      </div>\n      <div class="px-6 py-4 border-t bg-gray-50 flex flex-wrap justify-between items-center gap-2">\n        <div class="text-sm text-gray-700">Showing <span id="rowCount" class="font-semibold">${rows.length}</span> of ${meta.total} quotations</div>',
  newQuotationListTable,
  'Table 2: Registration Quotation -> Quotation List'
);

// ============================================================================
// 3, 4, 5. Transactions -> Renewal Quotation
//    - Rename "Ajukan Insurance Placement (Single / Co-Insurance)" -> "Submit Renewal Quotation to Insurer"
//    - Exclusive split: Renewal Due < 45 days ONLY in top table; >= 45 days ONLY in bottom table
//    - Inclusive countdown: calculateRenewalDueDays(expiry_date, new Date())
//    - No "(Closed)" in Renewal Due column
//    - Add "No" column before "Reg No" on both tables (11 cols each)
// ============================================================================
const renStart = content.indexOf('async function renderTxnRenewalQuotationView(container) {');
const renEnd = content.indexOf('async function renderTxnEndorsementView(container) {', renStart);
if (renStart === -1 || renEnd === -1) {
  console.error('ERROR: Could not locate renderTxnRenewalQuotationView boundaries.');
  process.exit(1);
}
let renBlock = content.slice(renStart, renEnd);

// 3a. Rename Indonesian heading to "Submit Renewal Quotation to Insurer"
renBlock = renBlock
  .replace(/Ajukan Insurance Placement\s*\(Single\s*\/\s*Co-Insurance\)/gi, 'Submit Renewal Quotation to Insurer')
  .replace(/Submit Insurance Placement\s*\(Single\s*\/\s*Co-Insurance\)/gi, 'Submit Renewal Quotation to Insurer');

// 3b. Inject inclusive Renewal Due calculation & exclusive < 45 days split right before placement/schedule pagination
if (!renBlock.includes('splitRenewalSchedulePolicies(')) {
  // Find where renewalPolicyMap values are converted / filtered into placementCandidates & renewalSchedule
  const mapValuesRe = /(const\s+\w+\s*=\s*Array\.from\(\s*renewalPolicyMap\.values\(\)\s*\)[\s\S]*?;)/;
  const splitHookAnchor = renBlock.indexOf('const filteredPlacementCandidates');
  if (splitHookAnchor !== -1) {
    // Re-evaluate days_until_due with inclusive calculateRenewalDueDays and split exclusively
    // Find the variable passed into filteredPlacementCandidates & schedule filtering
    const beforeFilter = renBlock.slice(0, splitHookAnchor);
    const afterFilter = renBlock.slice(splitHookAnchor);

    // Check what variable holds the schedule rows before pagination
    const schedSliceMatch = afterFilter.match(/const\s+renewalSchedulePageRows\s*=\s*([a-zA-Z_$][\w$]*)\.slice\(/);
    const placSliceMatch = afterFilter.match(/const\s+renewalPlacementPageRows\s*=\s*([a-zA-Z_$][\w$]*)\.slice\(/);

    // Inject recomputation of days_until_due on renewalPolicyMap values right before `const filteredPlacementCandidates`
    // AND filter out < 45 days from the bottom table array right before `renewalSchedulePageRows`
    let patchedAfter = afterFilter;

    // 1) Recompute inclusive days_until_due on all candidate/schedule arrays before filtering
    const recalcSnippet = `  const { submitToInsurerRows: v206SubmitRows, renewalScheduleRows: v206ScheduleRows } = splitRenewalSchedulePolicies(Array.from(renewalPolicyMap.values()));\n`;

    // Ensure placementCandidates uses v206SubmitRows (< 45 days inclusive)
    patchedAfter = patchedAfter.replace(
      /const\s+filteredPlacementCandidates\s*=\s*[a-zA-Z_$][\w$]*\.filter\(/,
      'const filteredPlacementCandidates = v206SubmitRows.filter('
    );

    // Ensure schedule list uses v206ScheduleRows (>= 45 days or no expiry, strictly excluding < 45 days)
    if (schedSliceMatch) {
      const schedListVar = schedSliceMatch[1];
      const schedDeclRe = new RegExp(`const\\s+${schedListVar}\\s*=\\s*[a-zA-Z_$][\\w$]*\\.filter\\(`);
      if (schedDeclRe.test(patchedAfter)) {
        patchedAfter = patchedAfter.replace(schedDeclRe, `const ${schedListVar} = v206ScheduleRows.filter(`);
      } else {
        // Fallback: if no filter declaration matched, inject exclusive filter right before renewalSchedulePageRows
        patchedAfter = patchedAfter.replace(
          /const\s+renewalSchedulePageRows\s*=/,
          `const v206FilteredSchedule = ${schedListVar}.map((pol) => ({ ...pol, days_until_due: calculateRenewalDueDays(pol.expiry_date || pol.conversion_to) })).filter((pol) => pol.days_until_due === null || pol.days_until_due >= 45);\n  const renewalSchedulePageRows =`
        ).replace(
          new RegExp(`const renewalSchedulePageRows =\\s*${schedListVar}\\.slice\\(`),
          'const renewalSchedulePageRows = v206FilteredSchedule.slice('
        );
      }
    }

    // Update badge/counter if placementCandidates.length is referenced
    patchedAfter = patchedAfter.replace(/\bplacementCandidates\.length\b/g, 'v206SubmitRows.length');

    renBlock = beforeFilter + recalcSnippet + patchedAfter;
  } else {
    console.error('ERROR: Could not locate filteredPlacementCandidates in renderTxnRenewalQuotationView.');
    process.exit(1);
  }
}

// 3c. Replace Top Table ("Submit Renewal Quotation to Insurer") with 11 cols (No + Renewal Due, no Closed)
const newPlacementCandTable = `<table class="min-w-full divide-y divide-gray-200 text-xs">
            <thead class="bg-gray-100">
              <tr>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase whitespace-nowrap w-12">No</th>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase whitespace-nowrap">Reg No</th>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase whitespace-nowrap">Policy No.</th>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase whitespace-nowrap">Client</th>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase whitespace-nowrap">QQ Name</th>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase whitespace-nowrap">COB</th>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase whitespace-nowrap">Inception date</th>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase whitespace-nowrap">Expiry date</th>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase whitespace-nowrap">Renewal Due</th>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase whitespace-nowrap">Status</th>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-200">
              \${renewalPlacementPageRows.map((pol, idx) => {
                const rowNo = (typeof renewalPlacementPage !== 'undefined' ? (renewalPlacementPage - 1) * 10 : 0) + idx + 1;
                const dueDays = calculateRenewalDueDays(pol.expiry_date || pol.conversion_to);
                const isLapsed = dueDays !== null && dueDays < 0;
                const qqDisplay = String(pol.client_qq || '').trim() || '-';
                const incDisplay = pol.inception_date ? String(pol.inception_date).slice(0, 10) : '-';
                const expDisplay = pol.expiry_date ? String(pol.expiry_date).slice(0, 10) : '-';
                const dueDisplay = formatRenewalDueText(dueDays);
                return \`
                <tr class="bg-gray-50 hover:bg-gray-100">
                  <td class="px-4 py-2.5 text-slate-500 tabular-nums">\${rowNo}</td>
                  <td class="px-4 py-2.5 font-mono font-bold text-blue-900 whitespace-nowrap">\${escapeHtml(pol.reg_no || '-')}</td>
                  <td class="px-4 py-2.5 font-mono font-bold text-blue-900 whitespace-nowrap">
                    <button type="button" data-renewal-policy="\${escapeHtml(pol.policy_number)}" data-renewal-source-id="\${escapeHtml(pol.source_quotation_id || '')}" data-renewal-expiry="\${escapeHtml(expDisplay)}" class="btn-renewal-policy hover:underline">
                      \${escapeHtml(pol.policy_number)}
                    </button>
                  </td>
                  <td class="px-4 py-2.5 font-semibold text-slate-800">\${escapeHtml(pol.customer_name)}</td>
                  <td class="px-4 py-2.5 text-slate-700">\${escapeHtml(qqDisplay)}</td>
                  <td class="px-4 py-2.5">\${escapeHtml(pol.lob_name || pol.lob_code || '-')}</td>
                  <td class="px-4 py-2.5 font-mono whitespace-nowrap">\${escapeHtml(incDisplay)}</td>
                  <td class="px-4 py-2.5 font-mono whitespace-nowrap">\${escapeHtml(expDisplay)}</td>
                  <td class="px-4 py-2.5 font-mono font-semibold whitespace-nowrap \${isLapsed ? 'text-red-700' : 'text-amber-700'}">\${escapeHtml(dueDisplay)}</td>
                  <td class="px-4 py-2.5">\${isLapsed ? renderStatusBadge('Lapsed') : renderStatusBadge(pol.status)}</td>
                  <td class="px-4 py-2.5 whitespace-nowrap">
                    \${isLapsed ? \`
                      <button type="button" data-renewal-policy="\${escapeHtml(pol.policy_number)}" data-renewal-source-id="\${escapeHtml(pol.source_quotation_id || '')}" data-renewal-expiry="\${escapeHtml(expDisplay)}" class="btn-renewal-restore inline-flex items-center px-2 py-1 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-semibold hover:bg-emerald-100">
                        <i class="fas fa-undo mr-1"></i>Restore
                      </button>
                    \` : \`
                      <button type="button" data-renewal-policy="\${escapeHtml(pol.policy_number)}" data-renewal-source-id="\${escapeHtml(pol.source_quotation_id || '')}" data-renewal-expiry="\${escapeHtml(expDisplay)}" class="btn-renewal-policy inline-flex items-center px-2 py-1 rounded border border-blue-200 bg-blue-50 text-blue-700 text-xs font-semibold hover:bg-blue-100">
                        <i class="fas fa-sync-alt mr-1"></i>Renewal
                      </button>
                    \`}
                  </td>
                </tr>
              \`;
              }).join('')}
            </tbody>
          </table>`;

renBlock = replaceBetween(
  renBlock,
  '<table class="min-w-full divide-y divide-gray-200 text-xs">',
  '\n        </div>\n        <div class="px-4 py-3 border-t flex items-center justify-between gap-3 bg-slate-50 text-xs mb-4">',
  newPlacementCandTable,
  'Table 3: Submit Renewal Quotation to Insurer'
);

// 3d. Replace Bottom Table ("Policies & Renewal Schedule") with 11 cols (No + Renewal Due, no Closed)
const newRenewalScheduleTable = `<table class="min-w-full divide-y divide-gray-200 text-sm">
          <thead class="bg-gray-100">
            <tr>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase whitespace-nowrap w-12">No</th>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase whitespace-nowrap">Reg No</th>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase whitespace-nowrap">Policy No.</th>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase whitespace-nowrap">Client</th>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase whitespace-nowrap">QQ Name</th>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase whitespace-nowrap">COB</th>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase whitespace-nowrap">Inception date</th>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase whitespace-nowrap">Expiry date</th>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase whitespace-nowrap">Renewal Due</th>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase whitespace-nowrap">Status</th>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200">
            \${renewalSchedulePageRows.length === 0 ? \`<tr><td colspan="11" class="px-4 py-6 text-center text-gray-400 text-xs">No closed policies recorded for renewal.</td></tr>\` : renewalSchedulePageRows.map((pol, idx) => {
              const rowNo = (typeof renewalSchedulePage !== 'undefined' ? (renewalSchedulePage - 1) * 10 : 0) + idx + 1;
              const dueDays = calculateRenewalDueDays(pol.expiry_date || pol.conversion_to);
              const qqDisplay = String(pol.client_qq || '').trim() || '-';
              const incDisplay = pol.inception_date ? String(pol.inception_date).slice(0, 10) : '-';
              const expDisplay = pol.expiry_date ? String(pol.expiry_date).slice(0, 10) : '-';
              const dueDisplay = formatRenewalDueText(dueDays);
              return \`
              <tr class="bg-gray-50 hover:bg-gray-100">
                <td class="px-4 py-3 text-xs text-slate-500 tabular-nums">\${rowNo}</td>
                <td class="px-4 py-3 font-mono text-xs font-bold text-blue-900 whitespace-nowrap">\${escapeHtml(pol.reg_no || '-')}</td>
                <td class="px-4 py-3 font-mono text-xs font-bold text-blue-900 whitespace-nowrap">\${escapeHtml(pol.policy_number)}</td>
                <td class="px-4 py-3 text-xs font-semibold text-slate-800">\${escapeHtml(pol.customer_name)}</td>
                <td class="px-4 py-3 text-xs text-slate-700">\${escapeHtml(qqDisplay)}</td>
                <td class="px-4 py-3 text-xs font-semibold">\${escapeHtml(pol.lob_name || pol.lob_code || '-')}</td>
                <td class="px-4 py-3 font-mono text-xs whitespace-nowrap">\${escapeHtml(incDisplay)}</td>
                <td class="px-4 py-3 font-mono text-xs whitespace-nowrap">\${escapeHtml(expDisplay)}</td>
                <td class="px-4 py-3 font-mono text-xs font-semibold whitespace-nowrap \${dueDays !== null && dueDays < 0 ? 'text-red-700' : dueDays !== null && dueDays < 45 ? 'text-amber-700' : 'text-slate-700'}">\${escapeHtml(dueDisplay)}</td>
                <td class="px-4 py-3">\${renderStatusBadge(pol.status)}</td>
                <td class="px-4 py-3 text-xs whitespace-nowrap">
                  <button type="button" data-renewal-policy="\${escapeHtml(pol.policy_number)}" data-renewal-source-id="\${escapeHtml(pol.source_quotation_id || '')}" data-renewal-expiry="\${escapeHtml(expDisplay)}" class="btn-renewal-policy text-blue-700 hover:underline font-semibold">
                    <i class="fas fa-sync-alt mr-1"></i>Renewal
                  </button>
                </td>
              </tr>
              \`;
            }).join('')}
          </tbody>
        </table>`;

renBlock = replaceBetween(
  renBlock,
  '<table class="min-w-full divide-y divide-gray-200 text-sm">',
  '\n      </div>\n      <div id="renewalSchedulePagination"',
  newRenewalScheduleTable,
  'Table 4: Policies & Renewal Schedule'
);

content = content.slice(0, renStart) + renBlock + content.slice(renEnd);

// ============================================================================
// 6. Transactions -> Closed Quotation (#closedQuotationTable)
//    - 10 cols: No | Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Status | Actions
//    - Client column displays ONLY client name (strips any appended "QQ ...")
// ============================================================================
const closedStart = content.indexOf('async function renderTxnClosedQuotationView(container) {');
const closedEnd = content.indexOf('async function renderTxnDeletedQuotationView(container) {', closedStart);
if (closedStart === -1 || closedEnd === -1) {
  console.error('ERROR: Could not locate renderTxnClosedQuotationView boundaries.');
  process.exit(1);
}
let closedBlock = content.slice(closedStart, closedEnd);

const newClosedQuotTable = `<table id="closedQuotationTable" class="closed-quotation-table min-w-full divide-y divide-gray-200 text-sm">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap w-12">No</th>
              <th class="cq-col-reg px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">Reg No</th>
              <th class="cq-col-policy px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">Policy No.</th>
              <th class="cq-col-client px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">Client</th>
              <th class="px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">QQ Name</th>
              <th class="px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">COB</th>
              <th class="cq-col-date px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">Inception date</th>
              <th class="cq-col-date px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">Expiry date</th>
              <th class="px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">Status</th>
              <th class="px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200">
            \${pageRows.length === 0 ? \`<tr><td colspan="10" class="px-4 py-6 text-center text-gray-400 text-xs">No closed policies recorded.</td></tr>\` : pageRows.map((q, idx) => {
              const rowNo = (typeof closedQuotationPage !== 'undefined' ? (closedQuotationPage - 1) * 10 : 0) + idx + 1;
              const sourceRec = closedQuotRecords.find((x) =>
                (q.id && String(x.id) === String(q.id))
                || (q.reg_no && String(x.reg_no || '').trim() === String(q.reg_no).trim())
                || (q.policy_no && String(x.policy_no || '').trim().toUpperCase() === String(q.policy_no).trim().toUpperCase())
              ) || q;
              const regNoVal = sourceRec.reg_no || q.reg_no || '-';
              const policyNoVal = q.policy_no || sourceRec.policy_no || '-';
              const rawClientVal = sourceRec.client_name || q.client_name || q.customer_name || '-';
              const clientVal = String(rawClientVal).replace(/\\s+QQ\\s+[\\s\\S]*$/i, '').trim() || '-';
              const qqVal = String(sourceRec.client_qq || q.client_qq || '').trim() || '-';
              const cobVal = sourceRec.cob_name || sourceRec.cob_code || q.cob_name || q.cob_code || q.lob_name || q.lob_code || '-';
              const incVal = (q.inception_date || sourceRec.inception_date) ? String(q.inception_date || sourceRec.inception_date).slice(0, 10) : '-';
              const expVal = (q.expiry_date || sourceRec.expiry_date || sourceRec.conversion_to) ? String(q.expiry_date || sourceRec.expiry_date || sourceRec.conversion_to).slice(0, 10) : '-';
              const statusVal = q.status || sourceRec.status || 'Closed';
              const recIdVal = sourceRec.id || q.id || '';
              return \`
                <tr class="hover:bg-slate-50">
                  <td class="px-3 py-3 text-xs text-slate-500 tabular-nums">\${rowNo}</td>
                  <td class="cq-col-reg px-3 py-3 font-mono text-xs font-bold text-blue-900 whitespace-nowrap">
                    \${regNoVal && String(regNoVal).trim() !== '-' ? \`
                      <button type="button" data-close-query-reg="\${escapeHtml(regNoVal)}" class="btn-open-closed-reg-history text-blue-800 hover:text-blue-600 hover:underline" title="View Quotation Registration Form History (Read-Only)">
                        \${escapeHtml(regNoVal)}
                      </button>
                    \` : escapeHtml(regNoVal)}
                  </td>
                  <td class="cq-col-policy px-3 py-3 font-mono text-xs font-bold text-emerald-800 whitespace-nowrap"><span class="cq-policy-value">\${escapeHtml(policyNoVal)}</span></td>
                  <td class="cq-col-client px-3 py-3 text-xs font-semibold text-slate-800"><span class="cq-client-value">\${escapeHtml(clientVal)}</span></td>
                  <td class="px-3 py-3 text-xs text-slate-700">\${escapeHtml(qqVal)}</td>
                  <td class="px-3 py-3 text-xs text-slate-700">\${escapeHtml(cobVal)}</td>
                  <td class="cq-col-date px-3 py-3 font-mono text-xs whitespace-nowrap">\${escapeHtml(incVal)}</td>
                  <td class="cq-col-date px-3 py-3 font-mono text-xs whitespace-nowrap">\${escapeHtml(expVal)}</td>
                  <td class="px-3 py-3">\${renderStatusBadge(statusVal)}</td>
                  <td class="px-3 py-3 text-xs space-x-2 whitespace-nowrap">
                    \${regNoVal && String(regNoVal).trim() !== '-' ? \`
                      <button type="button" data-close-query-reg="\${escapeHtml(regNoVal)}" class="btn-open-closed-reg-history text-blue-700 hover:underline font-semibold"><i class="fas fa-history mr-0.5"></i>History</button>
                    \` : ''}
                    \${recIdVal ? \`
                      <button type="button" data-closed-qslip="\${escapeHtml(recIdVal)}" class="btn-closed-qslip text-blue-700 hover:underline font-semibold"><i class="fas fa-file-alt mr-0.5"></i>Quotation Slip</button>
                      <button type="button" data-closed-pslip="\${escapeHtml(recIdVal)}" class="btn-closed-pslip text-emerald-700 hover:underline font-semibold"><i class="fas fa-file-signature mr-0.5"></i>Placing Slip</button>
                    \` : ''}
                  </td>
                </tr>
              \`;
            }).join('')}
          </tbody>
        </table>`;

closedBlock = replaceBetween(
  closedBlock,
  '<table id="closedQuotationTable"',
  '\n      </div>\n      <div id="closedQuotationPagination"',
  newClosedQuotTable,
  'Table 6: Transactions — Closed Quotation'
);

content = content.slice(0, closedStart) + closedBlock + content.slice(closedEnd);

const backupPath = `${appJsPath}.bak.v206`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}

const finalContent = usesCrlf ? content.replace(/\n/g, '\r\n') : content;
fs.writeFileSync(appJsPath, finalContent, 'utf8');

// Immediate verification of app.js
const verify = fs.readFileSync(appJsPath, 'utf8');
const requiredChecks = [
  'function calculateRenewalDueDays(',
  'function formatRenewalDueText(',
  'function splitRenewalSchedulePolicies(',
  'Submit Renewal Quotation to Insurer',
  '>Renewal Due</th>',
  "String(rawClientVal).replace(/\\s+QQ\\s+[\\s\\S]*$/i, '').trim()",
];
for (const chk of requiredChecks) {
  if (!verify.includes(chk)) {
    console.error('ERROR: Verification failed for:', chk);
    process.exit(1);
  }
}
console.log(`SUCCESS: Applied v2.06 (No column, Client without QQ on Closed Quotation, Submit Renewal Quotation to Insurer, inclusive Renewal Due & exclusive <45d split) to frontend/js/app.js (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v206).`);

// Sync legacy tests: queries_closed_search_history_v174.test.js (colspan 9 -> 10)
const v174TestPath = path.join(cwd, 'tests', 'unit', 'queries_closed_search_history_v174.test.js');
if (fs.existsSync(v174TestPath)) {
  const orig174 = fs.readFileSync(v174TestPath, 'utf8');
  const updated174 = orig174
    .replace(/colspan="9"/g, 'colspan="10"')
    .replace(/colspan=\\"9\\"/g, 'colspan=\\"10\\"')
    .replace(/span all 9 columns/g, 'span all 10 columns');
  if (updated174 !== orig174) {
    const bak174 = `${v174TestPath}.bak.v206`;
    if (!fs.existsSync(bak174)) fs.writeFileSync(bak174, orig174, 'utf8');
    fs.writeFileSync(v174TestPath, updated174, 'utf8');
    console.log('SUCCESS: Synced tests/unit/queries_closed_search_history_v174.test.js colspan (9 -> 10).');
  }
}

// Sync legacy tests: renewal_schedule_v183.test.js (>Quotation Late</th> -> >Renewal Due</th>)
const v183TestPath = path.join(cwd, 'tests', 'unit', 'renewal_schedule_v183.test.js');
if (fs.existsSync(v183TestPath)) {
  const orig183 = fs.readFileSync(v183TestPath, 'utf8');
  const updated183 = orig183
    .replace(/>Quotation Late<\/th>/g, '>Renewal Due</th>')
    .replace(/Quotation Late, Expiry date, and Actions/g, 'Renewal Due, Expiry date, and Actions');
  if (updated183 !== orig183) {
    const bak183 = `${v183TestPath}.bak.v206`;
    if (!fs.existsSync(bak183)) fs.writeFileSync(bak183, orig183, 'utf8');
    fs.writeFileSync(v183TestPath, updated183, 'utf8');
    console.log('SUCCESS: Synced tests/unit/renewal_schedule_v183.test.js header (Quotation Late -> Renewal Due).');
  }
}
