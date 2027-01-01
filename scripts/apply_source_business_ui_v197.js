/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v1.97:
 * - Updates ONLY renderReportProduction(container) inside frontend/js/app.js.
 * - Report -> Source Business Production (activeView === 'report_source_business'):
 *     1. Chart of Source of Business: adds Premium & Net Brokerage metric selector
 *        and displays Year-to-Date (N : N-1) comparisons + % on both Marketing and Agent pie charts.
 *     2. Monthly Closed Policy Production by Source: adds Production Month filter
 *        (#reportSourceMonth) affecting rows & Grand Total while keeping YoY N : N-1 & %.
 * - Preserves Report -> Monthly Production, Report -> Year To date Production,
 *   and all other modules & unit tests untouched.
 */
const fs = require('node:fs');
const path = require('node:path');

const cwd = process.cwd();
const appJsPath = path.join(cwd, 'frontend', 'js', 'app.js');
const tplPath = path.join(cwd, 'scripts', 'renderReportProduction_v197.js.tpl');

if (!fs.existsSync(appJsPath)) {
  console.error('ERROR: frontend/js/app.js not found at', appJsPath);
  process.exit(1);
}
if (!fs.existsSync(tplPath)) {
  console.error('ERROR: template scripts/renderReportProduction_v197.js.tpl not found.');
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

const backupPath = `${appJsPath}.bak.v197`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}

const updated = original.slice(0, startIdx) + normalizedTemplate + original.slice(endIdx);
fs.writeFileSync(appJsPath, updated, 'utf8');

const verify = fs.readFileSync(appJsPath, 'utf8');
if (
  !verify.includes('id="reportSourceMonth"') ||
  !verify.includes('id="reportSourceChartMetric"') ||
  !verify.includes('formatComparison(marketingSourcePie.totalValue, marketingSourcePie.totalPreviousValue)')
) {
  console.error('ERROR: Verification failed after writing frontend/js/app.js');
  process.exit(1);
}

console.log(`SUCCESS: Updated renderReportProduction in frontend/js/app.js for v1.97 (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v197).`);
