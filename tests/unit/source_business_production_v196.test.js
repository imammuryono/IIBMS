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

test('v1.96 Report -> Source Business Production uses updated headers, Marketing & Agent columns, and YoY comparison', () => {
  const block = getRenderReportProductionBlock();

  assert.ok(block.includes("const isSourceBusiness = activeView === 'report_source_business';"), 'Must isolate Source Business Production by activeView === report_source_business');
  assert.ok(block.includes("'Production Summary by Source Business'"), 'Header must be Production Summary by Source Business');
  assert.ok(block.includes("'Monthly Closed Policy Production by Source'"), 'Summary table title must be Monthly Closed Policy Production by Source');
  assert.ok(block.includes('<th rowspan="2" class="py-2 px-3 text-left font-bold text-slate-700 uppercase border-r border-gray-300 min-w-[170px]">Marketing</th>'), 'Source table must include Marketing header column');
  assert.ok(block.includes('<th rowspan="2" class="py-2 px-3 text-left font-bold text-slate-700 uppercase border-r border-gray-300 min-w-[170px]">Agent</th>'), 'Source table must include Agent header column after Marketing');
  assert.ok(block.includes('formatComparisonCells(row.premium, row.previous.premium)'), 'Source table must retain N : N-1 and % comparison');
});

test('v1.96 Report -> Source Business Production renders Chart of Source of Business with Marketing and Agent pie charts', () => {
  const block = getRenderReportProductionBlock();

  assert.ok(block.includes("'Chart of Source of Business'"), 'Bottom section title must be Chart of Source of Business');
  assert.ok(block.includes('aria-label="Marketing Production Pie Chart"'), 'Must render Marketing Production Pie Chart');
  assert.ok(block.includes('aria-label="Agent Production Pie Chart"'), 'Must render Agent Production Pie Chart');
  assert.ok(block.includes('conic-gradient('), 'Pie charts must render conic-gradient segments');
});
