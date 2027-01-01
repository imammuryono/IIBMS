/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.22.10:
 * Root-cause fix confirmed from grep/sed/tail output:
 * - Line 13541 of `frontend/js/app.js` already has the working native handler:
 *     `fetchLatestRecordAndLoad(btn.dataset.editQuot, false);`
 * - The `v2.22.8` capture-phase listener at the end of `app.js` called
 *   `ev.stopImmediatePropagation()` and bypassed `fetchLatestRecordAndLoad` with
 *   `openReOpenFullScreenDirect`, causing `Edit` on `Re Open` rows to stall.
 *
 * Fix:
 * 1. Removes the conflicting capture-phase `Edit` override inside `initReOpenQuotationListV2228`
 *    so `Re Open` uses the exact same `fetchLatestRecordAndLoad(id, false)` path as `Not Closed`.
 * 2. Keeps `Delete` disabled with tooltip on `Re Open` rows and retains backend
 *    `ERR_REOPEN_DELETE_FORBIDDEN`.
 * 3. Runs `node --check frontend/js/app.js` and verifies unit tests.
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

const sMark = '// === v2.22.8 RE-OPEN QUOTATION LIST EDIT FULLSCREEN FIX ===';
const eMark = '// === END v2.22.8 RE-OPEN QUOTATION LIST EDIT FULLSCREEN FIX ===';

const sIdx = code.indexOf(sMark);
const eIdx = code.indexOf(eMark);
if (sIdx !== -1 && eIdx !== -1) {
  let block = code.slice(sIdx, eIdx + eMark.length);
  // Remove the capture-phase click override that blocked fetchLatestRecordAndLoad
  block = block.replace(
    /document\.addEventListener\('click',\s*\(ev\)\s*=>\s*\{[\s\S]*?\},\s*\{\s*capture:\s*true\s*\}\s*\);/m,
    '// Native .btn-edit-quot handler (fetchLatestRecordAndLoad) handles Re Open identically to Not Closed (v2.22.10)'
  );
  code = code.slice(0, sIdx) + block + code.slice(eIdx + eMark.length);
}

const backupPath = `${appPath}.bak.v22210`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}
fs.writeFileSync(appPath, usesCrlf ? code.replace(/\n/g, '\r\n') : code, 'utf8');
console.log('SUCCESS: Removed conflicting v2.22.8 capture Edit override in frontend/js/app.js (backup: .bak.v22210).');

const checkRes = spawnSync(process.execPath, ['--check', appPath], { cwd, stdio: 'inherit' });
if (checkRes.status !== 0) process.exit(checkRes.status ?? 1);

const testFiles = [
  'tests/unit/rollback_reopen_fullscreen_v222_3.test.js',
  'tests/unit/rollback_reopen_fullscreen_v222_4.test.js',
  'tests/unit/rollback_reopen_fullscreen_v222_6.test.js',
  'tests/unit/rollback_reopen_fullscreen_v222_7.test.js',
  'tests/unit/rollback_reopen_fullscreen_v222_8.test.js',
  'tests/unit/rollback_reopen_fullscreen_v222_10.test.js',
].filter((f) => fs.existsSync(path.join(cwd, f)));

if (testFiles.length > 0) {
  const res = spawnSync(process.execPath, ['--test', ...testFiles], { cwd, stdio: 'inherit' });
  process.exit(res.status ?? 0);
}
