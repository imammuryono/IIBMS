/**
 * Surgical, CRLF/LF-safe, idempotent recovery & patcher for IIBMS v2.12.2:
 *
 * Root cause of the 11 failing tests in v2.12.1:
 * - v2.12.1 replaced from `async function printBillingNoteDocument(` to
 *   `function openHistoricalSlipWindow(`, which accidentally overwrote the helper functions
 *   located between them (`openClosingPrintModal`, `resolveSlipWording`, `buildFullSlipDocumentHtml`).
 * - In addition, the new bilingual `printBillingNoteDocument()` omitted the v1.76
 *   `print-page-header-fixed` / `print-page-footer-fixed` layers and wrapped `Insured Name`
 *   with a `<span>` inside the same `<td>`, which broke `v167` (`>Insured Name</td>`) and `v176`.
 *
 * What this v2.12.2 script does:
 * 1. Automatically restores `frontend/js/app.js` from `frontend/js/app.js.bak.v2121`
 *    (if `buildFullSlipDocumentHtml` or `openClosingPrintModal` is missing) so 100% of
 *    existing Slip/Closing/Wording functions are recovered cleanly.
 * 2. Adds `#bankAccountIdr` & `#bankAccountUsd` to Master -> Company Profile.
 * 3. Uses a JS brace-matching parser (`findFunctionEnd`) to replace ONLY
 *    `async function printBillingNoteDocument(...) { ... }`, never touching any neighboring function.
 * 4. Preserves v1.75/v1.76 `print-letterhead-page-bg`, `print-page-header-fixed`,
 *    `print-page-footer-fixed`, `print-inline-header`, `print-inline-footer`, `repeat-y`,
 *    and v1.67 `>Insured Name</td>` (with italic `Tertanggung` directly underneath via `rowspan="2"`),
 *    while rendering the full bilingual DN.pdf layout with `background: transparent !important`.
 * 5. Verifies all critical symbols remain intact and runs the full test suite immediately.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const cwd = process.cwd();
const appJsPath = path.join(cwd, 'frontend', 'js', 'app.js');
const bakV2121Path = path.join(cwd, 'frontend', 'js', 'app.js.bak.v2121');

if (!fs.existsSync(appJsPath)) {
  console.error('ERROR: frontend/js/app.js not found at', appJsPath);
  process.exit(1);
}

// Step 1: Recover pristine app.js from .bak.v2121 if v2.12.1 removed neighboring functions
let rawCurrent = fs.readFileSync(appJsPath, 'utf8');
if (
  (!rawCurrent.includes('function buildFullSlipDocumentHtml') || !rawCurrent.includes('function openClosingPrintModal'))
  && fs.existsSync(bakV2121Path)
) {
  console.log('INFO: Restoring frontend/js/app.js from frontend/js/app.js.bak.v2121 to recover neighboring Slip/Closing functions...');
  rawCurrent = fs.readFileSync(bakV2121Path, 'utf8');
  fs.writeFileSync(appJsPath, rawCurrent, 'utf8');
}

const original = rawCurrent;
const usesCrlf = original.includes('\r\n');
let code = original.replace(/\r\n/g, '\n');

// Sanity check that neighboring functions exist before patching
for (const mustExist of ['function openClosingPrintModal', 'function buildFullSlipDocumentHtml', 'async function printBillingNoteDocument(']) {
  if (!code.includes(mustExist)) {
    console.error(`ERROR: Expected symbol "${mustExist}" is missing in frontend/js/app.js. Please restore from backup before running.`);
    process.exit(1);
  }
}

/**
 * Finds the exact end index (one past the closing `}`) of a JS function declaration
 * starting at `fnStartIdx`, properly skipping strings, template literals, and comments.
 */
function findFunctionEnd(source, fnStartIdx) {
  const braceStart = source.indexOf('{', fnStartIdx);
  if (braceStart === -1) return -1;
  let depth = 0;
  let i = braceStart;
  const len = source.length;
  let state = 'CODE'; // CODE | SQ | DQ | TPL | LINE_CMT | BLOCK_CMT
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
      if (ch === '*' && next === '/') {
        state = 'CODE';
        i += 2;
      } else {
        i += 1;
      }
      continue;
    }
    if (state === 'SQ' || state === 'DQ') {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if ((state === 'SQ' && ch === "'") || (state === 'DQ' && ch === '"')) {
        state = 'CODE';
      }
      i += 1;
      continue;
    }
    if (state === 'TPL') {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === '$' && next === '{') {
        tplBraceStack.push(depth);
        depth += 1;
        state = 'CODE';
        i += 2;
        continue;
      }
      if (ch === '`') {
        state = 'CODE';
      }
      i += 1;
      continue;
    }

    // state === 'CODE'
    if (ch === '/' && next === '/') {
      state = 'LINE_CMT';
      i += 2;
      continue;
    }
    if (ch === '/' && next === '*') {
      state = 'BLOCK_CMT';
      i += 2;
      continue;
    }
    if (ch === "'") {
      state = 'SQ';
      i += 1;
      continue;
    }
    if (ch === '"') {
      state = 'DQ';
      i += 1;
      continue;
    }
    if (ch === '`') {
      state = 'TPL';
      i += 1;
      continue;
    }
    if (ch === '{') {
      depth += 1;
      i += 1;
      continue;
    }
    if (ch === '}') {
      depth -= 1;
      if (tplBraceStack.length > 0 && depth === tplBraceStack[tplBraceStack.length - 1]) {
        tplBraceStack.pop();
        state = 'TPL';
        i += 1;
        continue;
      }
      if (depth === 0) {
        return i + 1;
      }
      i += 1;
      continue;
    }
    i += 1;
  }
  return -1;
}

// ============================================================================
// Step 2: Master -> Company Profile: Add #bankAccountIdr & #bankAccountUsd
// ============================================================================
if (!code.includes('id="bankAccountIdr"')) {
  const compApiIdx = code.indexOf("'/master/companies'");
  const compFnStart = compApiIdx !== -1
    ? code.lastIndexOf('async function ', compApiIdx)
    : code.search(/async function render\w*Company\w*\(/i);

  if (compFnStart === -1) {
    console.error('ERROR: Could not locate Company Profile view function in frontend/js/app.js');
    process.exit(1);
  }

  const nextFnIdx = code.indexOf('\nasync function ', compFnStart + 20);
  const compFnEnd = nextFnIdx !== -1 ? nextFnIdx : code.length;
  let compBlock = code.slice(compFnStart, compFnEnd);

  const idrUsdFieldsHtml = `
            <div>
              <label class="form-label" for="bankAccountIdr">Bank Account (IDR) — DN/CN</label>
              <input type="text" id="bankAccountIdr" name="bank_account_idr" class="form-input font-mono" placeholder="7032278285" />
            </div>
            <div>
              <label class="form-label" for="bankAccountUsd">Bank Account (USD) — DN/CN</label>
              <input type="text" id="bankAccountUsd" name="bank_account_usd" class="form-input font-mono" placeholder="7034944827" />
            </div>`;

  let detectedBankId = 'bankAccount';
  const bankInputMatch = compBlock.match(/<input\b[^>]*?(?:id="([^"]*bank[^"]*acc[^"]*)"|name="bank_account")[^>]*>/i);
  if (bankInputMatch) {
    const idAttr = bankInputMatch[0].match(/\bid="([^"]+)"/i);
    if (idAttr) detectedBankId = idAttr[1];

    const inputPos = compBlock.indexOf(bankInputMatch[0]);
    const closeDivPos = compBlock.indexOf('</div>', inputPos);
    if (closeDivPos !== -1) {
      compBlock = compBlock.slice(0, closeDivPos + 6) + idrUsdFieldsHtml + compBlock.slice(closeDivPos + 6);
    } else {
      compBlock = compBlock.slice(0, inputPos + bankInputMatch[0].length) + idrUsdFieldsHtml + compBlock.slice(inputPos + bankInputMatch[0].length);
    }
  } else {
    const formEndPos = compBlock.indexOf('</form>');
    if (formEndPos === -1) {
      console.error('ERROR: Could not locate Company Profile </form>.');
      process.exit(1);
    }
    compBlock = compBlock.slice(0, formEndPos) + `<div class="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">${idrUsdFieldsHtml}</div>\n` + compBlock.slice(formEndPos);
  }

  const escapedId = detectedBankId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const populateRe = new RegExp(`(document\\.getElementById\\('${escapedId}'\\)\\.value\\s*=\\s*([a-zA-Z_$][\\w$]*)\\.bank_account[^;]*;)`, 'g');
  compBlock = compBlock.replace(
    populateRe,
    `$1
      const idrEl = document.getElementById('bankAccountIdr');
      const usdEl = document.getElementById('bankAccountUsd');
      if (idrEl) idrEl.value = $2.bank_account_idr || $2.bank_account || '7032278285';
      if (usdEl) usdEl.value = $2.bank_account_usd || '7034944827';`
  );

  const payloadRe = /(bank_account:\s*[^\n,]+,)/g;
  compBlock = compBlock.replace(
    payloadRe,
    `$1
      bank_account_idr: (document.getElementById('bankAccountIdr')?.value || document.getElementById('${detectedBankId}')?.value || '').trim(),
      bank_account_usd: (document.getElementById('bankAccountUsd')?.value || '').trim(),`
  );

  code = code.slice(0, compFnStart) + compBlock + code.slice(compFnEnd);
  console.log(`SUCCESS: Added #bankAccountIdr & #bankAccountUsd to Master -> Company Profile (anchored to #${detectedBankId}).`);
}

// ============================================================================
// Step 3: Replace ONLY printBillingNoteDocument(...) using exact brace-matching
// ============================================================================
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

    let remarkText = '-';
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

    const dueDateRaw = isDn ? (note.wpc_client || note.inception_date) : (note.wpc_insurance || note.inception_date);
    const dueDateText = dueDateRaw ? fmtMonDayYear(dueDateRaw) : '-';

    const companyLegal = String(note.company_legal_name || note.company_name || 'PT. SINERGI ADI UTAMA').toUpperCase();
    const bankName = String(note.company_bank_name || 'Bank Syariah Mandiri Cabang BSD').trim();
    const bankAccIdr = String(note.company_bank_account_idr || note.company_bank_account || '7032278285').trim();
    const bankAccUsd = String(note.company_bank_account_usd || '7034944827').trim();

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
      <div class="print-doc-page-sheet dn-cn-print-doc" style="position:relative;z-index:1;max-width:794px;min-height:1123px;margin:0 auto;padding:34px 48px;box-sizing:border-box;background-color:#ffffff;background-image:url('\${lhUrl}');background-repeat:repeat-y;background-position:top center;background-size:100% 1123px;-webkit-print-color-adjust:exact;print-color-adjust:exact;display:flex;flex-direction:column;justify-content:space-between;">
        <div style="position:relative;z-index:1;">
          <div class="print-inline-header">\${headerHtml}</div>

          <!-- Top Bilingual Header: Left To/Kepada | Right DEBIT NOTE / NOTA DEBET -->
          <table style="width:100%;border-collapse:collapse;margin-bottom:16px;background:transparent !important;">
            <tr>
              <td style="width:56%;vertical-align:top;padding-right:16px;">
                <div style="font-weight:bold;font-size:11px;">To <span class="bi-sub">Kepada</span></div>
                <div style="margin-top:6px;font-weight:bold;font-size:12px;">\${escapeHtml(recipientName)}</div>
                \${recipientAddr ? \`<div style="margin-top:2px;font-size:11px;white-space:pre-line;">\${escapeHtml(recipientAddr)}</div>\` : ''}
              </td>
              <td style="width:44%;vertical-align:top;text-align:right;">
                <div style="font-size:18px;font-weight:bold;letter-spacing:0.6px;line-height:1.15;">\${escapeHtml(docTitleEn)}</div>
                <div style="font-size:12px;font-style:italic;color:#374151;margin-bottom:6px;">\${escapeHtml(docTitleId)}</div>
                <div style="font-size:12px;font-weight:bold;font-family:'Courier New',monospace;">\${escapeHtml(note.note_number)}</div>
                <div style="font-size:10.5px;font-weight:bold;margin-top:2px;">CLOSING YEAR: \${escapeHtml(closingYear)}</div>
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

          <!-- Payment Instructions & Signature Block -->
          <table style="width:100%;border-collapse:collapse;margin-top:16px;background:transparent !important;">
            <tr>
              <td style="width:58%;vertical-align:top;padding-right:16px;font-size:10px;line-height:1.45;">
                <div>Payment by Cheque / Giro should be made with crossed cheque in the name of <strong>\${escapeHtml(companyLegal)}</strong> and to be deemed valid, when it had been cleared. Payment or by transfer:</div>
                <div style="margin-top:5px;font-weight:bold;">IDR A/C no. \${escapeHtml(bankAccIdr)} - USD A/C no. \${escapeHtml(bankAccUsd)}</div>
                <div style="font-weight:bold;">\${escapeHtml(bankName)}</div>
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
      </div>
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

// Verify all preserved functions & v2.12 features before writing
const postChecks = [
  'function openClosingPrintModal',
  'function buildFullSlipDocumentHtml',
  'function resolveSlipWording',
  'id="bankAccountIdr"',
  'id="bankAccountUsd"',
  'NOTA DEBET',
  'NOTA KREDIT',
  'print-page-header-fixed',
  '>Insured Name</td>',
  'background: transparent !important;',
];
for (const chk of postChecks) {
  if (!code.includes(chk)) {
    console.error('ERROR: Post-patch safety check failed for:', chk);
    process.exit(1);
  }
}

const finalContent = usesCrlf ? code.replace(/\n/g, '\r\n') : code;
fs.writeFileSync(appJsPath, finalContent, 'utf8');
console.log(`SUCCESS: Recovered neighboring functions & applied exact brace-matched v2.12.2 patch to frontend/js/app.js (EOL: ${usesCrlf ? 'CRLF' : 'LF'}).`);

// Immediately verify the full test suite
console.log('\nRunning full unit test suite (npm test)...');
const res = spawnSync(process.execPath, ['--test', 'tests/unit'], {
  cwd,
  stdio: 'inherit',
});
process.exit(res.status ?? 0);
