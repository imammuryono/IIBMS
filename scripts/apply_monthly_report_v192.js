/**
 * CRLF/LF-safe, idempotent patcher for IIBMS v1.92:
 * - Updates ONLY renderReportProduction(container) inside frontend/js/app.js
 *   (handles both Windows CRLF and Unix LF line endings cleanly).
 * - Report -> Monthly Production (activeView === 'report_production'):
 *     1. Header & summary table title: "Monthly Report"
 *     2. Single-year monthly table (no previous year comparison, no % increase/decrease)
 *     3. Detail table title: "Monthly Closed Policy" with wrapped non-overlapping INSURED column
 *     4. Paging limited to 10 rows per page (closedPolicyPortfolioPageSize = 10)
 * - Report -> Year To date Production (report_ytd_production):
 *     Preserved 100% as-is.
 * - Cleans up legacy monthly_report_v190.js script tag from frontend/index.html if present.
 */
const fs = require('node:fs');
const path = require('node:path');

const cwd = process.cwd();
const appJsPath = path.join(cwd, 'frontend', 'js', 'app.js');
const tplPath = path.join(cwd, 'scripts', 'renderReportProduction_v192.js.tpl');

if (!fs.existsSync(appJsPath)) {
  console.error('ERROR: frontend/js/app.js not found at', appJsPath);
  process.exit(1);
}
if (!fs.existsSync(tplPath)) {
  console.error('ERROR: template scripts/renderReportProduction_v192.js.tpl not found.');
  process.exit(1);
}

const original = fs.readFileSync(appJsPath, 'utf8');
const usesCrlf = original.includes('\r\n');
const eol = usesCrlf ? '\r\n' : '\n';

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

const backupPath = `${appJsPath}.bak.v192`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}

const updated = original.slice(0, startIdx) + normalizedTemplate + original.slice(endIdx);
fs.writeFileSync(appJsPath, updated, 'utf8');

// Verify immediately after write
const verify = fs.readFileSync(appJsPath, 'utf8');
if (!verify.includes("const isMonthlyReport = activeView === 'report_production';")) {
  console.error('ERROR: Verification failed after writing frontend/js/app.js');
  process.exit(1);
}
console.log(`SUCCESS: Updated renderReportProduction in frontend/js/app.js (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v192).`);

// Clean up v1.90 global DOM observer tag in frontend/index.html if present
const indexPath = path.join(cwd, 'frontend', 'index.html');
if (fs.existsSync(indexPath)) {
  const indexHtml = fs.readFileSync(indexPath, 'utf8');
  const cleanedHtml = indexHtml.replace(/\r?\n?[ \t]*<script\s+src="js\/monthly_report_v190\.js"><\/script>[ \t]*\r?\n?/g, eol);
  if (cleanedHtml !== indexHtml) {
    fs.writeFileSync(indexPath, cleanedHtml, 'utf8');
    console.log('SUCCESS: Removed legacy monthly_report_v190.js script tag from frontend/index.html.');
  }
}
