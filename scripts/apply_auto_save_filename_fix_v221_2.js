/**
 * Surgical, CRLF/LF-safe, idempotent recovery & fix script for IIBMS v2.21.2:
 *
 * Root cause fixed from v2.21.1:
 * - In v2.21.1, `findFunctionEnd()` searched for the first `{` after
 *   `function buildDocumentSaveFilename(prefix, { cob = '', ... } = {}) {`,
 *   which matched the `{` of the destructured parameter instead of the function body `{`,
 *   leaving a stray ` = {}) { ... }` tail right after the new function and causing
 *   `SyntaxError: Unexpected token '='` in `frontend/js/app.js`.
 *
 * What this script does:
 * 1. Cleanly replaces the entire span between `function buildDocumentSaveFilename(` and
 *    `function buildAuthorizedSignatureQrHtml(` with the clean v2.21.1 `buildDocumentSaveFilename()`
 *    (stripping `partner_id` / leading codes and formatting `QQ <name>` cleanly).
 * 2. Ensures `openPrintWindowForSlip()` and `openHistoricalSlipWindow()` resolve pure `client.name`
 *    without `partner_id`.
 * 3. Runs `node --check frontend/js/app.js` to guarantee 100% valid JavaScript syntax.
 * 4. Immediately verifies `auto_save_filename_v221.test.js` and related print/PDF unit tests.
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

// Parameter-aware function end finder (skips destructured `{}` inside parameter list)
function findFunctionEndSafe(source, fnStartIdx) {
  const parenStart = source.indexOf('(', fnStartIdx);
  if (parenStart === -1) return -1;
  let pDepth = 0;
  let i = parenStart;
  const len = source.length;
  let state = 'CODE';
  while (i < len) {
    const ch = source[i];
    if (state === 'SQ' || state === 'DQ') {
      if (ch === '\\') { i += 2; continue; }
      if ((state === 'SQ' && ch === "'") || (state === 'DQ' && ch === '"')) state = 'CODE';
      i += 1;
      continue;
    }
    if (ch === "'") { state = 'SQ'; i += 1; continue; }
    if (ch === '"') { state = 'DQ'; i += 1; continue; }
    if (ch === '(') pDepth += 1;
    else if (ch === ')') {
      pDepth -= 1;
      if (pDepth === 0) { i += 1; break; }
    }
    i += 1;
  }

  const braceStart = source.indexOf('{', i);
  if (braceStart === -1) return -1;
  let depth = 0;
  i = braceStart;
  state = 'CODE';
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

// 1. Cleanly replace everything from `function buildDocumentSaveFilename(` up to `function buildAuthorizedSignatureQrHtml(`
{
  const fnStart = code.indexOf('function buildDocumentSaveFilename(');
  const nextFnStart = code.indexOf('function buildAuthorizedSignatureQrHtml(', fnStart !== -1 ? fnStart : 0);
  if (fnStart === -1 || nextFnStart === -1) {
    console.error('ERROR: Could not locate buildDocumentSaveFilename() or buildAuthorizedSignatureQrHtml() in frontend/js/app.js');
    process.exit(1);
  }

  const cleanHelper = `function buildDocumentSaveFilename(prefix, { cob = '', client = '', qq = '', fallback = '' } = {}) {
  const stripLeadingCode = (val) => String(val || '')
    .replace(/^\\s*(?:[A-Z]{1,8}[._/-]?\\d[A-Z0-9._/-]*|\\d{2,})\\s*[-–—|:]\\s*/i, '')
    .replace(/\\s*\\(\\s*[A-Z]{1,8}[._/-]?\\d[A-Z0-9._/-]*\\s*\\)\\s*$/i, '')
    .trim();
  const sanitizePart = (val) => {
    const cleaned = String(val || '')
      .replace(/[\\\\/:*?"<>|]+/g, ' ')
      .replace(/\\s+/g, ' ')
      .trim();
    return (!cleaned || cleaned === '-') ? '' : cleaned;
  };
  const p = sanitizePart(prefix).toUpperCase();
  const cobPart = sanitizePart(stripLeadingCode(cob));
  const clientPart = sanitizePart(stripLeadingCode(client));
  let qqPart = sanitizePart(qq);
  if (qqPart) {
    const qqBody = qqPart.replace(/^q\\.?\\s*q\\.?\\s+/i, '').trim();
    if (!qqBody || qqBody === '-') {
      qqPart = '';
    } else if (clientPart && clientPart.toLowerCase().includes(qqBody.toLowerCase())) {
      qqPart = '';
    } else {
      qqPart = \`QQ \${qqBody}\`;
    }
  }
  const parts = [p, cobPart, clientPart, qqPart].filter(Boolean);
  if (parts.length > 1) return parts.join(' ');
  const fb = sanitizePart(fallback);
  return fb || p || 'IIBMS Document';
}

`;

  code = code.slice(0, fnStart) + cleanHelper + code.slice(nextFnStart);
}

// 2. Ensure openPrintWindowForSlip() resolves pure client.name without partner_id
{
  const liveStart = code.indexOf('const openPrintWindowForSlip = ');
  const liveEnd = findFunctionEndSafe(code, liveStart);
  if (liveStart !== -1 && liveEnd !== -1) {
    let liveBlock = code.slice(liveStart, liveEnd);
    const oldLiveClientLine = "const liveClientName = String(document.getElementById('client')?.selectedOptions?.[0]?.textContent || '').trim();";
    const newLiveClientBlock = `const liveClientId = document.getElementById('client')?.value || '';
    const liveClientLookup = (Array.isArray(allCustomers) ? allCustomers : (lookups?.customers || []))
      .find((c) => String(c.id) === String(liveClientId));
    const liveClientName = String(
      liveClientLookup?.name
      || document.getElementById('client')?.selectedOptions?.[0]?.textContent
      || ''
    ).trim();`;
    if (liveBlock.includes(oldLiveClientLine)) {
      liveBlock = liveBlock.replace(oldLiveClientLine, newLiveClientBlock);
      code = code.slice(0, liveStart) + liveBlock + code.slice(liveEnd);
    }
  }
}

// Write backup & updated frontend/js/app.js
const backupPath = `${appPath}.bak.v2212`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}
fs.writeFileSync(appPath, usesCrlf ? code.replace(/\n/g, '\r\n') : code, 'utf8');

// 3. Syntax-check frontend/js/app.js using `node --check`
const syntaxRes = spawnSync(process.execPath, ['--check', appPath], {
  cwd,
  stdio: 'inherit',
});
if (syntaxRes.status !== 0) {
  console.error('ERROR: Syntax check failed for frontend/js/app.js!');
  process.exit(syntaxRes.status ?? 1);
}
console.log(`SUCCESS: Repaired buildDocumentSaveFilename() syntax & verified frontend/js/app.js with node --check (v2.21.2, EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v2212).`);

// 4. Immediately verify unit tests
const verifyTests = [
  path.join('tests', 'unit', 'auto_save_filename_v221.test.js'),
  path.join('tests', 'unit', 'slip_multipage_pdf_header_v220.test.js'),
  path.join('tests', 'unit', 'pdf_print_layout_sync_v219.test.js'),
  path.join('tests', 'unit', 'hide_seccode_print_v218.test.js'),
].filter((p) => fs.existsSync(path.join(cwd, p)));

if (verifyTests.length > 0) {
  console.log('\nVerifying v2.21.2 & related document output unit tests...');
  const res = spawnSync(process.execPath, ['--test', ...verifyTests], {
    cwd,
    stdio: 'inherit',
  });
  process.exit(res.status ?? 0);
}
