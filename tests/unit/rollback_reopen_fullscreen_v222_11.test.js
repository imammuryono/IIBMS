const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('v2.22.13 Re Open Edit preserves v2.07 global Closed guard and keeps Delete disabled with tooltip', () => {
  const appJs = fs.readFileSync(path.join(process.cwd(), 'frontend', 'js', 'app.js'), 'utf8');
  assert.ok(
    appJs.includes("status === 're open' || status === 'reopen' || status === 're-open'"),
    'isClosedQuotationLocked must explicitly return false for Re Open records'
  );
  assert.ok(
    appJs.includes('if (isClosedQuotationLocked(item)) {'),
    'loadQuotationRecordIntoForm must preserve global isClosedQuotationLocked(item) guard for v2.07'
  );
  assert.ok(
    appJs.includes('Re Open quotations cannot be deleted. Complete re-closing instead.'),
    'Disabled Delete tooltip must remain intact'
  );
  assert.ok(
    appJs.includes('fetchLatestRecordAndLoad(btn.dataset.editQuot, false)'),
    'Native .btn-edit-quot flow must remain intact'
  );
});
