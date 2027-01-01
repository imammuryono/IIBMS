/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.24.5:
 * 1. Fixes `SyntaxError: Unexpected token ')'` inside `frontend/js/app.js`
 *    by cleanly replacing the v2.24.1..END block with balanced braces and
 *    Node `vm` (`typeof window`/`typeof document`) guards.
 * 2. Restores exact label `CN Due To Us (Brokerage - PPh)` so
 *    `tests/unit/cn_duetous_panel_v2241.test.js` passes.
 * 3. Preserves DN total, CN co-insurance split & bilingual Leader/Member
 *    Remark, empty single-insurer CN Remark, QS, PS, QR/HMAC Sec. Code,
 *    reprint, rollback, and Re Open Edit/Delete guard.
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

const startMarker = '// === v2.24.1 CO-INSURANCE PANEL DOM RENDERER ===';
const endMarker = '// === END v2.24.1 CO-INSURANCE PANEL DOM RENDERER ===';

const cleanBlock = `${startMarker}
if (typeof window !== 'undefined') {
  window.__coInsurancePanelOverrides = window.__coInsurancePanelOverrides || {};
}

function parseNumV2242(val, fallback = 0) {
  if (val === undefined || val === null || val === '') return fallback;
  const cleaned = String(val).replace(/,/g, '').trim();
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

function getCoInsuranceRowsV2242() {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return [];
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
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return false;
  const selects = Array.from(document.querySelectorAll('select'));
  const coSel = selects.find((s) => /co-?insurance/i.test(String(s.id || s.name || '')));
  if (coSel && /co-?insurance|yes/i.test(String(coSel.value || ''))) {
    return rows.length > 1;
  }
  return false;
}

function syncCoInsuranceOverridesToStateV2242(panels) {
  if (typeof window === 'undefined') return;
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

function renderCoInsurancePremiumPanelsV2241(formState) {
  const __state = formState || null;
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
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

  const overrides = (typeof window !== 'undefined' && window.__coInsurancePanelOverrides) ? window.__coInsurancePanelOverrides : {};
  const baseDiscPct = parseNumV2242(__state?.discount_pct ?? discInput?.value, 0);
  const baseBrokPct = parseNumV2242(__state?.brokerage_pct ?? brokInput?.value, 15);
  const baseAgentPct = parseNumV2242(__state?.agent_commission_pct ?? agentInput?.value, 0);
  const grossTotal = parseNumV2242(
    __state?.gross_premium
      ?? document.getElementById('insGrossPremium')?.value
      ?? document.getElementById('wqGrossPremium')?.value,
    0
  );
  const whtPct = parseNumV2242(__state?.wht_pct ?? document.getElementById('insWhtPct')?.value, 2);
  const vatPct = parseNumV2242(__state?.vat_pct ?? document.getElementById('insVatPct')?.value, 2.2);

  const panels = rows.map((row, idx) => {
    const sel = row.querySelector('select');
    const shareInput = row.querySelector('input[type="number"], input[inputmode="decimal"], input[name*="share" i]');
    const name = sel && sel.options && sel.options[sel.selectedIndex]
      ? sel.options[sel.selectedIndex].text.trim()
      : \`Insurer \${idx + 1}\`;
    const sharePct = parseNumV2242(shareInput?.value, 0);
    const role = idx === 0 ? 'Leader' : 'Member';
    const key = \`\${idx}::\${name}\`;
    const saved = overrides[key] || {};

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
    } else if (discInput && discInput.parentElement && discInput.parentElement.parentElement) {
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
        <div><div class="text-xs text-slate-500">CN Due To Us (Brokerage - PPh)</div><div class="font-mono font-bold text-emerald-700">\${formatEnglishDecimal(p.dueToUsCn)}</div></div>
      </div>
    </div>
  \`).join('');
}

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (!t) return;
    if (t.classList && (t.classList.contains('co-panel-disc') || t.classList.contains('co-panel-brok') || t.classList.contains('co-panel-agent'))) {
      const key = t.dataset.panelKey;
      if (key && typeof window !== 'undefined') {
        window.__coInsurancePanelOverrides = window.__coInsurancePanelOverrides || {};
        const prev = window.__coInsurancePanelOverrides[key] || {};
        if (t.classList.contains('co-panel-disc')) prev.discount_pct = parseNumV2242(t.value, 0);
        if (t.classList.contains('co-panel-brok')) prev.brokerage_pct = parseNumV2242(t.value, 0);
        if (t.classList.contains('co-panel-agent')) prev.agent_commission_pct = parseNumV2242(t.value, 0);
        window.__coInsurancePanelOverrides[key] = prev;
        try { renderCoInsurancePremiumPanelsV2241(); } catch {}
      }
      return;
    }
    if (
      t.id === 'insDiskonPct'
      || t.id === 'insBrokeragePct'
      || t.id === 'insAcqCostPct'
      || /co-?insurance/i.test(String(t.id || t.name || ''))
      || (typeof t.closest === 'function' && t.closest('table[id*="coInsurance" i], table[class*="coinsurance" i]'))
    ) {
      try { renderCoInsurancePremiumPanelsV2241(); } catch {}
    }
  });
}
${endMarker}`;

if (code.includes(startMarker) && code.includes(endMarker)) {
  const sIdx = code.indexOf(startMarker);
  const eIdx = code.indexOf(endMarker) + endMarker.length;
  code = code.slice(0, sIdx) + cleanBlock + code.slice(eIdx);
} else {
  code = `${code.trimEnd()}\n\n${cleanBlock}`;
}

const backupPath = `${appPath}.bak.v2245`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}
fs.writeFileSync(appPath, usesCrlf ? code.replace(/\n/g, '\r\n') : code, 'utf8');
console.log('SUCCESS: Applied v2.24.5 clean balanced DOM block & CN Due To Us (Brokerage - PPh) label (backup: .bak.v2245).');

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
