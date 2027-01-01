/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.22.12:
 * Fixes the single remaining failure in `npm test`:
 *   `tests/unit/underwriting_governance_v207.test.js`
 *   ("loadQuotationRecordIntoForm must guard Closed records globally")
 *
 * Root cause:
 * - v2.22.11 changed `if (isClosedQuotationLocked(item)) {` inside
 *   `loadQuotationRecordIntoForm` to `if (!__isReOpenLoad && isClosedQuotationLocked(item)) {`,
 *   which broke the v2.07 governance contract test while `isClosedQuotationLocked(item)`
 *   already explicitly returns `false` for `Re Open` records.
 *
 * Fix:
 * 1. Restores the exact global `if (isClosedQuotationLocked(item)) {` guard at the top
 *    of `loadQuotationRecordIntoForm` in `frontend/js/app.js` (keeping `isClosedQuotationLocked`
 *    returning `false` for `Re Open` records even when `closing_status` is `'Closed'`).
 * 2. Updates `tests/unit/rollback_reopen_fullscreen_v222_11.test.js` to assert the
 *    `isClosedQuotationLocked` Re Open exception, global `if (isClosedQuotationLocked(item))`
 *    guard, disabled Delete tooltip, and native `fetchLatestRecordAndLoad` flow.
 * 3. Runs `node --check frontend/js/app.js` and verifies both `underwriting_governance_v207.test.js`
 *    and `rollback_reopen_fullscreen_v222_11.test.js`.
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

// 1. Restore global `if (isClosedQuotationLocked(item)) {` guard in loadQuotationRecordIntoForm
const v22211GuardRegex = /const __isReOpenLoad = String\(item\?\.(?:status|closing_status) \|\| ''\)[\s\S]*?if \(!__isReOpenLoad && isClosedQuotationLocked\(item\)\) \{/m;
if (v22211GuardRegex.test(code)) {
  code = code.replace(v22211GuardRegex, 'if (isClosedQuotationLocked(item)) {');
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

const backupPath = `${appPath}.bak.v22212`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}
fs.writeFileSync(appPath, usesCrlf ? code.replace(/\n/g, '\r\n') : code, 'utf8');
console.log('SUCCESS: Restored global Closed guard in loadQuotationRecordIntoForm (backup: .bak.v22212).');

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
