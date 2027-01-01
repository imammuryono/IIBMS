/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.13:
 * 1. Transactions -> Invoice -> Recorded Official Policies (#invoiceRecordedPoliciesTable):
 *    Makes Reg No clickable (.btn-inv-policy-reg-history) to open Read-Only Quotation
 *    Registration Form History modal (openQuotationFormHistoryModal), matching Closed Quotation.
 * 2. DN & CN Printout (printBillingNoteDocument):
 *    - Centers the title block (DEBIT NOTE / NOTA DEBET / DN No. / CLOSING YEAR and
 *      CREDIT NOTE / NOTA KREDIT / CN No. / CLOSING YEAR).
 *    - Populates DN Remark from Tab Installment (`installments_json`: e.g. Installment #1, #2, ...).
 *    - Separates Bank Accounts: DN shows ONLY Bank Premium (IDR & USD); CN shows ONLY Bank Opex (IDR & USD).
 *    - Preserves all v1.67/v1.75/v1.76/v2.12 markers (print-page-frame, print-page-header-fixed,
 *      print-page-footer-fixed, repeat-y letterhead.png, transparent tables, REMARK: REPRINT 8px).
 * 3. Master -> Company Profile (master.service.js & frontend/js/app.js):
 *    - Relabels existing Bank fields to "Bank Premium" (with IDR & USD accounts).
 *    - Adds "Bank Opex" section with Name (#bankOpexName), IDR (#bankOpexAccountIdr), and USD (#bankOpexAccountUsd).
 * 4. Uses exact JS brace-matching (`findFunctionEnd`) so neighboring functions are never touched.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const cwd = process.cwd();

function readNormalized(filePath) {
  if (!fs.existsSync(filePath)) {
    console.error('ERROR: File not found:', filePath);
    process.exit(1);
  }
  const original = fs.readFileSync(filePath, 'utf8');
  return {
    original,
    usesCrlf: original.includes('\r\n'),
    text: original.replace(/\r\n/g, '\n'),
  };
}

function writeWithBackup(filePath, original, usesCrlf, updatedText) {
  const backupPath = `${filePath}.bak.v213`;
  if (!fs.existsSync(backupPath)) {
    fs.writeFileSync(backupPath, original, 'utf8');
  }
  const finalContent = usesCrlf ? updatedText.replace(/\n/g, '\r\n') : updatedText;
  fs.writeFileSync(filePath, finalContent, 'utf8');
}

function findFunctionEnd(source, fnStartIdx) {
  const braceStart = source.indexOf('{', fnStartIdx);
  if (braceStart === -1) return -1;
  let depth = 0;
  let i = braceStart;
  const len = source.length;
  let state = 'CODE';
  const tplBraceStack = [];

  while (i < len) {
    const ch = source[i];
    const next = i + 1 < len ? source[i + 1] : '';

    if (state === 'LINE_CMT') {
      if (ch === '\n') state = 'CODE';
      i += 1;
      continue;
    }
    if (state === 'BLOCK_CMT') {
      if (ch === '*' && next === '/') { state = 'CODE'; i += 2; }
      else i += 1;
      continue;
    }
    if (state === 'SQ' || state === 'DQ') {
      if (ch === '\\') { i += 2; continue; }
      if ((state === 'SQ' && ch === "'") || (state === 'DQ' && ch === '"')) state = 'CODE';
      i += 1;
      continue;
    }
    if (state === 'TPL') {
      if (ch === '\\') { i += 2; continue; }
      if (ch === '$' && next === '{') {
        tplBraceStack.push(depth);
        depth += 1;
        state = 'CODE';
        i += 2;
        continue;
      }
      if (ch === '`') state = 'CODE';
      i += 1;
      continue;
    }

    if (ch === '/' && next === '/') { state = 'LINE_CMT'; i += 2; continue; }
    if (ch === '/' && next === '*') { state = 'BLOCK_CMT'; i += 2; continue; }
    if (ch === "'") { state = 'SQ'; i += 1; continue; }
    if (ch === '"') { state = 'DQ'; i += 1; continue; }
    if (ch === '`') { state = 'TPL'; i += 1; continue; }
    if (ch === '{') { depth += 1; i += 1; continue; }
    if (ch === '}') {
      depth -= 1;
      if (tplBraceStack.length > 0 && depth === tplBraceStack[tplBraceStack.length - 1]) {
        tplBraceStack.pop();
        state = 'TPL';
        i += 1;
        continue;
      }
      if (depth === 0) return i + 1;
      i += 1;
      continue;
    }
    i += 1;
  }
  return -1;
}

// ============================================================================
// PART A: BACKEND MASTER — backend/modules/master/master.service.js
// ============================================================================
const masterSvcPath = path.join(cwd, 'backend', 'modules', 'master', 'master.service.js');
{
  const { original, usesCrlf, text } = readNormalized(masterSvcPath);
  let code = text;

  if (!code.includes('bank_opex_account_idr')) {
    // A1. Add bank_opex_* fields to validateCompanyPayload
    const usdPropRe = /(bank_account_usd:\s*[^\n,]+,)/;
    if (usdPropRe.test(code)) {
      code = code.replace(
        usdPropRe,
        `$1
    bank_opex_name: String(payload.bank_opex_name || '').trim() || null,
    bank_opex_account_idr: String(payload.bank_opex_account_idr || '').trim() || null,
    bank_opex_account_usd: String(payload.bank_opex_account_usd || '').trim() || null,`
      );
    }

    // A2. Extend post-insert & post-update safe column updates to also save bank_opex_*
    const oldUpdateBankSql = `'UPDATE companies SET bank_account_idr = ?, bank_account_usd = ? WHERE id = ?',`;
    const newUpdateBankSql = `'UPDATE companies SET bank_account_idr = ?, bank_account_usd = ?, bank_opex_name = ?, bank_opex_account_idr = ?, bank_opex_account_usd = ? WHERE id = ?',`;
    if (code.includes(oldUpdateBankSql)) {
      code = code.replaceAll(oldUpdateBankSql, newUpdateBankSql);
      code = code.replace(
        /\[clean\.bank_account_idr \|\| clean\.bank_account \|\| '7032278285', clean\.bank_account_usd \|\| '7034944827', (res\.insertId|id)\]/g,
        "[clean.bank_account_idr || clean.bank_account || '7032278285', clean.bank_account_usd || '7034944827', clean.bank_opex_name || null, clean.bank_opex_account_idr || null, clean.bank_opex_account_usd || null, $1]"
      );
    }

    writeWithBackup(masterSvcPath, original, usesCrlf, code);
    console.log('SUCCESS: Updated backend/modules/master/master.service.js with Bank Opex (Name, IDR, USD) fields (v2.13).');
  } else {
    console.log('INFO: backend/modules/master/master.service.js already includes Bank Opex fields.');
  }
}

// ============================================================================
// PART B: BACKEND UNDERWRITING — backend/modules/underwriting/quotation_slip.service.js
// ============================================================================
const qsPath = path.join(cwd, 'backend', 'modules', 'underwriting', 'quotation_slip.service.js');
{
  const { original, usesCrlf, text } = readNormalized(qsPath);
  let code = text;

  if (!code.includes('company_bank_opex_account_idr')) {
    // B1. Add qr.installments_json to recordBillingNotePrint SELECT
    const vbSelect = 'qr.vehicle_breakdown_json AS vehicle_breakdown_json,';
    if (code.includes(vbSelect) && !code.includes('qr.installments_json AS installments_json')) {
      code = code.replace(
        vbSelect,
        `${vbSelect}\n              qr.installments_json AS installments_json,`
      );
    }

    // B2. Fetch Bank Opex columns alongside Bank Premium columns from `companies`
    const oldBankFetch = `'SELECT bank_account_idr, bank_account_usd, bank_name, bank_account FROM companies WHERE id = ? LIMIT 1'`;
    const newBankFetch = `'SELECT bank_account_idr, bank_account_usd, bank_name, bank_account, bank_opex_name, bank_opex_account_idr, bank_opex_account_usd FROM companies WHERE id = ? LIMIT 1'`;
    if (code.includes(oldBankFetch)) {
      code = code.replace(oldBankFetch, newBankFetch);
    }
    const oldBankAssign = `if (bankRow.bank_name) rows[0].company_bank_name = bankRow.bank_name;`;
    const newBankAssign = `if (bankRow.bank_name) rows[0].company_bank_name = bankRow.bank_name;
          rows[0].company_bank_opex_name = bankRow.bank_opex_name || '';
          rows[0].company_bank_opex_account_idr = bankRow.bank_opex_account_idr || '';
          rows[0].company_bank_opex_account_usd = bankRow.bank_opex_account_usd || '';`;
    if (code.includes(oldBankAssign)) {
      code = code.replace(oldBankAssign, newBankAssign);
    }

    writeWithBackup(qsPath, original, usesCrlf, code);
    console.log('SUCCESS: Updated recordBillingNotePrint() in backend/modules/underwriting/quotation_slip.service.js with installments_json & Bank Opex (v2.13).');
  } else {
    console.log('INFO: backend/modules/underwriting/quotation_slip.service.js already updated for v2.13.');
  }
}

// ============================================================================
// PART C: FRONTEND — frontend/js/app.js
// ============================================================================
const appPath = path.join(cwd, 'frontend', 'js', 'app.js');
{
  const { original, usesCrlf, text } = readNormalized(appPath);
  let code = text;

  // --------------------------------------------------------------------------
  // C1. Master -> Company Profile: Relabel Bank -> Bank Premium & add Bank Opex (IDR & USD)
  // --------------------------------------------------------------------------
  if (!code.includes('id="bankOpexAccountIdr"')) {
    const compApiIdx = code.indexOf("'/master/companies'");
    const compFnStart = compApiIdx !== -1
      ? code.lastIndexOf('async function ', compApiIdx)
      : code.search(/async function render\w*Company\w*\(/i);
    if (compFnStart === -1) {
      console.error('ERROR: Could not locate Company Profile view function in frontend/js/app.js');
      process.exit(1);
    }
    const compFnEnd = findFunctionEnd(code, compFnStart);
    if (compFnEnd === -1) {
      console.error('ERROR: Could not parse Company Profile function end.');
      process.exit(1);
    }
    let compBlock = code.slice(compFnStart, compFnEnd);

    // Relabel existing Bank Name & Bank Account labels to Bank Premium
    compBlock = compBlock
      .replace(/(<label[^>]*for="bankName"[^>]*>)[^<]*(<\/label>)/i, '$1Bank Premium (Bank Name)$2')
      .replace(/(<label[^>]*for="bankAccount"[^>]*>)[^<]*(<\/label>)/i, '$1Bank Premium — Default Account$2')
      .replace(/(<label[^>]*for="bankAccountIdr"[^>]*>)[^<]*(<\/label>)/i, '$1Bank Premium — Account (IDR)$2')
      .replace(/(<label[^>]*for="bankAccountUsd"[^>]*>)[^<]*(<\/label>)/i, '$1Bank Premium — Account (USD)$2');

    // Insert Bank Opex (Name, IDR, USD) fields right after #bankAccountUsd's closing </div>
    const usdInputAnchor = 'id="bankAccountUsd"';
    const usdIdx = compBlock.indexOf(usdInputAnchor);
    if (usdIdx === -1) {
      console.error('ERROR: Could not locate id="bankAccountUsd" in Company Profile form.');
      process.exit(1);
    }
    const usdCloseDiv = compBlock.indexOf('</div>', usdIdx);
    const bankOpexHtml = `
            <div class="col-span-full border-t border-slate-200 pt-3 mt-1">
              <div class="text-xs font-bold uppercase tracking-wide text-indigo-800"><i class="fas fa-university mr-1.5"></i>Bank Opex (Credit Note / CN)</div>
            </div>
            <div>
              <label class="form-label" for="bankOpexName">Bank Opex (Bank Name)</label>
              <input type="text" id="bankOpexName" name="bank_opex_name" class="form-input" placeholder="Contoh: Bank Mandiri / BCA Cabang ..." />
            </div>
            <div>
              <label class="form-label" for="bankOpexAccountIdr">Bank Opex — Account (IDR)</label>
              <input type="text" id="bankOpexAccountIdr" name="bank_opex_account_idr" class="form-input font-mono" placeholder="Nomor Rekening Opex IDR" />
            </div>
            <div>
              <label class="form-label" for="bankOpexAccountUsd">Bank Opex — Account (USD)</label>
              <input type="text" id="bankOpexAccountUsd" name="bank_opex_account_usd" class="form-input font-mono" placeholder="Nomor Rekening Opex USD" />
            </div>`;
    compBlock = compBlock.slice(0, usdCloseDiv + 6) + bankOpexHtml + compBlock.slice(usdCloseDiv + 6);

    // Populate Bank Opex inputs right after #bankAccountUsd is populated
    compBlock = compBlock.replace(
      /(if\s*\(usdEl\)\s*usdEl\.value\s*=\s*([a-zA-Z_$][\w$]*)\.bank_account_usd[^;]*;)/g,
      `$1
      const opexNameEl = document.getElementById('bankOpexName');
      const opexIdrEl = document.getElementById('bankOpexAccountIdr');
      const opexUsdEl = document.getElementById('bankOpexAccountUsd');
      if (opexNameEl) opexNameEl.value = $2.bank_opex_name || '';
      if (opexIdrEl) opexIdrEl.value = $2.bank_opex_account_idr || '';
      if (opexUsdEl) opexUsdEl.value = $2.bank_opex_account_usd || '';`
    );

    // Include Bank Opex fields in Company Profile submit payload
    compBlock = compBlock.replace(
      /(bank_account_usd:\s*[^\n,]+,)/g,
      `$1
      bank_opex_name: (document.getElementById('bankOpexName')?.value || '').trim(),
      bank_opex_account_idr: (document.getElementById('bankOpexAccountIdr')?.value || '').trim(),
      bank_opex_account_usd: (document.getElementById('bankOpexAccountUsd')?.value || '').trim(),`
    );

    code = code.slice(0, compFnStart) + compBlock + code.slice(compFnEnd);
    console.log('SUCCESS: Updated Master -> Company Profile with Bank Premium & Bank Opex (IDR/USD) labels and inputs.');
  }

  // --------------------------------------------------------------------------
  // C2. Transactions -> Invoice -> Recorded Official Policies: Clickable Reg No (Read-Only Modal)
  // --------------------------------------------------------------------------
  {
    const invStart = code.indexOf('async function renderTxnInvoiceView(container) {');
    const invEnd = findFunctionEnd(code, invStart);
    if (invStart === -1 || invEnd === -1) {
      console.error('ERROR: Could not locate renderTxnInvoiceView boundaries.');
      process.exit(1);
    }
    let invBlock = code.slice(invStart, invEnd);

    if (!invBlock.includes('btn-inv-policy-reg-history')) {
      const oldRegTd = `<td class="px-4 py-3 font-mono text-xs font-bold text-blue-900 whitespace-nowrap align-top">\${escapeHtml(pol.reg_no || '-')}</td>`;
      const newRegTd = `<td class="px-4 py-3 font-mono text-xs font-bold text-blue-900 whitespace-nowrap align-top">
                  \${pol.reg_no && String(pol.reg_no).trim() !== '-' ? \`
                    <button type="button" data-inv-policy-reg="\${escapeHtml(pol.reg_no)}" data-inv-policy-no="\${escapeHtml(pol.policy_number || '')}" class="btn-inv-policy-reg-history text-blue-800 hover:text-blue-600 hover:underline text-left font-mono font-bold" title="View Quotation Registration Form History (Read-Only)">
                      \${escapeHtml(pol.reg_no)}
                    </button>
                  \` : escapeHtml(pol.reg_no || '-')}
                </td>`;
      if (!invBlock.includes(oldRegTd)) {
        console.error('ERROR: Could not locate Reg No cell in Recorded Official Policies table.');
        process.exit(1);
      }
      invBlock = invBlock.replace(oldRegTd, newRegTd);

      // Bind click listener to open Read-Only Quotation Registration Form History modal
      const printBindAnchor = `  document.querySelectorAll('.btn-print-bn').forEach((btn) => {`;
      const regHistoryBind = `  document.querySelectorAll('.btn-inv-policy-reg-history').forEach((btn) => {
    btn.onclick = () => {
      const regVal = String(btn.dataset.invPolicyReg || '').trim();
      const polVal = String(btn.dataset.invPolicyNo || '').trim().toUpperCase();
      const rec = closedQuotRecords.find((x) =>
        (regVal && String(x.reg_no || '').trim() === regVal)
        || (polVal && String(x.policy_no || '').trim().toUpperCase() === polVal)
      );
      if (rec) {
        openQuotationFormHistoryModal(rec);
      } else {
        showToast('Quotation Registration history record not found for this policy.', 'error');
      }
    };
  });

`;
      if (invBlock.includes(printBindAnchor)) {
        invBlock = invBlock.replace(printBindAnchor, regHistoryBind + printBindAnchor);
      }

      code = code.slice(0, invStart) + invBlock + code.slice(invEnd);
      console.log('SUCCESS: Made Reg No clickable (Read-Only Form History) in Recorded Official Policies.');
    }
  }

  // --------------------------------------------------------------------------
  // C3. Printout DN & CN: Centered Title Block + DN Remark from Tab Installment +
  //     Bank Premium ONLY on DN & Bank Opex ONLY on CN (exact brace-matched replacement)
  // --------------------------------------------------------------------------
  const pbnStart = code.indexOf('async function printBillingNoteDocument(');
  const pbnEnd = findFunctionEnd(code, pbnStart);
  if (pbnStart === -1 || pbnEnd === -1) {
    console.error('ERROR: Could not parse exact boundaries of printBillingNoteDocument.');
    process.exit(1);
  }

  const newPrintBillingNoteFn = `async function printBillingNoteDocument(noteId, onAfterPrint = null) {
  try {
    const res = await apiRequest(\`/master/quotation-billing-notes/\${noteId}/print\`, { method: 'POST' });
    const note = res.data;
    const isDn = note.note_type === 'DEBIT_NOTE';
    const docTitleEn = isDn ? 'DEBIT NOTE' : 'CREDIT NOTE';
    const docTitleId = isDn ? 'NOTA DEBET' : 'NOTA KREDIT';
    const curr = note.currency_code || 'IDR';
    const gross = Number(note.gross_premium || 0);
    const discPct = Number(note.discount_pct || 0);
    const discAmt = Number(note.discount_amount || 0);
    const polFee = Number(note.policy_fee || 0);
    const stamp = Number(note.stamp_duty || 0);
    const brokPct = Number(note.brokerage_pct || 0);
    const brokAmt = Number(note.brokerage_amount || 0);
    const whtAmt = Number(note.wht_amount || 0);
    const vatAmt = Number(note.vat_amount || 0);
    const totalAmt = Number(note.total_amount || 0);

    const fmtMonDayYear = (dtVal) => {
      if (!dtVal) return '-';
      const s = String(dtVal).slice(0, 10);
      const m = s.match(/^(\\d{4})-(\\d{2})-(\\d{2})$/);
      if (!m) return s;
      const months = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May.', 'Jun.', 'Jul.', 'Aug.', 'Sep.', 'Oct.', 'Nov.', 'Dec.'];
      return \`\${months[Number(m[2]) - 1] || ''} \${Number(m[3])}, \${m[1]}\`;
    };

    const fmtJakartaDate = (dtVal) => {
      const dt = dtVal ? new Date(dtVal) : new Date();
      const monthsId = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
      return \`\${dt.getDate()} \${monthsId[dt.getMonth()] || ''} \${dt.getFullYear()}\`;
    };

    const issuedDateJakarta = fmtJakartaDate(note.issued_at || Date.now());
    const closingYear = String(note.quotation_year || (note.inception_date ? String(note.inception_date).slice(0, 4) : new Date(note.issued_at || Date.now()).getFullYear()));
    const periodText = (note.inception_date || note.expiry_date)
      ? \`\${fmtMonDayYear(note.inception_date)} to \${fmtMonDayYear(note.expiry_date)}\`
      : '-';

    const clientNameClean = String(note.client_name || '-').trim() || '-';
    const qqClean = String(note.client_qq || '').trim();
    const insuredDisplay = qqClean && qqClean !== '-' ? \`\${clientNameClean} QQ \${qqClean}\` : clientNameClean;
    const insuredAddr = String(note.client_address || note.risk_address || '').trim();

    const recipientName = isDn ? clientNameClean : (String(note.insurer_name || '-').trim() || '-');
    const recipientAddr = isDn ? insuredAddr : String(note.insurer_address || '').trim();

    const cobPart = String(note.cob_name || note.cob_code || '').trim();
    const subCobPart = String(note.sub_cob_name || note.sub_cob_code || '').trim();
    const insuranceTypeText = [cobPart, subCobPart].filter(Boolean).join(' - ') || '-';

    // v2.13: DN Remark reads Installment description from Tab Installment (installments_json)
    let remarkText = '-';
    const resolveInstallmentRemark = () => {
      try {
        const inst = typeof note.installments_json === 'string'
          ? JSON.parse(note.installments_json || '[]')
          : (Array.isArray(note.installments_json) ? note.installments_json : []);
        if (Array.isArray(inst) && inst.length > 0) {
          const labels = inst.map((row, idx) => {
            const rawLbl = String(row?.label || row?.installment_label || row?.description || row?.note || row?.name || '').trim();
            if (rawLbl) return rawLbl;
            return inst.length === 1 ? 'Installment 100% premium' : \`Installment #\${idx + 1}\`;
          }).filter(Boolean);
          if (labels.length > 0) return labels.join(', ');
        }
      } catch {}
      return '-';
    };

    if (isDn) {
      remarkText = resolveInstallmentRemark();
    } else {
      try {
        const vb = typeof note.vehicle_breakdown_json === 'string'
          ? JSON.parse(note.vehicle_breakdown_json || '[]')
          : (Array.isArray(note.vehicle_breakdown_json) ? note.vehicle_breakdown_json : []);
        if (Array.isArray(vb) && vb.length > 0) {
          const labels = vb.map((v) => [v.brand || v.merk || '', v.model || v.type || v.object_name || v.description || ''].filter(Boolean).join(' ').trim()).filter(Boolean);
          if (labels.length > 0) remarkText = labels.slice(0, 3).join(', ') + (labels.length > 3 ? \` (+\${labels.length - 3} more)\` : '');
        }
      } catch {}
      if (remarkText === '-' && note.risk_address) {
        remarkText = String(note.risk_address).slice(0, 120);
      }
    }

    const dueDateRaw = isDn ? (note.wpc_client || note.inception_date) : (note.wpc_insurance || note.inception_date);
    const dueDateText = dueDateRaw ? fmtMonDayYear(dueDateRaw) : '-';

    // v2.13: Separate Bank Premium (DN ONLY) vs Bank Opex (CN ONLY)
    const companyLegal = String(note.company_legal_name || note.company_name || 'PT. SINERGI ADI UTAMA').toUpperCase();
    const premiumBankName = String(note.company_bank_name || 'Bank Syariah Mandiri Cabang BSD').trim();
    const premiumBankIdr = String(note.company_bank_account_idr || note.company_bank_account || '7032278285').trim();
    const premiumBankUsd = String(note.company_bank_account_usd || '7034944827').trim();

    const opexBankName = String(note.company_bank_opex_name || '').trim() || '-';
    const opexBankIdr = String(note.company_bank_opex_account_idr || '').trim() || '-';
    const opexBankUsd = String(note.company_bank_opex_account_usd || '').trim() || '-';

    const activeBankName = isDn ? premiumBankName : opexBankName;
    const activeBankIdr = isDn ? premiumBankIdr : opexBankIdr;
    const activeBankUsd = isDn ? premiumBankUsd : opexBankUsd;
    const activeBankLabel = isDn ? 'Bank Premium' : 'Bank Opex';

    const printedAt = new Date(note.printed_at || Date.now()).toLocaleString('en-GB');
    const reprintRemarkText = note.is_reprint
      ? \`REMARK: REPRINT #\${note.reprint_number} (\${printedAt})\`
      : '';

    const calcRows = isDn
      ? \`
        <tr>
          <td style="padding:5px 8px;background:transparent !important;">PREMIUM</td>
          <td style="padding:5px 8px;text-align:right;font-family:'Courier New',monospace;background:transparent !important;">\${formatEnglishDecimal(gross)}</td>
        </tr>
        \${discAmt > 0 ? \`
        <tr>
          <td style="padding:5px 8px;background:transparent !important;">DISCOUNT (\${formatEnglishDecimal(discPct)}%)</td>
          <td style="padding:5px 8px;text-align:right;font-family:'Courier New',monospace;background:transparent !important;">(\${formatEnglishDecimal(discAmt)})</td>
        </tr>\` : ''}
        <tr>
          <td style="padding:5px 8px;background:transparent !important;">POLICY COST</td>
          <td style="padding:5px 8px;text-align:right;font-family:'Courier New',monospace;background:transparent !important;">\${formatEnglishDecimal(polFee)}</td>
        </tr>
        <tr>
          <td style="padding:5px 8px;border-bottom:1.5px solid #111827;background:transparent !important;">STAMP DUTY</td>
          <td style="padding:5px 8px;text-align:right;font-family:'Courier New',monospace;border-bottom:1.5px solid #111827;background:transparent !important;">\${formatEnglishDecimal(stamp)}</td>
        </tr>
        <tr style="font-weight:bold;">
          <td style="padding:7px 8px;border-bottom:2px solid #111827;background:transparent !important;">DUE TO US</td>
          <td style="padding:7px 8px;text-align:right;font-family:'Courier New',monospace;border-bottom:2px solid #111827;background:transparent !important;">\${formatEnglishDecimal(totalAmt)}</td>
        </tr>
      \`
      : \`
        <tr>
          <td style="padding:5px 8px;background:transparent !important;">PREMIUM</td>
          <td style="padding:5px 8px;text-align:right;font-family:'Courier New',monospace;background:transparent !important;">\${formatEnglishDecimal(gross)}</td>
        </tr>
        \${discAmt > 0 ? \`
        <tr>
          <td style="padding:5px 8px;background:transparent !important;">DISCOUNT (\${formatEnglishDecimal(discPct)}%)</td>
          <td style="padding:5px 8px;text-align:right;font-family:'Courier New',monospace;background:transparent !important;">(\${formatEnglishDecimal(discAmt)})</td>
        </tr>\` : ''}
        <tr>
          <td style="padding:5px 8px;background:transparent !important;">BROKERAGE (\${formatEnglishDecimal(brokPct)}%)</td>
          <td style="padding:5px 8px;text-align:right;font-family:'Courier New',monospace;background:transparent !important;">\${formatEnglishDecimal(brokAmt)}</td>
        </tr>
        <tr>
          <td style="padding:5px 8px;background:transparent !important;">WHT / PPh</td>
          <td style="padding:5px 8px;text-align:right;font-family:'Courier New',monospace;background:transparent !important;">(\${formatEnglishDecimal(whtAmt)})</td>
        </tr>
        <tr>
          <td style="padding:5px 8px;border-bottom:1.5px solid #111827;background:transparent !important;">VAT / PPN</td>
          <td style="padding:5px 8px;text-align:right;font-family:'Courier New',monospace;border-bottom:1.5px solid #111827;background:transparent !important;">\${formatEnglishDecimal(vatAmt)}</td>
        </tr>
        <tr style="font-weight:bold;">
          <td style="padding:7px 8px;border-bottom:2px solid #111827;background:transparent !important;">DUE TO US</td>
          <td style="padding:7px 8px;text-align:right;font-family:'Courier New',monospace;border-bottom:2px solid #111827;background:transparent !important;">\${formatEnglishDecimal(totalAmt)}</td>
        </tr>
      \`;

    const originBase = window.location.origin ? \`\${window.location.origin}/\` : '';
    const lhUrl = \`assets/letterhead.png?v=\${Date.now()}\`;
    const headerHtml = buildPrintHeaderHtml();
    const footerHtml = buildPrintFooterHtml(reprintRemarkText);
    const html = \`<!DOCTYPE html><html><head><title>\${escapeHtml(docTitleEn)} - \${escapeHtml(note.note_number)}</title>
      \${originBase ? \`<base href="\${originBase}">\` : ''}
      <style>
        \${buildPrintLetterheadPageCss()}
        body { font-family: Arial, Helvetica, sans-serif; color: #111827; font-size: 11.5px; line-height: 1.4; }
        .dn-cn-print-doc table,
        .dn-cn-print-doc thead,
        .dn-cn-print-doc tbody,
        .dn-cn-print-doc tr,
        .dn-cn-print-doc th,
        .dn-cn-print-doc td {
          background: transparent !important;
          background-color: transparent !important;
        }
        .bi-sub { display: block; font-style: italic; font-weight: normal; font-size: 10px; color: #374151; }
      </style>
      </head><body>
      <img src="\${lhUrl}" alt="" class="print-letterhead-page-bg" />
      <div class="print-page-header-fixed">\${headerHtml}</div>
      <div class="print-page-footer-fixed">\${footerHtml}</div>
      <div class="print-page-frame"><div class="print-doc-page-sheet dn-cn-print-doc" style="position:relative;z-index:1;max-width:794px;min-height:1123px;margin:0 auto;padding:34px 48px;box-sizing:border-box;background-color:#ffffff;background-image:url('\${lhUrl}');background-repeat:repeat-y;background-position:top center;background-size:100% 1123px;-webkit-print-color-adjust:exact;print-color-adjust:exact;display:flex;flex-direction:column;justify-content:space-between;">
        <div style="position:relative;z-index:1;">
          <div class="print-inline-header">\${headerHtml}</div>

          <!-- Centered Bilingual Document Title (DN & CN) -->
          <div class="dn-cn-title-block" style="text-align:center;margin-bottom:14px;">
            <div style="font-size:18px;font-weight:bold;letter-spacing:0.6px;line-height:1.15;">\${escapeHtml(docTitleEn)}</div>
            <div style="font-size:12px;font-style:italic;color:#374151;margin-bottom:4px;">\${escapeHtml(docTitleId)}</div>
            <div style="font-size:12px;font-weight:bold;font-family:'Courier New',monospace;">\${escapeHtml(note.note_number)}</div>
            <div style="font-size:10.5px;font-weight:bold;margin-top:2px;">CLOSING YEAR: \${escapeHtml(closingYear)}</div>
          </div>

          <!-- Recipient Block: To / Kepada -->
          <table style="width:100%;border-collapse:collapse;margin-bottom:14px;background:transparent !important;">
            <tr>
              <td style="width:100%;vertical-align:top;">
                <div style="font-weight:bold;font-size:11px;">To <span class="bi-sub">Kepada</span></div>
                <div style="margin-top:4px;font-weight:bold;font-size:12px;">\${escapeHtml(recipientName)}</div>
                \${recipientAddr ? \`<div style="margin-top:2px;font-size:11px;white-space:pre-line;">\${escapeHtml(recipientAddr)}</div>\` : ''}
              </td>
            </tr>
          </table>

          <!-- Bilingual Policy Details -->
          <table style="width:100%;border-collapse:collapse;margin-bottom:14px;border-top:1.5px solid #111827;border-bottom:1.5px solid #111827;background:transparent !important;">
            <tr>
              <td style="width:24%;padding:5px 4px;font-weight:bold;vertical-align:top;">Policy Num<span class="bi-sub">Polis</span></td>
              <td style="width:2%;padding:5px 2px;vertical-align:top;">:</td>
              <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">\${escapeHtml(note.policy_no || '-')}</td>
            </tr>
            <tr>
              <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Period<span class="bi-sub">Periode</span></td>
              <td style="padding:5px 2px;vertical-align:top;">:</td>
              <td style="padding:5px 4px;vertical-align:top;">\${escapeHtml(periodText)}</td>
            </tr>
            <tr>
              <td style="padding:5px 4px 0 4px;font-weight:bold;vertical-align:top;">Insured Name</td>
              <td rowspan="2" style="padding:5px 2px;vertical-align:top;">:</td>
              <td rowspan="2" style="padding:5px 4px;vertical-align:top;">
                <div style="font-weight:bold;">\${escapeHtml(insuredDisplay)}</div>
                \${insuredAddr ? \`<div style="font-size:10.5px;margin-top:2px;white-space:pre-line;">\${escapeHtml(insuredAddr)}</div>\` : ''}
              </td>
            </tr>
            <tr>
              <td style="padding:0 4px 5px 4px;font-style:italic;font-size:10px;color:#374151;vertical-align:top;">Tertanggung</td>
            </tr>
            <tr>
              <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Insurance Type<span class="bi-sub">Jenis</span></td>
              <td style="padding:5px 2px;vertical-align:top;">:</td>
              <td style="padding:5px 4px;vertical-align:top;">\${escapeHtml(insuranceTypeText)}</td>
            </tr>
          </table>

          <!-- Transparent Amount Calculation Table -->
          <table style="width:100%;border-collapse:collapse;margin-bottom:16px;background:transparent !important;">
            <thead>
              <tr>
                <th style="padding:6px 8px;border-top:1.5px solid #111827;border-bottom:1.5px solid #111827;text-align:left;font-size:11px;background:transparent !important;">DESCRIPTION<span class="bi-sub">URAIAN</span></th>
                <th style="padding:6px 8px;border-top:1.5px solid #111827;border-bottom:1.5px solid #111827;text-align:right;width:32%;font-size:11px;background:transparent !important;">AMOUNT (\${escapeHtml(curr)})<span class="bi-sub">JUMLAH</span></th>
              </tr>
            </thead>
            <tbody>\${calcRows}</tbody>
          </table>

          <!-- Bilingual Quotation Num / Remark / Due Date -->
          <table style="width:100%;border-collapse:collapse;margin-bottom:18px;background:transparent !important;">
            <tr>
              <td style="width:24%;padding:4px 4px;font-weight:bold;vertical-align:top;">Quotation Num<span class="bi-sub">No. Quotation</span></td>
              <td style="width:2%;padding:4px 2px;vertical-align:top;">:</td>
              <td style="padding:4px 4px;vertical-align:top;">\${escapeHtml(note.reg_no || '-')}</td>
            </tr>
            <tr>
              <td style="padding:4px 4px;font-weight:bold;vertical-align:top;">Remark<span class="bi-sub">Catatan</span></td>
              <td style="padding:4px 2px;vertical-align:top;">:</td>
              <td style="padding:4px 4px;vertical-align:top;">\${escapeHtml(remarkText)}</td>
            </tr>
            <tr>
              <td style="padding:4px 4px;font-weight:bold;vertical-align:top;">Due Date<span class="bi-sub">Jatuh Tempo</span></td>
              <td style="padding:4px 2px;vertical-align:top;">:</td>
              <td style="padding:4px 4px;font-weight:bold;vertical-align:top;">\${escapeHtml(dueDateText)}</td>
            </tr>
          </table>

          <!-- Payment Instructions (Premium Bank on DN ONLY / Opex Bank on CN ONLY) & Signature Block -->
          <table style="width:100%;border-collapse:collapse;margin-top:16px;background:transparent !important;">
            <tr>
              <td style="width:58%;vertical-align:top;padding-right:16px;font-size:10px;line-height:1.45;">
                <div>Payment by Cheque / Giro should be made with crossed cheque in the name of <strong>\${escapeHtml(companyLegal)}</strong> and to be deemed valid, when it had been cleared. Payment or by transfer (\${escapeHtml(activeBankLabel)}):</div>
                <div style="margin-top:5px;font-weight:bold;">IDR A/C no. \${escapeHtml(activeBankIdr)} - USD A/C no. \${escapeHtml(activeBankUsd)}</div>
                <div style="font-weight:bold;">\${escapeHtml(activeBankName)}</div>
              </td>
              <td style="width:42%;vertical-align:top;text-align:center;font-size:11px;">
                <div>Jakarta, \${escapeHtml(issuedDateJakarta)}</div>
                <div style="margin-top:2px;">Signed for and on behalf of</div>
                <div style="font-weight:bold;margin-top:2px;">\${escapeHtml(companyLegal)}</div>
                <div style="height:56px;"></div>
                <div style="display:inline-block;border-top:1px solid #111827;padding-top:3px;min-width:170px;">Authorized Signatory</div>
              </td>
            </tr>
          </table>
        </div>
        <div class="print-inline-footer">\${footerHtml}</div>
      </div></div>
      <script>window.onload=function(){window.print();};</script>
      </body></html>\`;

    const w = window.open('', '_blank', 'width=860,height=780');
    if (!w) {
      showToast('Pop-up blocked by browser. Please allow pop-ups to print DN/CN.', 'error');
      return;
    }
    w.document.write(html);
    w.document.close();
    showToast(note.is_reprint ? \`\${docTitleEn} \${note.note_number} printed (REPRINT #\${note.reprint_number}).\` : \`\${docTitleEn} \${note.note_number} printed (Original).\`);
    if (typeof onAfterPrint === 'function') await onAfterPrint();
  } catch (err) {
    showToast(\`[\${err.code}] \${err.message}\`, 'error');
  }
}`;

  code = code.slice(0, pbnStart) + newPrintBillingNoteFn + code.slice(pbnEnd);

  // Safety checks before writing
  const checks = [
    'function openClosingPrintModal',
    'function buildFullSlipDocumentHtml',
    'btn-inv-policy-reg-history',
    'id="bankOpexName"',
    'id="bankOpexAccountIdr"',
    'id="bankOpexAccountUsd"',
    'Bank Premium',
    'dn-cn-title-block" style="text-align:center;',
    'resolveInstallmentRemark',
    'activeBankLabel',
    'print-page-frame',
    'print-page-header-fixed',
    '>Insured Name</td>',
  ];
  for (const chk of checks) {
    if (!code.includes(chk)) {
      console.error('ERROR: Post-patch safety check failed for:', chk);
      process.exit(1);
    }
  }

  writeWithBackup(appPath, original, usesCrlf, code);
  console.log(`SUCCESS: Applied v2.13 to frontend/js/app.js (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v213).`);
}

// Immediately verify key test files explicitly (Node v24 Windows-safe)
const verifyTests = [
  path.join('tests', 'unit', 'dn_cn_bank_opex_remark_v213.test.js'),
  path.join('tests', 'unit', 'dn_cn_bilingual_v212.test.js'),
  path.join('tests', 'unit', 'invoice_insured_qq_lob_v167.test.js'),
  path.join('tests', 'unit', 'per_page_header_footer_letterhead_v176.test.js'),
  path.join('tests', 'unit', 'invoice_tables_v211.test.js'),
].filter((p) => fs.existsSync(path.join(cwd, p)));

if (verifyTests.length > 0) {
  console.log('\nVerifying v2.13 & related Invoice/DN/CN unit tests...');
  const res = spawnSync(process.execPath, ['--test', ...verifyTests], {
    cwd,
    stdio: 'inherit',
  });
  process.exit(res.status ?? 0);
}
