/**
 * Surgical, CRLF/LF-safe, idempotent test-sync script for IIBMS v2.17.1:
 * Aligns ONLY the 2 legacy unit test files that failed after v2.17 (160 pass -> 164 pass, 0 fail):
 *   1. tests/unit/slip_address_exclude_perils_v202.test.js
 *   2. tests/unit/slip_letterhead_wording_v201.test.js
 *
 * Root cause:
 * - In v2.17, `buildFullSlipDocumentHtml` cleanly added the optional 3rd parameter
 *   `sigQrDataUrl = ''` to fix `ReferenceError: sigQrDataUrl is not defined` on Slip preview.
 * - Both legacy test files located `buildFullSlipDocumentHtml` using a hardcoded 2-parameter
 *   signature string including the closing parenthesis (e.g. `function buildFullSlipDocumentHtml(rec, stageMode...)`),
 *   causing `indexOf(...)` to return -1.
 *
 * This script:
 * 1. Updates `indexOf('function buildFullSlipDocumentHtml(...)')` in both test files to
 *    `'function buildFullSlipDocumentHtml('` so it matches regardless of optional trailing parameters.
 * 2. Creates `.bak.v2171` backups before modifying either file.
 * 3. Immediately verifies v2.01, v2.02, and v2.17 unit tests via `node --test`.
 * 4. Does NOT modify `frontend/js/app.js`, backend code, database, or any other test file.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const cwd = process.cwd();
const targetFiles = [
  path.join('tests', 'unit', 'slip_address_exclude_perils_v202.test.js'),
  path.join('tests', 'unit', 'slip_letterhead_wording_v201.test.js'),
];

for (const relPath of targetFiles) {
  const fullPath = path.join(cwd, relPath);
  if (!fs.existsSync(fullPath)) {
    console.log(`SKIP: ${relPath} not found.`);
    continue;
  }

  const original = fs.readFileSync(fullPath, 'utf8');
  const usesCrlf = original.includes('\r\n');
  let code = original.replace(/\r\n/g, '\n');

  // Replace hardcoded parameter list inside 'function buildFullSlipDocumentHtml(...)' or "..."
  code = code.replace(
    /(['"])function buildFullSlipDocumentHtml\([^'"]+\)\s*\{?\1/g,
    "$1function buildFullSlipDocumentHtml($1"
  );
  // Also handle unclosed partial signature like 'function buildFullSlipDocumentHtml(rec, stageMode)'
  code = code.replace(
    /(['"])function buildFullSlipDocumentHtml\([^'"]+\1/g,
    "$1function buildFullSlipDocumentHtml($1"
  );

  if (code !== original.replace(/\r\n/g, '\n')) {
    const backupPath = `${fullPath}.bak.v2171`;
    if (!fs.existsSync(backupPath)) {
      fs.writeFileSync(backupPath, original, 'utf8');
    }
    fs.writeFileSync(fullPath, usesCrlf ? code.replace(/\n/g, '\r\n') : code, 'utf8');
    console.log(`SUCCESS: Synced ${relPath} for v2.17 signature (backup: ${relPath}.bak.v2171).`);
  } else {
    console.log(`INFO: ${relPath} is already aligned.`);
  }
}

const verifyTests = [
  ...targetFiles,
  path.join('tests', 'unit', 'slip_preview_seccode_v217.test.js'),
].filter((p) => fs.existsSync(path.join(cwd, p)));

if (verifyTests.length > 0) {
  console.log('\nVerifying v2.01, v2.02, and v2.17 Slip unit tests...');
  const res = spawnSync(process.execPath, ['--test', ...verifyTests], {
    cwd,
    stdio: 'inherit',
  });
  process.exit(res.status ?? 0);
}
