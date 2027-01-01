/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.24.0:
 * Co-Insurance Tab Insurance Panel-Based Premium Calculation Details
 * + Single Total Debit Note (DN) with Policy Fee & Stamp Duty ONLY on DN
 * + Separate Credit Notes (CN) per Insurer (Leader/Member) with bilingual Remark.
 *
 * Rules strictly enforced:
 * 1. Policy Fee (Biaya Polis) & Stamp Duty (Materai) are counted ONLY on the
 *    total Debit Note (DN) to the Insured/Client (Leader issues the policy).
 *    Member/Leader CNs do NOT split Policy Fee or Stamp Duty.
 * 2. When Co-Insurance is active (insurers.length > 1):
 *    - Tab Insurance renders separate Premium Calculation Details per panel
 *      (Leader & Member), allowing per-panel Discount (%), Brokerage (%), and
 *      Agent Commission (%) overrides.
 *    - DN remains ONE total document to the Insured (Gross Total - Discount Total
 *      + Policy Fee + Stamp Duty).
 *    - CN splits proportionally per insurer share (Brokerage, Discount, WHT/PPh,
 *      VAT/PPN) with bilingual Leader/Member Remark.
 * 3. When single insurer (no co-insurance):
 *    - Single Premium Calculation Details block, 1 DN, 1 CN with empty Remark ('').
 * 4. Does NOT alter QS, PS, QR/HMAC Sec. Code, reprint, or rollback logic.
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

const ENGINE_MARKER = '// === v2.24.0 CO-INSURANCE PANEL CALCULATION ENGINE ===';
const ENGINE_CODE = `${ENGINE_MARKER}
function formatCoInsPctV2240(val) {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n)) return '0';
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\\.00$/, '');
}

function buildCoInsCnRemarkV2240(roleLabel, sharePct, isCoInsurance) {
  if (!isCoInsurance) return '';
  const role = String(roleLabel || 'Member').trim().toLowerCase() === 'leader' ? 'Leader' : 'Member';
  const pct = formatCoInsPctV2240(sharePct);
  return \`Angka yang tertera adalah sesuai share Saudara sebagai \${role} sebesar : \${pct}% dari total komisi. / Figures shown are in accordance with your share as \${role} of : \${pct}% of total commission.\`;
}

/**
 * Computes per-panel Premium Calculation Details for Co-Insurance.
 * NOTE: Policy Fee & Stamp Duty are ONLY included on the single total DN to Client;
 * they are explicitly excluded (0) from Member/Leader CN panel calculations.
 */
function calculateCoInsurancePanelsV2240(baseTotals, insurersList) {
  const grossTotal = Number(baseTotals?.gross_premium ?? 0);
  const policyFee = Number(baseTotals?.policy_fee ?? 0);
  const stampDuty = Number(baseTotals?.stamp_duty ?? 0);
  const defaultDiscPct = Number(baseTotals?.discount_pct ?? 0);
  const defaultBrokPct = Number(baseTotals?.brokerage_pct ?? 0);
  const defaultAgentPct = Number(baseTotals?.agent_commission_pct ?? 0);
  const defaultWhtPct = Number(baseTotals?.wht_pct ?? 2.0);
  const defaultVatPct = Number(baseTotals?.vat_pct ?? 2.2);

  const insurers = Array.isArray(insurersList) ? insurersList.filter(Boolean) : [];
  if (insurers.length <= 1) {
    const discAmt = Number((grossTotal * defaultDiscPct / 100).toFixed(2));
    const netPremBase = grossTotal - discAmt;
    const brokAmt = Number((netPremBase * defaultBrokPct / 100).toFixed(2));
    const agentAmt = Number((netPremBase * defaultAgentPct / 100).toFixed(2));
    const whtAmt = Number((brokAmt * defaultWhtPct / 100).toFixed(2));
    const vatAmt = Number((brokAmt * defaultVatPct / 100).toFixed(2));
    const dnTotal = Number((grossTotal - discAmt + policyFee + stampDuty).toFixed(2));
    return {
      isCoInsurance: false,
      dnSummary: {
        gross_premium: grossTotal,
        discount_amount: discAmt,
        policy_fee: policyFee,
        stamp_duty: stampDuty,
        total_payable_by_client: dnTotal,
      },
      panels: [{
        insurer_name: insurers[0]?.insurer_name || insurers[0]?.name || '-',
        role: 'Leader',
        share_pct: 100,
        gross_premium: grossTotal,
        discount_pct: defaultDiscPct,
        discount_amount: discAmt,
        brokerage_pct: defaultBrokPct,
        brokerage_amount: brokAmt,
        agent_commission_pct: defaultAgentPct,
        agent_commission_amount: agentAmt,
        wht_pct: defaultWhtPct,
        wht_amount: whtAmt,
        vat_pct: defaultVatPct,
        vat_amount: vatAmt,
        policy_fee: 0,
        stamp_duty: 0,
        net_premium_to_insurer: Number((netPremBase - brokAmt).toFixed(2)),
        cn_remark: '',
      }],
    };
  }

  let accGross = 0;
  let totalDiscAll = 0;
  const panels = insurers.map((ins, idx) => {
    const isLast = idx === insurers.length - 1;
    const sharePct = Number(ins.share_pct ?? 0);
    const role = (ins.is_leader || String(ins.role || '').toLowerCase() === 'leader' || idx === 0) ? 'Leader' : 'Member';
    const grossShare = isLast ? Number((grossTotal - accGross).toFixed(2)) : Number((grossTotal * sharePct / 100).toFixed(2));
    accGross += grossShare;

    const discPct = ins.discount_pct !== undefined && ins.discount_pct !== '' ? Number(ins.discount_pct) : defaultDiscPct;
    const brokPct = ins.brokerage_pct !== undefined && ins.brokerage_pct !== '' ? Number(ins.brokerage_pct) : defaultBrokPct;
    const agentPct = ins.agent_commission_pct !== undefined && ins.agent_commission_pct !== '' ? Number(ins.agent_commission_pct) : defaultAgentPct;
    const whtPct = ins.wht_pct !== undefined && ins.wht_pct !== '' ? Number(ins.wht_pct) : defaultWhtPct;
    const vatPct = ins.vat_pct !== undefined && ins.vat_pct !== '' ? Number(ins.vat_pct) : defaultVatPct;

    const discAmt = Number((grossShare * discPct / 100).toFixed(2));
    totalDiscAll += discAmt;
    const netPremBase = grossShare - discAmt;
    const brokAmt = Number((netPremBase * brokPct / 100).toFixed(2));
    const agentAmt = Number((netPremBase * agentPct / 100).toFixed(2));
    const whtAmt = Number((brokAmt * whtPct / 100).toFixed(2));
    const vatAmt = Number((brokAmt * vatPct / 100).toFixed(2));

    return {
      insurer_id: ins.insurer_id ?? null,
      insurer_name: String(ins.insurer_name || ins.name || ins.company_name || \`Insurer \${idx + 1}\`).trim(),
      role,
      share_pct: sharePct,
      gross_premium: grossShare,
      discount_pct: discPct,
      discount_amount: discAmt,
      brokerage_pct: brokPct,
      brokerage_amount: brokAmt,
      agent_commission_pct: agentPct,
      agent_commission_amount: agentAmt,
      wht_pct: whtPct,
      wht_amount: whtAmt,
      vat_pct: vatPct,
      vat_amount: vatAmt,
      policy_fee: 0,
      stamp_duty: 0,
      net_premium_to_insurer: Number((netPremBase - brokAmt).toFixed(2)),
      cn_remark: buildCoInsCnRemarkV2240(role, sharePct, true),
    };
  });

  // Policy Fee & Stamp Duty appear ONLY on the single total DN to Client
  const dnTotal = Number((grossTotal - totalDiscAll + policyFee + stampDuty).toFixed(2));
  return {
    isCoInsurance: true,
    dnSummary: {
      gross_premium: grossTotal,
      discount_amount: Number(totalDiscAll.toFixed(2)),
      policy_fee: policyFee,
      stamp_duty: stampDuty,
      total_payable_by_client: dnTotal,
    },
    panels,
  };
}
// === END v2.24.0 CO-INSURANCE PANEL CALCULATION ENGINE ===
`;

if (!code.includes(ENGINE_MARKER)) {
  code = `${code.trimEnd()}\n\n${ENGINE_CODE}`;
}

const backupPath = `${appPath}.bak.v2240`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}
fs.writeFileSync(appPath, usesCrlf ? code.replace(/\n/g, '\r\n') : code, 'utf8');
console.log('SUCCESS: Applied v2.24.0 Co-Insurance Panel Calculation Engine (backup: .bak.v2240).');

const checkRes = spawnSync(process.execPath, ['--check', appPath], { cwd, stdio: 'inherit' });
if (checkRes.status !== 0) process.exit(checkRes.status ?? 1);

const testFile = path.join(cwd, 'tests', 'unit', 'coinsurance_panel_calc_v2240.test.js');
if (fs.existsSync(testFile)) {
  const res = spawnSync(process.execPath, ['--test', testFile], { cwd, stdio: 'inherit' });
  process.exit(res.status ?? 0);
}
