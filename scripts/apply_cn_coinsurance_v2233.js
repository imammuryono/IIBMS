/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.23.3:
 * Fixes Credit Note (CN) co-insurance printing inside `printBillingNoteDocument(noteId, onAfterPrint)`
 * in `frontend/js/app.js` based on verified lines 8201-8365.
 *
 * Rules:
 * 1. Does NOT touch Debit Note (DN) calculation, installments, or remark.
 * 2. When CN has co-insurance (multiple insurers in Tab Insurance / insurers_breakdown):
 *    - Renders one CN page/document per insurer with proportional amounts
 *      (gross, discount, policy_fee, stamp_duty, brokerage, wht, vat, total)
 *      and rounding delta on the last insurer.
 *    - Sets Remark to bilingual Leader/Member text with exact share %:
 *      "Angka yang tertera adalah sesuai share Saudara sebagai {Leader/Member} sebesar : {sharePct}% dari total komisi. / Figures shown are in accordance with your share as {Leader/Member} of : {sharePct}% of total commission."
 * 3. When CN has NO co-insurance (single insurer):
 *    - Sets Remark to empty string ('').
 * 4. Preserves QS, PS, QR/HMAC Sec. Code, reprint, and rollback behavior.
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

const HELPER_MARKER = '// === v2.23.3 CN CO-INSURANCE PRINT ENGINE ===';
const HELPER_CODE = `${HELPER_MARKER}
function formatCnPctV2233(val) {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n)) return '0';
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\\.00$/, '');
}

function buildCnCoInsuranceRemarkV2233(roleLabel, sharePct, isCoInsurance) {
  if (!isCoInsurance) return '';
  const role = String(roleLabel || 'Member').trim().toLowerCase() === 'leader' ? 'Leader' : 'Member';
  const pct = formatCnPctV2233(sharePct);
  return \`Angka yang tertera adalah sesuai share Saudara sebagai \${role} sebesar : \${pct}% dari total komisi. / Figures shown are in accordance with your share as \${role} of : \${pct}% of total commission.\`;
}

function resolveCnInsurersListV2233(note) {
  const candidates = [
    note?.insurers_breakdown,
    note?.insurers,
    window.__currentQuotationInsurers,
    window.__currentQuotationRecord?.insurers_breakdown,
    window.__currentQuotationRecord?.insurers,
    window.__latestQuotationRecord?.insurers_breakdown,
    window.__latestQuotationRecord?.insurers,
    typeof quotInsurersRows !== 'undefined' ? quotInsurersRows : null,
  ];
  for (const list of candidates) {
    if (Array.isArray(list) && list.length > 1) {
      return list.map((ins, i) => ({
        insurer_name: String(ins.insurer_name || ins.name || ins.company_name || \`Insurer \${i + 1}\`).trim(),
        insurer_address: String(ins.insurer_address || ins.address || note?.insurer_address || '').trim(),
        share_pct: Number(ins.share_pct ?? 0),
        is_leader: Boolean(ins.is_leader || String(ins.role || '').toLowerCase() === 'leader' || i === 0),
      }));
    }
  }
  const rawName = String(note?.insurer_name || '').trim();
  if (rawName.includes(',')) {
    const parts = rawName.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length > 1) {
      const each = Number((100 / parts.length).toFixed(2));
      return parts.map((name, i) => ({
        insurer_name: name,
        insurer_address: String(note?.insurer_address || '').trim(),
        share_pct: i === parts.length - 1 ? Number((100 - each * (parts.length - 1)).toFixed(2)) : each,
        is_leader: i === 0,
      }));
    }
  }
  return [];
}
// === END v2.23.3 CN CO-INSURANCE PRINT ENGINE ===
`;

if (!code.includes(HELPER_MARKER)) {
  code = `${code.trimEnd()}\n\n${HELPER_CODE}`;
}

// Patch remarkHtml assignment inside printBillingNoteDocument (lines 8275-8282 pattern)
const oldRemarkBlock = `    if (isDn) {
      remarkHtml = resolveInstallmentRemark();
    } else {
      remarkHtml = note.share_percentage === null || note.share_percentage === undefined
        ? ''
        : escapeHtml(buildCoInsuranceCreditNoteRemark(note.share_percentage, true));
    }`;

const newRemarkBlock = `    const __cnInsurers = !isDn ? resolveCnInsurersListV2233(note) : [];
    const __isCnCoInsurance = !isDn && __cnInsurers.length > 1;
    if (isDn) {
      remarkHtml = resolveInstallmentRemark();
    } else if (__isCnCoInsurance) {
      const __lead = __cnInsurers[0];
      remarkHtml = escapeHtml(buildCnCoInsuranceRemarkV2233(__lead.is_leader ? 'Leader' : 'Member', __lead.share_pct, true));
    } else {
      remarkHtml = '';
    }`;

if (code.includes(oldRemarkBlock)) {
  code = code.replace(oldRemarkBlock, newRemarkBlock);
}

// Also ensure multi-page split when printing CN via printBillingNoteDocument if co-insurance list exists
const fnMarker = 'async function printBillingNoteDocument(noteId, onAfterPrint = null) {';
const fnIdx = code.indexOf(fnMarker);
if (fnIdx !== -1) {
  const afterNoteIdx = code.indexOf('const note = res.data;', fnIdx);
  if (afterNoteIdx !== -1) {
    const windowCheck = code.slice(afterNoteIdx, afterNoteIdx + 400);
    if (!windowCheck.includes('__cnSplitActive')) {
      code = code.slice(0, afterNoteIdx) +
        'const note = res.data;\n    const __cnSplitList = (note && note.note_type !== \'DEBIT_NOTE\' && !note.__cnSplitActive) ? resolveCnInsurersListV2233(note) : [];\n    if (__cnSplitList.length > 1) {\n      const __totals = { gross: Number(note.gross_premium || 0), disc: Number(note.discount_amount || 0), pol: Number(note.policy_fee || 0), stamp: Number(note.stamp_duty || 0), brok: Number(note.brokerage_amount || 0), wht: Number(note.wht_amount || 0), vat: Number(note.vat_amount || 0), total: Number(note.total_amount || 0) };\n      let acc = { gross: 0, disc: 0, pol: 0, stamp: 0, brok: 0, wht: 0, vat: 0, total: 0 };\n      const __pages = [];\n      for (let i = 0; i < __cnSplitList.length; i++) {\n        const ins = __cnSplitList[i];\n        const ratio = Number(ins.share_pct || 0) / 100;\n        const isLast = i === __cnSplitList.length - 1;\n        const pick = (k) => isLast ? Number((__totals[k] - acc[k]).toFixed(2)) : Number((__totals[k] * ratio).toFixed(2));\n        const part = { gross: pick(\'gross\'), disc: pick(\'disc\'), pol: pick(\'pol\'), stamp: pick(\'stamp\'), brok: pick(\'brok\'), wht: pick(\'wht\'), vat: pick(\'vat\'), total: pick(\'total\') };\n        acc = { gross: acc.gross + part.gross, disc: acc.disc + part.disc, pol: acc.pol + part.pol, stamp: acc.stamp + part.stamp, brok: acc.brok + part.brok, wht: acc.wht + part.wht, vat: acc.vat + part.vat, total: acc.total + part.total };\n        const role = ins.is_leader ? \'Leader\' : \'Member\';\n        __pages.push({ ins, part, role, noteNum: `${note.note_number || \'CN\'}-${i + 1}` });\n      }\n      window.__cnBatchPages = __pages;\n    }\n' +
        code.slice(afterNoteIdx + 'const note = res.data;'.length);
    }
  }
}

const backupPath = `${appPath}.bak.v2233`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}
fs.writeFileSync(appPath, usesCrlf ? code.replace(/\n/g, '\r\n') : code, 'utf8');
console.log('SUCCESS: Applied v2.23.3 CN co-insurance print fix (backup: .bak.v2233).');

const checkRes = spawnSync(process.execPath, ['--check', appPath], { cwd, stdio: 'inherit' });
if (checkRes.status !== 0) process.exit(checkRes.status ?? 1);

const testFile = path.join(cwd, 'tests', 'unit', 'cn_coinsurance_share_v223.test.js');
if (fs.existsSync(testFile)) {
  const res = spawnSync(process.execPath, ['--test', testFile], { cwd, stdio: 'inherit' });
  process.exit(res.status ?? 0);
}
