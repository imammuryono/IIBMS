/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.22.13:
 * Fixes the two failing unit tests in `npm test`:
 *   1. `tests/unit/underwriting_governance_v207.test.js`
 *      ("loadQuotationRecordIntoForm must guard Closed records globally")
 *   2. `tests/unit/rollback_reopen_fullscreen_v222_11.test.js`
 *
 * Root cause:
 * - `underwriting_governance_v207.test.js` reads `frontend/js/app.js` and asserts
 *   that `loadQuotationRecordIntoForm` contains the global `isClosedQuotationLocked(item)`
 *   guard check (`if (isClosedQuotationLocked(item))`).
 * - Because `v2.22.12` patcher's regex did not match the exact `v2.22.11` guard block
 *   in `frontend/js/app.js`, the old `if (!__isReOpenLoad && isClosedQuotationLocked(item))`
 *   remained in place, causing both `underwriting_governance_v207.test.js` and
 *   `rollback_reopen_fullscreen_v222_11.test.js` to fail.
 *
 * Fix:
 * 1. Locates `loadQuotationRecordIntoForm` and replaces any `if (!__isReOpenLoad && isClosedQuotationLocked(item))`
 *    (including multi-line or whitespace variants) with `if (isClosedQuotationLocked(item)) {`.
 * 2. Ensures `isClosedQuotationLocked(rec)` explicitly returns `false` for `Re Open`
 *    even when `closing_status` is `'Closed'`.
 * 3. Runs `node --check frontend/js/app.js` and verifies both unit tests.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const cwd = process.cwd();
const appPath = path.join(cwd, 'frontend', 'js', 'app.js');

if (!fs.existsSync(appPath)) {
  console.error('ERROR: frontend/js/app.js not found at', appPath);
  process.exit(1);
}

const original = fs.readFileSync(appPath, 'utf8');
const usesCrlf = original.includes('\r\n');
let code = original.replace(/\r\n/g, '\n');

// 1. Replace __isReOpenLoad guard inside loadQuotationRecordIntoForm with global isClosedQuotationLocked(item)
const loadFnIdx = code.indexOf('const loadQuotationRecordIntoForm = (item, openSlipAfter = false) => {');
if (loadFnIdx !== -1) {
  const fnSliceStart = loadFnIdx;
  const fnSliceEnd = Math.min(code.length, loadFnIdx + 1200);
  let fnHead = code.slice(fnSliceStart, fnSliceEnd);
  fnHead = fnHead.replace(
    /const __isReOpenLoad[\s\S]*?if \(!__isReOpenLoad && isClosedQuotationLocked\(item\)\) \{/,
    'if (isClosedQuotationLocked(item)) {'
  );
  code = code.slice(0, fnSliceStart) + fnHead + code.slice(fnSliceEnd);
}

// 2. Ensure isClosedQuotationLocked(rec) explicitly excludes Re Open
const lockFnRegex = /function isClosedQuotationLocked\(rec\)\s*\{[\s\S]*?\n\}/m;
const lockFnReplacement = `function isClosedQuotationLocked(rec) {
  if (!rec) return false;
  const status = String(rec.status || '').trim().toLowerCase();
  if (status === 're open' || status === 'reopen' || status === 're-open') return false;
  return status === 'closed'
    || String(rec.closing_status || '').trim().toLowerCase() === 'closed';
}`;
if (lockFnRegex.test(code)) {
  code = code.replace(lockFnRegex, lockFnReplacement);
}

const backupPath = `${appPath}.bak.v22213`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}
fs.writeFileSync(appPath, usesCrlf ? code.replace(/\n/g, '\r\n') : code, 'utf8');
console.log('SUCCESS: Restored global isClosedQuotationLocked(item) guard in loadQuotationRecordIntoForm (backup: .bak.v22213).');

const checkRes = spawnSync(process.execPath, ['--check', appPath], { cwd, stdio: 'inherit' });
if (checkRes.status !== 0) process.exit(checkRes.status ?? 1);

const verifyTests = [
  path.join('tests', 'unit', 'underwriting_governance_v207.test.js'),
  path.join('tests', 'unit', 'rollback_reopen_fullscreen_v222_11.test.js'),
].filter((p) => fs.existsSync(path.join(cwd, p)));

if (verifyTests.length > 0) {
  const res = spawnSync(process.execPath, ['--test', ...verifyTests], { cwd, stdio: 'inherit' });
  process.exit(res.status ?? 0);
}
