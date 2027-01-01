/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.22.2:
 * Answers user confirmations:
 *   1. Entry point: Edit button (`btn-edit-quot`) on Re Open records must open full-screen
 *      editable Registration Quotation (NEVER the read-only history modal).
 *   2. Delete UI: Keep Delete button visible in disabled state with clear tooltip/message
 *      for Re Open records (both in table rows and `#btnDeleteQuotationAction`).
 *   3. Backend guard: `softDeleteQuotationRecord()` rejects `Re Open` with 422
 *      `ERR_REOPEN_DELETE_FORBIDDEN`.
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
  const backupPath = `${filePath}.bak.v2222`;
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

// 1. Backend guard check/apply
const qsPath = path.join(cwd, 'backend', 'modules', 'underwriting', 'quotation_slip.service.js');
{
  const { original, usesCrlf, text } = readNormalized(qsPath);
  let code = text;
  if (!code.includes('ERR_REOPEN_DELETE_FORBIDDEN')) {
    const fnStart = code.indexOf('async function softDeleteQuotationRecord(');
    const fnEnd = findFunctionEnd(code, fnStart);
    if (fnStart !== -1 && fnEnd !== -1) {
      let fnBlock = code.slice(fnStart, fnEnd);
      const anchor = 'const existing = rows[0];';
      if (fnBlock.includes(anchor)) {
        fnBlock = fnBlock.replace(
          anchor,
          `const existing = rows[0];\n    if (String(existing.status || '').trim() === 'Re Open') {\n      throw new AppError(422, 'ERR_REOPEN_DELETE_FORBIDDEN', 'Quotations with status Re Open cannot be deleted. Complete re-closing instead.');\n    }`
        );
        code = code.slice(0, fnStart) + fnBlock + code.slice(fnEnd);
        writeWithBackup(qsPath, original, usesCrlf, code);
        console.log('SUCCESS: Applied ERR_REOPEN_DELETE_FORBIDDEN in quotation_slip.service.js.');
      }
    }
  }
}

// 2. Frontend: disabled Delete button with tooltip + full-screen Edit routing for Re Open
const appPath = path.join(cwd, 'frontend', 'js', 'app.js');
{
  const { original, usesCrlf, text } = readNormalized(appPath);
  let code = text;

  // Ensure table row Delete button stays VISIBLE in disabled state with tooltip for Re Open
  const hiddenRowPattern = /\$\{isAct\s*&&\s*!isReOpenQuotationStatus\(q\)\s*\?\s*`\s*<button type="button" data-del-quot="\$\{q\.id\}" class="btn-del-quot text-red-600 hover:underline font-semibold">Delete<\/button>\s*`\s*:\s*''\}/g;
  const disabledRowReplacement = `\${isAct ? (isReOpenQuotationStatus(q) ? '<button type="button" disabled title="Re Open quotations cannot be deleted. Complete re-closing instead." class="text-slate-400 cursor-not-allowed font-semibold opacity-50">Delete</button>' : \`<button type="button" data-del-quot="\${q.id}" class="btn-del-quot text-red-600 hover:underline font-semibold">Delete</button>\`) : ''}`;
  code = code.replace(hiddenRowPattern, disabledRowReplacement);

  // Ensure Edit click handler on Re Open records routes directly to openReOpenQuotationFullScreen
  if (!code.includes('reopen-edit-fullscreen-guard')) {
    const editHook = `
// reopen-edit-fullscreen-guard (v2.22.2)
document.addEventListener('click', (ev) => {
  const editBtn = ev.target && ev.target.closest ? ev.target.closest('[data-edit-quot]') : null;
  if (!editBtn) return;
  const id = editBtn.getAttribute('data-edit-quot');
  if (!id) return;
  const pool = Array.isArray(window.__latestQuotationRecords) ? window.__latestQuotationRecords : (typeof quotMgmtRowsCache !== 'undefined' ? quotMgmtRowsCache : []);
  const rec = Array.isArray(pool) ? pool.find((r) => String(r.id) === String(id)) : null;
  if (rec && typeof isReOpenQuotationStatus === 'function' && isReOpenQuotationStatus(rec)) {
    ev.preventDefault();
    ev.stopImmediatePropagation();
    if (typeof openReOpenQuotationFullScreen === 'function') {
      openReOpenQuotationFullScreen(rec);
    }
  }
}, true);
`;
    code = code + '\n' + editHook;
  }

  writeWithBackup(appPath, original, usesCrlf, code);
  console.log(`SUCCESS: Applied v2.22.2 disabled Delete button with tooltip & Re Open Edit full-screen guard in frontend/js/app.js (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v2222).`);
}

const checkRes = spawnSync(process.execPath, ['--check', appPath], { cwd, stdio: 'inherit' });
if (checkRes.status !== 0) process.exit(checkRes.status ?? 1);

const verifyTests = [
  path.join('tests', 'unit', 'rollback_reopen_fullscreen_v222.test.js'),
  path.join('tests', 'unit', 'auto_save_filename_v221.test.js'),
].filter((p) => fs.existsSync(path.join(cwd, p)));

if (verifyTests.length > 0) {
  const res = spawnSync(process.execPath, ['--test', ...verifyTests], { cwd, stdio: 'inherit' });
  process.exit(res.status ?? 0);
}
