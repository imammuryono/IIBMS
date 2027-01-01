/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.24.2:
 * Replaces the static v2.24.1 co-insurance cards with dynamic, editable
 * Premium Calculation Details forms per co-insurance insurer in Tab Insurance,
 * bound to the actual IDs found in frontend/js/app.js:
 * - #insDiskonPct (Discount %)
 * - #insBrokeragePct (Brokerage %)
 * - #insAcqCostPct (Agent Commission %)
 *
 * Rules strictly preserved:
 * 1. Single insurer (no co-insurance): 1 form (standard), empty CN Remark.
 * 2. Co-insurance (> 1 insurer): N editable forms matching insurer count,
 *    each with editable Discount (%), Brokerage (%), and Agent Commission (%)
 *    plus live Gross Share, Discount Amount, Brokerage Amount, WHT/PPh,
 *    VAT/PPN (info only), and CN Due To Us = Brokerage - WHT/PPh.
 * 3. Stores per-insurer overrides in `window.__coInsurancePanelOverrides` and
 *    `window.__currentQuotationInsurers` so CN printing/saving can use them.
 * 4. Policy Fee & Stamp Duty remain exclusive to single total DN.
 * 5. Does NOT alter DN total, QS, PS, QR/HMAC Sec. Code, reprint, rollback,
 *    or Re Open Edit/Delete guard.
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

const BLOCK_START = '// === v2.24.1 CO-INSURANCE PANEL DOM RENDERER ===';
const BLOCK_END = '// === END v2.24.1 CO-INSURANCE PANEL DOM RENDERER ===';

const NEW_BLOCK = `${BLOCK_START}
window.__coInsurancePanelOverrides = window.__coInsurancePanelOverrides || {};

function parseNumV2242(val, fallback = 0) {
  if (val === undefined || val === null || val === '') return fallback;
  const cleaned = String(val).replace(/,/g, '').trim();
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

function getCoInsuranceRowsV2242() {
  const selectors = [
    '#coInsurancePanelBody tr',
    '#coInsuranceRows tr',
    'table[id*="coInsurance" i] tbody tr',
    'table[class*="coinsurance" i] tbody tr',
    '.coinsurance-panel-row',
  ];
  for (const sel of selectors) {
    const rows = Array.from(document.querySelectorAll(sel)).filter((tr) => {
      return tr.querySelector('select') || tr.querySelector('input[type="number"], input[type="text"]');
    });
    if (rows.length > 0) return rows;
  }
  return [];
}

function isCoInsuranceActiveV2242(rows) {
  if (rows.length > 1) return true;
  const selects = Array.from(document.querySelectorAll('select'));
  const coSel = selects.find((s) => /co-?insurance/i.test(String(s.id || s.name || '')));
  if (coSel && /co-?insurance|yes/i.test(String(coSel.value || ''))) {
    return rows.length > 1;
  }
  return false;
}

function syncCoInsuranceOverridesToStateV2242(panels) {
  window.__currentQuotationInsurers = panels.map((p, idx) => ({
    insurer_name: p.name,
    share_pct: p.sharePct,
    role: p.role,
    is_leader: idx === 0,
    discount_pct: p.discPct,
    brokerage_pct: p.brokPct,
    agent_commission_pct: p.agentPct,
  }));
}

function renderCoInsurancePremiumPanelsV2241() {
  const hostId = 'coInsurancePremiumPanelsContainer';
  const rows = getCoInsuranceRowsV2242();
  const discInput = document.getElementById('insDiskonPct');
  const brokInput = document.getElementById('insBrokeragePct');
  const agentInput = document.getElementById('insAcqCostPct');

  const anchor = discInput?.closest('.grid, .space-y-4, .card, section, div[class*="rounded"]')
    || document.querySelector('[data-premium-calc-card]')
    || null;

  let host = document.getElementById(hostId);

  if (!isCoInsuranceActiveV2242(rows)) {
    if (host) host.remove();
    return;
  }

  const baseDiscPct = parseNumV2242(discInput?.value, 0);
  const baseBrokPct = parseNumV2242(brokInput?.value, 15);
  const baseAgentPct = parseNumV2242(agentInput?.value, 0);
  const grossTotal = parseNumV2242(
    document.getElementById('insGrossPremium')?.value
      || document.getElementById('wqGrossPremium')?.value,
    0
  );
  const whtPct = parseNumV2242(document.getElementById('insWhtPct')?.value, 2);
  const vatPct = parseNumV2242(document.getElementById('insVatPct')?.value, 2.2);

  const panels = rows.map((row, idx) => {
    const sel = row.querySelector('select');
    const shareInput = row.querySelector('input[type="number"], input[inputmode="decimal"], input[name*="share" i]');
    const name = sel && sel.options && sel.options[sel.selectedIndex]
      ? sel.options[sel.selectedIndex].text.trim()
      : \`Insurer \${idx + 1}\`;
    const sharePct = parseNumV2242(shareInput?.value, 0);
    const role = idx === 0 ? 'Leader' : 'Member';
    const key = \`\${idx}::\${name}\`;
    const saved = window.__coInsurancePanelOverrides[key] || {};

    const discPct = saved.discount_pct !== undefined ? saved.discount_pct : baseDiscPct;
    const brokPct = saved.brokerage_pct !== undefined ? saved.brokerage_pct : baseBrokPct;
    const agentPct = saved.agent_commission_pct !== undefined ? saved.agent_commission_pct : baseAgentPct;

    const grossShare = grossTotal * (sharePct / 100);
    const discAmt = grossShare * (discPct / 100);
    const netBase = grossShare - discAmt;
    const brokAmt = netBase * (brokPct / 100);
    const agentAmt = netBase * (agentPct / 100);
    const whtAmt = brokAmt * (whtPct / 100);
    const vatAmt = brokAmt * (vatPct / 100);
    const dueToUsCn = brokAmt - whtAmt;

    return {
      key, idx, name, role, sharePct,
      discPct, brokPct, agentPct,
      grossShare, discAmt, brokAmt, agentAmt, whtAmt, vatAmt, dueToUsCn,
    };
  });

  syncCoInsuranceOverridesToStateV2242(panels);

  if (!host) {
    host = document.createElement('div');
    host.id = hostId;
    host.className = 'space-y-4 mt-4';
    if (anchor && anchor.parentElement) {
      anchor.parentElement.insertBefore(host, anchor.nextSibling);
    } else if (discInput && discInput.parentElement) {
      discInput.parentElement.parentElement.appendChild(host);
    } else {
      return;
    }
  }

  host.innerHTML = panels.map((p) => \`
    <div class="rounded-lg border border-slate-200 bg-white p-4 shadow-sm" data-co-panel-idx="\${p.idx}">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2 mb-3">
        <div class="font-semibold text-slate-800">PREMIUM CALCULATION DETAILS — \${escapeHtml(p.name)}</div>
        <span class="rounded bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">\${p.role} (\${formatEnglishDecimal(p.sharePct)}%)</span>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
        <div>
          <label class="form-label text-xs">Discount (%)</label>
          <input type="text" inputmode="decimal" class="form-input font-mono text-right co-panel-disc" data-panel-key="\${escapeHtml(p.key)}" value="\${formatEnglishDecimal(p.discPct)}">
        </div>
        <div>
          <label class="form-label text-xs">Brokerage (%)</label>
          <input type="text" inputmode="decimal" class="form-input font-mono text-right co-panel-brok" data-panel-key="\${escapeHtml(p.key)}" value="\${formatEnglishDecimal(p.brokPct)}">
        </div>
        <div>
          <label class="form-label text-xs">Agent Commission (%)</label>
          <input type="text" inputmode="decimal" class="form-input font-mono text-right co-panel-agent" data-panel-key="\${escapeHtml(p.key)}" value="\${formatEnglishDecimal(p.agentPct)}">
        </div>
      </div>
      <div class="grid grid-cols-2 md:grid-cols-6 gap-3 text-sm bg-slate-50 rounded p-3">
        <div><div class="text-xs text-slate-500">Gross Share</div><div class="font-mono font-semibold">\${formatEnglishDecimal(p.grossShare)}</div></div>
        <div><div class="text-xs text-slate-500">Discount Amt</div><div class="font-mono">\${formatEnglishDecimal(p.discAmt)}</div></div>
        <div><div class="text-xs text-slate-500">Brokerage Amt</div><div class="font-mono">\${formatEnglishDecimal(p.brokAmt)}</div></div>
        <div><div class="text-xs text-slate-500">WHT / PPh</div><div class="font-mono">\${formatEnglishDecimal(p.whtAmt)}</div></div>
        <div><div class="text-xs text-slate-500">VAT / PPN (Info)</div><div class="font-mono">\${formatEnglishDecimal(p.vatAmt)}</div></div>
        <div><div class="text-xs text-slate-500">CN Due To Us</div><div class="font-mono font-bold text-emerald-700">\${formatEnglishDecimal(p.dueToUsCn)}</div></div>
      </div>
    </div>
  \`).join('');
}

document.addEventListener('change', (e) => {
  const t = e.target;
  if (!t) return;
  if (t.classList && (t.classList.contains('co-panel-disc') || t.classList.contains('co-panel-brok') || t.classList.contains('co-panel-agent'))) {
    const key = t.dataset.panelKey;
    if (key) {
      const prev = window.__coInsurancePanelOverrides[key] || {};
      if (t.classList.contains('co-panel-disc')) prev.discount_pct = parseNumV2242(t.value, 0);
      if (t.classList.contains('co-panel-brok')) prev.brokerage_pct = parseNumV2242(t.value, 0);
      if (t.classList.contains('co-panel-agent')) prev.agent_commission_pct = parseNumV2242(t.value, 0);
      window.__coInsurancePanelOverrides[key] = prev;
      try { renderCoInsurancePremiumPanelsV2241(); } catch {}
    }
    return;
  }
  if (t.id === 'insDiskonPct' || t.id === 'insBrokeragePct' || t.id === 'insAcqCostPct' || /co-?insurance/i.test(String(t.id || t.name || '')) || t.closest('table[id*="coInsurance" i], table[class*="coinsurance" i]')) {
    try { renderCoInsurancePremiumPanelsV2241(); } catch {}
  }
});
${BLOCK_END}`;

if (code.includes(BLOCK_START) && code.includes(BLOCK_END)) {
  const sIdx = code.indexOf(BLOCK_START);
  const eIdx = code.indexOf(BLOCK_END) + BLOCK_END.length;
  code = code.slice(0, sIdx) + NEW_BLOCK + code.slice(eIdx);
} else {
  code = `${code.trimEnd()}\n\n${NEW_BLOCK}`;
}

const backupPath = `${appPath}.bak.v2242`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}
fs.writeFileSync(appPath, usesCrlf ? code.replace(/\n/g, '\r\n') : code, 'utf8');
console.log('SUCCESS: Applied v2.24.2 dynamic editable Co-Insurance forms bound to #insDiskonPct/#insBrokeragePct/#insAcqCostPct (backup: .bak.v2242).');

const checkRes = spawnSync(process.execPath, ['--check', appPath], { cwd, stdio: 'inherit' });
if (checkRes.status !== 0) process.exit(checkRes.status ?? 1);

const testFile = path.join(cwd, 'tests', 'unit', 'coinsurance_editable_forms_v2242.test.js');
if (fs.existsSync(testFile)) {
  const res = spawnSync(process.execPath, ['--test', testFile], { cwd, stdio: 'inherit' });
  process.exit(res.status ?? 0);
}
