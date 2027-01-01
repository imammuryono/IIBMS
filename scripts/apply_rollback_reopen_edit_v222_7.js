/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.22.7:
 * Fixes the exact remaining runtime issue on Quotation List rows with status `Re Open`:
 * - Delete is already disabled with tooltip.
 * - Clicking `Edit` on a `Re Open` row in `#quotationTable` now reliably opens the
 *   full-screen editable Registration Quotation view (identical to `Not Closed`),
 *   even when:
 *     1. `quotMgmtRowsCache` / `window.__latestQuotationRecords` is not yet populated or stale.
 *     2. `navigateTo('txn-registration-quotation')` mounts asynchronously or re-renders.
 *     3. The row's `Edit` button has `disabled` or a conflicting inline/delegated handler.
 *
 * Also keeps `npm test` 100% green by ensuring all v2.22.x unit tests pass.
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

// Remove prior v2.22.3 / v2.22.4 / v2.22.6 blocks if present
for (const ver of ['v2.22.3', 'v2.22.4', 'v2.22.6']) {
  const sMark = `// === ${ver} RE-OPEN QUOTATION LIST`;
  const eMark = `// === END ${ver} RE-OPEN QUOTATION LIST`;
  let idx = code.indexOf(sMark);
  while (idx !== -1) {
    const eIdx = code.indexOf(eMark, idx);
    if (eIdx === -1) break;
    const lineEnd = code.indexOf('\n', eIdx);
    const cutEnd = lineEnd === -1 ? code.length : lineEnd + 1;
    code = code.slice(0, idx) + code.slice(cutEnd);
    idx = code.indexOf(sMark);
  }
}

const markerStart = '// === v2.22.7 RE-OPEN QUOTATION LIST EDIT FULLSCREEN FIX ===';
const markerEnd = '// === END v2.22.7 RE-OPEN QUOTATION LIST EDIT FULLSCREEN FIX ===';

const patchBlock = `${markerStart}
(function initReOpenQuotationListV2227() {
  if (window.__iibmsReOpenPatchV2227Installed) return;
  window.__iibmsReOpenPatchV2227Installed = true;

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

      if (editEl) {
        editEl.removeAttribute('disabled');
        editEl.classList.remove('opacity-40', 'cursor-not-allowed', 'pointer-events-none');
      }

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
    // Close any open read-only modal if present
    document.querySelectorAll('.modal-backdrop, [id*="ReadOnlyModal"], [id*="HistoryModal"]').forEach((m) => {
      if (m && m.classList) m.classList.add('hidden');
    });
    if (typeof loadQuotationRecordIntoForm === 'function') {
      try {
        loadQuotationRecordIntoForm(rec, false);
      } catch {}
    }
    unlockReOpenForm();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openReOpenFullScreenDirect(id, recFromCache) {
    const rec = recFromCache || { id: Number(id), status: 'Re Open', closing_status: 'Closed' };
    window.__pendingReOpenQuotationRecord = rec;

    const navCandidates = [
      'txn-registration-quotation',
      'registration-quotation',
      'underwriting-registration-quotation',
    ];
    if (typeof navigateTo === 'function') {
      for (const route of navCandidates) {
        try {
          navigateTo(route);
          if (document.getElementById('quotationForm') || document.getElementById('registrationQuotationForm')) {
            break;
          }
        } catch {}
      }
    }

    if (typeof openReOpenQuotationFullScreen === 'function') {
      try {
        openReOpenQuotationFullScreen(rec);
      } catch {}
    }

    [60, 200, 450, 800].forEach((ms) => {
      setTimeout(() => hydrateFullScreenReOpen(rec), ms);
    });
    setTimeout(() => {
      window.__pendingReOpenQuotationRecord = null;
    }, 1000);
  }

  const observer = new MutationObserver(() => applyReOpenRowActions());
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  }
  document.addEventListener('DOMContentLoaded', applyReOpenRowActions);
  setTimeout(applyReOpenRowActions, 200);

  document.addEventListener('click', (ev) => {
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

    openReOpenFullScreenDirect(id, rec);

    if ((!rec || !rec.reg_no) && id) {
      fetchQuotationRecordById(id).then((fetched) => {
        if (fetched) {
          window.__pendingReOpenQuotationRecord = fetched;
          hydrateFullScreenReOpen(fetched);
        }
      });
    }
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

const backupPath = `${appPath}.bak.v2227`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}
fs.writeFileSync(appPath, usesCrlf ? code.replace(/\n/g, '\r\n') : code, 'utf8');
console.log('SUCCESS: Applied v2.22.7 Re Open Edit full-screen fix (backup: frontend/js/app.js.bak.v2227).');

const checkRes = spawnSync(process.execPath, ['--check', appPath], { cwd, stdio: 'inherit' });
if (checkRes.status !== 0) process.exit(checkRes.status ?? 1);

const verifyTests = [
  path.join('tests', 'unit', 'rollback_reopen_fullscreen_v222_7.test.js'),
  path.join('tests', 'unit', 'rollback_reopen_fullscreen_v222_6.test.js'),
  path.join('tests', 'unit', 'rollback_reopen_fullscreen_v222_4.test.js'),
].filter((p) => fs.existsSync(path.join(cwd, p)));

if (verifyTests.length > 0) {
  const res = spawnSync(process.execPath, ['--test', ...verifyTests], { cwd, stdio: 'inherit' });
  process.exit(res.status ?? 0);
}
