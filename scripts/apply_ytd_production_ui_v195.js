/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v1.95:
 * - Updates ONLY renderReportProduction(container) inside frontend/js/app.js.
 * - Preserves exact "No." and "Policy No." header markup required by
 *   tests/unit/monthly_production_closed_report.test.js while keeping all
 *   v1.94 UI improvements for Report -> Year To date Production & Monthly Report:
 *     1. Header title (YTD): "Year To date Production"
 *     2. Summary table title (YTD): "Monthly Closed Policy Production To date"
 *     3. Detail table title (Monthly & YTD): "Monthly Closed Policy"
 *     4. Non-overlapping column widths (INSURED, Marketing, Policy No., dates, nominal) & 10-row paging
 */
const fs = require('node:fs');
const path = require('node:path');

const cwd = process.cwd();
const appJsPath = path.join(cwd, 'frontend', 'js', 'app.js');
const tplPath = path.join(cwd, 'scripts', 'renderReportProduction_v195.js.tpl');

if (!fs.existsSync(appJsPath)) {
  console.error('ERROR: frontend/js/app.js not found at', appJsPath);
  process.exit(1);
}
if (!fs.existsSync(tplPath)) {
  console.error('ERROR: template scripts/renderReportProduction_v195.js.tpl not found.');
  process.exit(1);
}

const original = fs.readFileSync(appJsPath, 'utf8');
const usesCrlf = original.includes('\r\n');

const startRegex = /async\s+function\s+renderReportProduction\s*\(\s*container\s*\)\s*\{/;
const endRegex = /\r?\n[ \t]*\r?\n[ \t]*async\s+function\s+renderReportRenewals\s*\(\s*container\s*\)\s*\{/;

const startMatch = startRegex.exec(original);
if (!startMatch) {
  console.error('ERROR: Could not locate renderReportProduction(container) in frontend/js/app.js');
  process.exit(1);
}
const startIdx = startMatch.index;

const afterStart = original.slice(startIdx);
const endMatch = endRegex.exec(afterStart);
if (!endMatch) {
  console.error('ERROR: Could not locate renderReportRenewals(container) boundary in frontend/js/app.js');
  process.exit(1);
}
const endIdx = startIdx + endMatch.index;

const rawTemplate = fs.readFileSync(tplPath, 'utf8').replace(/\r\n/g, '\n').trimEnd();
const normalizedTemplate = usesCrlf ? rawTemplate.replace(/\n/g, '\r\n') : rawTemplate;

const backupPath = `${appJsPath}.bak.v195`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}

const updated = original.slice(0, startIdx) + normalizedTemplate + original.slice(endIdx);
fs.writeFileSync(appJsPath, updated, 'utf8');

const verify = fs.readFileSync(appJsPath, 'utf8');
if (
  !verify.includes('<th class="py-3 px-4 text-center font-bold text-gray-600 uppercase whitespace-nowrap w-12">No.</th>') ||
  !verify.includes('<th class="py-3 px-4 text-left font-bold text-gray-600 uppercase whitespace-nowrap">Policy No.</th>') ||
  !verify.includes("'Year To date Production'")
) {
  console.error('ERROR: Verification failed after writing frontend/js/app.js');
  process.exit(1);
}

console.log(`SUCCESS: Updated renderReportProduction in frontend/js/app.js for v1.95 (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v195).`);
