/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.24.1:
 * 1. Fixes Credit Note (CN) DUE TO US calculation in `printBillingNoteDocument`
 *    inside `frontend/js/app.js` so CN DUE TO US = Commission (brokerageAmt) - WHT/PPh (whtAmt),
 *    excluding VAT/PPN (paid by insurer) without touching DN DUE TO US.
 * 2. Adds DOM renderer hook for Tab Insurance so when Co-Insurance is active
 *    (panel rows > 1), Premium Calculation Details renders one block per panel
 *    (Leader/Member + share %), keeping Policy Fee & Stamp Duty exclusively on DN.
 * 3. Preserves QS, PS, QR/HMAC Sec. Code, reprint, rollback, and Re Open Edit/Delete guard.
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

// 1. Fix CN DUE TO US inside printBillingNoteDocument (keep DN totalAmt untouched)
const cnDueRegex = /(:\s*`[\s\S]*?DUE TO US[\s\S]*?<td[^>]*text-align:right[^>]*>)(\$\{formatEnglishDecimal\(totalAmt\)\})(<\/td>)/;
if (cnDueRegex.test(code)) {
  code = code.replace(
    cnDueRegex,
    '$1${formatEnglishDecimal(Number((brokAmt - whtAmt).toFixed(2)))}$3'
  );
} else {
  // Fallback: replace the second DUE TO US totalAmt occurrence (the CN branch after DN)
  const dnMarker = 'DUE TO US';
  const firstIdx = code.indexOf(dnMarker);
  const secondIdx = firstIdx !== -1 ? code.indexOf(dnMarker, firstIdx + dnMarker.length) : -1;
  if (secondIdx !== -1) {
    const sliceEnd = Math.min(code.length, secondIdx + 400);
    const seg = code.slice(secondIdx, sliceEnd).replace(
      '${formatEnglishDecimal(totalAmt)}',
      '${formatEnglishDecimal(Number((brokAmt - whtAmt).toFixed(2)))}'
    );
    code = code.slice(0, secondIdx) + seg + code.slice(sliceEnd);
  }
}

// 2. Add idempotent Tab Insurance per-panel Premium Calculation Details renderer hook
const HOOK_MARKER = '// === v2.24.1 CO-INSURANCE PANEL DOM RENDERER ===';
const HOOK_CODE = `${HOOK_MARKER}
function renderCoInsurancePremiumPanelsV2241() {
  const coInsSelect = document.getElementById('wqCoInsurance') || document.querySelector('[name="co_insurance"]');
  const panelRows = Array.from(document.querySelectorAll('#coInsurancePanelBody tr, .coinsurance-panel-row'));
  const baseCard = document.getElementById('premiumCalculationDetailsCard') || document.querySelector('[data-premium-calc-card]');
  const hostId = 'coInsurancePremiumPanelsContainer';
  let host = document.getElementById(hostId);

  const isCoIns = coInsSelect && /co-?insurance|yes/i.test(String(coInsSelect.value || ''));
  if (!isCoIns || panelRows.length <= 1) {
    if (host) host.remove();
    if (baseCard) baseCard.style.display = '';
    return;
  }

  const grossVal = Number(String(document.getElementById('wqGrossPremium')?.value || '0').replace(/,/g, '')) || 0;
  const discPct = Number(document.getElementById('wqDiscountPct')?.value || '0') || 0;
  const brokPct = Number(document.getElementById('wqBrokeragePct')?.value || '0') || 0;
  const whtPct = Number(document.getElementById('wqWhtPct')?.value || '2') || 2;
  const vatPct = Number(document.getElementById('wqVatPct')?.value || '2.2') || 2.2;

  const panels = panelRows.map((row, idx) => {
    const sel = row.querySelector('select');
    const shareInput = row.querySelector('input[type="number"], input[name*="share"]');
    const name = sel && sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].text.trim() : \`Insurer \${idx + 1}\`;
    const sharePct = Number(shareInput?.value || 0);
    const role = idx === 0 ? 'Leader' : 'Member';
    const grossShare = grossVal * (sharePct / 100);
    const discAmt = grossShare * (discPct / 100);
    const netBase = grossShare - discAmt;
    const brokAmt = netBase * (brokPct / 100);
    const whtAmt = brokAmt * (whtPct / 100);
    const vatAmt = brokAmt * (vatPct / 100);
    const dueToUsCn = brokAmt - whtAmt;
    return { name, role, sharePct, grossShare, discAmt, brokAmt, whtAmt, vatAmt, dueToUsCn };
  });

  if (!host && baseCard && baseCard.parentElement) {
    host = document.createElement('div');
    host.id = hostId;
    host.className = 'space-y-4 mt-4';
    baseCard.parentElement.insertBefore(host, baseCard.nextSibling);
  }
  if (!host) return;

  host.innerHTML = panels.map((p) => \`
    <div class="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div class="flex items-center justify-between border-b border-slate-100 pb-2 mb-3">
        <div class="font-semibold text-slate-800">PREMIUM CALCULATION DETAILS — \${escapeHtml(p.name)}</div>
        <span class="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">\${p.role} (\${formatEnglishDecimal(p.sharePct)}%)</span>
      </div>
      <div class="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
        <div><div class="text-xs text-slate-500">Gross Premium</div><div class="font-mono font-semibold">\${formatEnglishDecimal(p.grossShare)}</div></div>
        <div><div class="text-xs text-slate-500">Discount Amount</div><div class="font-mono">\${formatEnglishDecimal(p.discAmt)}</div></div>
        <div><div class="text-xs text-slate-500">Brokerage Amount</div><div class="font-mono">\${formatEnglishDecimal(p.brokAmt)}</div></div>
        <div><div class="text-xs text-slate-500">WHT / PPh Amount</div><div class="font-mono">\${formatEnglishDecimal(p.whtAmt)}</div></div>
        <div><div class="text-xs text-slate-500">VAT / PPN (Info Only)</div><div class="font-mono">\${formatEnglishDecimal(p.vatAmt)}</div></div>
        <div><div class="text-xs text-slate-500">CN Due To Us (Komisi - PPh)</div><div class="font-mono font-bold text-emerald-700">\${formatEnglishDecimal(p.dueToUsCn)}</div></div>
      </div>
    </div>
  \`).join('');
}

document.addEventListener('change', (e) => {
  if (e.target && (e.target.id === 'wqCoInsurance' || e.target.closest('#coInsurancePanelBody') || e.target.id === 'wqGrossPremium')) {
    try { renderCoInsurancePremiumPanelsV2241(); } catch {}
  }
});
// === END v2.24.1 CO-INSURANCE PANEL DOM RENDERER ===
`;

if (!code.includes(HOOK_MARKER)) {
  code = `${code.trimEnd()}\n\n${HOOK_CODE}`;
}

const backupPath = `${appPath}.bak.v2241`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}
fs.writeFileSync(appPath, usesCrlf ? code.replace(/\n/g, '\r\n') : code, 'utf8');
console.log('SUCCESS: Applied v2.24.1 CN DUE TO US (Commission - PPh) & Tab Insurance panel renderer (backup: .bak.v2241).');

const checkRes = spawnSync(process.execPath, ['--check', appPath], { cwd, stdio: 'inherit' });
if (checkRes.status !== 0) process.exit(checkRes.status ?? 1);

const testFile = path.join(cwd, 'tests', 'unit', 'cn_duetous_panel_v2241.test.js');
if (fs.existsSync(testFile)) {
  const res = spawnSync(process.execPath, ['--test', testFile], { cwd, stdio: 'inherit' });
  process.exit(res.status ?? 0);
}
