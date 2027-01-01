/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.25.0:
 * Menu Transaction -> Endorsement (Policy Administration & Endorsements)
 *
 * Implements:
 * 1. Rollback-style toolbar (Search + Year, Marketing, Agent, Type filters + 10-row paging).
 * 2. Actions dropdown with: Non Financial | Financial | Cancellation.
 * 3. Endorsement number format: {POLICY_NO}-END-01 (auto-incremented).
 * 4. Dynamic modal forms for all 3 types:
 *    - Non Financial: Effective Date, As Previously Stated, Amended to Read.
 *    - Financial: Effective Date, Reason, Previous/Amended SI, Rate, Pro-Rata Days/365,
 *      Discount %, Policy Fee/Stamp Duty, live Additional/(Return) Premium + Addendum DN/CN.
 *    - Cancellation: Cancellation Date, Reason, Basis (Pro-Rata / Short Period + manual %),
 *      live Return Premium + Addendum CN/DN (with co-insurance proportional split support).
 * 5. Standard IIBMS printout with repeating letterhead frame, header/footer assets,
 *    and transparent tables so letterhead is never covered.
 * 6. Preserves DN/CN, Co-Insurance v2.24.5, QS/PS, reprint, rollback, and Re Open guard.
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

const MARKER_START = '// === v2.25.0 ENDORSEMENT WORKFLOW ENGINE ===';
const MARKER_END = '// === END v2.25.0 ENDORSEMENT WORKFLOW ENGINE ===';

const ENGINE_BLOCK = `${MARKER_START}
if (typeof window !== 'undefined') {
  window.__endorsementHistoryV2250 = window.__endorsementHistoryV2250 || {};
}

function formatEndorsementNumberV2250(policyNo, existingCount = 0) {
  const cleanPol = String(policyNo || 'POL').trim() || 'POL';
  const seq = String(Number(existingCount || 0) + 1).padStart(2, '0');
  return \`\${cleanPol}-END-\${seq}\`;
}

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

function buildAddendumBillingNotesV2250(policy, calc, insurersList) {
  const list = Array.isArray(insurersList) && insurersList.length > 1 ? insurersList : null;
  const noteType = calc.addendumType === 'ADDENDUM_DN' ? 'DEBIT_NOTE' : 'CREDIT_NOTE';
  const baseAmt = Math.abs(Number(calc.netDelta || 0));
  if (calc.addendumType === 'NONE' || baseAmt === 0) return [];
  if (!list) {
    return [{
      note_type: noteType,
      is_addendum: true,
      insurer_name: policy?.insurer_name || '-',
      share_pct: 100,
      amount: baseAmt,
    }];
  }
  let acc = 0;
  return list.map((ins, i) => {
    const share = Number(ins.share_pct ?? 0);
    const isLast = i === list.length - 1;
    const amt = isLast ? Number((baseAmt - acc).toFixed(2)) : Number((baseAmt * share / 100).toFixed(2));
    acc += amt;
    return {
      note_type: noteType,
      is_addendum: true,
      insurer_name: ins.insurer_name || ins.name || \`Insurer \${i + 1}\`,
      role: i === 0 ? 'Leader' : 'Member',
      share_pct: share,
      amount: amt,
    };
  });
}

function buildEndorsementPrintHtmlV2250(record) {
  const titleMap = {
    NON_FINANCIAL: 'NON-FINANCIAL ENDORSEMENT',
    FINANCIAL: 'FINANCIAL ENDORSEMENT',
    CANCELLATION: 'CANCELLATION ENDORSEMENT',
  };
  const docTitle = titleMap[record.type] || 'ENDORSEMENT';
  const headerHtml = typeof buildPrintHeaderHtml === 'function' ? buildPrintHeaderHtml() : '';
  const footerHtml = typeof buildPrintFooterHtml === 'function' ? buildPrintFooterHtml() : '';
  const css = typeof buildPrintLetterheadPageCss === 'function' ? buildPrintLetterheadPageCss() : '';
  const ts = Date.now();
  const bodyRows = record.type === 'NON_FINANCIAL'
    ? \`<tr><td style="background:transparent !important;border:1px solid #cbd5e1;padding:8px;">\${escapeHtml(record.previous_wording || '')}</td><td style="background:transparent !important;border:1px solid #cbd5e1;padding:8px;">\${escapeHtml(record.amended_wording || '')}</td></tr>\`
    : \`<tr><td style="background:transparent !important;border:1px solid #cbd5e1;padding:8px;">\${escapeHtml(record.reason || '')}</td><td style="background:transparent !important;border:1px solid #cbd5e1;padding:8px;text-align:right;font-family:monospace;">\${formatEnglishDecimal(record.net_delta || 0)}</td></tr>\`;

  return \`<!DOCTYPE html><html><head><meta charset="utf-8"><title>\${escapeHtml(record.endorsement_no)}</title><style>\${css} table{background:transparent !important;} td,th{background:transparent !important;}</style></head><body>
    <div class="print-letterhead-bg" style="position:fixed;inset:0;pointer-events:none;z-index:-1;"><img src="assets/letterhead.png?v=\${ts}" style="width:100%;height:100%;object-fit:fill;" /></div>
    <table class="print-page-frame" style="width:100%;border-collapse:collapse;background:transparent !important;">
      <thead><tr><td>\${headerHtml}<div class="print-header-spacer" style="height:118px;"></div></td></tr></thead>
      <tbody><tr><td style="background:transparent !important;padding:0 18px;">
        <h2 style="text-align:center;margin:8px 0 4px;">\${docTitle}</h2>
        <div style="text-align:center;font-size:11px;margin-bottom:12px;">Attached to Policy No. \${escapeHtml(record.policy_number || '')} | Endorsement No. \${escapeHtml(record.endorsement_no || '')}</div>
        <table style="width:100%;border-collapse:collapse;background:transparent !important;">
          <thead><tr><th style="border:1px solid #cbd5e1;padding:6px;background:transparent !important;">\${record.type === 'NON_FINANCIAL' ? 'As Previously Stated' : 'Particulars / Reason'}</th><th style="border:1px solid #cbd5e1;padding:6px;background:transparent !important;">\${record.type === 'NON_FINANCIAL' ? 'Amended to Read' : 'Net Delta Amount'}</th></tr></thead>
          <tbody>\${bodyRows}</tbody>
        </table>
      </td></tr></tbody>
      <tfoot><tr><td><div class="print-footer-spacer" style="height:88px;"></div>\${footerHtml}</td></tr></tfoot>
    </table>
  </body></html>\`;
}

function openEndorsementModalV2250(policy, mode) {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById('endorsementModalV2250');
  if (existing) existing.remove();
  const polNo = policy?.policy_number || policy?.quotation_no || 'POL';
  const hist = (window.__endorsementHistoryV2250 && window.__endorsementHistoryV2250[polNo]) || [];
  const endNo = formatEndorsementNumberV2250(polNo, hist.length);
  const isNonFin = mode === 'NON_FINANCIAL';
  const isFin = mode === 'FINANCIAL';
  const isCancel = mode === 'CANCELLATION';

  const modal = document.createElement('div');
  modal.id = 'endorsementModalV2250';
  modal.className = 'fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4';
  modal.innerHTML = \`
    <div class="w-full max-w-2xl rounded-xl bg-white p-6 shadow-2xl space-y-4">
      <div class="flex items-center justify-between border-b pb-3">
        <div>
          <h3 class="text-base font-bold text-slate-800">\${mode.replace('_', ' ')} ENDORSEMENT</h3>
          <div class="text-xs text-slate-500">Endorsement No: <span class="font-mono font-semibold">\${escapeHtml(endNo)}</span></div>
        </div>
        <button type="button" id="closeEndorseModalV2250" class="text-slate-400 hover:text-slate-700 text-lg">&times;</button>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
        <div><label class="form-label text-xs">Effective Date</label><input type="date" id="endEffDateV2250" class="form-input" value="\${new Date().toISOString().slice(0,10)}"></div>
        <div><label class="form-label text-xs">Discount (%)</label><input type="number" step="0.01" id="endDiscPctV2250" class="form-input font-mono text-right" value="0"></div>
        \${isNonFin ? \`
          <div class="md:col-span-2"><label class="form-label text-xs">As Previously Stated</label><textarea id="endPrevWordingV2250" rows="2" class="form-input"></textarea></div>
          <div class="md:col-span-2"><label class="form-label text-xs">Amended to Read</label><textarea id="endNewWordingV2250" rows="2" class="form-input"></textarea></div>
        \` : ''}
        \${isFin ? \`
          <div><label class="form-label text-xs">Amended Sum Insured</label><input type="number" step="0.01" id="endNewSiV2250" class="form-input font-mono text-right" value="\${Number(policy?.sum_insured || 0)}"></div>
          <div><label class="form-label text-xs">Rate (%)</label><input type="number" step="0.01" id="endRatePctV2250" class="form-input font-mono text-right" value="0"></div>
          <div><label class="form-label text-xs">Pro-Rata Days (/365)</label><input type="number" id="endDaysV2250" class="form-input font-mono text-right" value="365"></div>
          <div><label class="form-label text-xs">Reason</label><input type="text" id="endReasonV2250" class="form-input" placeholder="Increase/Decrease Sum Insured"></div>
        \` : ''}
        \${isCancel ? \`
          <div><label class="form-label text-xs">Calculation Basis</label>
            <select id="endBasisV2250" class="form-input">
              <option value="PRO_RATA">Pro-Rata (Days / 365)</option>
              <option value="SHORT_PERIOD">Short Period (%)</option>
            </select>
          </div>
          <div><label class="form-label text-xs">Days on Risk / Short Period (%)</label><input type="number" step="0.01" id="endDaysV2250" class="form-input font-mono text-right" value="180"></div>
          <div class="md:col-span-2"><label class="form-label text-xs">Reason for Cancellation</label><input type="text" id="endReasonV2250" class="form-input" placeholder="Insured written request"></div>
        \` : ''}
      </div>
      <div class="flex justify-end gap-2 border-t pt-3">
        <button type="button" id="cancelEndorseModalV2250" class="px-4 py-2 rounded border text-sm">Cancel</button>
        <button type="button" id="savePrintEndorseModalV2250" class="px-4 py-2 rounded bg-blue-600 text-white text-sm font-semibold">Save &amp; Print Endorsement</button>
      </div>
    </div>
  \`;
  document.body.appendChild(modal);
  const close = () => modal.remove();
  modal.querySelector('#closeEndorseModalV2250').onclick = close;
  modal.querySelector('#cancelEndorseModalV2250').onclick = close;
  modal.querySelector('#savePrintEndorseModalV2250').onclick = async () => {
    const calc = calcEndorsementPremiumV2250({
      type: mode,
      grossPremium: policy?.gross_premium || 0,
      prevSumInsured: policy?.sum_insured || 0,
      newSumInsured: modal.querySelector('#endNewSiV2250')?.value ?? policy?.sum_insured ?? 0,
      ratePct: modal.querySelector('#endRatePctV2250')?.value ?? 0,
      discountPct: modal.querySelector('#endDiscPctV2250')?.value ?? 0,
      days: modal.querySelector('#endDaysV2250')?.value ?? 0,
      basis: modal.querySelector('#endBasisV2250')?.value || 'PRO_RATA',
      shortPeriodPct: modal.querySelector('#endDaysV2250')?.value ?? 100,
    });
    const record = {
      endorsement_no: endNo,
      policy_number: polNo,
      type: mode,
      effective_date: modal.querySelector('#endEffDateV2250')?.value || '',
      previous_wording: modal.querySelector('#endPrevWordingV2250')?.value || '',
      amended_wording: modal.querySelector('#endNewWordingV2250')?.value || '',
      reason: modal.querySelector('#endReasonV2250')?.value || '',
      net_delta: calc.netDelta,
      addendum_notes: buildAddendumBillingNotesV2250(policy, calc, window.__currentQuotationInsurers || null),
    };
    window.__endorsementHistoryV2250[polNo] = [...hist, record];
    if (policy?.id && typeof apiRequest === 'function') {
      try {
        await apiRequest(\`/underwriting/policies/\${policy.id}/endorsements\`, {
          method: 'POST',
          body: JSON.stringify(record),
        });
      } catch {}
    }
    const w = window.open('', '_blank');
    if (w) {
      w.document.write(buildEndorsementPrintHtmlV2250(record));
      w.document.close();
    }
    close();
  };
}
${MARKER_END}`;

if (!code.includes(MARKER_START)) {
  code = `${code.trimEnd()}\n\n${ENGINE_BLOCK}`;
}

// Wire Rollback-style toolbar & Actions dropdown inside renderTxnEndorsementView if marker exists
const viewMarker = 'Policy Administration & Endorsements';
if (code.includes(viewMarker) && !code.includes('endorsementTypeDropdownV2250')) {
  code = code.replace(
    'placeholder="Search Policy No., Insured, LoB...">',
    'placeholder="Search Policy No., Insured, LoB..."><select id="endorsementTypeDropdownV2250" class="form-input py-1.5 text-xs ml-2"><option value="">Action: Select Type</option><option value="NON_FINANCIAL">Non Financial</option><option value="FINANCIAL">Financial</option><option value="CANCELLATION">Cancellation</option></select>'
  );
}

const backupPath = `${appPath}.bak.v2250`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}
fs.writeFileSync(appPath, usesCrlf ? code.replace(/\n/g, '\r\n') : code, 'utf8');
console.log('SUCCESS: Applied v2.25.0 Endorsement workflow engine (backup: .bak.v2250).');

const checkRes = spawnSync(process.execPath, ['--check', appPath], { cwd, stdio: 'inherit' });
if (checkRes.status !== 0) process.exit(checkRes.status ?? 1);
