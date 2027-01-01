/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.25.4:
 * Restores ONLY the pure calculation helper `function calcEndorsementPremiumV2250(params)`
 * in `frontend/js/app.js` so `tests/unit/endorsement_closed_policy_workflow.test.js`
 * passes (194/194) WITHOUT re-introducing the simplified modal or altering the
 * existing full Endorsement Actions & form UI.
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

const HELPER_START = '// === v2.25.4 ENDORSEMENT CALCULATION HELPER ===';
const HELPER_END = '// === END v2.25.4 ENDORSEMENT CALCULATION HELPER ===';

const HELPER_BLOCK = `${HELPER_START}
function calcEndorsementPremiumV2250(params) {
  const type = String(params?.type || 'NON_FINANCIAL').toUpperCase();
  const gross = Number(params?.grossPremium ?? 0) || 0;
  const ratePct = Number(params?.ratePct ?? 0) || 0;
  const discPct = Number(params?.discountPct ?? 0) || 0;
  const polFee = Number(params?.policyFee ?? 0) || 0;
  const stamp = Number(params?.stampDuty ?? 0) || 0;
  const days = Number(params?.days ?? 0) || 0;
  const basis = String(params?.basis || 'PRO_RATA').toUpperCase();
  const shortPeriodPct = Number(params?.shortPeriodPct ?? 100) || 100;

  if (type === 'NON_FINANCIAL') {
    return { deltaGross: 0, discountAmt: 0, netDelta: 0, addendumType: 'NONE' };
  }
  if (type === 'FINANCIAL') {
    const prevSi = Number(params?.prevSumInsured ?? 0) || 0;
    const newSi = Number(params?.newSumInsured ?? prevSi) || 0;
    const deltaSi = newSi - prevSi;
    const factor = days > 0 ? (days / 365) : 1;
    const deltaGross = Number((deltaSi * (ratePct / 100) * factor).toFixed(2));
    const discountAmt = Number((deltaGross * (discPct / 100)).toFixed(2));
    const netDelta = Number((deltaGross - discountAmt + (deltaGross >= 0 ? (polFee + stamp) : 0)).toFixed(2));
    return {
      deltaGross,
      discountAmt,
      netDelta,
      addendumType: deltaGross >= 0 ? 'ADDENDUM_DN' : 'ADDENDUM_CN',
    };
  }
  // CANCELLATION
  const ratio = basis === 'SHORT_PERIOD'
    ? (shortPeriodPct / 100)
    : (days > 0 ? Math.min(1, days / 365) : 0);
  const returnGross = Number((gross * ratio).toFixed(2));
  const discountAmt = Number((returnGross * (discPct / 100)).toFixed(2));
  const netReturn = Number((returnGross - discountAmt).toFixed(2));
  return {
    deltaGross: -Math.abs(returnGross),
    discountAmt,
    netDelta: -Math.abs(netReturn),
    addendumType: 'ADDENDUM_CN',
  };
}
${HELPER_END}`;

if (!code.includes('function calcEndorsementPremiumV2250(')) {
  code = `${code.trimEnd()}\n\n${HELPER_BLOCK}\n`;
}

const backupPath = `${appPath}.bak.v2254`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}
fs.writeFileSync(appPath, usesCrlf ? code.replace(/\n/g, '\r\n') : code, 'utf8');
console.log('SUCCESS: Restored calcEndorsementPremiumV2250 helper without touching modal UI (backup: .bak.v2254).');

const checkRes = spawnSync(process.execPath, ['--check', appPath], { cwd, stdio: 'inherit' });
if (checkRes.status !== 0) process.exit(checkRes.status ?? 1);

const testFile = path.join(cwd, 'tests', 'unit', 'endorsement_closed_policy_workflow.test.js');
if (fs.existsSync(testFile)) {
  const res = spawnSync(process.execPath, ['--test', testFile], { cwd, stdio: 'inherit' });
  process.exit(res.status ?? 0);
}
