/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.18:
 * 1. Hides the visible small `Sec. Code: SAU-...` line directly beneath `Authorized Signatory`
 *    across all 4 system outputs (Quotation Slip, Placing Slip, Debit Note, Credit Note)
 *    by updating `buildAuthorizedSecCodeHtml()` in `frontend/js/app.js` to return `''`.
 * 2. Keeps the exact HMAC-SHA256 `Sec. Code: SAU-...` embedded inside the server-signed QR
 *    barcode (`backend/utils/document_security.js` is untouched).
 * 3. Syncs legacy v2.16/v2.17 test assertions (`print_signature_security_v216.test.js` and
 *    `slip_preview_seccode_v217.test.js`) and immediately runs the relevant unit tests.
 * 4. Preserves all other working features untouched (Slip preview fix v2.17, header/footer/rp#
 *    v2.16, Company Profile v2.15, DN/CN border v2.14.1, Invoice, Queries, Reports, RBAC).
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
  const backupPath = `${filePath}.bak.v218`;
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
// PART A: FRONTEND — frontend/js/app.js
// Hide visible `Sec. Code: SAU-...` below Authorized Signatory across QS, PS, DN, CN
// ============================================================================
const appPath = path.join(cwd, 'frontend', 'js', 'app.js');
{
  const { original, usesCrlf, text } = readNormalized(appPath);
  let code = text;

  const fnStart = code.indexOf('function buildAuthorizedSecCodeHtml(');
  if (fnStart === -1) {
    console.error('ERROR: Could not locate buildAuthorizedSecCodeHtml in frontend/js/app.js');
    process.exit(1);
  }
  const fnEnd = findFunctionEnd(code, fnStart);
  if (fnEnd === -1) {
    console.error('ERROR: Could not parse buildAuthorizedSecCodeHtml end in frontend/js/app.js');
    process.exit(1);
  }

  const hiddenSecCodeFn = `function buildAuthorizedSecCodeHtml() {
  // v2.18: Sec. Code remains embedded inside the QR barcode only (hidden from visible print text)
  return '';
}`;

  const currentFn = code.slice(fnStart, fnEnd);
  if (currentFn !== hiddenSecCodeFn) {
    code = code.slice(0, fnStart) + hiddenSecCodeFn + code.slice(fnEnd);
    writeWithBackup(appPath, original, usesCrlf, code);
    console.log(`SUCCESS: Hid visible Sec. Code line below Authorized Signatory in frontend/js/app.js (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v218).`);
  } else {
    console.log('INFO: frontend/js/app.js already hides visible Sec. Code below Authorized Signatory.');
  }
}

// ============================================================================
// PART B: Sync tests/unit/print_signature_security_v216.test.js for v2.18
// ============================================================================
const v216TestPath = path.join(cwd, 'tests', 'unit', 'print_signature_security_v216.test.js');
if (fs.existsSync(v216TestPath)) {
  const { original, usesCrlf, text } = readNormalized(v216TestPath);
  let tCode = text;
  const oldV217Line = "assert.ok(appJs.includes('function buildAuthorizedSecCodeHtml(') && appJs.includes('Sec. Code:'), 'Sec. Code line must be rendered cleanly below Authorized Signatory (v2.17)');";
  const newV218Line = "assert.ok(appJs.includes('function buildAuthorizedSecCodeHtml()') && !sigFnBlock.includes('Sec. Code'), 'Sec. Code must remain hidden from visible print text and embedded inside QR barcode (v2.18)');";
  if (tCode.includes(oldV217Line)) {
    tCode = tCode.replace(oldV217Line, newV218Line);
    writeWithBackup(v216TestPath, original, usesCrlf, tCode);
    console.log('SUCCESS: Synced tests/unit/print_signature_security_v216.test.js for v2.18.');
  }
}

// ============================================================================
// PART C: Sync tests/unit/slip_preview_seccode_v217.test.js for v2.18
// ============================================================================
const v217TestPath = path.join(cwd, 'tests', 'unit', 'slip_preview_seccode_v217.test.js');
if (fs.existsSync(v217TestPath)) {
  const { original, usesCrlf, text } = readNormalized(v217TestPath);
  let tCode = text;
  const oldLine = "assert.ok(appJs.includes('Sec. Code: ${escapeHtml(displayVal)}'), 'buildAuthorizedSecCodeHtml must display Sec. Code: value');";
  const newLine = "assert.ok(appJs.includes(\"return '';\"), 'buildAuthorizedSecCodeHtml must hide visible Sec. Code text per v2.18');";
  if (tCode.includes(oldLine)) {
    tCode = tCode.replace(oldLine, newLine);
    writeWithBackup(v217TestPath, original, usesCrlf, tCode);
    console.log('SUCCESS: Synced tests/unit/slip_preview_seccode_v217.test.js for v2.18.');
  }
}

// Immediately verify key unit tests (Node v24 Windows-safe)
const verifyTests = [
  path.join('tests', 'unit', 'hide_seccode_print_v218.test.js'),
  path.join('tests', 'unit', 'slip_preview_seccode_v217.test.js'),
  path.join('tests', 'unit', 'print_signature_security_v216.test.js'),
].filter((p) => fs.existsSync(path.join(cwd, p)));

if (verifyTests.length > 0) {
  console.log('\nVerifying v2.18 & related signature/preview unit tests...');
  const res = spawnSync(process.execPath, ['--test', ...verifyTests], {
    cwd,
    stdio: 'inherit',
  });
  process.exit(res.status ?? 0);
}
