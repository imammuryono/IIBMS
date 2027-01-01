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

test('v1.94 Report -> Year To date Production uses updated header and table titles while preserving YoY layout', () => {
  const block = getRenderReportProductionBlock();

  assert.ok(block.includes("const isYtdProduction = activeView === 'report_ytd_production';"), 'Must target report_ytd_production explicitly');
  assert.ok(block.includes("'Year To date Production'"), 'YTD header must be Year To date Production');
  assert.ok(block.includes("'Monthly Closed Policy Production To date'"), 'YTD summary table title must be Monthly Closed Policy Production To date');
  assert.ok(block.includes("const closedTableTitle = usePolishedClosedTable ? 'Monthly Closed Policy' : 'Closed Policy Portfolio';"), 'YTD closed table title must be Monthly Closed Policy');
  assert.ok(block.includes('formatComparisonCells(row.premium, row.previous.premium)'), 'YTD must preserve 3-column YoY comparison layout');
});

test('v1.94 Monthly Closed Policy applies non-overlapping column styling and 10-row paging', () => {
  const block = getRenderReportProductionBlock();

  assert.ok(block.includes('min-w-[260px] max-w-[340px] whitespace-normal break-words leading-snug align-top'), 'INSURED column must have spacious non-overlapping wrap styling');
  assert.ok(block.includes('min-w-[160px] max-w-[220px] whitespace-normal break-words leading-snug align-top'), 'Marketing column must wrap cleanly without colliding');
  assert.ok(block.includes('min-w-[155px]'), 'Financial columns must reserve sufficient width so values do not stack');
  assert.ok(block.includes('const closedPolicyPortfolioPageSize = 10;'), 'Monthly Closed Policy paging must be limited to 10 rows per page');
});
