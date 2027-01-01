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

test('v1.97 Chart of Source of Business provides Premium and Net Brokerage selector with YTD (N : N-1) comparison', () => {
  const block = getRenderReportProductionBlock();

  assert.ok(block.includes('id="reportSourceChartMetric"'), 'Chart of Source of Business must include metric selector');
  assert.ok(block.includes('<option value="premium"'), 'Metric selector must include Premium option');
  assert.ok(block.includes('<option value="net_brokerage"'), 'Metric selector must include Net Brokerage option');
  assert.ok(block.includes('YTD (${reportYear} : ${previousYear})'), 'Chart of Source of Business must display Year to Date (N : N-1) label');
  assert.ok(block.includes('formatComparison(marketingSourcePie.totalValue, marketingSourcePie.totalPreviousValue)'), 'Marketing chart must show YTD N : N-1 total');
  assert.ok(block.includes('formatComparison(agentSourcePie.totalValue, agentSourcePie.totalPreviousValue)'), 'Agent chart must show YTD N : N-1 total');
});

test('v1.97 Monthly Closed Policy Production by Source includes Production Month filter', () => {
  const block = getRenderReportProductionBlock();

  assert.ok(block.includes('id="reportSourceMonth"'), 'Monthly Closed Policy Production by Source must include Production Month filter');
  assert.ok(block.includes('Production Month'), 'Month filter label must read Production Month');
  assert.ok(block.includes("'reportSourceMonth', 'reportSourceChartMetric'"), 'Month and metric selectors must trigger report re-render on change');
  assert.ok(block.includes('sourceGrandTotal.premium, sourcePreviousGrandTotal.premium'), 'Grand Total must reflect the filtered Production Month');
});
