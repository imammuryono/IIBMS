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
