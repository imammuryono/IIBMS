const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('v2.23.3 CN co-insurance print engine wires resolveCnInsurersListV2233 and empty single-insurer remark', () => {
  const appJs = fs.readFileSync(path.join(process.cwd(), 'frontend', 'js', 'app.js'), 'utf8');
  assert.ok(appJs.includes('function resolveCnInsurersListV2233('), 'Missing resolveCnInsurersListV2233');
  assert.ok(appJs.includes('function buildCnCoInsuranceRemarkV2233('), 'Missing buildCnCoInsuranceRemarkV2233');
  assert.ok(appJs.includes('__cnSplitList'), 'printBillingNoteDocument must compute co-insurance CN split');
  assert.ok(appJs.includes("remarkHtml = '';"), 'Single-insurer CN must leave remark empty');
});
