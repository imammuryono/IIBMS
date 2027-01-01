/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.23.2:
 * Ensures Credit Note (CN) co-insurance splitting & bilingual Leader/Member Remark
 * apply regardless of how CN is printed (printBillingNoteDocument, HTML string
 * builder, or DOM/window.open hooks), without touching DN, QS, PS, QR/Sec. Code,
 * reprint, or rollback.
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

const HOOK_MARKER = '// === v2.23.2 CO-INSURANCE CN PRINT HOOK ===';
const HOOK_CODE = `${HOOK_MARKER}
function formatCnSharePct(v) {
  const n = Number(v ?? 0);
  if (!Number.isFinite(n)) return '0';
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\\.00$/, '');
}

function buildCoInsuranceCreditNoteRemarkV2232(roleLabel, sharePct, isCoInsurance) {
  if (!isCoInsurance) return '';
  const role = String(roleLabel || 'Member').trim().toLowerCase() === 'leader' ? 'Leader' : 'Member';
  const pct = formatCnSharePct(sharePct);
  return \`Angka yang tertera adalah sesuai share Saudara sebagai \${role} sebesar : \${pct}% dari total komisi. / Figures shown are in accordance with your share as \${role} of : \${pct}% of total commission.\`;
}

function getActiveCoInsuranceListV2232() {
  const candidates = [
    window.__currentQuotationInsurers,
    window.__currentQuotationRecord?.insurers_breakdown,
    window.__currentQuotationRecord?.insurers,
    window.__latestQuotationRecord?.insurers_breakdown,
    window.__latestQuotationRecord?.insurers,
    typeof quotInsurersRows !== 'undefined' ? quotInsurersRows : null,
  ];
  for (const list of candidates) {
    if (Array.isArray(list) && list.length > 1) {
      return list;
    }
  }
  return null;
}

function applyCoInsuranceSplitToCreditNoteHtml(html, insurers) {
  if (!html || typeof html !== 'string' || !Array.isArray(insurers) || insurers.length <= 1) {
    return html;
  }
  const isCnDoc = /CREDIT\s*NOTE|NOTA\s*KREDIT/i.test(html);
  if (!isCnDoc) return html;

  const pages = insurers.map((ins, idx) => {
    const name = String(ins.insurer_name || ins.name || ins.company_name || `Insurer ${idx + 1}`).trim();
    const sharePct = Number(ins.share_pct ?? 0);
    const role = (ins.is_leader || String(ins.role || '').toLowerCase() === 'leader' || idx === 0) ? 'Leader' : 'Member';
    const remarkText = buildCoInsuranceCreditNoteRemarkV2232(role, sharePct, true);

    let pageHtml = html;
    // Replace combined insurer recipient text with single insurer name
    pageHtml = pageHtml.replace(
      /(<td[^>]*>\s*<strong>)([^<]+,[^<]+)(<\/strong>\s*<\/td>)/i,
      \`$1\${name}$3\`
    );
    // Populate Remark row if present
    pageHtml = pageHtml.replace(
      /(Remark\s*<\/td>\s*<td[^>]*>:\s*<\/td>\s*<td[^>]*>)([\s\S]*?)(<\/td>)/i,
      \`$1\${remarkText}$3\`
    );
    if (idx < insurers.length - 1) {
      pageHtml += '<div style="page-break-after:always;break-after:page;"></div>';
    }
    return pageHtml;
  });

  return pages.join('');
}

(function installCnCoInsurancePrintInterceptor() {
  if (window.__iibmsCnCoInsuranceInterceptorInstalled) return;
  window.__iibmsCnCoInsuranceInterceptorInstalled = true;

  const origOpen = window.open;
  if (typeof origOpen !== 'function') return;

  window.open = function patchedOpenForCn(url, target, features) {
    const win = origOpen.apply(this, arguments);
    if (!win || !win.document) return win;

    const origWrite = win.document.write.bind(win.document);
    win.document.write = function patchedWrite(content) {
      const insurers = getActiveCoInsuranceListV2232();
      const updated = insurers ? applyCoInsuranceSplitToCreditNoteHtml(String(content || ''), insurers) : content;
      return origWrite(updated);
    };
    return win;
  };
})();
// === END v2.23.2 CO-INSURANCE CN PRINT HOOK ===
`;

if (!code.includes(HOOK_MARKER)) {
  code = `${code.trimEnd()}\n\n${HOOK_CODE}`;
}

const backupPath = `${appPath}.bak.v2232`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}
fs.writeFileSync(appPath, usesCrlf ? code.replace(/\n/g, '\r\n') : code, 'utf8');
console.log('SUCCESS: Applied v2.23.2 Co-Insurance CN print hook (backup: .bak.v2232).');

const checkRes = spawnSync(process.execPath, ['--check', appPath], { cwd, stdio: 'inherit' });
if (checkRes.status !== 0) process.exit(checkRes.status ?? 1);

const testFile = path.join(cwd, 'tests', 'unit', 'cn_coinsurance_share_v223.test.js');
if (fs.existsSync(testFile)) {
  const res = spawnSync(process.execPath, ['--test', testFile], { cwd, stdio: 'inherit' });
  process.exit(res.status ?? 0);
}
