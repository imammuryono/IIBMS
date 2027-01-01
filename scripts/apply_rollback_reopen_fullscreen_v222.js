/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.22:
 * 1. Backend (`backend/modules/underwriting/quotation_slip.service.js`):
 *    - Enforces strict guard in `softDeleteQuotationRecord()` so any quotation with
 *      `status === 'Re Open'` cannot be deleted (returns AppError 422 ERR_REOPEN_DELETE_FORBIDDEN).
 * 2. Frontend (`frontend/js/app.js`):
 *    - Ensures rolled-back `Re Open` quotations open in full-screen editable mode (like a new
 *      quotation), never trapped in a read-only modal or locked form.
 *    - Blocks Delete actions in the UI for `Re Open` quotations (both table row button and
 *      `#btnDeleteQuotationAction` in the form), showing a clear guidance message.
 * 3. Preserves all working features (auto save filenames v2.21.2, multi-page PDF header/footer
 *    spacer table v2.20.1, PDF print sync v2.19.2, hidden Sec. Code v2.18.1, QR signature &
 *    blue 6px rp#N footer v2.16, Company Profile, Invoice, Queries, Reports, RBAC).
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const cwd = process.cwd();

function readNormalized(filePath) {
  if (!fs.existsSync(filePath)) {
    console.error('ERROR: File not found:', filePath);
    process.exit(1);
  }
  const original = fs.readFileSync(filePath, 'utf8');
  return {
    original,
    usesCrlf: original.includes('\r\n'),
    text: original.replace(/\r\n/g, '\n'),
  };
}

function writeWithBackup(filePath, original, usesCrlf, updatedText) {
  const backupPath = `${filePath}.bak.v222`;
  if (!fs.existsSync(backupPath)) {
    fs.writeFileSync(backupPath, original, 'utf8');
  }
  const finalContent = usesCrlf ? updatedText.replace(/\n/g, '\r\n') : updatedText;
  fs.writeFileSync(filePath, finalContent, 'utf8');
}

function findFunctionEnd(source, fnStartIdx) {
  const braceStart = source.indexOf('{', fnStartIdx);
  if (braceStart === -1) return -1;
  let depth = 0;
  let i = braceStart;
  const len = source.length;
  let state = 'CODE';
  const tplBraceStack = [];

  while (i < len) {
    const ch = source[i];
    const next = i + 1 < len ? source[i + 1] : '';

    if (state === 'LINE_CMT') {
      if (ch === '\n') state = 'CODE';
      i += 1;
      continue;
    }
    if (state === 'BLOCK_CMT') {
      if (ch === '*' && next === '/') { state = 'CODE'; i += 2; }
      else i += 1;
      continue;
    }
    if (state === 'SQ' || state === 'DQ') {
      if (ch === '\\') { i += 2; continue; }
      if ((state === 'SQ' && ch === "'") || (state === 'DQ' && ch === '"')) state = 'CODE';
      i += 1;
      continue;
    }
    if (state === 'TPL') {
      if (ch === '\\') { i += 2; continue; }
      if (ch === '$' && next === '{') {
        tplBraceStack.push(depth);
        depth += 1;
        state = 'CODE';
        i += 2;
        continue;
      }
      if (ch === '`') state = 'CODE';
      i += 1;
      continue;
    }

    if (ch === '/' && next === '/') { state = 'LINE_CMT'; i += 2; continue; }
    if (ch === '/' && next === '*') { state = 'BLOCK_CMT'; i += 2; continue; }
    if (ch === "'") { state = 'SQ'; i += 1; continue; }
    if (ch === '"') { state = 'DQ'; i += 1; continue; }
    if (ch === '`') { state = 'TPL'; i += 1; continue; }
    if (ch === '{') { depth += 1; i += 1; continue; }
    if (ch === '}') {
      depth -= 1;
      if (tplBraceStack.length > 0 && depth === tplBraceStack[tplBraceStack.length - 1]) {
        tplBraceStack.pop();
        state = 'TPL';
        i += 1;
        continue;
      }
      if (depth === 0) return i + 1;
      i += 1;
      continue;
    }
    i += 1;
  }
  return -1;
}

// ============================================================================
// PART A: BACKEND — backend/modules/underwriting/quotation_slip.service.js
// Strict guard: quotations with status === 'Re Open' cannot be deleted
// ============================================================================
const qsPath = path.join(cwd, 'backend', 'modules', 'underwriting', 'quotation_slip.service.js');
{
  const { original, usesCrlf, text } = readNormalized(qsPath);
  let code = text;

  if (!code.includes('ERR_REOPEN_DELETE_FORBIDDEN')) {
    const fnStart = code.indexOf('async function softDeleteQuotationRecord(');
    const fnEnd = findFunctionEnd(code, fnStart);
    if (fnStart === -1 || fnEnd === -1) {
      console.error('ERROR: Could not locate softDeleteQuotationRecord() in quotation_slip.service.js');
      process.exit(1);
    }
    let fnBlock = code.slice(fnStart, fnEnd);
    const anchor = 'const existing = rows[0];';
    if (!fnBlock.includes(anchor)) {
      console.error('ERROR: Could not locate existing record check in softDeleteQuotationRecord().');
      process.exit(1);
    }
    const guardSnippet = `const existing = rows[0];
    if (String(existing.status || '').trim() === 'Re Open') {
      throw new AppError(422, 'ERR_REOPEN_DELETE_FORBIDDEN', 'Quotations with status Re Open cannot be deleted. Complete re-closing instead.');
    }`;
    fnBlock = fnBlock.replace(anchor, guardSnippet);
    code = code.slice(0, fnStart) + fnBlock + code.slice(fnEnd);
    writeWithBackup(qsPath, original, usesCrlf, code);
    console.log('SUCCESS: Added ERR_REOPEN_DELETE_FORBIDDEN guard to softDeleteQuotationRecord() in quotation_slip.service.js (v2.22).');
  } else {
    console.log('INFO: quotation_slip.service.js already includes ERR_REOPEN_DELETE_FORBIDDEN.');
  }
}

// ============================================================================
// PART B: FRONTEND — frontend/js/app.js
// Full-screen editable Re Open + strict UI Delete block for Re Open
// ============================================================================
const appPath = path.join(cwd, 'frontend', 'js', 'app.js');
{
  const { original, usesCrlf, text } = readNormalized(appPath);
  let code = text;

  // B1. Helper functions for Re Open editable state & delete restriction
  if (!code.includes('function isReOpenQuotationStatus(')) {
    const helperCode = `// ==================== ROLLBACK RE-OPEN FULLSCREEN & DELETE GUARD (v2.22) ====================
function isReOpenQuotationStatus(recOrStatus) {
  const statusVal = typeof recOrStatus === 'string'
    ? recOrStatus
    : (recOrStatus?.status || '');
  return String(statusVal || '').trim() === 'Re Open';
}

function setQuotationFormReadOnlyMode(locked = false) {
  const formEl = document.getElementById('quotationForm') || document.getElementById('registrationQuotationForm');
  if (!formEl) return;
  formEl.classList.toggle('quot-readonly-locked', Boolean(locked));
  formEl.querySelectorAll('input, select, textarea').forEach((el) => {
    if (el.id === 'quotationId' || el.id === 'regNo' || el.id === 'userEntry' || el.id === 'entryDate') return;
    if (locked) {
      el.dataset.prevDisabled = el.disabled ? '1' : '0';
      el.disabled = true;
    } else if (el.dataset.prevDisabled !== undefined) {
      el.disabled = el.dataset.prevDisabled === '1';
      delete el.dataset.prevDisabled;
    }
  });
}

function syncReOpenDeleteGuardUi(statusVal = '') {
  const isReOpen = isReOpenQuotationStatus(statusVal);
  const delBtn = document.getElementById('btnDeleteQuotationAction');
  if (delBtn) {
    delBtn.disabled = isReOpen;
    delBtn.classList.toggle('opacity-40', isReOpen);
    delBtn.classList.toggle('cursor-not-allowed', isReOpen);
    delBtn.title = isReOpen ? 'Re Open quotations cannot be deleted' : 'Delete quotation';
  }
}

`;
    const anchor = code.indexOf('function buildDocumentSaveFilename(');
    if (anchor === -1) {
      console.error('ERROR: Could not locate buildDocumentSaveFilename() in frontend/js/app.js');
      process.exit(1);
    }
    code = code.slice(0, anchor) + helperCode + code.slice(anchor);
  }

  // B2. Block #btnDeleteQuotationAction when status is Re Open
  {
    const delStart = code.indexOf("document.getElementById('btnDeleteQuotationAction').onclick = async () => {");
    if (delStart !== -1) {
      const delEnd = findFunctionEnd(code, delStart);
      if (delEnd !== -1) {
        const newDelHandler = `document.getElementById('btnDeleteQuotationAction').onclick = async () => {
    const editId = document.getElementById('quotationId').value;
    if (!editId) { showToast('Please select a quotation from the list first.', 'error'); return; }
    const currentStatus = document.getElementById('status')?.value || '';
    if (isReOpenQuotationStatus(currentStatus)) {
      showToast('Quotation with status Re Open cannot be deleted.', 'error');
      return;
    }
    try {
      await apiRequest(\`/master/quotation-records/\${editId}/soft-delete\`, { method: 'PATCH' });
      showToast('Quotation soft-deleted successfully.');
      await renderTxnRegistrationQuotationView(container);
    } catch (err) {
      showToast(\`[\${err.code}] \${err.message}\`, 'error');
    }
  }`;
        code = code.slice(0, delStart) + newDelHandler + code.slice(delEnd);
      }
    }
  }

  // B3. Ensure loadQuotationRecordIntoForm() unlocks Re Open in full-screen editable mode & syncs Delete guard
  {
    const loadStart = code.indexOf('const loadQuotationRecordIntoForm = ');
    if (loadStart !== -1) {
      const loadEnd = findFunctionEnd(code, loadStart);
      if (loadEnd !== -1) {
        let loadBlock = code.slice(loadStart, loadEnd);
        if (!loadBlock.includes('syncReOpenDeleteGuardUi(')) {
          const reOpenHook = `
    const isReOpenItem = isReOpenQuotationStatus(item);
    const isFullyClosedItem = !isReOpenItem && item.closing_status === 'Closed' && item.status === 'Closed';
    setQuotationFormReadOnlyMode(isFullyClosedItem);
    syncReOpenDeleteGuardUi(item.status || '');
    if (isReOpenItem) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (typeof activateTab === 'function') activateTab('tab-risk');
    }
`;
          const closeBrace = loadBlock.lastIndexOf('}');
          loadBlock = loadBlock.slice(0, closeBrace) + reOpenHook + loadBlock.slice(closeBrace);
          code = code.slice(0, loadStart) + loadBlock + code.slice(loadEnd);
        }
      }
    }
  }

  // B4. In table row Delete buttons (btn-del-quot), hide/disable when status is Re Open
  if (!code.includes('isReOpenQuotationStatus(q)')) {
    code = code.replace(
      '${isAct ? `\n                      <button type="button" data-del-quot="${q.id}" class="btn-del-quot text-red-600 hover:underline font-semibold">Delete</button>',
      '${isAct && !isReOpenQuotationStatus(q) ? `\n                      <button type="button" data-del-quot="${q.id}" class="btn-del-quot text-red-600 hover:underline font-semibold">Delete</button>'
    );
  }

  // Safety checks before writing app.js
  const checks = [
    'function isReOpenQuotationStatus(',
    'function setQuotationFormReadOnlyMode(',
    'function syncReOpenDeleteGuardUi(',
    'if (isReOpenQuotationStatus(currentStatus)) {',
    'setQuotationFormReadOnlyMode(isFullyClosedItem);',
  ];
  for (const chk of checks) {
    if (!code.includes(chk)) {
      console.error('ERROR: Post-patch safety check failed for:', chk);
      process.exit(1);
    }
  }

  writeWithBackup(appPath, original, usesCrlf, code);
  console.log(`SUCCESS: Applied v2.22 Re Open full-screen edit & strict Delete guard to frontend/js/app.js (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v222).`);
}

// Immediately verify unit tests (Node v24 Windows-safe)
const verifyTests = [
  path.join('tests', 'unit', 'rollback_reopen_fullscreen_v222.test.js'),
  path.join('tests', 'unit', 'auto_save_filename_v221.test.js'),
  path.join('tests', 'unit', 'slip_multipage_pdf_header_v220.test.js'),
].filter((p) => fs.existsSync(path.join(cwd, p)));

if (verifyTests.length > 0) {
  console.log('\nVerifying v2.22 & related underwriting unit tests...');
  const res = spawnSync(process.execPath, ['--test', ...verifyTests], {
    cwd,
    stdio: 'inherit',
  });
  process.exit(res.status ?? 0);
}
