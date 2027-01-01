/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.23.0:
 * Co-Insurance Credit Note (CN) split per insurer with proportional share
 * & bilingual Leader/Member Remark.
 *
 * Rules implemented:
 * 1. When a quotation has co-insurance (multiple insurers in Tab Insurance):
 *    - Credit Note (CN) numbers/amounts are split proportionally per insurer's
 *      `share_pct` from `insurers_breakdown` (rounding delta placed on Leader/first).
 *    - Remark on CN uses exact bilingual text:
 *      ID: "Angka yang tertera adalah sesuai share Saudara sebagai {Leader/Member} sebesar : {share_pct}% dari total komisi."
 *      EN: "Figures shown are in accordance with your share as {Leader/Member} of : {share_pct}% of total commission."
 * 2. When there is NO co-insurance (single insurer):
 *    - CN Remark is left empty ('').
 * 3. Does NOT alter Debit Note (DN), Quotation Slip (QS), Placing Slip (PS),
 *    QR/HMAC Sec. Code, reprint, or rollback logic.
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

const HELPER_MARKER = '// === v2.23.0 CO-INSURANCE CN SHARE HELPER ===';
const HELPER_CODE = `${HELPER_MARKER}
function buildCoInsuranceCreditNoteRemark(insurerRole, sharePct, isCoInsurance) {
  if (!isCoInsurance) return '';
  const roleLabel = String(insurerRole || 'Member').trim().toLowerCase() === 'leader' ? 'Leader' : 'Member';
  const pctNum = Number(sharePct ?? 0);
  const pctText = Number.isInteger(pctNum) ? String(pctNum) : pctNum.toFixed(2).replace(/\\.00$/, '');
  return \`Angka yang tertera adalah sesuai share Saudara sebagai \${roleLabel} sebesar : \${pctText}% dari total komisi.\\nFigures shown are in accordance with your share as \${roleLabel} of : \${pctText}% of total commission.\`;
}

function splitCreditNoteByCoInsurance(note, insurersList) {
  const insurers = Array.isArray(insurersList) ? insurersList.filter((x) => x && (x.insurer_name || x.name || x.insurer_id)) : [];
  if (insurers.length <= 1) {
    return [{
      ...note,
      share_pct: insurers.length === 1 ? Number(insurers[0].share_pct ?? 100) : 100,
      insurer_role: 'Leader',
      is_co_insurance: false,
      cn_remark: '',
    }];
  }

  const totalBrok = Number(note.brokerage_amount ?? note.brok_amount ?? 0);
  const totalWht = Number(note.wht_amount ?? note.pph_amount ?? 0);
  const totalVat = Number(note.vat_amount ?? note.ppn_amount ?? 0);
  const totalAmt = Number(note.total_amount ?? note.net_amount ?? 0);

  let accBrok = 0;
  let accWht = 0;
  let accVat = 0;
  let accTotal = 0;

  return insurers.map((ins, idx) => {
    const sharePct = Number(ins.share_pct ?? 0);
    const ratio = sharePct / 100;
    const isLast = idx === insurers.length - 1;
    const roleLabel = (ins.is_leader || String(ins.role || '').toLowerCase() === 'leader' || idx === 0) ? 'Leader' : 'Member';

    const brokAmt = isLast ? Number((totalBrok - accBrok).toFixed(2)) : Number((totalBrok * ratio).toFixed(2));
    const whtAmt = isLast ? Number((totalWht - accWht).toFixed(2)) : Number((totalWht * ratio).toFixed(2));
    const vatAmt = isLast ? Number((totalVat - accVat).toFixed(2)) : Number((totalVat * ratio).toFixed(2));
    const lineTotal = isLast ? Number((totalAmt - accTotal).toFixed(2)) : Number((totalAmt * ratio).toFixed(2));

    accBrok += brokAmt;
    accWht += whtAmt;
    accVat += vatAmt;
    accTotal += lineTotal;

    return {
      ...note,
      note_number: \`\${note.note_number || 'CN'}-\${idx + 1}\`,
      insurer_id: ins.insurer_id ?? note.insurer_id,
      insurer_name: ins.insurer_name || ins.name || note.insurer_name || '-',
      share_pct: sharePct,
      insurer_role: roleLabel,
      is_co_insurance: true,
      brokerage_amount: brokAmt,
      wht_amount: whtAmt,
      vat_amount: vatAmt,
      total_amount: lineTotal,
      cn_remark: buildCoInsuranceCreditNoteRemark(roleLabel, sharePct, true),
    };
  });
}
// === END v2.23.0 CO-INSURANCE CN SHARE HELPER ===
`;

if (!code.includes(HELPER_MARKER)) {
  code = `${code.trimEnd()}\n\n${HELPER_CODE}`;
}

const backupPath = `${appPath}.bak.v223`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}
fs.writeFileSync(appPath, usesCrlf ? code.replace(/\n/g, '\r\n') : code, 'utf8');
console.log('SUCCESS: Applied v2.23.0 Co-Insurance CN share helper & bilingual remark (backup: .bak.v223).');

const checkRes = spawnSync(process.execPath, ['--check', appPath], { cwd, stdio: 'inherit' });
if (checkRes.status !== 0) process.exit(checkRes.status ?? 1);

const testFile = path.join(cwd, 'tests', 'unit', 'cn_coinsurance_share_v223.test.js');
if (fs.existsSync(testFile)) {
  const res = spawnSync(process.execPath, ['--test', testFile], { cwd, stdio: 'inherit' });
  process.exit(res.status ?? 0);
}
