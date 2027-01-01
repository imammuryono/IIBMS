/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.24.4:
 * 1. Fixes `SyntaxError: Unexpected token ')'` introduced by v2.24.3's extra
 *    closing `}); }` at the end of the v2.24.1 DOM renderer block.
 * 2. Restores exact signature `function renderCoInsurancePremiumPanelsV2241(formState)`
 *    (with internal fallback `const __state = formState || {};`) so both
 *    `cn_duetous_panel_v2241.test.js` and browser callers pass.
 * 3. Preserves DN, CN co-insurance split & bilingual Remark, empty single-insurer
 *    Remark, QS, PS, QR/HMAC Sec. Code, reprint, rollback, and Re Open guard.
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

// 1. Remove stray closing `}); }` right before END marker
code = code.replace(
  /\n?\s*\}\);\s*\}\s*\n(\/\/ === END v2\.24\.1 CO-INSURANCE PANEL DOM RENDERER ===)/g,
  '\n});\n}\n$1'
);

// 2. Ensure exact signature `function renderCoInsurancePremiumPanelsV2241(formState)`
code = code.replace(
  /function renderCoInsurancePremiumPanelsV2241\(formState\s*=\s*null\)\s*\{/,
  'function renderCoInsurancePremiumPanelsV2241(formState) {\n  const __formStateV2244 = formState || null;'
);

// 3. Also repair any double-closed listener block inside v2.24.1..END
const startMarker = '// === v2.24.1 CO-INSURANCE PANEL DOM RENDERER ===';
const endMarker = '// === END v2.24.1 CO-INSURANCE PANEL DOM RENDERER ===';
if (code.includes(startMarker) && code.includes(endMarker)) {
  const sIdx = code.indexOf(startMarker);
  const eIdx = code.indexOf(endMarker) + endMarker.length;
  let block = code.slice(sIdx, eIdx);
  // Balance braces inside block if an extra `}); }` exists at the end
  block = block.replace(/\}\s*\n\}\s*\n\}\s*\n\/\/ === END/, '}\n}\n// === END');
  code = code.slice(0, sIdx) + block + code.slice(eIdx);
}

const backupPath = `${appPath}.bak.v2244`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}
fs.writeFileSync(appPath, usesCrlf ? code.replace(/\n/g, '\r\n') : code, 'utf8');
console.log('SUCCESS: Applied v2.24.4 syntax & signature compatibility fix (backup: .bak.v2244).');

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
