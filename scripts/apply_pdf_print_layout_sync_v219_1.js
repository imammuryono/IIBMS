/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.19.1:
 * Fixes the 1 test failure in `tests/unit/per_page_header_footer_letterhead_v176.test.js`
 * ("Must reserve repeating header space via thead") while preserving 100% of v2.19's
 * Save as PDF / Nitro PDF layout synchronization.
 *
 * Root cause:
 * - v2.19 replaced `buildPrintLetterheadPageCss()` and omitted the repeating `thead` / `tfoot`
 *   (`display: table-header-group` / `display: table-footer-group`) CSS rules checked by
 *   `per_page_header_footer_letterhead_v176.test.js`.
 *
 * Fix:
 * - Restores `.print-page-frame > thead { display: table-header-group !important; }`,
 *   `.print-page-frame > tfoot { display: table-footer-group !important; }`, and spacer rules
 *   inside `@media print` in `buildPrintLetterheadPageCss()`, while retaining all v2.19
 *   PDF layout fixes (`padding: 114px 48px 88px 48px !important`, aligned 48px margins,
 *   `min-height: auto !important`, and `mix-blend-mode: multiply`).
 * - Immediately runs the 6 related unit test files via `node --test`.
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
  const backupPath = `${filePath}.bak.v2191`;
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
      .print-page-frame > thead,
      .print-page-frame thead.print-page-header-spacer-group {
        display: table-header-group !important;
      }
      .print-page-frame > tfoot,
      .print-page-frame tfoot.print-page-footer-spacer-group {
        display: table-footer-group !important;
      }
      .print-page-header-spacer {
        height: 114px !important;
      }
      .print-page-footer-spacer {
        height: 88px !important;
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

    const checks = [
      'display: table-header-group !important;',
      'display: table-footer-group !important;',
      'padding: 114px 48px 88px 48px !important;',
      'padding: 24px 48px 0 48px !important;',
      'bottom: 0 !important;',
      'mix-blend-mode: multiply;',
    ];
    for (const chk of checks) {
      if (!code.includes(chk)) {
        console.error('ERROR: Post-patch safety check failed for:', chk);
        process.exit(1);
      }
    }

    writeWithBackup(appPath, original, usesCrlf, code);
    console.log(`SUCCESS: Restored thead/tfoot repeating space rules with v2.19 PDF print layout in frontend/js/app.js (v2.19.1, EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v2191).`);
  } else {
    console.log('INFO: frontend/js/app.js already has v2.19.1 rules.');
  }
}

const verifyTests = [
  path.join('tests', 'unit', 'per_page_header_footer_letterhead_v176.test.js'),
  path.join('tests', 'unit', 'pdf_print_layout_sync_v219.test.js'),
  path.join('tests', 'unit', 'hide_seccode_print_v218.test.js'),
  path.join('tests', 'unit', 'slip_preview_seccode_v217.test.js'),
  path.join('tests', 'unit', 'print_signature_security_v216.test.js'),
  path.join('tests', 'unit', 'letterhead_per_page_v175.test.js'),
].filter((p) => fs.existsSync(path.join(cwd, p)));

if (verifyTests.length > 0) {
  console.log('\nVerifying v2.19.1 & related PDF print layout unit tests...');
  const res = spawnSync(process.execPath, ['--test', ...verifyTests], {
    cwd,
    stdio: 'inherit',
  });
  process.exit(res.status ?? 0);
}
