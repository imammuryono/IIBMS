/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.12:
 * 1. Backend Master (backend/modules/master/master.service.js):
 *    - Adds optional bank_account_idr and bank_account_usd fields to Company Profile validation,
 *      createCompany, and updateCompany (backward compatible with existing bank_account & tests).
 * 2. Backend Underwriting (backend/modules/underwriting/quotation_slip.service.js):
 *    - Enriches recordBillingNotePrint() with Period (inception_date, expiry_date), Insurance Type
 *      (cob_name, sub_cob_name), Due Date (wpc_client, wpc_insurance), Risk Address, Remark source
 *      (vehicle_breakdown_json), Closing Year, and Company Profile Bank Accounts (bank_name,
 *      bank_account_idr, bank_account_usd) from `companies`.
 * 3. Frontend (frontend/js/app.js):
 *    - Adds Bank Account (IDR) (#bankAccountIdr) and Bank Account (USD) (#bankAccountUsd) fields
 *      to the Master -> Company Profile form (defaulting to 7032278285 & 7034944827 / Bank Syariah Mandiri Cabang BSD).
 *    - Redesigns printBillingNoteDocument() for both Debit Note (DN) and Credit Note (CN) to match
 *      the bilingual DN.pdf layout (DEBIT NOTE / NOTA DEBET, CREDIT NOTE / NOTA KREDIT, CLOSING YEAR,
 *      Policy Num/Polis, Period/Periode, Insured Name/Tertanggung + QQ, Insurance Type/Jenis,
 *      DESCRIPTION/URAIAN & AMOUNT/JUMLAH, DUE TO US, Quotation Num, Remark, Due Date,
 *      dynamic Company Profile IDR/USD bank instructions, and signature block).
 *    - Keeps header_kiri.png, header_kanan.png, footer_kanan.png, letterhead.png, and REMARK: REPRINT 8px,
 *      and enforces `background: transparent !important` on all DN/CN tables/cells so letterhead.png is never covered.
 */
const fs = require('node:fs');
const path = require('node:path');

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
  const backupPath = `${filePath}.bak.v212`;
  if (!fs.existsSync(backupPath)) {
    fs.writeFileSync(backupPath, original, 'utf8');
  }
  const finalContent = usesCrlf ? updatedText.replace(/\n/g, '\r\n') : updatedText;
  fs.writeFileSync(filePath, finalContent, 'utf8');
}

// ============================================================================
// PART A: BACKEND MASTER — backend/modules/master/master.service.js
// ============================================================================
const masterSvcPath = path.join(cwd, 'backend', 'modules', 'master', 'master.service.js');
{
  const { original, usesCrlf, text } = readNormalized(masterSvcPath);
  let code = text;

  if (!code.includes('bank_account_idr')) {
    // A1. Add bank_account_idr & bank_account_usd to validateCompanyPayload return object
    const bankAccPropRe = /(bank_account:\s*payload\.bank_account[^\n,]*,)/;
    if (bankAccPropRe.test(code)) {
      code = code.replace(
        bankAccPropRe,
        `$1
    bank_account_idr: String(payload.bank_account_idr || payload.bank_account || '').trim() || null,
    bank_account_usd: String(payload.bank_account_usd || '').trim() || null,`
      );
    }

    // A2. Persist bank_account_idr & bank_account_usd inside createCompany (safe post-insert update with ER_BAD_FIELD_ERROR fallback)
    const createCommitRe = /(async function createCompany[\s\S]*?const \[res\] = await conn\.query\([\s\S]*?\);)/;
    if (createCommitRe.test(code)) {
      code = code.replace(
        createCommitRe,
        `$1
    try {
      await conn.query(
        'UPDATE companies SET bank_account_idr = ?, bank_account_usd = ? WHERE id = ?',
        [clean.bank_account_idr || clean.bank_account || '7032278285', clean.bank_account_usd || '7034944827', res.insertId]
      );
    } catch (colErr) {
      if (!colErr || colErr.code !== 'ER_BAD_FIELD_ERROR') throw colErr;
    }`
      );
    }

    // A3. Persist bank_account_idr & bank_account_usd inside updateCompany (safe update with ER_BAD_FIELD_ERROR fallback)
    const updateCommitRe = /(async function updateCompany[\s\S]*?await conn\.query\(\s*`UPDATE companies[\s\S]*?WHERE id = \?`,[\s\S]*?\);)/;
    if (updateCommitRe.test(code)) {
      code = code.replace(
        updateCommitRe,
        `$1
    try {
      await conn.query(
        'UPDATE companies SET bank_account_idr = ?, bank_account_usd = ? WHERE id = ?',
        [clean.bank_account_idr || clean.bank_account || '7032278285', clean.bank_account_usd || '7034944827', id]
      );
    } catch (colErr) {
      if (!colErr || colErr.code !== 'ER_BAD_FIELD_ERROR') throw colErr;
    }`
      );
    }

    writeWithBackup(masterSvcPath, original, usesCrlf, code);
    console.log('SUCCESS: Updated backend/modules/master/master.service.js with bank_account_idr & bank_account_usd (v2.12)');
  } else {
    console.log('INFO: backend/modules/master/master.service.js already includes bank_account_idr.');
  }
}

// ============================================================================
// PART B: BACKEND UNDERWRITING — backend/modules/underwriting/quotation_slip.service.js
// ============================================================================
const qsPath = path.join(cwd, 'backend', 'modules', 'underwriting', 'quotation_slip.service.js');
{
  const { original, usesCrlf, text } = readNormalized(qsPath);
  let code = text;

  if (!code.includes('company_bank_account_idr')) {
    const fnStart = code.indexOf('async function recordBillingNotePrint(');
    if (fnStart === -1) {
      console.error('ERROR: Could not locate recordBillingNotePrint in quotation_slip.service.js');
      process.exit(1);
    }
    const selStart = code.indexOf('const [rows] = await conn.query(', fnStart);
    const selEnd = code.indexOf('if (rows.length === 0)', selStart);
    if (selStart === -1 || selEnd === -1) {
      console.error('ERROR: Could not locate SELECT block inside recordBillingNotePrint.');
      process.exit(1);
    }

    const enrichedSelect = `const [rows] = await conn.query(
      \`SELECT qbn.*,
              c.name AS client_name,
              c.address AS client_address,
              qr.client_qq AS client_qq,
              qr.address AS risk_address,
              qr.inception_date AS inception_date,
              qr.expiry_date AS expiry_date,
              qr.wpc_client AS wpc_client,
              qr.wpc_insurance AS wpc_insurance,
              qr.quotation_year AS quotation_year,
              qr.vehicle_breakdown_json AS vehicle_breakdown_json,
              l.name AS cob_name,
              l.code AS cob_code,
              sl.name AS sub_cob_name,
              sl.code AS sub_cob_code,
              comp.name AS company_name,
              comp.legal_name AS company_legal_name,
              comp.bank_name AS company_bank_name,
              comp.bank_account AS company_bank_account
       FROM quotation_billing_notes qbn
       LEFT JOIN customers c ON c.id = qbn.client_id
       LEFT JOIN quotation_records qr ON qr.id = qbn.quotation_record_id
       LEFT JOIN lines_of_business l ON l.id = qr.cob_id
       LEFT JOIN sub_lines_of_business sl ON sl.id = qr.sub_cob_id
       LEFT JOIN companies comp ON comp.id = qbn.company_id
       WHERE qbn.company_id = ? AND qbn.id = ? FOR UPDATE\`,
      [companyId, noteId]
    );
    if (rows.length > 0) {
      try {
        const [[bankRow]] = await conn.query(
          'SELECT bank_account_idr, bank_account_usd, bank_name, bank_account FROM companies WHERE id = ? LIMIT 1',
          [companyId]
        );
        if (bankRow) {
          rows[0].company_bank_account_idr = bankRow.bank_account_idr || bankRow.bank_account || '7032278285';
          rows[0].company_bank_account_usd = bankRow.bank_account_usd || '7034944827';
          if (bankRow.bank_name) rows[0].company_bank_name = bankRow.bank_name;
        }
      } catch {
        rows[0].company_bank_account_idr = rows[0].company_bank_account || '7032278285';
        rows[0].company_bank_account_usd = '7034944827';
      }
      try {
        if (rows[0].insurer_name) {
          const [[insRow]] = await conn.query(
            'SELECT address FROM insurance_companies WHERE company_id = ? AND name = ? LIMIT 1',
            [companyId, rows[0].insurer_name]
          );
          if (insRow && insRow.address) rows[0].insurer_address = insRow.address;
        }
      } catch {}
    }
    `;

    code = code.slice(0, selStart) + enrichedSelect + code.slice(selEnd);
    writeWithBackup(qsPath, original, usesCrlf, code);
    console.log('SUCCESS: Updated recordBillingNotePrint() in backend/modules/underwriting/quotation_slip.service.js (v2.12)');
  } else {
    console.log('INFO: backend/modules/underwriting/quotation_slip.service.js already enriched for v2.12.');
  }
}

// ============================================================================
// PART C: FRONTEND — frontend/js/app.js
// ============================================================================
const appPath = path.join(cwd, 'frontend', 'js', 'app.js');
{
  const { original, usesCrlf, text } = readNormalized(appPath);
  let code = text;

  // C1. Master -> Company Profile Form: add Bank Account (IDR) & Bank Account (USD) fields
  if (!code.includes('id="bankAccountIdr"')) {
    // Locate bankAccount input inside Company Profile view
    const bankFieldRe = /(<div[^>]*>\s*<label[^>]*for="bankAccount"[^>]*>[\s\S]*?<\/label>\s*<input[^>]*id="bankAccount"[^>]*>\s*<\/div>)/;
    const idrUsdInputs = `$1
            <div>
              <label class="form-label" for="bankAccountIdr">Bank Account (IDR) — DN/CN</label>
              <input type="text" id="bankAccountIdr" name="bank_account_idr" class="form-input font-mono" placeholder="7032278285" />
            </div>
            <div>
              <label class="form-label" for="bankAccountUsd">Bank Account (USD) — DN/CN</label>
              <input type="text" id="bankAccountUsd" name="bank_account_usd" class="form-input font-mono" placeholder="7034944827" />
            </div>`;
    if (bankFieldRe.test(code)) {
      code = code.replace(bankFieldRe, idrUsdInputs);
    } else {
      console.error('ERROR: Could not locate id="bankAccount" input in Company Profile form.');
      process.exit(1);
    }

    // Populate #bankAccountIdr and #bankAccountUsd wherever #bankAccount is populated in Company Profile
    code = code.replace(
      /(document\.getElementById\('bankAccount'\)\.value\s*=\s*([a-zA-Z_$][\w$]*)\.bank_account\s*\|\|\s*'';)/g,
      `$1
      const idrEl = document.getElementById('bankAccountIdr');
      const usdEl = document.getElementById('bankAccountUsd');
      if (idrEl) idrEl.value = $2.bank_account_idr || $2.bank_account || '7032278285';
      if (usdEl) usdEl.value = $2.bank_account_usd || '7034944827';`
    );

    // Include bank_account_idr & bank_account_usd in Company Profile submit payload
    code = code.replace(
      /(bank_account:\s*document\.getElementById\('bankAccount'\)\.value\.trim\(\),)/g,
      `$1
      bank_account_idr: (document.getElementById('bankAccountIdr')?.value || document.getElementById('bankAccount')?.value || '').trim(),
      bank_account_usd: (document.getElementById('bankAccountUsd')?.value || '').trim(),`
    );
  }

  // C2. Redesign printBillingNoteDocument() to match DN.pdf bilingual layout with transparent tables
  const pbnStart = code.indexOf('async function printBillingNoteDocument(');
  const pbnEnd = code.indexOf('function openHistoricalSlipWindow(', pbnStart);
  if (pbnStart === -1 || pbnEnd === -1) {
    console.error('ERROR: Could not locate printBillingNoteDocument boundaries in frontend/js/app.js');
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
      <div class="print-doc-page-sheet dn-cn-print-doc" style="position:relative;z-index:1;max-width:794px;min-height:1123px;margin:0 auto;padding:34px 48px;box-sizing:border-box;background-color:transparent;background-image:url('\${lhUrl}');background-repeat:repeat-y;background-position:top center;background-size:100% 1123px;-webkit-print-color-adjust:exact;print-color-adjust:exact;display:flex;flex-direction:column;justify-content:space-between;">
        <div style="position:relative;z-index:1;">
          \${buildPrintHeaderHtml()}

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
              <td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Insured Name<span class="bi-sub">Tertanggung</span></td>
              <td style="padding:5px 2px;vertical-align:top;">:</td>
              <td style="padding:5px 4px;vertical-align:top;">
                <div style="font-weight:bold;">\${escapeHtml(insuredDisplay)}</div>
                \${insuredAddr ? \`<div style="font-size:10.5px;margin-top:2px;white-space:pre-line;">\${escapeHtml(insuredAddr)}</div>\` : ''}
              </td>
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
        \${buildPrintFooterHtml(reprintRemarkText)}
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
}

`;

  code = code.slice(0, pbnStart) + newPrintBillingNoteFn + code.slice(pbnEnd);

  writeWithBackup(appPath, original, usesCrlf, code);

  const verify = fs.readFileSync(appPath, 'utf8');
  const checks = [
    'id="bankAccountIdr"',
    'id="bankAccountUsd"',
    'NOTA DEBET',
    'NOTA KREDIT',
    'CLOSING YEAR:',
    'DUE TO US',
    'background: transparent !important;',
    'buildPrintHeaderHtml()',
    'buildPrintFooterHtml(reprintRemarkText)',
  ];
  for (const c of checks) {
    if (!verify.includes(c)) {
      console.error('ERROR: Verification failed for:', c);
      process.exit(1);
    }
  }
  console.log(`SUCCESS: Updated Company Profile (IDR/USD bank accounts) & bilingual transparent DN/CN printout in frontend/js/app.js for v2.12 (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v212).`);
}
