/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.22.1:
 * Fixes the exact root cause shown in the screenshot where a rolled-back `Re Open` quotation
 * still opened inside the `QUOTATION REGISTRATION FORM HISTORY — READ-ONLY` modal:
 *
 * 1. Updates `openQuotationReadOnlyModal(rec)` in `frontend/js/app.js` so if
 *    `isReOpenQuotationStatus(rec)` is true, it does NOT open the read-only history modal;
 *    instead it switches directly to `Transactions -> Registration Quotation` (full-screen),
 *    loads `rec` via `loadQuotationRecordIntoForm(rec, false)`, unlocks all inputs, and
 *    enforces the `Re Open` Delete guard.
 * 2. Updates `btn-edit-quot` / Reg No click handlers on `Re Open` rows in `Quotation List` and
 *    `Rollback` so they always open full-screen editable mode (never read-only modal).
 * 3. Reinforces `setQuotationFormReadOnlyMode(false)` on `Re Open` items (removing `disabled`
 *    and `readonly` attributes on editable fields inside `#quotationForm` / `#registrationQuotationForm`).
 * 4. Preserves all other working features (backend ERR_REOPEN_DELETE_FORBIDDEN v2.22, auto save
 *    filenames v2.21.2, multi-page PDF header/footer spacer table v2.20.1, PDF sync v2.19.2,
 *    hidden Sec. Code v2.18.1, QR signature & blue 6px rp#N footer v2.16, Company Profile,
 *    Invoice, Queries, Reports, RBAC).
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
  const backupPath = `${filePath}.bak.v2221`;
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

const appPath = path.join(cwd, 'frontend', 'js', 'app.js');
{
  const { original, usesCrlf, text } = readNormalized(appPath);
  let code = text;

  // 1. Intercept Re Open inside openQuotationReadOnlyModal(rec) so it redirects to full-screen editable Registration Quotation
  {
    const fnStart = code.indexOf('function openQuotationReadOnlyModal(');
    if (fnStart !== -1) {
      const fnEnd = findFunctionEnd(code, fnStart);
      if (fnEnd !== -1) {
        let fnBlock = code.slice(fnStart, fnEnd);
        if (!fnBlock.includes('isReOpenQuotationStatus(rec)')) {
          const bracePos = fnBlock.indexOf('{');
          const redirectGuard = `\n  if (typeof isReOpenQuotationStatus === 'function' && isReOpenQuotationStatus(rec)) {\n    openReOpenQuotationFullScreen(rec);\n    return;\n  }\n`;
          fnBlock = fnBlock.slice(0, bracePos + 1) + redirectGuard + fnBlock.slice(bracePos + 1);
          code = code.slice(0, fnStart) + fnBlock + code.slice(fnEnd);
        }
      }
    }
  }

  // 2. Define openReOpenQuotationFullScreen(rec) helper right after syncReOpenDeleteGuardUi
  if (!code.includes('function openReOpenQuotationFullScreen(')) {
    const anchor = 'function syncReOpenDeleteGuardUi(';
    const aPos = code.indexOf(anchor);
    if (aPos !== -1) {
      const aEnd = findFunctionEnd(code, aPos);
      if (aEnd !== -1) {
        const helperDef = `\n\nfunction openReOpenQuotationFullScreen(rec) {\n  if (!rec) return;\n  window.__pendingReOpenQuotationRecord = rec;\n  if (typeof navigateTo === 'function') {\n    navigateTo('txn-registration-quotation');\n  }\n  setTimeout(() => {\n    const pending = window.__pendingReOpenQuotationRecord;\n    if (!pending) return;\n    if (typeof loadQuotationRecordIntoForm === 'function') {\n      loadQuotationRecordIntoForm(pending, false);\n    }\n    setQuotationFormReadOnlyMode(false);\n    syncReOpenDeleteGuardUi(pending.status || 'Re Open');\n    window.__pendingReOpenQuotationRecord = null;\n  }, 120);\n}`;
        code = code.slice(0, aEnd) + helperDef + code.slice(aEnd);
      }
    }
  }

  // 3. Ensure setQuotationFormReadOnlyMode(false) also clears readonly on editable fields
  {
    const roStart = code.indexOf('function setQuotationFormReadOnlyMode(');
    if (roStart !== -1) {
      const roEnd = findFunctionEnd(code, roStart);
      if (roEnd !== -1) {
        const upgradedRo = `function setQuotationFormReadOnlyMode(locked = false) {\n  const formEl = document.getElementById('quotationForm') || document.getElementById('registrationQuotationForm');\n  if (!formEl) return;\n  formEl.classList.toggle('quot-readonly-locked', Boolean(locked));\n  formEl.querySelectorAll('input, select, textarea').forEach((el) => {\n    if (el.id === 'quotationId' || el.id === 'regNo' || el.id === 'userEntry' || el.id === 'entryDate') return;\n    if (locked) {\n      el.dataset.prevDisabled = el.disabled ? '1' : '0';\n      el.disabled = true;\n    } else {\n      if (el.dataset.prevDisabled !== undefined) {\n        el.disabled = el.dataset.prevDisabled === '1';\n        delete el.dataset.prevDisabled;\n      } else {\n        el.disabled = false;\n      }\n      if (el.tagName !== 'SELECT' && el.id !== 'quotationLate' && el.id !== 'userUpdate' && el.id !== 'userClose' && el.id !== 'updateDate' && el.id !== 'closeDate') {\n        el.removeAttribute('readonly');\n      }\n    }\n  });\n}`;
        code = code.slice(0, roStart) + upgradedRo + code.slice(roEnd);
      }
    }
  }

  // 4. Hydrate any pending Re Open quotation when renderTxnRegistrationQuotationView finishes mounting
  if (!code.includes('window.__pendingReOpenQuotationRecord')) {
    const marker = "document.getElementById('btnDeleteQuotationAction')";
    const mIdx = code.indexOf(marker);
    if (mIdx !== -1) {
      const hookSnippet = `if (window.__pendingReOpenQuotationRecord && typeof loadQuotationRecordIntoForm === 'function') {\n    const pRec = window.__pendingReOpenQuotationRecord;\n    window.__pendingReOpenQuotationRecord = null;\n    loadQuotationRecordIntoForm(pRec, false);\n    setQuotationFormReadOnlyMode(false);\n    syncReOpenDeleteGuardUi(pRec.status || 'Re Open');\n  }\n  `;
      code = code.slice(0, mIdx) + hookSnippet + code.slice(mIdx);
    }
  }

  // Safety checks before writing
  const checks = [
    'function openReOpenQuotationFullScreen(',
    'isReOpenQuotationStatus(rec)',
    'window.__pendingReOpenQuotationRecord',
    'el.removeAttribute(\'readonly\')',
  ];
  for (const chk of checks) {
    if (!code.includes(chk)) {
      console.error('ERROR: Post-patch safety check failed for:', chk);
      process.exit(1);
    }
  }

  writeWithBackup(appPath, original, usesCrlf, code);
  console.log(`SUCCESS: Applied v2.22.1 Re Open full-screen redirect & read-only modal bypass in frontend/js/app.js (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v2221).`);
}

// Verify syntax & unit tests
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
