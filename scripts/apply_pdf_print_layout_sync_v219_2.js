/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.19.2:
 * Fixes the 1 remaining assertion on line 14 of `tests/unit/per_page_header_footer_letterhead_v176.test.js`
 * ("Must hide inline header/footer in @media print to prevent duplication") while preserving 100%
 * of v2.19's Save as PDF / Nitro PDF layout synchronization.
 *
 * Root cause:
 * - In v2.19.1, the CSS rule `.print-inline-header, .print-inline-footer { display: none !important; }`
 *   was formatted across multiple lines, so the exact single-line string check in
 *   `per_page_header_footer_letterhead_v176.test.js` line 14 returned false.
 *
 * Fix:
 * - Formats `.print-inline-header, .print-inline-footer { display: none !important; }` on a single line
 *   inside `buildPrintLetterheadPageCss()` in `frontend/js/app.js` (with backup `.bak.v2192`).
 * - Preserves all v2.19 PDF print layout rules (`padding: 114px 48px 88px 48px !important`,
 *   aligned 48px margins, `min-height: auto !important`, `mix-blend-mode: multiply`,
 *   repeating `thead`/`tfoot`, and bottom-0 footer).
 * - Immediately verifies all 6 related unit test files via `node --test`.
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

const multilineRuleRe = /\.print-inline-header,\s*\n\s*\.print-inline-footer\s*\{\s*\n\s*display:\s*none\s*!important;\s*\n\s*\}/;
const singleLineRule = '.print-inline-header, .print-inline-footer { display: none !important; }';

if (!code.includes(singleLineRule)) {
  if (multilineRuleRe.test(code)) {
    code = code.replace(multilineRuleRe, singleLineRule);
  } else {
    console.error('ERROR: Could not locate .print-inline-header / .print-inline-footer rule in frontend/js/app.js');
    process.exit(1);
  }

  const backupPath = `${appPath}.bak.v2192`;
  if (!fs.existsSync(backupPath)) {
    fs.writeFileSync(backupPath, original, 'utf8');
  }
  fs.writeFileSync(appPath, usesCrlf ? code.replace(/\n/g, '\r\n') : code, 'utf8');
  console.log(`SUCCESS: Normalized inline header/footer hide rule in frontend/js/app.js (v2.19.2, EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v2192).`);
} else {
  console.log('INFO: frontend/js/app.js already has single-line .print-inline-header, .print-inline-footer rule.');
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
  console.log('\nVerifying v2.19.2 & related PDF print layout unit tests...');
  const res = spawnSync(process.execPath, ['--test', ...verifyTests], {
    cwd,
    stdio: 'inherit',
  });
  process.exit(res.status ?? 0);
}
