const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function getRenderReportProductionBlock() {
  const appJsPath = path.join(process.cwd(), 'frontend', 'js', 'app.js');
  const source = fs.readFileSync(appJsPath, 'utf8');
  const start = source.indexOf('async function renderReportProduction(container) {');
  const end = source.indexOf('async function renderReportRenewals(container) {', start);
  assert.ok(start !== -1 && end !== -1, 'renderReportProduction block must exist in frontend/js/app.js');
  return source.slice(start, end);
}

test('v1.91 Report -> Monthly Production uses Monthly Report & Monthly Closed Policy with 10-row paging and wrapped INSURED column', () => {
  const block = getRenderReportProductionBlock();

  assert.ok(block.includes("const isMonthlyReport = activeView === 'report_production';"), 'Must isolate Monthly Report by activeView === report_production');
  assert.ok(block.includes("'Monthly Report'"), 'Monthly Production title must be Monthly Report');
  assert.ok(block.includes("'Monthly Closed Policy'"), 'Closed Policy table title must be Monthly Closed Policy');
  assert.ok(block.includes('const closedPolicyPortfolioPageSize = 10;'), 'Monthly Closed Policy paging must be limited to 10 rows per page');
  assert.ok(
    block.includes('whitespace-normal break-words leading-snug align-top'),
    'INSURED column must wrap cleanly to prevent text overlap'
  );
  assert.ok(block.includes('Grand Total (${reportYear})'), 'Monthly Closed Policy footer must show single-year Grand Total without YoY comparison');
});

test('v1.91 Report -> Year To date Production preserves YoY comparison layout and comparison footer', () => {
  const block = getRenderReportProductionBlock();

  assert.ok(block.includes('formatComparisonCells(row.premium, row.previous.premium)'), 'YTD Production must keep YoY comparison cells');
  assert.ok(block.includes('Comparison (${reportYear} : ${previousYear})'), 'YTD Production must keep N : N-1 footer comparison');
});
