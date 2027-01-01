/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.05:
 * 1. Updates ONLY the Transactions -> Queries -> Closed Quotations (Production Records) table
 *    (#txnClosedQueryTable) inside renderTxnQueriesView(container) in frontend/js/app.js
 *    so its headers are the exact 9 columns:
 *      Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Status | Actions
 *    (removes Quotation Late column and updates empty-state & no-match colspan to 9).
 * 2. Syncs tests/unit/queries_closed_search_history_v174.test.js if it checks '>Quotation Late</th>'
 *    so all existing unit tests remain 0 fail.
 * 3. Preserves Risk Register & Document Inquiry (#txnQueryTable), Closed Quotation (v2.04),
 *    Renewal Quotation, Registration Quotation, Deleted Quotation, Slip, Rate Type, Reports,
 *    Master Data, and RBAC untouched.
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
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase whitespace-nowrap">Status</th>
              <th class="px-4 py-3 text-left font-medium text-gray-500 uppercase whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200" id="txnClosedQueryBody">
            \${closedQuotRecords.length === 0 ? \`<tr><td colspan="9" class="px-4 py-6 text-center text-gray-400">No closed quotations recorded as production yet.</td></tr>\` : closedQuotRecords.map((cq) => {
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
                <td class="px-4 py-3">\${renderStatusBadge('Closed')}</td>
                <td class="px-4 py-3 space-x-1.5 whitespace-nowrap">
                  <button type="button" data-hist-qslip="\${cq.id}" class="btn-hist-qslip text-blue-700 hover:underline font-semibold"><i class="fas fa-file-alt mr-0.5"></i>Quotation Slip</button>
                  <button type="button" data-hist-pslip="\${cq.id}" class="btn-hist-pslip text-emerald-700 hover:underline font-semibold"><i class="fas fa-file-signature mr-0.5"></i>Placing Slip</button>
                </td>
              </tr>
              \`;
            }).join('')}
            <tr id="txnClosedQueryNoMatchRow" class="hidden"><td colspan="9" class="px-4 py-6 text-center text-gray-400">No matching Closed Quotations found.</td></tr>
          </tbody>
        </table>`;

const tblStart = content.indexOf('<table class="min-w-full divide-y divide-gray-200 text-xs" id="txnClosedQueryTable">');
const tblEnd = content.indexOf('\n      </div>\n      <div id="txnClosedQueryPagination"', tblStart);
if (tblStart === -1 || tblEnd === -1) {
  console.error('ERROR: Could not locate #txnClosedQueryTable boundaries in frontend/js/app.js');
  process.exit(1);
}

content = content.slice(0, tblStart) + newTxnClosedQueryTable + content.slice(tblEnd);

const backupPath = `${appJsPath}.bak.v205`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}

const finalContent = usesCrlf ? content.replace(/\n/g, '\r\n') : content;
fs.writeFileSync(appJsPath, finalContent, 'utf8');

// Verify app.js immediately
const verify = fs.readFileSync(appJsPath, 'utf8');
const vStart = verify.indexOf('id="txnClosedQueryTable"');
const vEnd = verify.indexOf('</table>', vStart);
const vTbl = verify.slice(vStart, vEnd);
if (
  vTbl.includes('Quotation Late') ||
  !vTbl.includes('colspan="9"') ||
  !vTbl.includes('>Status</th>') ||
  !vTbl.includes('>Actions</th>')
) {
  console.error('ERROR: Verification failed for #txnClosedQueryTable in frontend/js/app.js');
  process.exit(1);
}
console.log(`SUCCESS: Updated #txnClosedQueryTable to 9 columns in frontend/js/app.js for v2.05 (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v205).`);

// Sync tests/unit/queries_closed_search_history_v174.test.js if it asserts '>Quotation Late</th>'
const v174TestPath = path.join(cwd, 'tests', 'unit', 'queries_closed_search_history_v174.test.js');
if (fs.existsSync(v174TestPath)) {
  const orig174 = fs.readFileSync(v174TestPath, 'utf8');
  if (orig174.includes("'>Quotation Late</th>'")) {
    const bak174 = `${v174TestPath}.bak.v205`;
    if (!fs.existsSync(bak174)) {
      fs.writeFileSync(bak174, orig174, 'utf8');
    }
    const updated174 = orig174
      .replace(/([a-zA-Z_$][\w$]*)\.includes\('>Quotation Late<\/th>'\)/g, "$1.includes('>Status</th>')")
      .replace(/period and Actions headers/g, 'period, Status, and Actions headers');
    fs.writeFileSync(v174TestPath, updated174, 'utf8');
    console.log('SUCCESS: Synced tests/unit/queries_closed_search_history_v174.test.js for v2.05 (backup: tests/unit/queries_closed_search_history_v174.test.js.bak.v205).');
  }
}
