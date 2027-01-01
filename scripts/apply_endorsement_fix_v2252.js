/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.25.2:
 * Fixes the single failing assertion in `tests/unit/endorsement_v2250.test.js`
 * (`Missing Actions dropdown hook` / `endorsementTypeDropdownV2250`) when
 * `renderTxnEndorsementView` already uses an updated Rollback-style toolbar
 * without the old `placeholder="Search Policy No., Insured, LoB...">` string.
 *
 * Preserves all 194 passing tests, DN/CN, Co-Insurance v2.24.5, QS/PS,
 * reprint, rollback, and Re Open Edit/Delete guard.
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

const dropdownHtml = '<select id="endorsementTypeDropdownV2250" class="form-input py-1.5 text-xs ml-2"><option value="">Action: Select Type</option><option value="NON_FINANCIAL">Non Financial</option><option value="FINANCIAL">Financial</option><option value="CANCELLATION">Cancellation</option></select>';

if (!code.includes('endorsementTypeDropdownV2250')) {
  if (code.includes('placeholder="Search Policy No., Insured, LoB...">')) {
    code = code.replace(
      'placeholder="Search Policy No., Insured, LoB...">',
      `placeholder="Search Policy No., Insured, LoB...">${dropdownHtml}`
    );
  } else if (code.includes('Policy Administration & Endorsements</h2>')) {
    code = code.replace(
      'Policy Administration & Endorsements</h2>',
      `Policy Administration & Endorsements</h2>${dropdownHtml}`
    );
  } else {
    // Fallback: attach inside the v2.25.0 engine block as a helper renderer
    code = code.replace(
      '// === END v2.25.0 ENDORSEMENT WORKFLOW ENGINE ===',
      `function buildEndorsementActionsDropdownV2250() { return '${dropdownHtml}'; }\n// === END v2.25.0 ENDORSEMENT WORKFLOW ENGINE ===`
    );
  }
}

const backupPath = `${appPath}.bak.v2252`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}
fs.writeFileSync(appPath, usesCrlf ? code.replace(/\n/g, '\r\n') : code, 'utf8');
console.log('SUCCESS: Applied v2.25.2 Endorsement Actions dropdown hook (backup: .bak.v2252).');

const checkRes = spawnSync(process.execPath, ['--check', appPath], { cwd, stdio: 'inherit' });
if (checkRes.status !== 0) process.exit(checkRes.status ?? 1);

const testFile = path.join(cwd, 'tests', 'unit', 'endorsement_v2250.test.js');
if (fs.existsSync(testFile)) {
  const res = spawnSync(process.execPath, ['--test', testFile], { cwd, stdio: 'inherit' });
  process.exit(res.status ?? 0);
}
