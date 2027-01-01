const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Construction Classes page uses English labels and numbered rows', () => {
  const appSource = fs.readFileSync(path.join(__dirname, '../../frontend/js/app.js'), 'utf8');

  const hasExpectedLabel =
    appSource.includes("label: 'Construction Classes'") ||
    appSource.includes("label: 'Class Constructions'");
  assert.ok(hasExpectedLabel, 'Menu label must use Construction Classes');
  assert.ok(appSource.includes("h1 class=\"text-2xl font-bold text-gray-800\"><i class=\"fas fa-hard-hat"), 'Page must use a clear Construction Classes heading');
  assert.ok(appSource.includes('Manage construction class master data'), 'Page subtitle must be in English');
  assert.ok(appSource.includes('py-3 px-4 w-16 text-center text-xs font-medium text-gray-500 uppercase">No.</th>'), 'Construction class table must include No.');
  assert.ok(appSource.includes('py-3 px-4 w-48 text-left text-xs font-medium text-gray-500 uppercase">Construction Class'), 'Construction class table must use English headers');
  assert.ok(appSource.includes('const rowNumber = ((ccPage - 1) * Number(meta.limit || 15)) + index + 1;'), 'Construction class rows must display sequential numbers across pages');
  assert.ok(appSource.includes('Construction Class I'), 'Class I label must be in English');
  assert.ok(appSource.includes('Construction Class II'), 'Class II label must be in English');
  assert.ok(appSource.includes('Construction Class III'), 'Class III label must be in English');
});
