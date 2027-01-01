/**
 * IIBMS v2.27.1 — UI Polish for Report -> Renewal Reminder (Policy Expiry & Renewal Monitoring)
 * Prevents text stacking on Client, QQ Name, COB, and makes Ageing bucket widths auto-fit their data.
 * Touches ONLY the #renewalReminderAgeingTable block inside renderReportRenewals in frontend/js/app.js.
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

const oldTableHeader = `      <div class="table-responsive overflow-x-auto border border-slate-200 rounded-lg">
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
      </div>`;

const newTableHeader = `      <div class="table-responsive overflow-x-auto border border-slate-200 rounded-lg shadow-sm">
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
      </div>`;

const oldRowHtml = `              <tr class="hover:bg-slate-50">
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
              </tr>`;

const newRowHtml = `              <tr class="odd:bg-white even:bg-slate-50/50 hover:bg-blue-50/40 transition-colors">
                <td class="py-2.5 px-3.5 text-center text-slate-500 tabular-nums align-middle whitespace-nowrap border border-slate-200">\${no}</td>
                <td class="py-2.5 px-3.5 font-mono font-semibold text-blue-800 align-middle whitespace-nowrap border border-slate-200">\${escapeHtml(row.reg_no)}</td>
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
              </tr>`;

const oldFootHtml = `        <tr>
          <td colspan="8" class="py-2.5 px-3 text-left border border-gray-300">Total</td>
          <td class="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap text-red-700 border border-gray-300">\${formatCurrency(totals.overdue, 'IDR')}</td>
          <td class="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap border border-gray-300">\${formatCurrency(totals.d0_30, 'IDR')}</td>
          <td class="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap border border-gray-300">\${formatCurrency(totals.d31_60, 'IDR')}</td>
          <td class="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap border border-gray-300">\${formatCurrency(totals.d61_90, 'IDR')}</td>
          <td class="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap border border-gray-300">\${formatCurrency(totals.d91_120, 'IDR')}</td>
          <td class="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap border border-gray-300">\${formatCurrency(totals.gt120, 'IDR')}</td>
        </tr>`;

const newFootHtml = `        <tr>
          <td colspan="8" class="py-3 px-3.5 text-left uppercase tracking-wide text-[11px] border border-slate-300">Total</td>
          <td class="py-3 px-3.5 text-right font-mono tabular-nums whitespace-nowrap w-auto text-red-700 border border-slate-300">\${formatCurrency(totals.overdue, 'IDR')}</td>
          <td class="py-3 px-3.5 text-right font-mono tabular-nums whitespace-nowrap w-auto border border-slate-300">\${formatCurrency(totals.d0_30, 'IDR')}</td>
          <td class="py-3 px-3.5 text-right font-mono tabular-nums whitespace-nowrap w-auto border border-slate-300">\${formatCurrency(totals.d31_60, 'IDR')}</td>
          <td class="py-3 px-3.5 text-right font-mono tabular-nums whitespace-nowrap w-auto border border-slate-300">\${formatCurrency(totals.d61_90, 'IDR')}</td>
          <td class="py-3 px-3.5 text-right font-mono tabular-nums whitespace-nowrap w-auto border border-slate-300">\${formatCurrency(totals.d91_120, 'IDR')}</td>
          <td class="py-3 px-3.5 text-right font-mono tabular-nums whitespace-nowrap w-auto border border-slate-300">\${formatCurrency(totals.gt120, 'IDR')}</td>
        </tr>`;

let changed = false;
if (work.includes(norm(oldTableHeader))) {
  work = work.replace(norm(oldTableHeader), norm(newTableHeader));
  changed = true;
}
if (work.includes(norm(oldRowHtml))) {
  work = work.replace(norm(oldRowHtml), norm(newRowHtml));
  changed = true;
}
if (work.includes(norm(oldFootHtml))) {
  work = work.replace(norm(oldFootHtml), norm(newFootHtml));
  changed = true;
}

if (!changed) {
  if (work.includes('id="renewalReminderAgeingTable" class="w-max min-w-full table-auto')) {
    console.log('[OK] Renewal Reminder UI polish (v2.27.1) is already applied.');
    process.exit(0);
  }
  console.error('[ERROR] Could not locate v2.27.0 Renewal Reminder table markup in frontend/js/app.js');
  process.exit(1);
}

const backupPath = `${targetPath}.bak_v2271`;
fs.writeFileSync(backupPath, original, 'utf8');
const finalOutput = newline === '\r\n' ? work.replace(/\n/g, '\r\n') : work;
fs.writeFileSync(targetPath, finalOutput, 'utf8');
console.log(`[SUCCESS] Applied v2.27.1 UI polish to ${targetPath}. Backup saved at ${backupPath}`);
