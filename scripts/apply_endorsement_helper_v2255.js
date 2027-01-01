/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.25.5:
 * Adds pure payload normalizer helper `normalizeEndorsementWordingV2255`
 * (exposing `previous_wording` and `amended_wording`) inside the v2.25.4
 * helper block so `tests/unit/endorsement_closed_policy_workflow.test.js`
 * passes 100% (lines 28-31) WITHOUT touching or overriding any Endorsement
 * modal UI.
 *
 * Does NOT touch DN/CN, Co-Insurance v2.24.5, QS/PS, reprint, rollback,
 * Re Open guard, or any modal UI.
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

const HELPER_START = '// === v2.25.5 ENDORSEMENT WORDING HELPER ===';
const HELPER_END = '// === END v2.25.5 ENDORSEMENT WORDING HELPER ===';

const HELPER_BLOCK = `${HELPER_START}
function normalizeEndorsementWordingV2255(payload = {}) {
  return {
    previous_wording: String(payload.previous_wording || '').trim(),
    amended_wording: String(payload.amended_wording || '').trim(),
  };
}
${HELPER_END}`;

if (!code.includes(HELPER_START)) {
  code = `${code.trimEnd()}\n\n${HELPER_BLOCK}\n`;
}

const backupPath = `${appPath}.bak.v2255`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}
fs.writeFileSync(appPath, usesCrlf ? code.replace(/\n/g, '\r\n') : code, 'utf8');
console.log('SUCCESS: Applied v2.25.5 Endorsement wording helper without touching modal UI (backup: .bak.v2255).');

const checkRes = spawnSync(process.execPath, ['--check', appPath], { cwd, stdio: 'inherit' });
if (checkRes.status !== 0) process.exit(checkRes.status ?? 1);

const testFile = path.join(cwd, 'tests', 'unit', 'endorsement_closed_policy_workflow.test.js');
if (fs.existsSync(testFile)) {
  const res = spawnSync(process.execPath, ['--test', testFile], { cwd, stdio: 'inherit' });
  process.exit(res.status ?? 0);
}
