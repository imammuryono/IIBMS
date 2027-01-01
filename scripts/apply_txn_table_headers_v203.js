/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.03:
 * Standardizes headers and row cells across the 6 Underwriting Transactions tables
 * inside frontend/js/app.js without altering any other working functionality:
 *
 * 1. Transactions -> Queries -> Risk Register & Document Inquiry (11 cols):
 *    No | Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Quotation Late | Status | Actions
 * 2. Transactions -> Queries -> Closed Quotations (Production Records) (10 cols):
 *    Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Quotation Late | Status | Actions
 * 3. Transactions -> Renewal Quotation (Placement Candidates & Renewal Schedule) (10 cols):
 *    Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Quotation Late | Status | Actions
 * 4. Transactions -> Registration Quotation -> Quotation List (10 cols):
 *    Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Quotation Late | Status | Actions
 * 5. Transactions -> Closed Quotation -> Transactions — Closed Quotation (10 cols):
 *    Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Quotation Late | Status | Actions
 * 6. Transactions -> Deleted Quotation -> Transactions — Deleted Quotation (10 cols):
 *    Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Quotation Late | Status | Actions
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

function replaceBetween(source, startMarker, endMarker, replacement, alreadyMarker, label) {
  if (alreadyMarker && source.includes(alreadyMarker)) {
    return source;
  }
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
// 1. Transactions -> Queries -> Risk Register & Document Inquiry (#txnQueryTable)
// ============================================================================
const newTxnQueryTable = `<table class="min-w-full divide-y divide-gray-200 text-sm" id="txnQueryTable">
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
          <tbody class="bg-white divide-y divide-gray-200" id="txnQueryBody">
            \${allQuotRecords.length === 0 ? \`<tr><td colspan="11" class="px-4 py-6 text-center text-gray-400 text-xs">No quotation records found.</td></tr>\` : allQuotRecords.map((q, idx) => {
              const clientDisplay = formatClientWithQq(q.client_name, q.client_qq);
              const qqDisplay = String(q.client_qq || '').trim() || '-';
              const statusNorm = String(q.status || 'Not Closed').trim().toLowerCase();
              const incDisplay = q.inception_date ? String(q.inception_date).slice(0, 10) : '-';
              const expDisplay = (q.expiry_date || q.conversion_to) ? String(q.expiry_date || q.conversion_to).slice(0, 10) : '-';
              return \`
                <tr class="hover:bg-slate-50 txn-query-row" data-status="\${escapeHtml(statusNorm)}" data-search="\${escapeHtml(\`\${q.reg_no || ''} \${q.policy_no || ''} \${clientDisplay} \${qqDisplay} \${q.cob_name || ''} \${q.cob_code || ''} \${q.status || ''} \${q.dn_number || ''} \${q.cn_number || ''}\`).toLowerCase()}">
                  <td class="px-4 py-3 text-xs text-slate-500 tabular-nums">\${idx + 1}</td>
                  <td class="px-4 py-3 font-mono text-xs font-bold text-blue-900 whitespace-nowrap">
                    <button type="button" data-edit-query-reg="\${q.id}" class="btn-edit-query-reg text-blue-800 hover:text-blue-600 hover:underline" title="Open Quotation Registration for editing">
                      \${escapeHtml(q.reg_no || '-')}
                    </button>
                  </td>
                  <td class="px-4 py-3 font-mono text-xs font-semibold text-emerald-800 whitespace-nowrap">\${escapeHtml(q.policy_no || '-')}</td>
                  <td class="px-4 py-3 font-semibold text-slate-800 text-xs">\${escapeHtml(q.client_name || '-')}</td>
                  <td class="px-4 py-3 text-xs text-slate-700">\${escapeHtml(qqDisplay)}</td>
                  <td class="px-4 py-3 text-xs text-slate-700">\${escapeHtml(q.cob_name || q.cob_code || '-')}</td>
                  <td class="px-4 py-3 font-mono text-xs whitespace-nowrap">\${escapeHtml(incDisplay)}</td>
                  <td class="px-4 py-3 font-mono text-xs whitespace-nowrap">\${escapeHtml(expDisplay)}</td>
                  <td class="px-4 py-3 font-mono text-xs text-amber-800 font-semibold whitespace-nowrap">\${escapeHtml(computeQuotationAgeText(q.created_at, q.status, q.closed_at))}</td>
                  <td class="px-4 py-3">\${renderStatusBadge(q.status || 'Not Closed')}</td>
                  <td class="px-4 py-3 text-xs whitespace-nowrap">
                    <button type="button" data-view-quot-ro="\${q.id}" class="btn-view-quot-ro text-blue-700 hover:underline font-semibold">
                      <i class="fas fa-eye mr-1"></i>View
                    </button>
                  </td>
                </tr>
              \`;
            }).join('')}
            <tr id="txnQueryNoMatchRow" class="hidden"><td colspan="11" class="px-4 py-6 text-center text-gray-400 text-xs">No matching quotation records found.</td></tr>
          </tbody>
        </table>`;

content = replaceBetween(
  content,
  '<table class="min-w-full divide-y divide-gray-200 text-sm" id="txnQueryTable">',
  '\n      </div>\n      <div id="txnQueryPagination"',
  newTxnQueryTable,
  'id="txnQueryTable">\n          <thead class="bg-gray-50">\n            <tr>\n              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap w-12">No</th>\n              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Reg No</th>\n              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Policy No.</th>\n              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Client</th>\n              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">QQ Name</th>',
  'Table 1: Risk Register & Document Inquiry'
);

// ============================================================================
// 2. Transactions -> Queries -> Closed Quotations (Production Records) (#txnClosedQueryTable)
// ============================================================================
const newTxnClosedQueryTable = `<table class="min-w-full divide-y divide-gray-200 text-xs" id="txnClosedQueryTable">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase whitespace-nowrap">Reg No</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase whitespace-nowrap">Policy No.</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase whitespace-nowrap">Client</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase whitespace-nowrap">QQ Name</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase whitespace-nowrap">COB</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase whitespace-nowrap">Inception date</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase whitespace-nowrap">Expiry date</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase whitespace-nowrap">Quotation Late</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase whitespace-nowrap">Status</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200" id="txnClosedQueryBody">
            \${closedQuotRecords.length === 0 ? \`<tr><td colspan="10" class="px-4 py-6 text-center text-gray-400">No closed quotations recorded as production yet.</td></tr>\` : closedQuotRecords.map((cq) => {
              const qqDisplay = String(cq.client_qq || '').trim() || '-';
              const incDisplay = cq.inception_date ? String(cq.inception_date).slice(0, 10) : '-';
              const expDisplay = (cq.expiry_date || cq.conversion_to) ? String(cq.expiry_date || cq.conversion_to).slice(0, 10) : '-';
              return \`
              <tr class="hover:bg-slate-50 txn-closed-query-row" data-search="\${escapeHtml(\`\${cq.reg_no} \${cq.policy_no || ''} \${cq.client_name || ''} \${cq.client_qq || ''} \${cq.cob_name || ''} \${cq.cob_code || ''} \${cq.dn_number || ''} \${cq.cn_number || ''}\`).toLowerCase()}">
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
                <td class="px-4 py-3 font-mono text-amber-800 font-semibold whitespace-nowrap">\${escapeHtml(computeQuotationAgeText(cq.created_at, cq.status || 'Closed', cq.closed_at))}</td>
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
  'id="txnClosedQueryTable">\n          <thead class="bg-gray-50">\n            <tr>\n              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase whitespace-nowrap">Reg No</th>\n              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase whitespace-nowrap">Policy No.</th>\n              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase whitespace-nowrap">Client</th>\n              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase whitespace-nowrap">QQ Name</th>',
  'Table 2: Closed Quotations (Production Records)'
);

// ============================================================================
// 4. Transactions -> Registration Quotation -> Quotation List (#quotationTable)
// ============================================================================
const newQuotationListTable = `<table class="min-w-full divide-y divide-gray-200 text-sm" id="quotationTable">
          <thead class="bg-gray-50">
            <tr>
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
              <tr><td colspan="10" class="px-4 py-6 text-center text-gray-400 text-xs">No quotation records saved yet.</td></tr>
            \` : rows.map((q) => {
              const isAct = Number(q.is_active) === 1;
              const qqDisplay = String(q.client_qq || '').trim() || '-';
              const incDisplay = q.inception_date ? String(q.inception_date).slice(0, 10) : '-';
              const expDisplay = (q.expiry_date || q.conversion_to) ? String(q.expiry_date || q.conversion_to).slice(0, 10) : '-';
              return \`
                <tr class="hover:bg-slate-50 \${!isAct ? 'opacity-60 bg-red-50/30' : ''}">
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
  'id="quotationTable">\n          <thead class="bg-gray-50">\n            <tr>\n              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Reg No</th>\n              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Policy No.</th>\n              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Client</th>\n              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">QQ Name</th>',
  'Table 4: Registration Quotation -> Quotation List'
);

// ============================================================================
// 3. Transactions -> Renewal Quotation (enrich map + update both tables)
// ============================================================================
const renStart = content.indexOf('async function renderTxnRenewalQuotationView(container) {');
const renEnd = content.indexOf('async function renderTxnEndorsementView(container) {', renStart);
if (renStart === -1 || renEnd === -1) {
  console.error('ERROR: Could not locate renderTxnRenewalQuotationView boundaries.');
  process.exit(1);
}
let renBlock = content.slice(renStart, renEnd);

if (!renBlock.includes('>QQ Name</th>')) {
  // Enrich legacy policy mapping
  const oldPolMap = `    renewalPolicyMap.set(policyNo.toUpperCase(), {
      policy_number: policyNo,
      policy_no: policyNo,
      customer_name: pol.customer_name || '-',
      lob_name: pol.lob_name || pol.lob_code || '-',
      expiry_date: pol.expiry_date,
      gross_premium: pol.gross_premium || 0,
      currency_code: pol.currency_code || 'IDR',
      status: pol.status || '-',
      is_active: 1,
    });`;
  const newPolMap = `    renewalPolicyMap.set(policyNo.toUpperCase(), {
      reg_no: pol.reg_no || '-',
      policy_number: policyNo,
      policy_no: policyNo,
      customer_name: pol.customer_name || '-',
      client_qq: pol.client_qq || '-',
      lob_name: pol.lob_name || pol.lob_code || '-',
      inception_date: pol.inception_date || null,
      expiry_date: pol.expiry_date,
      created_at: pol.created_at || null,
      closed_at: pol.closed_at || null,
      gross_premium: pol.gross_premium || 0,
      currency_code: pol.currency_code || 'IDR',
      status: pol.status || '-',
      is_active: 1,
    });`;
  if (!renBlock.includes(oldPolMap)) {
    console.error('ERROR: Could not locate legacy renewalPolicyMap block in renderTxnRenewalQuotationView.');
    process.exit(1);
  }
  renBlock = renBlock.replace(oldPolMap, newPolMap);

  // Enrich closed quotation mapping
  const oldClosedMap = `    renewalPolicyMap.set(key, {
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
    });`;
  const newClosedMap = `    renewalPolicyMap.set(key, {
      reg_no: rec.reg_no || '-',
      policy_number: policyNo,
      policy_no: policyNo,
      customer_name: rec.client_name || '-',
      client_qq: rec.client_qq || '-',
      lob_name: rec.cob_name || rec.cob_code || '-',
      inception_date: rec.inception_date || null,
      expiry_date: rec.expiry_date || rec.conversion_to,
      created_at: rec.created_at || null,
      closed_at: rec.closed_at || null,
      gross_premium: grossPremium,
      currency_code: rec.currency_code || 'IDR',
      status: 'Closed',
      closing_status: 'Closed',
      is_active: rec.is_active === 0 || rec.is_active === '0' ? 0 : 1,
      source_quotation_id: rec.id,
      source_quotation: rec,
    });`;
  if (!renBlock.includes(oldClosedMap)) {
    console.error('ERROR: Could not locate closed renewalPolicyMap block in renderTxnRenewalQuotationView.');
    process.exit(1);
  }
  renBlock = renBlock.replace(oldClosedMap, newClosedMap);

  // Include reg_no and client_qq in search filters
  renBlock = renBlock
    .replace(
      '`${pol.policy_number || \'\'} ${pol.customer_name || \'\'} ${pol.lob_name || pol.lob_code || \'\'} ${pol.expiry_date || \'\'} ${pol.status || \'\'} ${isLapsedRenewal(pol) ? \'Lapsed\' : \'\'}`',
      '`${pol.reg_no || \'\'} ${pol.policy_number || \'\'} ${pol.customer_name || \'\'} ${pol.client_qq || \'\'} ${pol.lob_name || pol.lob_code || \'\'} ${pol.expiry_date || \'\'} ${pol.status || \'\'} ${isLapsedRenewal(pol) ? \'Lapsed\' : \'\'}`'
    )
    .replace(
      '`${pol.policy_number || \'\'} ${pol.customer_name || \'\'} ${pol.lob_name || pol.lob_code || \'\'} ${pol.expiry_date || \'\'} ${pol.status || \'\'}`',
      '`${pol.reg_no || \'\'} ${pol.policy_number || \'\'} ${pol.customer_name || \'\'} ${pol.client_qq || \'\'} ${pol.lob_name || pol.lob_code || \'\'} ${pol.expiry_date || \'\'} ${pol.status || \'\'}`'
    );

  // Replace Placement Candidates table (inside filteredPlacementCandidates.length > 0)
  const newPlacementCandTable = `<table class="min-w-full divide-y divide-gray-200 text-xs">
            <thead class="bg-gray-100">
              <tr>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase whitespace-nowrap">Reg No</th>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase whitespace-nowrap">Policy No.</th>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase whitespace-nowrap">Client</th>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase whitespace-nowrap">QQ Name</th>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase whitespace-nowrap">COB</th>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase whitespace-nowrap">Inception date</th>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase whitespace-nowrap">Expiry date</th>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase whitespace-nowrap">Quotation Late</th>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase whitespace-nowrap">Status</th>
                <th class="px-4 py-3 text-left font-bold text-gray-700 uppercase whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-200">
              \${renewalPlacementPageRows.map((pol) => {
                const isLapsed = typeof isLapsedRenewal === 'function' ? isLapsedRenewal(pol) : pol.days_until_due !== null && pol.days_until_due < 1;
                const qqDisplay = String(pol.client_qq || '').trim() || '-';
                const incDisplay = pol.inception_date ? String(pol.inception_date).slice(0, 10) : '-';
                const expDisplay = pol.expiry_date ? String(pol.expiry_date).slice(0, 10) : '-';
                const lateDisplay = pol.created_at ? computeQuotationAgeText(pol.created_at, pol.status, pol.closed_at) : (pol.days_until_due < 0 ? \`\${Math.abs(pol.days_until_due)} days overdue\` : pol.days_until_due === 0 ? '0 days (Due Today)' : \`\${pol.days_until_due} days left\`);
                return \`
                <tr class="bg-gray-50 hover:bg-gray-100">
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
                  <td class="px-4 py-2.5 font-mono font-semibold whitespace-nowrap \${isLapsed ? 'text-red-700' : 'text-amber-700'}">\${escapeHtml(lateDisplay)}</td>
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
    null,
    'Table 3a: Renewal Placement Candidates'
  );

  // Replace Policies & Renewal Schedule table
  const newRenewalScheduleTable = `<table class="min-w-full divide-y divide-gray-200 text-sm">
          <thead class="bg-gray-100">
            <tr>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase whitespace-nowrap">Reg No</th>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase whitespace-nowrap">Policy No.</th>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase whitespace-nowrap">Client</th>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase whitespace-nowrap">QQ Name</th>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase whitespace-nowrap">COB</th>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase whitespace-nowrap">Inception date</th>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase whitespace-nowrap">Expiry date</th>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase whitespace-nowrap">Quotation Late</th>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase whitespace-nowrap">Status</th>
              <th class="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200">
            \${renewalSchedulePageRows.length === 0 ? \`<tr><td colspan="10" class="px-4 py-6 text-center text-gray-400 text-xs">No closed policies recorded for renewal.</td></tr>\` : renewalSchedulePageRows.map((pol) => {
              const qqDisplay = String(pol.client_qq || '').trim() || '-';
              const incDisplay = pol.inception_date ? String(pol.inception_date).slice(0, 10) : '-';
              const expDisplay = pol.expiry_date ? String(pol.expiry_date).slice(0, 10) : '-';
              const lateDisplay = pol.created_at ? computeQuotationAgeText(pol.created_at, pol.status, pol.closed_at) : (pol.days_until_due === null ? '-' : pol.days_until_due < 0 ? \`\${Math.abs(pol.days_until_due)} days overdue\` : \`\${pol.days_until_due} days left\`);
              return \`
              <tr class="bg-gray-50 hover:bg-gray-100">
                <td class="px-4 py-3 font-mono text-xs font-bold text-blue-900 whitespace-nowrap">\${escapeHtml(pol.reg_no || '-')}</td>
                <td class="px-4 py-3 font-mono text-xs font-bold text-blue-900 whitespace-nowrap">\${escapeHtml(pol.policy_number)}</td>
                <td class="px-4 py-3 text-xs font-semibold text-slate-800">\${escapeHtml(pol.customer_name)}</td>
                <td class="px-4 py-3 text-xs text-slate-700">\${escapeHtml(qqDisplay)}</td>
                <td class="px-4 py-3 text-xs font-semibold">\${escapeHtml(pol.lob_name || pol.lob_code || '-')}</td>
                <td class="px-4 py-3 font-mono text-xs whitespace-nowrap">\${escapeHtml(incDisplay)}</td>
                <td class="px-4 py-3 font-mono text-xs whitespace-nowrap">\${escapeHtml(expDisplay)}</td>
                <td class="px-4 py-3 font-mono text-xs font-semibold whitespace-nowrap \${pol.days_until_due !== null && pol.days_until_due < 0 ? 'text-red-700' : pol.days_until_due !== null && pol.days_until_due < 45 ? 'text-amber-700' : 'text-slate-700'}">\${escapeHtml(lateDisplay)}</td>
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
    null,
    'Table 3b: Policies & Renewal Schedule'
  );

  content = content.slice(0, renStart) + renBlock + content.slice(renEnd);
}

// ============================================================================
// 5. Transactions -> Closed Quotation (#closedQuotationTable)
// ============================================================================
const closedStart = content.indexOf('async function renderTxnClosedQuotationView(container) {');
const closedEnd = content.indexOf('async function renderTxnDeletedQuotationView(container) {', closedStart);
if (closedStart === -1 || closedEnd === -1) {
  console.error('ERROR: Could not locate renderTxnClosedQuotationView boundaries.');
  process.exit(1);
}
let closedBlock = content.slice(closedStart, closedEnd);

if (!closedBlock.includes('>QQ Name</th>')) {
  const newClosedQuotTable = `<table id="closedQuotationTable" class="closed-quotation-table min-w-full divide-y divide-gray-200 text-sm">
          <thead class="bg-gray-50">
            <tr>
              <th class="cq-col-reg px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">Reg No</th>
              <th class="cq-col-policy px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">Policy No.</th>
              <th class="cq-col-client px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">Client</th>
              <th class="px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">QQ Name</th>
              <th class="px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">COB</th>
              <th class="cq-col-date px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">Inception date</th>
              <th class="cq-col-date px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">Expiry date</th>
              <th class="px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">Quotation Late</th>
              <th class="px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">Status</th>
              <th class="px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200">
            \${pageRows.length === 0 ? \`<tr><td colspan="10" class="px-4 py-6 text-center text-gray-400 text-xs">No closed policies recorded.</td></tr>\` : pageRows.map((q) => {
              const sourceRec = closedQuotRecords.find((x) =>
                (q.id && String(x.id) === String(q.id))
                || (q.reg_no && String(x.reg_no || '').trim() === String(q.reg_no).trim())
                || (q.policy_no && String(x.policy_no || '').trim().toUpperCase() === String(q.policy_no).trim().toUpperCase())
              ) || q;
              const regNoVal = sourceRec.reg_no || q.reg_no || '-';
              const policyNoVal = q.policy_no || sourceRec.policy_no || '-';
              const clientVal = q.client_name || q.customer_name || sourceRec.client_name || '-';
              const qqVal = String(sourceRec.client_qq || q.client_qq || '').trim() || '-';
              const cobVal = sourceRec.cob_name || sourceRec.cob_code || q.cob_name || q.cob_code || q.lob_name || q.lob_code || '-';
              const incVal = (q.inception_date || sourceRec.inception_date) ? String(q.inception_date || sourceRec.inception_date).slice(0, 10) : '-';
              const expVal = (q.expiry_date || sourceRec.expiry_date || sourceRec.conversion_to) ? String(q.expiry_date || sourceRec.expiry_date || sourceRec.conversion_to).slice(0, 10) : '-';
              const lateVal = (sourceRec.created_at || q.created_at) ? computeQuotationAgeText(sourceRec.created_at || q.created_at, sourceRec.status || q.status || 'Closed', sourceRec.closed_at || q.closed_at) : '-';
              const statusVal = q.status || sourceRec.status || 'Closed';
              const recIdVal = sourceRec.id || q.id || '';
              return \`
                <tr class="hover:bg-slate-50">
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
                  <td class="px-3 py-3 font-mono text-xs text-amber-800 font-semibold whitespace-nowrap">\${escapeHtml(lateVal)}</td>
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
    null,
    'Table 5: Transactions — Closed Quotation'
  );

  // Wire slip buttons for Closed Quotation table if not yet wired
  const historyBtnHook = `  document.querySelectorAll('.btn-open-closed-reg-history').forEach((btn) => {`;
  const slipHooks = `  document.querySelectorAll('.btn-closed-qslip').forEach((btn) => {
    btn.onclick = () => {
      const rec = closedQuotRecords.find((x) => String(x.id) === String(btn.dataset.closedQslip));
      if (rec) openHistoricalSlipWindow(rec, 'CLIENT_QUOTATION');
    };
  });
  document.querySelectorAll('.btn-closed-pslip').forEach((btn) => {
    btn.onclick = () => {
      const rec = closedQuotRecords.find((x) => String(x.id) === String(btn.dataset.closedPslip));
      if (rec) openHistoricalSlipWindow(rec, 'INSURER_PLACING');
    };
  });
`;
  if (!closedBlock.includes('.btn-closed-qslip') && closedBlock.includes(historyBtnHook)) {
    closedBlock = closedBlock.replace(historyBtnHook, slipHooks + historyBtnHook);
  }

  content = content.slice(0, closedStart) + closedBlock + content.slice(closedEnd);
}

// ============================================================================
// 6. Transactions -> Deleted Quotation
// ============================================================================
const delStart = content.indexOf('async function renderTxnDeletedQuotationView(container) {');
const delEnd = content.indexOf('async function renderTxnRollbackView(container) {', delStart);
if (delStart === -1 || delEnd === -1) {
  console.error('ERROR: Could not locate renderTxnDeletedQuotationView boundaries.');
  process.exit(1);
}
let delBlock = content.slice(delStart, delEnd);

if (!delBlock.includes('>QQ Name</th>')) {
  const newDeletedQuotTable = `<table class="min-w-full divide-y divide-gray-200 text-sm">
          <thead class="bg-gray-50">
            <tr>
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
          <tbody class="bg-white divide-y divide-gray-200">
            \${pageRows.length === 0 ? \`<tr><td colspan="10" class="px-4 py-6 text-center text-gray-400 text-xs">No deleted quotations found.</td></tr>\` : pageRows.map((q) => {
              const qqVal = String(q.client_qq || '').trim() || '-';
              const cobVal = q.cob_name || q.cob_code || '-';
              const incVal = q.inception_date ? String(q.inception_date).slice(0, 10) : '-';
              const expVal = (q.expiry_date || q.conversion_to) ? String(q.expiry_date || q.conversion_to).slice(0, 10) : '-';
              const lateVal = q.created_at ? computeQuotationAgeText(q.created_at, 'Deleted', q.deleted_at || q.closed_at) : '-';
              return \`
              <tr class="hover:bg-slate-50">
                <td class="px-4 py-3 font-mono text-xs font-bold text-blue-900 whitespace-nowrap">\${escapeHtml(q.reg_no || '-')}</td>
                <td class="px-4 py-3 font-mono text-xs font-semibold text-emerald-800 whitespace-nowrap">\${escapeHtml(q.policy_no || '-')}</td>
                <td class="px-4 py-3 text-xs font-semibold text-slate-800">\${escapeHtml(q.client_name || q.customer_name || '-')}</td>
                <td class="px-4 py-3 text-xs text-slate-700">\${escapeHtml(qqVal)}</td>
                <td class="px-4 py-3 text-xs text-slate-700">\${escapeHtml(cobVal)}</td>
                <td class="px-4 py-3 font-mono text-xs whitespace-nowrap">\${escapeHtml(incVal)}</td>
                <td class="px-4 py-3 font-mono text-xs whitespace-nowrap">\${escapeHtml(expVal)}</td>
                <td class="px-4 py-3 font-mono text-xs text-amber-800 font-semibold whitespace-nowrap">\${escapeHtml(lateVal)}</td>
                <td class="px-4 py-3">\${renderStatusBadge('DELETED')}</td>
                <td class="px-4 py-3 whitespace-nowrap">
                  <button type="button" data-restore-quotation="\${q.id}" class="btn-restore-deleted-quotation px-3 py-1.5 rounded-md border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-700 hover:bg-emerald-100">
                    <i class="fas fa-undo mr-1"></i>Restore
                  </button>
                </td>
              </tr>
              \`;
            }).join('')}
          </tbody>
        </table>`;

  delBlock = replaceBetween(
    delBlock,
    '<table class="min-w-full divide-y divide-gray-200 text-sm">',
    '\n      </div>\n      <div id="deletedQuotationPagination"',
    newDeletedQuotTable,
    null,
    'Table 6: Transactions — Deleted Quotation'
  );

  content = content.slice(0, delStart) + delBlock + content.slice(delEnd);
}

const finalContent = usesCrlf ? content.replace(/\n/g, '\r\n') : content;

const backupPath = `${appJsPath}.bak.v203`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}

fs.writeFileSync(appJsPath, finalContent, 'utf8');

console.log(`SUCCESS: Standardized headers for all 6 Underwriting Transactions tables in frontend/js/app.js for v2.03 (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v203).`);
