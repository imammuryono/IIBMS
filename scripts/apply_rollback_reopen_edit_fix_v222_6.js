/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.22.6:
 * Fixes the exact remaining bug on Quotation List rows with status `Re Open`:
 * Delete is already disabled, while Edit still does not open full-screen editable
 * Registration Quotation.
 *
 * Root cause:
 * - On `Re Open` rows, `v2.22.4` had a document-level bubble listener calling
 *   `ev.stopPropagation()` while the table's own/rendered `Edit` handler was either
 *   bypassed, never invoked, or did not run `openReOpenQuotationFullScreen(rec)`
 *   reliably before/after rendering `txn-registration-quotation`.
 *
 * Fix:
 * - Injects a clean, idempotent `v2.22.6` patch in `frontend/js/app.js` that:
 *   1. Removes any prior `v2.22.4` patch block.
 *   2. Keeps `Delete` disabled with the exact tooltip on `Re Open` rows and form.
 *   3. Intercepts clicks on `Edit` (`[data-edit-quot], .btn-edit-quot`) on `Re Open` rows
 *      in `capture` phase (`preventDefault` + `stopImmediatePropagation`), fetches the full
 *      record from cache or `/master/quotation-records?limit=100` (with `/master/quotation-records/:id`
 *      fallback), switches to `txn-registration-quotation` full-screen, hydrates
 *      `loadQuotationRecordIntoForm(rec, false)`, unlocks editable fields (`disabled = false`,
 *      removes `readonly` on editable fields), and enforces the `Re Open` Delete guard.
 * - Creates backup `frontend/js/app.js.bak.v2226`, runs `node --check`, and verifies unit tests.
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

// Remove prior v2.22.3 / v2.22.4 blocks to avoid conflicts
for (const ver of ['v2.22.3', 'v2.22.4']) {
  const sMark = `// === ${ver} RE-OPEN QUOTATION LIST EDIT & DISABLED DELETE`;
  const eMark = `// === END ${ver} RE-OPEN QUOTATION LIST EDIT & DISABLED DELETE ===`;
  const sIdx = code.indexOf(sMark);
  const eIdx = code.indexOf(eMark);
  if (sIdx !== -1 && eIdx !== -1) {
    code = code.slice(0, sIdx) + code.slice(eIdx + eMark.length);
  }
}

const markerStart = '// === v2.22.6 RE-OPEN QUOTATION LIST EDIT FULLSCREEN FIX ===';
const markerEnd = '// === END v2.22.6 RE-OPEN QUOTATION LIST EDIT FULLSCREEN FIX ===';

const patchBlock = `${markerStart}
(function initReOpenQuotationListV2226() {
  if (window.__iibmsReOpenPatchV2226Installed) return;
  window.__iibmsReOpenPatchV2226Installed = true;

  const TOOLTIP = '${TOOLTIP}';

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

  function unlockReOpenForm() {
    const formEl = document.getElementById('quotationForm') || document.getElementById('registrationQuotationForm');
    if (formEl) {
      formEl.classList.remove('quot-readonly-locked');
      formEl.querySelectorAll('input, select, textarea').forEach((el) => {
        if (el.id === 'quotationId' || el.id === 'regNo' || el.id === 'userEntry' || el.id === 'entryDate') return;
        delete el.dataset.prevDisabled;
        el.disabled = false;
        if (
          el.tagName !== 'SELECT'
          && el.id !== 'quotationLate'
          && el.id !== 'userUpdate'
          && el.id !== 'userClose'
          && el.id !== 'updateDate'
          && el.id !== 'closeDate'
        ) {
          el.removeAttribute('readonly');
        }
      });
    }
    if (typeof setQuotationFormReadOnlyMode === 'function') {
      setQuotationFormReadOnlyMode(false);
    }
    if (typeof syncReOpenDeleteGuardUi === 'function') {
      syncReOpenDeleteGuardUi('Re Open');
    }
    const delBtn = document.getElementById('btnDeleteQuotationAction');
    if (delBtn) {
      delBtn.disabled = true;
      delBtn.title = TOOLTIP;
      delBtn.classList.add('opacity-40', 'cursor-not-allowed');
    }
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
  }

  async function fetchQuotationRecordById(id) {
    if (!id || typeof apiRequest !== 'function') return null;
    try {
      const single = await apiRequest('/master/quotation-records/' + encodeURIComponent(id) + '?_ts=' + Date.now(), { cache: 'no-store' });
      if (single && single.data && single.data.id != null) return single.data;
    } catch {}
    try {
      const res = await apiRequest('/master/quotation-records?limit=100&_ts=' + Date.now(), { cache: 'no-store' });
      const rows = Array.isArray(res?.data) ? res.data : (Array.isArray(res?.rows) ? res.rows : []);
      return rows.find((r) => String(r.id) === String(id)) || null;
    } catch {}
    return null;
  }

  function hydrateFullScreenReOpen(rec) {
    if (!rec) return;
    if (typeof loadQuotationRecordIntoForm === 'function') {
      loadQuotationRecordIntoForm(rec, false);
    }
    unlockReOpenForm();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openReOpenFullScreenDirect(id, recFromCache) {
    const rec = recFromCache || { id: Number(id), status: 'Re Open', closing_status: 'Closed' };
    window.__pendingReOpenQuotationRecord = rec;

    if (typeof openReOpenQuotationFullScreen === 'function') {
      try {
        openReOpenQuotationFullScreen(rec);
      } catch {}
    }

    if (typeof navigateTo === 'function') {
      navigateTo('txn-registration-quotation');
    }

    const delays = [50, 180, 450];
    delays.forEach((ms) => {
      setTimeout(() => {
        hydrateFullScreenReOpen(rec);
      }, ms);
    });
    setTimeout(() => {
      window.__pendingReOpenQuotationRecord = null;
    }, 600);
  }

  const observer = new MutationObserver(() => applyReOpenRowActions());
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  }
  document.addEventListener('DOMContentLoaded', applyReOpenRowActions);
  setTimeout(applyReOpenRowActions, 200);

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
    ev.stopImmediatePropagation();

    if (!rec || !rec.reg_no) {
      const fetched = await fetchQuotationRecordById(id);
      if (fetched) rec = fetched;
    }

    openReOpenFullScreenDirect(id, rec);
  }, true);
})();
${markerEnd}`;

if (code.includes(markerStart) && code.includes(markerEnd)) {
  const s = code.indexOf(markerStart);
  const e = code.indexOf(markerEnd) + markerEnd.length;
  code = code.slice(0, s) + patchBlock + code.slice(e);
} else {
  code = code + '\n\n' + patchBlock + '\n';
}

const backupPath = `${appPath}.bak.v2226`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}
fs.writeFileSync(appPath, usesCrlf ? code.replace(/\n/g, '\r\n') : code, 'utf8');
console.log('SUCCESS: Applied v2.22.6 Re Open Edit full-screen fix (backup: frontend/js/app.js.bak.v2226).');

const checkRes = spawnSync(process.execPath, ['--check', appPath], { cwd, stdio: 'inherit' });
if (checkRes.status !== 0) process.exit(checkRes.status ?? 1);

const verifyTests = [
  path.join('tests', 'unit', 'rollback_reopen_fullscreen_v222_6.test.js'),
  path.join('tests', 'unit', 'rollback_reopen_fullscreen_v222_4.test.js'),
].filter((p) => fs.existsSync(path.join(cwd, p)));

if (verifyTests.length > 0) {
  const res = spawnSync(process.execPath, ['--test', ...verifyTests], { cwd, stdio: 'inherit' });
  process.exit(res.status ?? 0);
}
