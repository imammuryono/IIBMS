/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.14.1:
 * Fixes the v2.14 Company Profile Bank Name regex miss (works regardless of label `for` or input `id`/`name`),
 * and applies the exact DN/CN Premium table border design from `image_a2b49f.png` / `DN_2.pdf`:
 *
 * 1. Master -> Company Profile (frontend/js/app.js & backend/modules/master/master.service.js):
 *    - Adds "BANK PREMIUM (DEBIT NOTE / DN)" section header above Bank Name (matching "BANK OPEX (CREDIT NOTE / CN)").
 *    - Removes the legacy standalone Bank Account input (777777777) regardless of its element ID (`bankAccount`,
 *      `compBankAccount`, etc.) and guards any JS references to it.
 *    - Syncs `bank_account = bank_account_idr` on save so DN always reads the Bank Premium IDR/USD accounts.
 * 2. Master -> Company Profile -> Company Entities List table:
 *    - Adds "No." column on the far left + "Bank Premium (DN)" and "Bank Opex (CN)" columns.
 * 3. DN & CN Printout (`printBillingNoteDocument`):
 *    - Tightened centered title block (DEBIT NOTE / NOTA DEBET / DN No. / CLOSING YEAR and CREDIT NOTE / NOTA KREDIT).
 *    - Exact bordered Premium/Description table matching `image_a2b49f.png` / `DN_2.pdf`:
 *      * Full outer border (`1px solid #111827`), continuous vertical center divider (`70% / 30%`)
 *      * Centered underlined headers: `DESCRIPTION` / `URAIAN` and `AMOUNT (IDR)` / `JUMLAH`
 *      * No horizontal dividers between line items, generous bottom spacer row before `DUE TO US`
 *      * Solid top & bottom border on `DUE TO US` row with bold right-aligned total
 *      * 100% transparent background over `letterhead.png`
 *    - DN Remark displays full Installment details (label, due date, and premium amount) from Tab Installment.
 *    - Centered bordered payment instruction box without "(Bank Premium)" / "(Bank Opex)" text.
 *    - DN connects strictly to Bank Premium (IDR/USD); CN connects strictly to Bank Opex (IDR/USD).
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
  const backupPath = `${filePath}.bak.v2141`;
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

  const oldBankAccLine = /bank_account:\s*payload\.bank_account\s*\?\s*String\(payload\.bank_account\)\.trim\(\)\s*:\s*null,/;
  const newBankAccLine = "bank_account: String(payload.bank_account_idr || payload.bank_account || '').trim() || null,";
  if (oldBankAccLine.test(code)) {
    code = code.replace(oldBankAccLine, newBankAccLine);
    writeWithBackup(masterSvcPath, original, usesCrlf, code);
    console.log('SUCCESS: Synced bank_account with bank_account_idr in backend/modules/master/master.service.js.');
  }
}

// ============================================================================
// PART B: BACKEND UNDERWRITING — backend/modules/underwriting/quotation_slip.service.js
// ============================================================================
const qsPath = path.join(cwd, 'backend', 'modules', 'underwriting', 'quotation_slip.service.js');
{
  const { original, usesCrlf, text } = readNormalized(qsPath);
  let code = text;
  let changed = false;

  const oldAssignIdr = "rows[0].company_bank_account_idr = bankRow.bank_account_idr || bankRow.bank_account || '7032278285';";
  const newAssignIdr = "rows[0].company_bank_account_idr = String(bankRow.bank_account_idr || '').trim() || String(bankRow.bank_account || '').trim() || '7032278285';";
  const oldAssignUsd = "rows[0].company_bank_account_usd = bankRow.bank_account_usd || '7034944827';";
  const newAssignUsd = "rows[0].company_bank_account_usd = String(bankRow.bank_account_usd || '').trim() || '7034944827';";

  if (code.includes(oldAssignIdr)) { code = code.replace(oldAssignIdr, newAssignIdr); changed = true; }
  if (code.includes(oldAssignUsd)) { code = code.replace(oldAssignUsd, newAssignUsd); changed = true; }
  if (changed) {
    writeWithBackup(qsPath, original, usesCrlf, code);
    console.log('SUCCESS: Hardened Bank Premium IDR/USD resolution in backend/modules/underwriting/quotation_slip.service.js.');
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
  // C1 & C2. Master -> Company Profile Form + Company Entities List
  // --------------------------------------------------------------------------
  {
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

    // 1a. Resiliently locate the Bank Name field div (supports any label/id/name)
    if (!compBlock.includes('Bank Premium (Debit Note / DN)')) {
      const bankPremiumHeader = `<div class="col-span-full border-t border-slate-200 pt-3 mt-1">
              <div class="text-xs font-bold uppercase tracking-wide text-blue-800"><i class="fas fa-university mr-1.5"></i>Bank Premium (Debit Note / DN)</div>
            </div>
            `;

      // Strategy 1: find <div> containing <label>Bank</label> or <input id="...bank...name..."> or name="bank_name"
      const bankDivCandidates = [
        /<div[^>]*>\s*<label[^>]*>\s*Bank(?:\s+Name|\s+Premium\s*\(Bank Name\))?\s*<\/label>\s*<input\b[^>]*>\s*<\/div>/i,
        /<div[^>]*>\s*<label[^>]*>[^<]*Bank[^<]*<\/label>\s*<input\b[^>]*?(?:id="[^"]*bank[^"]*name[^"]*"|name="bank_name")[^>]*>\s*<\/div>/i,
      ];

      let insertedHeader = false;
      for (const re of bankDivCandidates) {
        if (re.test(compBlock)) {
          compBlock = compBlock.replace(re, (m) => {
            const relabeled = m.replace(/(<label[^>]*>)[^<]*(<\/label>)/i, '$1Bank Premium (Bank Name)$2');
            return bankPremiumHeader + relabeled;
          });
          insertedHeader = true;
          break;
        }
      }

      // Strategy 2: fallback — insert directly before the <div> containing #bankAccountIdr
      if (!insertedHeader) {
        const idrDivIdx = compBlock.lastIndexOf('<div', compBlock.indexOf('id="bankAccountIdr"'));
        if (idrDivIdx !== -1) {
          compBlock = compBlock.slice(0, idrDivIdx) + bankPremiumHeader + compBlock.slice(idrDivIdx);
          insertedHeader = true;
        }
      }

      if (!insertedHeader) {
        console.error('ERROR: Could not locate Bank Name or #bankAccountIdr in Company Profile form.');
        process.exit(1);
      }
    }

    // 1b. Detect & remove legacy standalone Bank Account input div (regardless of its ID: bankAccount, compBankAccount, etc.)
    const legacyBankAccDivRe = /\n?[ \t]*<div[^>]*>\s*<label[^>]*>[^<]*(?:Bank Account|Default Account)[^<]*<\/label>\s*<input\b[^>]*?(?:id="(?!bankAccountIdr|bankAccountUsd|bankOpexAccountIdr|bankOpexAccountUsd)([^"]*bank[^"]*acc[^"]*)"|name="bank_account")[^>]*>\s*<\/div>/gi;
    const removedIds = new Set(['bankAccount']);
    compBlock = compBlock.replace(legacyBankAccDivRe, (match, capturedId) => {
      if (capturedId) removedIds.add(capturedId);
      const idAttr = match.match(/\bid="([^"]+)"/i);
      if (idAttr && !['bankAccountIdr', 'bankAccountUsd', 'bankOpexAccountIdr', 'bankOpexAccountUsd'].includes(idAttr[1])) {
        removedIds.add(idAttr[1]);
      }
      return '';
    });

    // Guard JS references to any removed legacy Bank Account element ID
    for (const rid of removedIds) {
      const escId = rid.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      compBlock = compBlock.replace(
        new RegExp(`document\\.getElementById\\('${escId}'\\)\\.value\\s*=\\s*([^;]+);`, 'g'),
        `const _legacyBankEl = document.getElementById('${rid}'); if (_legacyBankEl) _legacyBankEl.value = $1;`
      );
      compBlock = compBlock.replace(
        new RegExp(`bank_account:\\s*document\\.getElementById\\('${escId}'\\)\\.value\\.trim\\(\\),`, 'g'),
        "bank_account: (document.getElementById('bankAccountIdr')?.value || '').trim(),"
      );
      compBlock = compBlock.replace(
        new RegExp(`bank_account_idr:\\s*\\(document\\.getElementById\\('bankAccountIdr'\\)\\?\\.value\\s*\\|\\|\\s*document\\.getElementById\\('${escId}'\\)\\?\\.value\\s*\\|\\|\\s*''\\)\\.trim\\(\\),`, 'g'),
        "bank_account_idr: (document.getElementById('bankAccountIdr')?.value || '').trim(),"
      );
    }

    // 2. Company Entities List table: add "No." column on far left + Bank Premium & Bank Opex columns
    if (!compBlock.includes('v214-company-entities-table')) {
      const tblStart = compBlock.indexOf('<table ');
      const tblEnd = compBlock.indexOf('</table>', tblStart);
      if (tblStart !== -1 && tblEnd !== -1) {
        const oldTbl = compBlock.slice(tblStart, tblEnd + 8);
        const mapMatch = oldTbl.match(/\$\{([a-zA-Z_$][\w$]*)\.length\s*===\s*0/);
        const arrVar = mapMatch ? mapMatch[1] : 'rows';
        const editBtnMatch = oldTbl.match(/class="([^"]*btn-edit[^"]*)"/);
        const editDataMatch = oldTbl.match(/(data-edit-[a-z-]+)="[^"]*"/);
        const delBtnMatch = oldTbl.match(/class="([^"]*btn-del[^"]*)"/);
        const delDataMatch = oldTbl.match(/(data-del-[a-z-]+)="[^"]*"/);
        const restBtnMatch = oldTbl.match(/class="([^"]*btn-restore[^"]*)"/);
        const restDataMatch = oldTbl.match(/(data-restore-[a-z-]+)="[^"]*"/);

        const editAttr = editDataMatch ? editDataMatch[1] : 'data-edit-company';
        const editCls = editBtnMatch ? editBtnMatch[1] : 'btn-edit-company text-blue-700 hover:underline font-semibold';
        const delAttr = delDataMatch ? delDataMatch[1] : 'data-del-company';
        const delCls = delBtnMatch ? delBtnMatch[1] : 'btn-del-company text-red-600 hover:underline font-semibold';
        const restAttr = restDataMatch ? restDataMatch[1] : 'data-restore-company';
        const restCls = restBtnMatch ? restBtnMatch[1] : 'btn-restore-company text-emerald-700 hover:underline font-semibold';

        const newEntitiesTbl = `<table class="min-w-full divide-y divide-gray-200 text-xs v214-company-entities-table" id="companyEntitiesTable">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-3 py-3 text-left font-semibold text-gray-500 uppercase whitespace-nowrap w-12">No.</th>
              <th class="px-3 py-3 text-left font-semibold text-gray-500 uppercase whitespace-nowrap">Code</th>
              <th class="px-3 py-3 text-left font-semibold text-gray-500 uppercase min-w-[170px]">Company Name</th>
              <th class="px-3 py-3 text-left font-semibold text-gray-500 uppercase min-w-[200px]">Bank Premium (DN)</th>
              <th class="px-3 py-3 text-left font-semibold text-gray-500 uppercase min-w-[200px]">Bank Opex (CN)</th>
              <th class="px-3 py-3 text-left font-semibold text-gray-500 uppercase whitespace-nowrap">Status</th>
              <th class="px-3 py-3 text-left font-semibold text-gray-500 uppercase whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200">
            \${${arrVar}.length === 0 ? \`<tr><td colspan="7" class="px-4 py-6 text-center text-gray-400">No company entities recorded yet.</td></tr>\` : ${arrVar}.map((c, idx) => {
              const isAct = Number(c.is_active) === 1;
              const premBank = String(c.bank_name || '-').trim() || '-';
              const premIdr = String(c.bank_account_idr || c.bank_account || '-').trim() || '-';
              const premUsd = String(c.bank_account_usd || '-').trim() || '-';
              const opexBank = String(c.bank_opex_name || '-').trim() || '-';
              const opexIdr = String(c.bank_opex_account_idr || '-').trim() || '-';
              const opexUsd = String(c.bank_opex_account_usd || '-').trim() || '-';
              return \`
              <tr class="hover:bg-slate-50 \${!isAct ? 'opacity-60 bg-red-50/30' : ''}">
                <td class="px-3 py-3 text-slate-500 tabular-nums whitespace-nowrap align-top">\${idx + 1}</td>
                <td class="px-3 py-3 font-mono font-bold text-blue-900 whitespace-nowrap align-top">\${escapeHtml(c.code || '-')}</td>
                <td class="px-3 py-3 align-top">
                  <div class="font-semibold text-slate-800">\${escapeHtml(c.legal_name || c.name || '-')}</div>
                  \${c.email ? \`<div class="text-[11px] text-slate-500">\${escapeHtml(c.email)}</div>\` : ''}
                </td>
                <td class="px-3 py-3 align-top">
                  <div class="font-semibold text-blue-900">\${escapeHtml(premBank)}</div>
                  <div class="font-mono text-[11px] text-slate-600">IDR: \${escapeHtml(premIdr)}</div>
                  <div class="font-mono text-[11px] text-slate-600">USD: \${escapeHtml(premUsd)}</div>
                </td>
                <td class="px-3 py-3 align-top">
                  <div class="font-semibold text-indigo-900">\${escapeHtml(opexBank)}</div>
                  <div class="font-mono text-[11px] text-slate-600">IDR: \${escapeHtml(opexIdr)}</div>
                  <div class="font-mono text-[11px] text-slate-600">USD: \${escapeHtml(opexUsd)}</div>
                </td>
                <td class="px-3 py-3 whitespace-nowrap align-top">\${renderStatusBadge(isAct ? 'ACTIVE' : 'DELETED')}</td>
                <td class="px-3 py-3 whitespace-nowrap align-top space-x-2">
                  <button type="button" ${editAttr}="\${c.id}" class="${editCls}">Edit</button>
                  \${isAct ? \`
                    <button type="button" ${delAttr}="\${c.id}" class="${delCls}">Delete</button>
                  \` : \`
                    <button type="button" ${restAttr}="\${c.id}" class="${restCls}">Restore</button>
                  \`}
                </td>
              </tr>
              \`;
            }).join('')}
          </tbody>
        </table>`;

        compBlock = compBlock.slice(0, tblStart) + newEntitiesTbl + compBlock.slice(tblEnd + 8);
      }
    }

    code = code.slice(0, compFnStart) + compBlock + code.slice(compFnEnd);
    console.log('SUCCESS: Updated Company Profile (BANK PREMIUM header, legacy Bank Account removed) & Company Entities List (No. + Bank Premium/Opex).');
  }

  // --------------------------------------------------------------------------
  // C3. DN & CN Printout (`printBillingNoteDocument`):
  //   - Tightened centered title block (DN & CN)
  //   - Exact bordered DESCRIPTION/URAIAN | AMOUNT/JUMLAH table matching image_a2b49f.png / DN_2.pdf
  //   - DN Remark with Installment label + Due Date + Premium Amount per row
  //   - Centered bordered payment instruction box without "(Bank Premium)" / "(Bank Opex)"
  //   - DN strictly reads Bank Premium (IDR/USD); CN strictly reads Bank Opex (IDR/USD)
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

    // v2.14: DN Remark shows Installment label, Due Date, and Premium Amount per installment from Tab Installment
    let remarkHtml = '-';
    const resolveInstallmentRemark = () => {
      try {
        const inst = typeof note.installments_json === 'string'
          ? JSON.parse(note.installments_json || '[]')
          : (Array.isArray(note.installments_json) ? note.installments_json : []);
        if (Array.isArray(inst) && inst.length > 0) {
          const lines = inst.map((row, idx) => {
            const rawLbl = String(row?.label || row?.installment_label || row?.description || row?.note || row?.name || '').trim();
            const lbl = rawLbl || (inst.length === 1 ? 'Installment 100% premium' : \`Installment #\${idx + 1}\`);
            const dueStr = row?.due_date ? fmtMonDayYear(row.due_date) : '-';
            const amtNum = Number(row?.amount ?? 0);
            const amtStr = \`\${curr} \${formatEnglishDecimal(amtNum)}\`;
            return \`<div>\${escapeHtml(lbl)} &mdash; Due: <strong>\${escapeHtml(dueStr)}</strong> &mdash; <span style="font-family:'Courier New',monospace;">\${escapeHtml(amtStr)}</span></div>\`;
          }).filter(Boolean);
          if (lines.length > 0) return lines.join('');
        }
      } catch {}
      return '-';
    };

    if (isDn) {
      remarkHtml = resolveInstallmentRemark();
    } else {
      let cnRemark = '-';
      try {
        const vb = typeof note.vehicle_breakdown_json === 'string'
          ? JSON.parse(note.vehicle_breakdown_json || '[]')
          : (Array.isArray(note.vehicle_breakdown_json) ? note.vehicle_breakdown_json : []);
        if (Array.isArray(vb) && vb.length > 0) {
          const labels = vb.map((v) => [v.brand || v.merk || '', v.model || v.type || v.object_name || v.description || ''].filter(Boolean).join(' ').trim()).filter(Boolean);
          if (labels.length > 0) cnRemark = labels.slice(0, 3).join(', ') + (labels.length > 3 ? \` (+\${labels.length - 3} more)\` : '');
        }
      } catch {}
      if (cnRemark === '-' && note.risk_address) {
        cnRemark = String(note.risk_address).slice(0, 120);
      }
      remarkHtml = escapeHtml(cnRemark);
    }

    const dueDateRaw = isDn ? (note.wpc_client || note.inception_date) : (note.wpc_insurance || note.inception_date);
    const dueDateText = dueDateRaw ? fmtMonDayYear(dueDateRaw) : '-';

    // DN connects strictly to Bank Premium (IDR/USD); CN connects strictly to Bank Opex (IDR/USD)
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

    // Exact bordered Premium/Description rows matching image_a2b49f.png & DN_2.pdf
    const itemCellLeft = 'padding:3px 8px;border-right:1px solid #111827;background:transparent !important;';
    const itemCellRight = "padding:3px 8px;text-align:right;font-family:'Courier New',monospace;background:transparent !important;";
    const spacerRowHtml = \`
        <tr style="height:36px;">
          <td style="\${itemCellLeft}">&nbsp;</td>
          <td style="\${itemCellRight}">&nbsp;</td>
        </tr>\`;

    const calcRows = isDn
      ? \`
        <tr>
          <td style="\${itemCellLeft}padding-top:6px;">PREMIUM</td>
          <td style="\${itemCellRight}padding-top:6px;">\${formatEnglishDecimal(gross)}</td>
        </tr>
        \${discAmt > 0 ? \`
        <tr>
          <td style="\${itemCellLeft}">DISCOUNT (\${formatEnglishDecimal(discPct)}%)</td>
          <td style="\${itemCellRight}">(\${formatEnglishDecimal(discAmt)})</td>
        </tr>\` : ''}
        <tr>
          <td style="\${itemCellLeft}">POLICY COST</td>
          <td style="\${itemCellRight}">\${formatEnglishDecimal(polFee)}</td>
        </tr>
        <tr>
          <td style="\${itemCellLeft}">STAMP DUTY</td>
          <td style="\${itemCellRight}">\${formatEnglishDecimal(stamp)}</td>
        </tr>
        \${spacerRowHtml}
        <tr style="font-weight:bold;">
          <td style="padding:5px 8px;border-top:1px solid #111827;border-right:1px solid #111827;background:transparent !important;">DUE TO US</td>
          <td style="padding:5px 8px;border-top:1px solid #111827;text-align:right;font-family:'Courier New',monospace;background:transparent !important;">\${formatEnglishDecimal(totalAmt)}</td>
        </tr>
      \`
      : \`
        <tr>
          <td style="\${itemCellLeft}padding-top:6px;">PREMIUM</td>
          <td style="\${itemCellRight}padding-top:6px;">\${formatEnglishDecimal(gross)}</td>
        </tr>
        \${discAmt > 0 ? \`
        <tr>
          <td style="\${itemCellLeft}">DISCOUNT (\${formatEnglishDecimal(discPct)}%)</td>
          <td style="\${itemCellRight}">(\${formatEnglishDecimal(discAmt)})</td>
        </tr>\` : ''}
        <tr>
          <td style="\${itemCellLeft}">BROKERAGE (\${formatEnglishDecimal(brokPct)}%)</td>
          <td style="\${itemCellRight}">\${formatEnglishDecimal(brokAmt)}</td>
        </tr>
        <tr>
          <td style="\${itemCellLeft}">WHT / PPh</td>
          <td style="\${itemCellRight}">(\${formatEnglishDecimal(whtAmt)})</td>
        </tr>
        <tr>
          <td style="\${itemCellLeft}">VAT / PPN</td>
          <td style="\${itemCellRight}">\${formatEnglishDecimal(vatAmt)}</td>
        </tr>
        \${spacerRowHtml}
        <tr style="font-weight:bold;">
          <td style="padding:5px 8px;border-top:1px solid #111827;border-right:1px solid #111827;background:transparent !important;">DUE TO US</td>
          <td style="padding:5px 8px;border-top:1px solid #111827;text-align:right;font-family:'Courier New',monospace;background:transparent !important;">\${formatEnglishDecimal(totalAmt)}</td>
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

          <!-- Centered Tight-Spaced Bilingual Document Title (DN & CN) -->
          <div class="dn-cn-title-block" style="text-align:center;margin-bottom:10px;line-height:1.12;">
            <div style="font-size:17px;font-weight:bold;letter-spacing:0.5px;margin:0;">\${escapeHtml(docTitleEn)}</div>
            <div style="font-size:11.5px;font-style:italic;color:#374151;margin:1px 0 2px 0;">\${escapeHtml(docTitleId)}</div>
            <div style="font-size:12px;font-weight:bold;font-family:'Courier New',monospace;margin:0;">\${escapeHtml(note.note_number)}</div>
            <div style="font-size:10.5px;font-weight:bold;margin:1px 0 0 0;">CLOSING YEAR: \${escapeHtml(closingYear)}</div>
          </div>

          <!-- Recipient Block: To / Kepada -->
          <table style="width:100%;border-collapse:collapse;margin-bottom:12px;background:transparent !important;">
            <tr>
              <td style="width:100%;vertical-align:top;">
                <div style="font-weight:bold;font-size:11px;">To <span class="bi-sub">Kepada</span></div>
                <div style="margin-top:3px;font-weight:bold;font-size:12px;">\${escapeHtml(recipientName)}</div>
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

          <!-- Exact Bordered Transparent Amount Table (matching image_a2b49f.png & DN_2.pdf) -->
          <table class="dn-cn-premium-table" style="width:100%;border-collapse:collapse;border:1px solid #111827;margin-bottom:14px;background:transparent !important;">
            <thead>
              <tr>
                <th style="width:70%;padding:6px 8px;border-bottom:1px solid #111827;border-right:1px solid #111827;text-align:center;font-size:11px;font-weight:normal;background:transparent !important;">
                  <div style="text-decoration:underline;font-weight:bold;">DESCRIPTION</div>
                  <div style="font-size:10.5px;margin-top:2px;">URAIAN</div>
                </th>
                <th style="width:30%;padding:6px 8px;border-bottom:1px solid #111827;text-align:center;font-size:11px;font-weight:normal;background:transparent !important;">
                  <div style="text-decoration:underline;font-weight:bold;">AMOUNT (\${escapeHtml(curr)})</div>
                  <div style="font-size:10.5px;margin-top:2px;">JUMLAH</div>
                </th>
              </tr>
            </thead>
            <tbody>\${calcRows}</tbody>
          </table>

          <!-- Bilingual Quotation Num / Remark (Installment Details on DN) / Due Date -->
          <table style="width:100%;border-collapse:collapse;margin-bottom:16px;background:transparent !important;">
            <tr>
              <td style="width:24%;padding:4px 4px;font-weight:bold;vertical-align:top;">Quotation Num<span class="bi-sub">No. Quotation</span></td>
              <td style="width:2%;padding:4px 2px;vertical-align:top;">:</td>
              <td style="padding:4px 4px;vertical-align:top;">\${escapeHtml(note.reg_no || '-')}</td>
            </tr>
            <tr>
              <td style="padding:4px 4px;font-weight:bold;vertical-align:top;">Remark<span class="bi-sub">Catatan</span></td>
              <td style="padding:4px 2px;vertical-align:top;">:</td>
              <td style="padding:4px 4px;vertical-align:top;">\${remarkHtml}</td>
            </tr>
            <tr>
              <td style="padding:4px 4px;font-weight:bold;vertical-align:top;">Due Date<span class="bi-sub">Jatuh Tempo</span></td>
              <td style="padding:4px 2px;vertical-align:top;">:</td>
              <td style="padding:4px 4px;font-weight:bold;vertical-align:top;">\${escapeHtml(dueDateText)}</td>
            </tr>
          </table>

          <!-- Centered Bordered Payment Instruction Box (No Bank Type Suffix) & Signature Block -->
          <table style="width:100%;border-collapse:collapse;margin-top:14px;background:transparent !important;">
            <tr>
              <td style="width:58%;vertical-align:top;padding-right:16px;">
                <div class="dn-cn-payment-box" data-bank-type="\${escapeHtml(activeBankLabel)}" style="border:1px solid #111827;padding:8px 12px;text-align:center;font-size:10px;line-height:1.45;background:transparent !important;">
                  <div>Payment by Cheque / Giro should be made with crossed cheque in the name of <strong>\${escapeHtml(companyLegal)}</strong> and to be deemed valid, when it had been cleared. Payment or by transfer:</div>
                  <div style="margin-top:5px;font-weight:bold;">IDR A/C no. \${escapeHtml(activeBankIdr)} - USD A/C no. \${escapeHtml(activeBankUsd)}</div>
                  <div style="font-weight:bold;">\${escapeHtml(activeBankName)}</div>
                </div>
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
    'Bank Premium (Debit Note / DN)',
    'v214-company-entities-table',
    'dn-cn-premium-table',
    'dn-cn-payment-box',
    'border:1px solid #111827;padding:8px 12px;text-align:center;',
    'line-height:1.12;',
    'function openClosingPrintModal',
    'function buildFullSlipDocumentHtml',
    'print-page-frame',
    '>Insured Name</td>',
  ];
  for (const chk of checks) {
    if (!code.includes(chk)) {
      console.error('ERROR: Post-patch safety check failed for:', chk);
      process.exit(1);
    }
  }

  writeWithBackup(appPath, original, usesCrlf, code);
  console.log(`SUCCESS: Applied v2.14.1 to frontend/js/app.js (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v2141).`);
}

// Immediately verify key test files explicitly (Node v24 Windows-safe)
const verifyTests = [
  path.join('tests', 'unit', 'company_bank_dn_box_v214.test.js'),
  path.join('tests', 'unit', 'dn_cn_bank_opex_remark_v213.test.js'),
  path.join('tests', 'unit', 'dn_cn_bilingual_v212.test.js'),
  path.join('tests', 'unit', 'invoice_insured_qq_lob_v167.test.js'),
  path.join('tests', 'unit', 'per_page_header_footer_letterhead_v176.test.js'),
].filter((p) => fs.existsSync(path.join(cwd, p)));

if (verifyTests.length > 0) {
  console.log('\nVerifying v2.14.1 & related Company Profile / DN / CN unit tests...');
  const res = spawnSync(process.execPath, ['--test', ...verifyTests], {
    cwd,
    stdio: 'inherit',
  });
  process.exit(res.status ?? 0);
}
