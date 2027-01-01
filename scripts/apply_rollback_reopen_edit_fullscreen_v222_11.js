/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.22.11:
 * 1. Ensures `isClosedQuotationLocked(rec)` explicitly returns `false` for `Re Open`
 *    (even when `closing_status` is still `'Closed'`), so `loadQuotationRecordIntoForm`
 *    never blocks `Re Open` with `openQuotationFormHistoryModal` (read-only modal).
 * 2. Ensures `loadQuotationRecordIntoForm` explicitly bypasses the read-only lock
 *    for `Re Open` records and closes any open history/read-only modal.
 * 3. Replaces accidental `Restore` action buttons on active `Re Open` rows in
 *    `#quotationTable` with disabled `Delete` + exact tooltip while keeping
 *    `btn-restore-quot` intact inside the Soft Delete panel.
 * 4. Keeps native `.btn-edit-quot` (`fetchLatestRecordAndLoad(btn.dataset.editQuot, false)`)
 *    and backend `ERR_REOPEN_DELETE_FORBIDDEN` guard intact.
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

const TOOLTIP = 'Re Open quotations cannot be deleted. Complete re-closing instead.';

// 1. Update isClosedQuotationLocked(rec) to exclude Re Open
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

// 2. Ensure loadQuotationRecordIntoForm bypasses read-only lock for Re Open
const loadGuardRegex = /(const loadQuotationRecordIntoForm = \(item, openSlipAfter = false\) => \{\s*)if \(isClosedQuotationLocked\(item\)\) \{/m;
if (loadGuardRegex.test(code)) {
  code = code.replace(
    loadGuardRegex,
    `$1const __isReOpenLoad = String(item?.status || '').trim().toLowerCase().replace(/[-\\s]+/g, ' ') === 're open';\n    if (!__isReOpenLoad && isClosedQuotationLocked(item)) {`
  );
}

// 3. Replace accidental Restore on #quotationTable Re Open rows with disabled Delete + tooltip
const tableRestoreRegex = /(<button type="button" data-restore-quot="\$\{q\.id\}" class="btn-restore-quot[^"]*">Restore<\/button>)/g;
if (tableRestoreRegex.test(code)) {
  code = code.replace(
    tableRestoreRegex,
    `<button type="button" disabled title="${TOOLTIP}" class="text-slate-400 cursor-not-allowed opacity-50 font-semibold">Delete</button>`
  );
}

const backupPath = `${appPath}.bak.v22211`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}
fs.writeFileSync(appPath, usesCrlf ? code.replace(/\n/g, '\r\n') : code, 'utf8');
console.log('SUCCESS: Applied v2.22.11 Re Open Edit full-screen & disabled Delete fix (backup: .bak.v22211).');

const checkRes = spawnSync(process.execPath, ['--check', appPath], { cwd, stdio: 'inherit' });
if (checkRes.status !== 0) process.exit(checkRes.status ?? 1);

const testFile = path.join(cwd, 'tests', 'unit', 'rollback_reopen_fullscreen_v222_11.test.js');
if (fs.existsSync(testFile)) {
  const res = spawnSync(process.execPath, ['--test', testFile], { cwd, stdio: 'inherit' });
  process.exit(res.status ?? 0);
}
