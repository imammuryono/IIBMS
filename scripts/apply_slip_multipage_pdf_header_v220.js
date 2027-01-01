/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.20:
 * Fixes multi-page PDF header overlap on Quotation Slip and Placing Slip (page 2, 3, ...):
 *
 * Root cause fixed:
 * - In CSS @media print (Chrome/Edge Save as PDF -> Nitro PDF), `padding-top: 114px` on a block
 *   element only applies once at the top of page 1, so pages 2, 3, ... started at y = 0 and
 *   overlapped `.print-page-header-fixed`.
 * - Meanwhile, `openPrintWindowForSlip()` and `openHistoricalSlipWindow()` wrapped slip content
 *   in `<div class="print-page-frame">` instead of `<table class="print-page-frame">` with
 *   repeating `<thead>` / `<tfoot>` spacer rows.
 *
 * Fix:
 * 1. Wraps Quotation Slip & Placing Slip print output in `openPrintWindowForSlip()` and
 *    `openHistoricalSlipWindow()` with `<table class="print-page-frame">` containing:
 *      - `<thead class="print-page-header-spacer-group">` (118px repeating top spacer on EVERY page)
 *      - `<tbody>` containing `${slipHtml}` / `${bodyHtml}`
 *      - `<tfoot class="print-page-footer-spacer-group">` (88px repeating bottom spacer on EVERY page)
 * 2. Updates `buildPrintLetterheadPageCss()` to:
 *      - Hide the spacer `thead`/`tfoot` on `@media screen`.
 *      - Render `table.print-page-frame` borderless/transparent in `@media print` and set
 *        `table.print-page-frame .print-doc-page-sheet, table.print-page-frame #printableQuotationSlip { padding: 0 48px 0 48px !important; }`
 *        so page 1 has zero double-padding while pages 1, 2, 3, ... all start cleanly below the header line.
 * 3. Leaves Debit Note (DN) & Credit Note (CN) (`printBillingNoteDocument`) 100% untouched.
 * 4. Creates `.bak.v220` backup and immediately verifies all related unit tests.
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
  const backupPath = `${filePath}.bak.v220`;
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

  // 1. Update buildPrintLetterheadPageCss() with table.print-page-frame repeating header/footer spacer rules
  {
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
    table.print-page-frame { width: 100%; border-collapse: collapse; border: none; background: transparent; }
    table.print-page-frame > thead.print-page-header-spacer-group,
    table.print-page-frame > tfoot.print-page-footer-spacer-group { display: none; }
    table.print-page-frame > tbody > tr > td { padding: 0; border: none; vertical-align: top; }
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
      .print-inline-header, .print-inline-footer { display: none !important; }
      .print-page-frame {
        position: relative !important;
        z-index: 10 !important;
        width: 100% !important;
        margin: 0 auto !important;
        padding: 0 !important;
        box-sizing: border-box !important;
      }
      table.print-page-frame {
        width: 100% !important;
        border-collapse: collapse !important;
        border: none !important;
        background: transparent !important;
      }
      table.print-page-frame > tbody > tr > td {
        padding: 0 !important;
        border: none !important;
        background: transparent !important;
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
        height: 118px !important;
        padding: 0 !important;
        border: none !important;
        background: transparent !important;
        font-size: 1px !important;
        line-height: 1px !important;
      }
      .print-page-footer-spacer {
        height: 88px !important;
        padding: 0 !important;
        border: none !important;
        background: transparent !important;
        font-size: 1px !important;
        line-height: 1px !important;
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
      table.print-page-frame .print-doc-page-sheet,
      table.print-page-frame #printableQuotationSlip {
        padding: 0 48px 0 48px !important;
      }
    }
  \`;
}`;

    code = code.slice(0, fnStart) + newCssFn + code.slice(fnEnd);
  }

  // 2. Wrap openHistoricalSlipWindow() bodyHtml in <table class="print-page-frame"> with repeating thead/tfoot spacers
  {
    const histStart = code.indexOf('async function openHistoricalSlipWindow(');
    if (histStart === -1) {
      console.error('ERROR: Could not locate openHistoricalSlipWindow() in frontend/js/app.js');
      process.exit(1);
    }
    const histEnd = findFunctionEnd(code, histStart);
    if (histEnd === -1) {
      console.error('ERROR: Could not parse openHistoricalSlipWindow() boundaries.');
      process.exit(1);
    }
    let histBlock = code.slice(histStart, histEnd);
    const oldHistWrap = '<div class="print-page-frame">${bodyHtml}</div>';
    const newHistWrap = '<table class="print-page-frame"><thead class="print-page-header-spacer-group"><tr><td class="print-page-header-spacer">&nbsp;</td></tr></thead><tbody><tr><td style="padding:0;border:none;vertical-align:top;">${bodyHtml}</td></tr></tbody><tfoot class="print-page-footer-spacer-group"><tr><td class="print-page-footer-spacer">&nbsp;</td></tr></tfoot></table>';
    if (histBlock.includes(oldHistWrap)) {
      histBlock = histBlock.replace(oldHistWrap, newHistWrap);
      code = code.slice(0, histStart) + histBlock + code.slice(histEnd);
    } else if (!histBlock.includes('<table class="print-page-frame">')) {
      console.error('ERROR: Could not locate <div class="print-page-frame">${bodyHtml}</div> in openHistoricalSlipWindow().');
      process.exit(1);
    }
  }

  // 3. Wrap openPrintWindowForSlip() slipHtml in <table class="print-page-frame"> with repeating thead/tfoot spacers
  {
    const liveStart = code.indexOf('const openPrintWindowForSlip = ');
    if (liveStart === -1) {
      console.error('ERROR: Could not locate openPrintWindowForSlip() in frontend/js/app.js');
      process.exit(1);
    }
    const liveEnd = findFunctionEnd(code, liveStart);
    if (liveEnd === -1) {
      console.error('ERROR: Could not parse openPrintWindowForSlip() boundaries.');
      process.exit(1);
    }
    let liveBlock = code.slice(liveStart, liveEnd);
    const oldLiveWrap = '<div class="print-page-frame">${slipHtml}</div>';
    const newLiveWrap = '<table class="print-page-frame"><thead class="print-page-header-spacer-group"><tr><td class="print-page-header-spacer">&nbsp;</td></tr></thead><tbody><tr><td style="padding:0;border:none;vertical-align:top;">${slipHtml}</td></tr></tbody><tfoot class="print-page-footer-spacer-group"><tr><td class="print-page-footer-spacer">&nbsp;</td></tr></tfoot></table>';
    if (liveBlock.includes(oldLiveWrap)) {
      liveBlock = liveBlock.replace(oldLiveWrap, newLiveWrap);
      code = code.slice(0, liveStart) + liveBlock + code.slice(liveEnd);
    } else if (!liveBlock.includes('<table class="print-page-frame">')) {
      console.error('ERROR: Could not locate <div class="print-page-frame">${slipHtml}</div> in openPrintWindowForSlip().');
      process.exit(1);
    }
  }

  // Safety checks before writing
  const checks = [
    '<table class="print-page-frame"><thead class="print-page-header-spacer-group"><tr><td class="print-page-header-spacer">&nbsp;</td></tr></thead><tbody><tr><td style="padding:0;border:none;vertical-align:top;">${bodyHtml}</td></tr></tbody><tfoot class="print-page-footer-spacer-group"><tr><td class="print-page-footer-spacer">&nbsp;</td></tr></tfoot></table>',
    '<table class="print-page-frame"><thead class="print-page-header-spacer-group"><tr><td class="print-page-header-spacer">&nbsp;</td></tr></thead><tbody><tr><td style="padding:0;border:none;vertical-align:top;">${slipHtml}</td></tr></tbody><tfoot class="print-page-footer-spacer-group"><tr><td class="print-page-footer-spacer">&nbsp;</td></tr></tfoot></table>',
    'table.print-page-frame .print-doc-page-sheet,',
    'height: 118px !important;',
    'height: 88px !important;',
    '.print-inline-header, .print-inline-footer { display: none !important; }',
    'padding: 114px 48px 88px 48px !important;',
  ];
  for (const chk of checks) {
    if (!code.includes(chk)) {
      console.error('ERROR: Post-patch safety check failed for:', chk);
      process.exit(1);
    }
  }

  if (code !== text) {
    writeWithBackup(appPath, original, usesCrlf, code);
    console.log(`SUCCESS: Applied v2.20 multi-page PDF header/footer spacer table to Quotation Slip & Placing Slip in frontend/js/app.js (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v220).`);
  } else {
    console.log('INFO: frontend/js/app.js already has v2.20 multi-page PDF header/footer spacer table.');
  }
}

// Immediately verify all related unit tests (Node v24 Windows-safe)
const verifyTests = [
  path.join('tests', 'unit', 'slip_multipage_pdf_header_v220.test.js'),
  path.join('tests', 'unit', 'pdf_print_layout_sync_v219.test.js'),
  path.join('tests', 'unit', 'hide_seccode_print_v218.test.js'),
  path.join('tests', 'unit', 'slip_preview_seccode_v217.test.js'),
  path.join('tests', 'unit', 'print_signature_security_v216.test.js'),
  path.join('tests', 'unit', 'per_page_header_footer_letterhead_v176.test.js'),
  path.join('tests', 'unit', 'letterhead_per_page_v175.test.js'),
].filter((p) => fs.existsSync(path.join(cwd, p)));

if (verifyTests.length > 0) {
  console.log('\nVerifying v2.20 & related PDF print layout unit tests...');
  const res = spawnSync(process.execPath, ['--test', ...verifyTests], {
    cwd,
    stdio: 'inherit',
  });
  process.exit(res.status ?? 0);
}
