/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.22.4:
 * Addresses the exact Quotation List `Re Open` row issues:
 *   1. Edit button on `Re Open` rows behaves identically to `Not Closed` (opens full-screen
 *      editable Registration Quotation, never trapped in read-only modal, no conflicting
 *      capture-phase intercept that stalls navigation).
 *   2. Replaces accidental `Restore` button on active `Re Open` rows with a disabled `Delete`
 *      button + tooltip: "Re Open quotations cannot be deleted. Complete re-closing instead."
 *   3. Retains backend `ERR_REOPEN_DELETE_FORBIDDEN` guard in `softDeleteQuotationRecord()`.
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

const REOPEN_TOOLTIP = 'Re Open quotations cannot be deleted. Complete re-closing instead.';

// Remove any prior v2.22.3 capture-phase block that could stall Edit clicks
const v2223Start = '// === v2.22.3 RE-OPEN QUOTATION LIST EDIT & DISABLED DELETE PATCH ===';
const v2223End = '// === END v2.22.3 RE-OPEN QUOTATION LIST EDIT & DISABLED DELETE PATCH ===';
if (code.includes(v2223Start) && code.includes(v2223End)) {
  const s = code.indexOf(v2223Start);
  const e = code.indexOf(v2223End) + v2223End.length;
  code = code.slice(0, s) + code.slice(e);
}

// Ensure openReOpenQuotationFullScreen opens directly in full-screen editable mode without race
const markerStart = '// === v2.22.4 RE-OPEN QUOTATION LIST EDIT & DISABLED DELETE ===';
const markerEnd = '// === END v2.22.4 RE-OPEN QUOTATION LIST EDIT & DISABLED DELETE ===';

const patchBlock = `${markerStart}
(function initReOpenQuotationListV2224() {
  if (window.__iibmsReOpenPatchV2224Installed) return;
  window.__iibmsReOpenPatchV2224Installed = true;

  const TOOLTIP = '${REOPEN_TOOLTIP}';

  function getQuotationRecordMap() {
    const map = new Map();
    const sources = [];
    if (Array.isArray(window.__latestQuotationRecords)) sources.push(window.__latestQuotationRecords);
    try {
      if (typeof quotMgmtRowsCache !== 'undefined' && Array.isArray(quotMgmtRowsCache)) {
        sources.push(quotMgmtRowsCache);
      }
    } catch {}
    for (const list of sources) {
      for (const rec of list) {
        if (rec && rec.id != null) map.set(String(rec.id), rec);
      }
    }
    return map;
  }

  function applyReOpenRowActions() {
    const table = document.getElementById('quotationTable');
    if (!table) return;
    const recMap = getQuotationRecordMap();

    table.querySelectorAll('tbody tr').forEach((tr) => {
      const editEl = tr.querySelector('[data-edit-quot], .btn-edit-quot');
      const id = editEl ? editEl.getAttribute('data-edit-quot') : null;
      const rec = id ? recMap.get(String(id)) : null;
      const statusCellText = (tr.children[8]?.textContent || tr.textContent || '');
      const isReOpen = rec
        ? String(rec.status || '').trim() === 'Re Open'
        : /\\bRe Open\\b/.test(statusCellText);

      if (!isReOpen) return;

      tr.querySelectorAll('button, a').forEach((el) => {
        const txt = (el.textContent || '').trim();
        if (txt === 'Restore' || el.hasAttribute('data-restore-quot') || el.classList.contains('btn-restore-quot')) {
          el.textContent = 'Delete';
          el.removeAttribute('data-restore-quot');
          el.removeAttribute('data-del-quot');
          el.classList.remove('btn-restore-quot', 'btn-del-quot', 'text-emerald-700', 'text-red-600', 'hover:underline');
          el.classList.add('text-slate-400', 'cursor-not-allowed', 'opacity-50', 'font-semibold');
          el.setAttribute('disabled', 'disabled');
          el.setAttribute('title', TOOLTIP);
        } else if (txt === 'Delete') {
          el.removeAttribute('data-del-quot');
          el.classList.remove('btn-del-quot', 'text-red-600', 'hover:underline');
          el.classList.add('text-slate-400', 'cursor-not-allowed', 'opacity-50', 'font-semibold');
          el.setAttribute('disabled', 'disabled');
          el.setAttribute('title', TOOLTIP);
        }
      });
    });

    const formDelBtn = document.getElementById('btnDeleteQuotationAction');
    const curStatus = String(document.getElementById('status')?.value || '').trim();
    if (formDelBtn && curStatus === 'Re Open') {
      formDelBtn.disabled = true;
      formDelBtn.title = TOOLTIP;
      formDelBtn.classList.add('opacity-40', 'cursor-not-allowed');
    }
  }

  function openReOpenLikeNotClosed(id, recFromCache) {
    window.__pendingReOpenQuotationRecord = recFromCache || { id: Number(id), status: 'Re Open', closing_status: 'Closed' };
    if (typeof navigateTo === 'function') {
      navigateTo('txn-registration-quotation');
    }
    const hydrate = () => {
      const pending = window.__pendingReOpenQuotationRecord;
      if (!pending) return;
      if (typeof loadQuotationRecordIntoForm === 'function') {
        loadQuotationRecordIntoForm(pending, false);
      }
      if (typeof setQuotationFormReadOnlyMode === 'function') {
        setQuotationFormReadOnlyMode(false);
      }
      if (typeof syncReOpenDeleteGuardUi === 'function') {
        syncReOpenDeleteGuardUi('Re Open');
      }
      window.__pendingReOpenQuotationRecord = null;
    };
    setTimeout(hydrate, 60);
    setTimeout(hydrate, 220);
  }

  const observer = new MutationObserver(() => applyReOpenRowActions());
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  }
  document.addEventListener('DOMContentLoaded', applyReOpenRowActions);
  setTimeout(applyReOpenRowActions, 200);

  // Delegate Edit click on Re Open rows identically to Not Closed full-screen edit
  document.addEventListener('click', async (ev) => {
    const editBtn = ev.target && ev.target.closest ? ev.target.closest('[data-edit-quot], .btn-edit-quot') : null;
    if (!editBtn) return;
    const tr = editBtn.closest('tr');
    if (!tr || !tr.closest('#quotationTable')) return;

    const id = editBtn.getAttribute('data-edit-quot');
    const recMap = getQuotationRecordMap();
    let rec = id ? recMap.get(String(id)) : null;
    const statusCellText = (tr.children[8]?.textContent || tr.textContent || '');
    const isReOpen = rec
      ? String(rec.status || '').trim() === 'Re Open'
      : /\\bRe Open\\b/.test(statusCellText);

    if (!isReOpen) return;

    ev.preventDefault();
    ev.stopPropagation();

    if (!rec && id && typeof apiRequest === 'function') {
      try {
        const res = await apiRequest('/master/quotation-records?limit=100&_ts=' + Date.now(), { cache: 'no-store' });
        const rows = Array.isArray(res?.data) ? res.data : (Array.isArray(res?.rows) ? res.rows : []);
        rec = rows.find((r) => String(r.id) === String(id)) || null;
      } catch {}
    }

    openReOpenLikeNotClosed(id, rec);
  });
})();
${markerEnd}`;

if (code.includes(markerStart) && code.includes(markerEnd)) {
  const s = code.indexOf(markerStart);
  const e = code.indexOf(markerEnd) + markerEnd.length;
  code = code.slice(0, s) + patchBlock + code.slice(e);
} else {
  code = code + '\n\n' + patchBlock + '\n';
}

const backupPath = `${appPath}.bak.v2224`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}
fs.writeFileSync(appPath, usesCrlf ? code.replace(/\n/g, '\r\n') : code, 'utf8');
console.log(`SUCCESS: Applied v2.22.4 Re Open Quotation List Edit & disabled Delete patch (backup: frontend/js/app.js.bak.v2224).`);

const checkRes = spawnSync(process.execPath, ['--check', appPath], { cwd, stdio: 'inherit' });
if (checkRes.status !== 0) process.exit(checkRes.status ?? 1);

const verifyTests = [
  path.join('tests', 'unit', 'rollback_reopen_fullscreen_v222_4.test.js'),
  path.join('tests', 'unit', 'rollback_reopen_fullscreen_v222_2.test.js'),
].filter((p) => fs.existsSync(path.join(cwd, p)));

if (verifyTests.length > 0) {
  const res = spawnSync(process.execPath, ['--test', ...verifyTests], { cwd, stdio: 'inherit' });
  process.exit(res.status ?? 0);
}
