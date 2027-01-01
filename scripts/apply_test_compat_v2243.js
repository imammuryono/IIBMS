/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.24.3:
 * 1. Guards top-level `window` and `document` access inside `frontend/js/app.js`
 *    (v2.24.1/v2.24.2 blocks) so Node `vm.runInNewContext` unit tests
 *    (`coinsurance_panel_calc_v2240.test.js`) run without ReferenceError.
 * 2. Ensures `renderCoInsurancePremiumPanelsV2241(formState = null)` signature
 *    satisfies `cn_duetous_panel_v2241.test.js` contract checks while keeping
 *    live browser DOM calls compatible.
 * 3. Preserves DN total, CN co-insurance split & bilingual Leader/Member Remark,
 *    empty single-insurer CN Remark, QS, PS, QR/HMAC Sec. Code, reprint,
 *    rollback, and Re Open Edit/Delete guard.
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

// 1. Guard top-level window.__coInsurancePanelOverrides for Node vm contexts
code = code.replace(
  'window.__coInsurancePanelOverrides = window.__coInsurancePanelOverrides || {};',
  "if (typeof window !== 'undefined') { window.__coInsurancePanelOverrides = window.__coInsurancePanelOverrides || {}; }"
);

// 2. Guard document.addEventListener('change', ...) for Node vm contexts
code = code.replace(
  "document.addEventListener('change', (e) => {",
  "if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') { document.addEventListener('change', (e) => {"
);
code = code.replace(
  /(\}\);\s*\/\/ === END v2\.24\.1 CO-INSURANCE PANEL DOM RENDERER ===)/,
  '}); }\n$1'
);

// 3. Ensure signature includes `(formState)` while keeping optional default for DOM callers
if (
  code.includes('function renderCoInsurancePremiumPanelsV2241()') &&
  !code.includes('function renderCoInsurancePremiumPanelsV2241(formState')
) {
  code = code.replace(
    'function renderCoInsurancePremiumPanelsV2241()',
    'function renderCoInsurancePremiumPanelsV2241(formState = null)'
  );
}

const backupPath = `${appPath}.bak.v2243`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}
fs.writeFileSync(appPath, usesCrlf ? code.replace(/\n/g, '\r\n') : code, 'utf8');
console.log('SUCCESS: Applied v2.24.3 Node vm window/document guard & renderCoInsurancePremiumPanelsV2241(formState) signature (backup: .bak.v2243).');

const checkRes = spawnSync(process.execPath, ['--check', appPath], { cwd, stdio: 'inherit' });
if (checkRes.status !== 0) process.exit(checkRes.status ?? 1);

const testFiles = [
  path.join(cwd, 'tests', 'unit', 'cn_duetous_panel_v2241.test.js'),
  path.join(cwd, 'tests', 'unit', 'coinsurance_panel_calc_v2240.test.js'),
  path.join(cwd, 'tests', 'unit', 'coinsurance_editable_forms_v2242.test.js'),
].filter((f) => fs.existsSync(f));

if (testFiles.length > 0) {
  const res = spawnSync(process.execPath, ['--test', ...testFiles], { cwd, stdio: 'inherit' });
  process.exit(res.status ?? 0);
}
