/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v1.94:
 * - Updates ONLY renderReportProduction(container) inside frontend/js/app.js.
 * - Report -> Year To date Production (activeView === 'report_ytd_production'):
 *     1. Header title: "Year To date Production"
 *     2. Summary table title: "Monthly Closed Policy Production To date" (retains 3-column YoY layout)
 *     3. Detail table title: "Monthly Closed Policy"
 *     4. Polished non-overlapping column layout (INSURED, Marketing, Policy No., dates, financial columns)
 *        with 10 rows per page (closedPolicyPortfolioPageSize = 10)
 * - Report -> Monthly Production (activeView === 'report_production'):
 *     Preserved 100% as-is ("Monthly Report", single-year summary, "Monthly Closed Policy", 10 rows/page).
 * - Other views & modules: untouched.
 */
const fs = require('node:fs');
const path = require('node:path');

const cwd = process.cwd();
const appJsPath = path.join(cwd, 'frontend', 'js', 'app.js');
const tplPath = path.join(cwd, 'scripts', 'renderReportProduction_v194.js.tpl');

if (!fs.existsSync(appJsPath)) {
  console.error('ERROR: frontend/js/app.js not found at', appJsPath);
  process.exit(1);
}
if (!fs.existsSync(tplPath)) {
  console.error('ERROR: template scripts/renderReportProduction_v194.js.tpl not found.');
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

const backupPath = `${appJsPath}.bak.v194`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}

const updated = original.slice(0, startIdx) + normalizedTemplate + original.slice(endIdx);
fs.writeFileSync(appJsPath, updated, 'utf8');

const verify = fs.readFileSync(appJsPath, 'utf8');
if (
  !verify.includes("const isYtdProduction = activeView === 'report_ytd_production';") ||
  !verify.includes("'Year To date Production'") ||
  !verify.includes("'Monthly Closed Policy Production To date'")
) {
  console.error('ERROR: Verification failed after writing frontend/js/app.js');
  process.exit(1);
}

console.log(`SUCCESS: Updated renderReportProduction in frontend/js/app.js for v1.94 (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v194).`);
