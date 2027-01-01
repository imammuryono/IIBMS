/**
 * Surgical, CRLF/LF-safe, idempotent 1-line test sync for IIBMS v2.16.1:
 * Fixes the double-hash string `'rp# #'` created by v2.16's replacement of `'REMARK: REPRINT #'`
 * inside `tests/unit/closing_reprint_queries_history.test.js` -> `'rp#'`.
 * Does NOT modify frontend/js/app.js, backend code, or any other test file.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const cwd = process.cwd();
const testPath = path.join(cwd, 'tests', 'unit', 'closing_reprint_queries_history.test.js');

if (!fs.existsSync(testPath)) {
  console.error('ERROR: File not found:', testPath);
  process.exit(1);
}

const original = fs.readFileSync(testPath, 'utf8');
const usesCrlf = original.includes('\r\n');
let code = original.replace(/\r\n/g, '\n');

if (code.includes("'rp# #'") || code.includes('"rp# #"') || code.includes('rp# #')) {
  code = code.replaceAll('rp# #', 'rp#');
  const backupPath = `${testPath}.bak.v2161`;
  if (!fs.existsSync(backupPath)) {
    fs.writeFileSync(backupPath, original, 'utf8');
  }
  fs.writeFileSync(testPath, usesCrlf ? code.replace(/\n/g, '\r\n') : code, 'utf8');
  console.log('SUCCESS: Fixed `rp# #` -> `rp#` in tests/unit/closing_reprint_queries_history.test.js.');
} else {
  console.log('INFO: tests/unit/closing_reprint_queries_history.test.js is already clean.');
}

const res = spawnSync(
  process.execPath,
  ['--test', path.join('tests', 'unit', 'closing_reprint_queries_history.test.js')],
  { cwd, stdio: 'inherit' }
);
process.exit(res.status ?? 0);
