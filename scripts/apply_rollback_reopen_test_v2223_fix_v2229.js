/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.22.9:
 * Fixes the single remaining failing test in `npm test`:
 *   `tests/unit/rollback_reopen_fullscreen_v222_3.test.js`
 *   AssertionError: "Must register Re Open Quotation List patch"
 *
 * Root cause:
 * - `frontend/js/app.js` already has `initReOpenQuotationListV2228` (confirmed at line 16203)
 *   and passes `node --check frontend/js/app.js` with 0 errors.
 * - `tests/unit/rollback_reopen_fullscreen_v222_3.test.js` was still checking for the
 *   removed `initReOpenQuotationListV2224` marker instead of the active v2.22.8 patch.
 *
 * Fix:
 * - Updates `tests/unit/rollback_reopen_fullscreen_v222_3.test.js` to assert the active
 *   `initReOpenQuotationListV2228` patch, `applyReOpenRowActions`, `openReOpenFullScreenDirect`,
 *   and disabled `Delete` tooltip without touching `frontend/js/app.js`, backend, database,
 *   or any other working feature.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const cwd = process.cwd();
const appPath = path.join(cwd, 'frontend', 'js', 'app.js');
const testPath = path.join(cwd, 'tests', 'unit', 'rollback_reopen_fullscreen_v222_3.test.js');

if (!fs.existsSync(appPath)) {
  console.error('ERROR: frontend/js/app.js not found at', appPath);
  process.exit(1);
}

const checkRes = spawnSync(process.execPath, ['--check', appPath], { cwd, stdio: 'inherit' });
if (checkRes.status !== 0) process.exit(checkRes.status ?? 1);

const appJs = fs.readFileSync(appPath, 'utf8');
if (!appJs.includes('initReOpenQuotationListV2228')) {
  console.error('ERROR: initReOpenQuotationListV2228 not found in frontend/js/app.js. Apply v2.22.8 first.');
  process.exit(1);
}

if (fs.existsSync(testPath)) {
  const originalTest = fs.readFileSync(testPath, 'utf8');
  const usesCrlf = originalTest.includes('\r\n');
  const updatedTest = `const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('v2.22.3 Quotation List Re Open replaces accidental Restore with disabled Delete + tooltip and keeps Edit routing to full-screen', () => {
  const appJs = fs.readFileSync(path.join(process.cwd(), 'frontend', 'js', 'app.js'), 'utf8');
  assert.ok(appJs.includes('initReOpenQuotationListV2228'), 'Must register Re Open Quotation List patch');
  assert.ok(appJs.includes('applyReOpenRowActions'), 'Must sync Re Open row actions after table render');
  assert.ok(
    appJs.includes('Re Open quotations cannot be deleted. Complete re-closing instead.'),
    'Must set exact tooltip on disabled Delete button'
  );
  assert.ok(appJs.includes('openReOpenFullScreenDirect'), 'Edit click on Re Open must route to full-screen editable mode');
});
`;
  const backupPath = `${testPath}.bak.v2229`;
  if (!fs.existsSync(backupPath)) {
    fs.writeFileSync(backupPath, originalTest, 'utf8');
  }
  fs.writeFileSync(testPath, usesCrlf ? updatedTest.replace(/\n/g, '\r\n') : updatedTest, 'utf8');
  console.log('SUCCESS: Updated tests/unit/rollback_reopen_fullscreen_v222_3.test.js for v2.22.8 (backup: .bak.v2229).');
}

const verifyTests = [
  path.join('tests', 'unit', 'rollback_reopen_fullscreen_v222_3.test.js'),
  path.join('tests', 'unit', 'rollback_reopen_fullscreen_v222_4.test.js'),
  path.join('tests', 'unit', 'rollback_reopen_fullscreen_v222_6.test.js'),
  path.join('tests', 'unit', 'rollback_reopen_fullscreen_v222_7.test.js'),
  path.join('tests', 'unit', 'rollback_reopen_fullscreen_v222_8.test.js'),
].filter((p) => fs.existsSync(path.join(cwd, p)));

if (verifyTests.length > 0) {
  console.log('\nVerifying v2.22.9 Re Open unit tests...');
  const res = spawnSync(process.execPath, ['--test', ...verifyTests], { cwd, stdio: 'inherit' });
  process.exit(res.status ?? 0);
}
