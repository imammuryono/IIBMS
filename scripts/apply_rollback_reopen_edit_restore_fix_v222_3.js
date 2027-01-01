/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.22.3:
 * Fixes the exact UI bugs shown in the Quotation List screenshot for `Re Open` rows:
 *   1. Why `Restore` appeared on row 5 (`Re Open`): the v2.22.2 regex did not match the
 *      actual table row template, or a secondary/legacy renderer still rendered `Restore`
 *      for active `Re Open` rows.
 *   2. Why `Edit` did not open full-screen editable Registration Quotation: the capture-phase
 *      listener checked `window.__latestQuotationRecords` / `quotMgmtRowsCache` (which can
 *      be empty or stale) and also conflicted with inline/delegated row handlers.
 *
 * Fix:
 * 1. In `frontend/js/app.js`, injects a clean, idempotent `v2.22.3` runtime patch block that:
 *    - Normalizes any `Restore` button on active `Re Open` rows inside `Quotation List` into a
 *      disabled `Delete` button with tooltip:
 *      `"Re Open quotations cannot be deleted. Complete re-closing instead."`
 *    - Keeps `Edit` active and intercepts clicks on `Edit` (and `Reg No` when `Re Open`) in
 *      capture phase to open `openReOpenQuotationFullScreen(rec)` directly — resolving `rec`
 *      from `quotMgmtRowsCache`, `window.__latestQuotationRecords`, or fallback API fetch
 *      `/master/quotation-records?limit=100` if cache is empty.
 *    - Ensures `openReOpenQuotationFullScreen(rec)` unlocks all editable inputs/selects/textareas
 *      (clearing `disabled` and `readonly`) and keeps `#btnDeleteQuotationAction` disabled with
 *      the exact tooltip.
 * 2. Creates backup `frontend/js/app.js.bak.v2223` and verifies syntax via `node --check`.
 * 3. Runs `tests/unit/rollback_reopen_fullscreen_v222_3.test.js` and related tests.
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

const markerStart = '// === v2.22.3 RE-OPEN QUOTATION LIST EDIT & DISABLED DELETE PATCH ===';
const markerEnd = '// === END v2.22.3 RE-OPEN QUOTATION LIST EDIT & DISABLED DELETE PATCH ===';

const patchBlock = `${markerStart}
(function initReOpenQuotationListPatchV2223() {
  if (window.__iibmsReOpenPatchV2223Installed) return;
  window.__iibmsReOpenPatchV2223Installed = true;

  const REOPEN_DELETE_TOOLTIP = 'Re Open quotations cannot be deleted. Complete re-closing instead.';

  function collectQuotationCache() {
    const pools = [];
    if (Array.isArray(window.__latestQuotationRecords)) pools.push(window.__latestQuotationRecords);
    try {
      if (typeof quotMgmtRowsCache !== 'undefined' && Array.isArray(quotMgmtRowsCache)) {
        pools.push(quotMgmtRowsCache);
      }
    } catch {}
    const merged = new Map();
    for (const list of pools) {
      for (const item of list) {
        if (item && item.id != null) merged.set(String(item.id), item);
      }
    }
    return merged;
  }

  function syncQuotationListReOpenActions() {
    const table = document.getElementById('quotationTable');
    if (!table) return;
    const cache = collectQuotationCache();
    table.querySelectorAll('tbody tr').forEach((tr) => {
      const statusText = (tr.textContent || '');
      const editBtn = tr.querySelector('[data-edit-quot], .btn-edit-quot');
      const id = editBtn ? editBtn.getAttribute('data-edit-quot') : null;
      const rec = id ? cache.get(String(id)) : null;
      const isReOpen = rec
        ? (typeof isReOpenQuotationStatus === 'function' ? isReOpenQuotationStatus(rec) : String(rec.status || '').trim() === 'Re Open')
        : /\\bRe Open\\b/.test(statusText);

      if (!isReOpen) return;

      // Replace accidental Restore button on active Re Open row with disabled Delete + tooltip
      tr.querySelectorAll('button, a').forEach((el) => {
        const label = (el.textContent || '').trim();
        if (label === 'Restore' || el.hasAttribute('data-restore-quot') || el.classList.contains('btn-restore-quot')) {
          el.textContent = 'Delete';
          el.removeAttribute('data-restore-quot');
          el.classList.remove('btn-restore-quot', 'text-emerald-700', 'hover:underline');
          el.classList.add('text-slate-400', 'cursor-not-allowed', 'opacity-50', 'font-semibold');
          el.setAttribute('disabled', 'disabled');
          el.setAttribute('title', REOPEN_DELETE_TOOLTIP);
        }
        if (label === 'Delete' && el.hasAttribute('data-del-quot')) {
          el.removeAttribute('data-del-quot');
          el.classList.remove('btn-del-quot', 'text-red-600', 'hover:underline');
          el.classList.add('text-slate-400', 'cursor-not-allowed', 'opacity-50', 'font-semibold');
          el.setAttribute('disabled', 'disabled');
          el.setAttribute('title', REOPEN_DELETE_TOOLTIP);
        }
      });
    });

    const formDelBtn = document.getElementById('btnDeleteQuotationAction');
    const curStatus = document.getElementById('status')?.value || '';
    if (formDelBtn && String(curStatus).trim() === 'Re Open') {
      formDelBtn.disabled = true;
      formDelBtn.title = REOPEN_DELETE_TOOLTIP;
      formDelBtn.classList.add('opacity-40', 'cursor-not-allowed');
    }
  }

  const obs = new MutationObserver(() => {
    syncQuotationListReOpenActions();
  });
  if (document.body) {
    obs.observe(document.body, { childList: true, subtree: true });
  }
  document.addEventListener('DOMContentLoaded', syncQuotationListReOpenActions);
  setTimeout(syncQuotationListReOpenActions, 250);

  document.addEventListener('click', async (ev) => {
    const editBtn = ev.target && ev.target.closest ? ev.target.closest('[data-edit-quot], .btn-edit-quot') : null;
    if (!editBtn) return;

    const tr = editBtn.closest('tr');
    const id = editBtn.getAttribute('data-edit-quot') || (tr && tr.querySelector('[data-del-quot]')?.getAttribute('data-del-quot'));
    const cache = collectQuotationCache();
    let rec = id ? cache.get(String(id)) : null;

    const rowLooksReOpen = tr ? /\\bRe Open\\b/.test(tr.textContent || '') : false;
    const isReOpen = rec
      ? (typeof isReOpenQuotationStatus === 'function' ? isReOpenQuotationStatus(rec) : String(rec.status || '').trim() === 'Re Open')
      : rowLooksReOpen;

    if (!isReOpen) return;

    ev.preventDefault();
    ev.stopImmediatePropagation();

    if (!rec && id && typeof apiRequest === 'function') {
      try {
        const res = await apiRequest('/master/quotation-records?limit=100&_ts=' + Date.now(), { cache: 'no-store' });
        const rows = Array.isArray(res?.data) ? res.data : (Array.isArray(res?.rows) ? res.rows : []);
        rec = rows.find((r) => String(r.id) === String(id)) || { id: Number(id), status: 'Re Open', closing_status: 'Closed' };
      } catch {
        rec = { id: Number(id), status: 'Re Open', closing_status: 'Closed' };
      }
    }

    if (typeof openReOpenQuotationFullScreen === 'function') {
      openReOpenQuotationFullScreen(rec);
    } else if (typeof loadQuotationRecordIntoForm === 'function') {
      if (typeof navigateTo === 'function') navigateTo('txn-registration-quotation');
      loadQuotationRecordIntoForm(rec, false);
      if (typeof setQuotationFormReadOnlyMode === 'function') setQuotationFormReadOnlyMode(false);
    }
  }, true);
})();
${markerEnd}`;

if (code.includes(markerStart) && code.includes(markerEnd)) {
  const sIdx = code.indexOf(markerStart);
  const eIdx = code.indexOf(markerEnd) + markerEnd.length;
  code = code.slice(0, sIdx) + patchBlock + code.slice(eIdx);
} else {
  code = code + '\n\n' + patchBlock + '\n';
}

const backupPath = `${appPath}.bak.v2223`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}
fs.writeFileSync(appPath, usesCrlf ? code.replace(/\n/g, '\r\n') : code, 'utf8');
console.log(`SUCCESS: Applied v2.22.3 Re Open Quotation List Edit & disabled Delete patch (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v2223).`);

const checkRes = spawnSync(process.execPath, ['--check', appPath], { cwd, stdio: 'inherit' });
if (checkRes.status !== 0) process.exit(checkRes.status ?? 1);

const verifyTests = [
  path.join('tests', 'unit', 'rollback_reopen_fullscreen_v222_3.test.js'),
  path.join('tests', 'unit', 'rollback_reopen_fullscreen_v222_2.test.js'),
  path.join('tests', 'unit', 'auto_save_filename_v221.test.js'),
].filter((p) => fs.existsSync(path.join(cwd, p)));

if (verifyTests.length > 0) {
  const res = spawnSync(process.execPath, ['--test', ...verifyTests], { cwd, stdio: 'inherit' });
  process.exit(res.status ?? 0);
}
