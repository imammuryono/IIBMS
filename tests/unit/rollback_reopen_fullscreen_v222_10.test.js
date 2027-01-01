const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('v2.22.10 Re Open Edit uses native fetchLatestRecordAndLoad flow and keeps Delete disabled with tooltip', () => {
  const appJs = fs.readFileSync(path.join(process.cwd(), 'frontend', 'js', 'app.js'), 'utf8');
  assert.ok(appJs.includes('fetchLatestRecordAndLoad(btn.dataset.editQuot, false)'), 'Native .btn-edit-quot handler must remain intact');
  assert.ok(!appJs.includes('ev.stopImmediatePropagation();'), 'Conflicting capture-phase stopImmediatePropagation must be removed');
  assert.ok(
    appJs.includes('Re Open quotations cannot be deleted. Complete re-closing instead.'),
    'Disabled Delete tooltip must remain intact'
  );
});

test('quotation edit keeps the clicked page row when the latest fetch does not include its ID', () => {
  const appJs = fs.readFileSync(path.join(process.cwd(), 'frontend', 'js', 'app.js'), 'utf8');
  const start = appJs.indexOf('const fetchLatestRecordAndLoad = async (quotId, openSlipAfter) => {');
  const end = appJs.indexOf('\n  if (pendingQuotationEditId)', start);
  assert.ok(start !== -1 && end !== -1, 'Quotation edit loader must exist');

  const loader = appJs.slice(start, end);
  assert.ok(
    loader.indexOf('const cachedItem = quotMgmtRowsCache.find') < loader.indexOf('const res = await apiRequest'),
    'Capture the selected page row before fetching the first 100 records'
  );
  assert.ok(
    loader.includes('if (cachedItem) loadQuotationRecordIntoForm(cachedItem, openSlipAfter)'),
    'Load the selected row if the latest fetch does not contain it'
  );
});

test('backend permits saving Re Open quotations while keeping Closed quotations locked', () => {
  const service = fs.readFileSync(
    path.join(process.cwd(), 'backend', 'modules', 'underwriting', 'quotation_slip.service.js'),
    'utf8'
  );
  const start = service.indexOf('async function updateQuotationRecord(');
  const end = service.indexOf('\nasync function softDeleteQuotationRecord(', start);
  assert.ok(start !== -1 && end !== -1, 'Quotation update function must exist');

  const updateFunction = service.slice(start, end);
  assert.match(
    updateFunction,
    /existing\.status === 'Closed' \|\| \(existing\.closing_status === 'Closed' && existing\.status !== 'Re Open'\)/,
    'Only a Re Open status may bypass the Closed closing_status lock'
  );
});
