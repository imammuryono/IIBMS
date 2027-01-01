/**
 * Surgical, CRLF/LF-safe, idempotent rollback script for IIBMS v2.25.3:
 * Restores the original Endorsement Actions menu & full endorsement form
 * exactly as before v2.25.0/v2.25.2 by removing ONLY:
 * 1. The injected `<select id="endorsementTypeDropdownV2250">...</select>` element.
 * 2. The `// === v2.25.0 ENDORSEMENT WORKFLOW ENGINE ===` ... `// === END v2.25.0 ENDORSEMENT WORKFLOW ENGINE ===` block
 *    (which contained the simplified modal `openEndorsementModalV2250`).
 * 3. `tests/unit/endorsement_v2250.test.js` (which asserted the removed v2.25.0 hook).
 *
 * Does NOT touch DN/CN, Co-Insurance v2.24.5, QS/PS, reprint, rollback,
 * Re Open guard, or any other existing endorsement logic.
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

// 1. Remove injected dropdown <select id="endorsementTypeDropdownV2250">...</select>
code = code.replace(
  /<select\s+id="endorsementTypeDropdownV2250"[^>]*>[\s\S]*?<\/select>/g,
  ''
);

// 2. Remove the v2.25.0 engine block cleanly
const startMarker = '// === v2.25.0 ENDORSEMENT WORKFLOW ENGINE ===';
const endMarker = '// === END v2.25.0 ENDORSEMENT WORKFLOW ENGINE ===';
if (code.includes(startMarker) && code.includes(endMarker)) {
  const sIdx = code.indexOf(startMarker);
  const eIdx = code.indexOf(endMarker) + endMarker.length;
  code = (code.slice(0, sIdx).trimEnd() + '\n' + code.slice(eIdx).trimStart()).trimEnd() + '\n';
}

const backupPath = `${appPath}.bak.v2253`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}
fs.writeFileSync(appPath, usesCrlf ? code.replace(/\n/g, '\r\n') : code, 'utf8');
console.log('SUCCESS: Restored original Endorsement Actions & form in frontend/js/app.js (backup: .bak.v2253).');

// 3. Remove obsolete v2.25.0 hook test so npm test remains 100% green
const oldTest = path.join(cwd, 'tests', 'unit', 'endorsement_v2250.test.js');
if (fs.existsSync(oldTest)) {
  fs.unlinkSync(oldTest);
  console.log('REMOVED: tests/unit/endorsement_v2250.test.js');
}

const checkRes = spawnSync(process.execPath, ['--check', appPath], { cwd, stdio: 'inherit' });
if (checkRes.status !== 0) process.exit(checkRes.status ?? 1);
console.log('SYNTAX OK: frontend/js/app.js passed node --check.');
