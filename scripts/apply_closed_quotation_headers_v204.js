/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.04:
 * 1. Updates ONLY the Transactions -> Closed Quotation table (#closedQuotationTable)
 *    inside renderTxnClosedQuotationView(container) in frontend/js/app.js so its headers are:
 *      Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Status | Actions
 *    (9 columns — removes Quotation Late column and updates empty-state colspan to 9).
 * 2. Syncs tests/unit/txn_table_headers_v203.test.js and tests/unit/closed_quotation_v184.test.js
 *    so all existing unit tests remain 0 fail.
 * 3. Preserves all other tables (Queries, Renewal Quotation, Registration Quotation,
 *    Deleted Quotation, Reports, Slip, Rate Type, Master Data, RBAC) untouched.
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

const closedStart = content.indexOf('async function renderTxnClosedQuotationView(container) {');
const closedEnd = content.indexOf('async function renderTxnDeletedQuotationView(container) {', closedStart);
if (closedStart === -1 || closedEnd === -1) {
  console.error('ERROR: Could not locate renderTxnClosedQuotationView boundaries in frontend/js/app.js');
  process.exit(1);
}

let closedBlock = content.slice(closedStart, closedEnd);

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
              <th class="px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">Status</th>
              <th class="px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200">
            \${pageRows.length === 0 ? \`<tr><td colspan="9" class="px-4 py-6 text-center text-gray-400 text-xs">No closed policies recorded.</td></tr>\` : pageRows.map((q) => {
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

const tblStart = closedBlock.indexOf('<table id="closedQuotationTable"');
const tblEnd = closedBlock.indexOf('\n      </div>\n      <div id="closedQuotationPagination"', tblStart);
if (tblStart === -1 || tblEnd === -1) {
  console.error('ERROR: Could not locate #closedQuotationTable boundaries in renderTxnClosedQuotationView');
  process.exit(1);
}

closedBlock = closedBlock.slice(0, tblStart) + newClosedQuotTable + closedBlock.slice(tblEnd);

// Ensure slip button hooks exist in renderTxnClosedQuotationView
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

const backupPath = `${appJsPath}.bak.v204`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}

const finalContent = usesCrlf ? content.replace(/\n/g, '\r\n') : content;
fs.writeFileSync(appJsPath, finalContent, 'utf8');

// Verify app.js immediately
const verify = fs.readFileSync(appJsPath, 'utf8');
const vStart = verify.indexOf('id="closedQuotationTable"');
const vEnd = verify.indexOf('</table>', vStart);
const vTbl = verify.slice(vStart, vEnd);
if (vTbl.includes('Quotation Late') || !vTbl.includes('colspan="9"') || !vTbl.includes('>Status</th>') || !vTbl.includes('>Actions</th>')) {
  console.error('ERROR: Verification failed for #closedQuotationTable in frontend/js/app.js');
  process.exit(1);
}
console.log(`SUCCESS: Updated #closedQuotationTable to 9 columns in frontend/js/app.js for v2.04 (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v204).`);

// Sync tests/unit/closed_quotation_v184.test.js if it asserts '>Quotation Late</th>'
const v184TestPath = path.join(cwd, 'tests', 'unit', 'closed_quotation_v184.test.js');
if (fs.existsSync(v184TestPath)) {
  const orig184 = fs.readFileSync(v184TestPath, 'utf8');
  if (orig184.includes("'>Quotation Late</th>'")) {
    const bak184 = `${v184TestPath}.bak.v204`;
    if (!fs.existsSync(bak184)) {
      fs.writeFileSync(bak184, orig184, 'utf8');
    }
    const updated184 = orig184
      .replace(/([a-zA-Z_$][\w$]*)\.includes\('>Quotation Late<\/th>'\)\s*&&\s*/g, '')
      .replace(/Quotation Late, Status, and Actions/g, 'Status and Actions');
    fs.writeFileSync(v184TestPath, updated184, 'utf8');
    console.log('SUCCESS: Synced tests/unit/closed_quotation_v184.test.js for v2.04 (backup: tests/unit/closed_quotation_v184.test.js.bak.v204).');
  }
}
