/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.19:
 * Synchronizes @media print (Save as PDF / Nitro PDF / Printer) layout with on-screen preview
 * across all 4 system outputs (Debit Note, Credit Note, Quotation Slip, Placing Slip):
 *
 * Root cause fixed:
 * - Previously in @media print, `.print-inline-header` was hidden and replaced by
 *   `position: fixed; top: 0` (`.print-page-header-fixed`), while `.dn-cn-print-doc` /
 *   `.print-doc-page-sheet` still had inline `padding: 28px 48px 0 48px` (or `34px 48px`).
 * - As a result, when saved to PDF, "DEBIT NOTE" jumped to the very top (y=1pt) and
 *   "To / Kepada" was overlapped and clipped by `header_kiri.png`.
 *
 * Fix in `buildPrintLetterheadPageCss()` (`frontend/js/app.js`):
 * 1. Enforces `padding: 114px 48px 88px 48px !important` on `.print-doc-page-sheet`,
 *    `#printableQuotationSlip`, and `.dn-cn-print-doc` inside `@media print`, cleanly reserving
 *    exact top space below `.print-page-header-fixed` and bottom space above `.print-page-footer-fixed`.
 * 2. Aligns left/right padding (`48px`) identically across `.print-page-header-fixed`,
 *    `.print-doc-page-sheet`, and `.print-page-footer-fixed` with `min-height: auto !important`
 *    so single-page DN/CN never spills onto a blank page 2.
 * 3. Applies `mix-blend-mode: multiply` on header/footer PNG logos so white image boxes blend
 *    transparently over `letterhead.png`.
 * 4. Preserves all v1.75, v1.76, v2.16, v2.17, and v2.18 markers and unit tests.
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
  const backupPath = `${filePath}.bak.v219`;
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

  const fnStart = code.indexOf('function buildPrintLetterheadPageCss()');
  if (fnStart === -1) {
    console.error('ERROR: Could not locate buildPrintLetterheadPageCss() in frontend/js/app.js');
    process.exit(1);
  }
  const fnEnd = findFunctionEnd(code, fnStart);
  if (fnEnd === -1) {
    console.error('ERROR: Could not parse buildPrintLetterheadPageCss() boundaries.');
    process.exit(1);
  }

  const newCssFn = `function buildPrintLetterheadPageCss() {
  return \`
    @page { size: A4; margin: 0; }
    html, body { margin: 0; padding: 0; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .print-letterhead-page-bg { display: none; }
    .print-page-header-fixed,
    .print-page-footer-fixed { display: none; }
    .print-inline-footer { margin-bottom: 0 !important; padding-bottom: 0 !important; }
    .print-hdr-left-img,
    .print-hdr-right-img,
    .print-footer-bottom-flush img { mix-blend-mode: multiply; }
    @media screen {
      .dn-cn-print-doc { padding-bottom: 0 !important; }
    }
    @media print {
      .print-letterhead-page-bg {
        display: block !important;
        position: fixed !important;
        top: 0 !important;
        left: 0 !important;
        width: 210mm !important;
        height: 297mm !important;
        object-fit: fill !important;
        z-index: 0 !important;
        pointer-events: none !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .print-page-header-fixed {
        display: block !important;
        position: fixed !important;
        top: 0 !important;
        left: 0 !important;
        right: 0 !important;
        width: 100% !important;
        padding: 24px 48px 0 48px !important;
        box-sizing: border-box !important;
        z-index: 20 !important;
        background: transparent !important;
      }
      .print-page-footer-fixed {
        display: block !important;
        position: fixed !important;
        bottom: 0 !important;
        left: 0 !important;
        right: 0 !important;
        width: 100% !important;
        padding: 0 48px 0 48px !important;
        margin-bottom: 0 !important;
        box-sizing: border-box !important;
        z-index: 20 !important;
        background: transparent !important;
      }
      .print-inline-header,
      .print-inline-footer {
        display: none !important;
      }
      .print-page-frame {
        position: relative !important;
        z-index: 10 !important;
        width: 100% !important;
        margin: 0 auto !important;
        padding: 0 !important;
        box-sizing: border-box !important;
      }
      .print-doc-page-sheet,
      #printableQuotationSlip,
      .dn-cn-print-doc {
        background-image: none !important;
        background-color: transparent !important;
        width: 100% !important;
        max-width: none !important;
        min-height: auto !important;
        margin: 0 !important;
        padding: 114px 48px 88px 48px !important;
        box-sizing: border-box !important;
        display: block !important;
      }
    }
  \`;
}`;

  const currentFn = code.slice(fnStart, fnEnd);
  if (currentFn !== newCssFn) {
    code = code.slice(0, fnStart) + newCssFn + code.slice(fnEnd);

    // Safety checks
    const checks = [
      'padding: 114px 48px 88px 48px !important;',
      'padding: 24px 48px 0 48px !important;',
      'bottom: 0 !important;',
      'width: 210mm !important;',
      'height: 297mm !important;',
      'mix-blend-mode: multiply;',
      'function buildPrintHeaderHtml()',
      'function buildPrintFooterHtml(',
    ];
    for (const chk of checks) {
      if (!code.includes(chk)) {
        console.error('ERROR: Post-patch safety check failed for:', chk);
        process.exit(1);
      }
    }

    writeWithBackup(appPath, original, usesCrlf, code);
    console.log(`SUCCESS: Synchronized @media print PDF layout in buildPrintLetterheadPageCss() (v2.19, EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v219).`);
  } else {
    console.log('INFO: buildPrintLetterheadPageCss() already has v2.19 PDF print layout synchronization.');
  }
}

// Immediately verify all related print & signature unit tests (Node v24 Windows-safe)
const verifyTests = [
  path.join('tests', 'unit', 'pdf_print_layout_sync_v219.test.js'),
  path.join('tests', 'unit', 'hide_seccode_print_v218.test.js'),
  path.join('tests', 'unit', 'slip_preview_seccode_v217.test.js'),
  path.join('tests', 'unit', 'print_signature_security_v216.test.js'),
  path.join('tests', 'unit', 'per_page_header_footer_letterhead_v176.test.js'),
  path.join('tests', 'unit', 'letterhead_per_page_v175.test.js'),
].filter((p) => fs.existsSync(path.join(cwd, p)));

if (verifyTests.length > 0) {
  console.log('\nVerifying v2.19 & related PDF print layout unit tests...');
  const res = spawnSync(process.execPath, ['--test', ...verifyTests], {
    cwd,
    stdio: 'inherit',
  });
  process.exit(res.status ?? 0);
}
