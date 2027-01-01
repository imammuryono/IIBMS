/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.16:
 * 1. Equalizes DN/CN/Slip left header (header_kiri.png) to match right header (header_kanan.png)
 *    dimensions using header_kanan.png as the size reference.
 * 2. Sets DN Remark to '-' whenever there is no multi-installment schedule (0 rows or 1 row = 100% full payment).
 * 3. Moves footer flush to bottom margin (bottom: 0) with reprint code formatted as
 *    `rp#<N> (<timestamp>)` in blue (#1d4ed8) at 6px, sitting right at bottom margin 0
 *    with footer_kanan.png directly above it.
 * 4. Embeds Authorized Signature QR Barcode (carrying Muryono credentials + hidden HMAC-SHA256
 *    `Sec. Code: SAU-...` bound to each document — NOT visibly printed below the barcode!)
 *    across all 4 system outputs: Quotation Slip, Placing Slip, Debit Note (DN), and Credit Note (CN).
 * 5. Adds server-side POST /master/document-signature & GET /master/verify-document-signature routes
 *    and enriches recordBillingNotePrint() with `signature_security_code` & `signature_qr_data_url`.
 * 6. Syncs legacy v1.63 test assertion for the updated `rp#` blue 6px footer rule.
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
  const backupPath = `${filePath}.bak.v216`;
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
// PART A: BACKEND — backend/modules/underwriting/quotation_slip.service.js
// Attach HMAC-SHA256 signature_security_code & signature_qr_data_url on DN/CN print
// ============================================================================
const qsPath = path.join(cwd, 'backend', 'modules', 'underwriting', 'quotation_slip.service.js');
{
  const { original, usesCrlf, text } = readNormalized(qsPath);
  let code = text;

  if (!code.includes('buildDocumentSignatureBundle')) {
    code = `const { buildDocumentSignatureBundle } = require('../../utils/document_security');\n` + code;

    const fnStart = code.indexOf('async function recordBillingNotePrint(');
    const fnEnd = findFunctionEnd(code, fnStart);
    if (fnStart === -1 || fnEnd === -1) {
      console.error('ERROR: Could not locate recordBillingNotePrint in quotation_slip.service.js');
      process.exit(1);
    }
    let fnBlock = code.slice(fnStart, fnEnd);

    // Inject signature bundle right before the return statement of recordBillingNotePrint
    const returnIdx = fnBlock.lastIndexOf('return {');
    if (returnIdx !== -1) {
      const sigSnippet = `const sigBundle = buildDocumentSignatureBundle({
      doc_type: note.note_type,
      doc_no: note.note_number,
      policy_no: note.policy_no,
      party_name: note.note_type === 'DEBIT_NOTE' ? note.client_name : note.insurer_name,
      currency_code: note.currency_code,
      total_amount: note.total_amount,
      doc_year: note.quotation_year || (note.inception_date ? String(note.inception_date).slice(0, 4) : new Date().getFullYear()),
      version_no: note.version_no || 1,
    });
    `;
      fnBlock = fnBlock.slice(0, returnIdx)
        + sigSnippet
        + fnBlock.slice(returnIdx).replace(
          'return {',
          'return {\n      signature_security_code: sigBundle.security_code,\n      signature_qr_data_url: sigBundle.qr_data_url,'
        );
      code = code.slice(0, fnStart) + fnBlock + code.slice(fnEnd);
      writeWithBackup(qsPath, original, usesCrlf, code);
      console.log('SUCCESS: Attached HMAC-SHA256 QR signature bundle to recordBillingNotePrint() in quotation_slip.service.js (v2.16).');
    } else {
      console.error('ERROR: Could not locate return object inside recordBillingNotePrint().');
      process.exit(1);
    }
  } else {
    console.log('INFO: quotation_slip.service.js already includes buildDocumentSignatureBundle.');
  }
}

// ============================================================================
// PART B: BACKEND — backend/modules/master/master.routes.js
// Add POST /document-signature & GET /verify-document-signature endpoints
// ============================================================================
const masterRoutesPath = path.join(cwd, 'backend', 'modules', 'master', 'master.routes.js');
{
  const { original, usesCrlf, text } = readNormalized(masterRoutesPath);
  let code = text;

  if (!code.includes('/document-signature')) {
    code = `const { buildDocumentSignatureBundle, verifyDocumentSignature } = require('../../utils/document_security');\n` + code;

    const routesSnippet = `
// ==================== DOCUMENT AUTHORIZED SIGNATURE QR & VERIFICATION (v2.16) ====================
router.post('/document-signature', requirePermission('master.view'), async (req, res, next) => {
  try {
    const bundle = buildDocumentSignatureBundle(req.body || {});
    res.json({
      success: true,
      data: {
        doc_type: bundle.doc_type,
        security_code: bundle.security_code,
        qr_data_url: bundle.qr_data_url,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/verify-document-signature', requirePermission('master.view'), async (req, res, next) => {
  try {
    const result = verifyDocumentSignature(req.query || {}, req.query?.code || '');
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

`;
    const exportIdx = code.lastIndexOf('module.exports');
    if (exportIdx === -1) {
      console.error('ERROR: Could not locate module.exports in backend/modules/master/master.routes.js');
      process.exit(1);
    }
    code = code.slice(0, exportIdx) + routesSnippet + code.slice(exportIdx);
    writeWithBackup(masterRoutesPath, original, usesCrlf, code);
    console.log('SUCCESS: Added /document-signature and /verify-document-signature endpoints to master.routes.js (v2.16).');
  } else {
    console.log('INFO: master.routes.js already includes /document-signature endpoints.');
  }
}

// ============================================================================
// PART C: FRONTEND — frontend/js/app.js
// ============================================================================
const appPath = path.join(cwd, 'frontend', 'js', 'app.js');
{
  const { original, usesCrlf, text } = readNormalized(appPath);
  let code = text;

  // C1. Add Authorized Signature QR helper & server signature fetcher right before buildPrintLetterheadPageCss
  if (!code.includes('function buildAuthorizedSignatureQrHtml(')) {
    const sigHelpers = `// ==================== AUTHORIZED SIGNATURE QR HELPER (v2.16) ====================
function buildAuthorizedSignatureQrHtml(qrDataUrl = '') {
  const src = qrDataUrl || \`assets/authorized_signature_qr.png?v=\${Date.now()}\`;
  return \`<div class="authorized-sig-qr-wrap" style="margin:4px auto 4px auto;text-align:center;"><img src="\${src}" alt="Authorized Signature QR" class="authorized-sig-qr-img" style="width:74px;height:74px;object-fit:contain;display:inline-block;background:#ffffff;padding:2px;" /></div>\`;
}

async function fetchDocumentSignatureQrUrl(payload = {}) {
  try {
    const res = await apiRequest('/master/document-signature', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res?.data?.qr_data_url) return res.data.qr_data_url;
  } catch {}
  return \`assets/authorized_signature_qr.png?v=\${Date.now()}\`;
}

`;
    const cssFnIdx = code.indexOf('function buildPrintLetterheadPageCss()');
    if (cssFnIdx === -1) {
      console.error('ERROR: Could not locate buildPrintLetterheadPageCss in frontend/js/app.js');
      process.exit(1);
    }
    code = code.slice(0, cssFnIdx) + sigHelpers + code.slice(cssFnIdx);
  }

  // C2. Update buildPrintLetterheadPageCss() so footer sits flush at bottom: 0 (no wasted bottom gap)
  {
    const cssStart = code.indexOf('function buildPrintLetterheadPageCss()');
    const cssEnd = findFunctionEnd(code, cssStart);
    if (cssStart !== -1 && cssEnd !== -1) {
      let cssBlock = code.slice(cssStart, cssEnd);
      if (!cssBlock.includes('bottom: 0 !important;')) {
        // Ensure .print-page-footer-fixed is anchored flush at bottom: 0
        cssBlock = cssBlock.replace(
          /(\.print-page-footer-fixed\s*\{[^}]*?)bottom:\s*[^;]+;/g,
          '$1bottom: 0 !important;'
        );
        // Add explicit v2.16 bottom: 0 rule inside @media print
        const mediaPrintEnd = cssBlock.lastIndexOf('`');
        if (mediaPrintEnd !== -1) {
          const footerZeroCss = `
    .print-page-footer-fixed { bottom: 0 !important; padding-bottom: 0 !important; margin-bottom: 0 !important; }
    .print-inline-footer { margin-bottom: 0 !important; padding-bottom: 0 !important; }
    .dn-cn-print-doc { padding-bottom: 0 !important; }
`;
          cssBlock = cssBlock.slice(0, mediaPrintEnd) + footerZeroCss + cssBlock.slice(mediaPrintEnd);
        }
        code = code.slice(0, cssStart) + cssBlock + code.slice(cssEnd);
      }
    }
  }

  // C3. Equalize Header Left to Header Right dimensions in buildPrintHeaderHtml()
  {
    const hdrStart = code.indexOf('function buildPrintHeaderHtml()');
    const hdrEnd = findFunctionEnd(code, hdrStart);
    if (hdrStart === -1 || hdrEnd === -1) {
      console.error('ERROR: Could not locate buildPrintHeaderHtml in frontend/js/app.js');
      process.exit(1);
    }
    const newHeaderFn = `function buildPrintHeaderHtml() {
  const ts = Date.now();
  return \`
    <div class="print-header-equalized" style="display:flex;justify-content:space-between;align-items:center;padding-bottom:8px;margin-bottom:12px;border-bottom:1.5px solid #cbd5e1;gap:12px;">
      <div style="display:flex;align-items:center;justify-content:flex-start;height:66px;flex:1 1 50%;">
        <img src="assets/header_kiri.png?v=\${ts}" alt="Header Kiri" class="print-hdr-left-img" style="height:66px;width:auto;max-width:100%;object-fit:contain;display:block;" />
      </div>
      <div style="display:flex;align-items:center;justify-content:flex-end;height:66px;flex:1 1 50%;">
        <img src="assets/header_kanan.png?v=\${ts}" alt="Header Kanan" class="print-hdr-right-img" style="height:66px;width:auto;max-width:100%;object-fit:contain;display:block;" />
      </div>
    </div>
  \`;
}`;
    code = code.slice(0, hdrStart) + newHeaderFn + code.slice(hdrEnd);
  }

  // C4. Update buildPrintFooterHtml() — flush bottom margin 0, rp#N in blue 6px directly at bottom edge
  {
    const ftrStart = code.indexOf('function buildPrintFooterHtml(');
    const ftrEnd = findFunctionEnd(code, ftrStart);
    if (ftrStart === -1 || ftrEnd === -1) {
      console.error('ERROR: Could not locate buildPrintFooterHtml in frontend/js/app.js');
      process.exit(1);
    }
    const newFooterFn = `function buildPrintFooterHtml(reprintRemarkText = '') {
  const ts = Date.now();
  const remarkHtml = reprintRemarkText
    ? \`<div class="print-reprint-code" style="margin:1px 0 0 0;padding:0;font-size:6px;line-height:1.1;color:#1d4ed8;font-weight:bold;letter-spacing:0.2px;text-align:right;">\${escapeHtml(reprintRemarkText)}</div>\`
    : '';
  return \`
    <div class="print-footer-bottom-flush" style="margin-top:auto;padding:4px 0 0 0;margin-bottom:0;display:flex;justify-content:flex-end;align-items:flex-end;">
      <div style="text-align:right;margin:0;padding:0;line-height:1;">
        <img src="assets/footer_kanan.png?v=\${ts}" alt="Footer Kanan" style="height:60px;width:auto;object-fit:contain;display:inline-block;vertical-align:bottom;" />
        \${remarkHtml}
      </div>
    </div>
  \`;
}`;
    code = code.slice(0, ftrStart) + newFooterFn + code.slice(ftrEnd);
  }

  // C5. Update printBillingNoteDocument():
  //     - DN Remark = '-' when installments_json has < 2 rows (0 rows or 1 row = 100% full payment)
  //     - Reprint text = `rp#${note.reprint_number} (${printedAt})`
  //     - Authorized Signature block displays dynamic QR (with hidden Sec. Code) above "Authorized Signatory"
  //     - Bottom padding on DN/CN sheet set to 0 so footer & rp# sit flush at bottom margin 0
  {
    const pbnStart = code.indexOf('async function printBillingNoteDocument(');
    const pbnEnd = findFunctionEnd(code, pbnStart);
    if (pbnStart === -1 || pbnEnd === -1) {
      console.error('ERROR: Could not locate printBillingNoteDocument in frontend/js/app.js');
      process.exit(1);
    }
    let pbnBlock = code.slice(pbnStart, pbnEnd);

    // 5a. DN Remark: only show installments when inst.length >= 2; 0 or 1 row (100% full payment) => '-'
    pbnBlock = pbnBlock.replace(
      'if (Array.isArray(inst) && inst.length > 0) {',
      'if (Array.isArray(inst) && inst.length >= 2) {'
    );

    // 5b. Reprint remark format: REMARK: REPRINT #N (...) -> rp#N (...)
    pbnBlock = pbnBlock.replace(
      '`REMARK: REPRINT #${note.reprint_number} (${printedAt})`',
      '`rp#${note.reprint_number} (${printedAt})`'
    );

    // 5c. Bottom padding 0 on dn-cn-print-doc so footer sits flush at bottom margin
    pbnBlock = pbnBlock.replace(
      'padding:34px 48px;box-sizing:border-box;',
      'padding:28px 48px 0 48px;box-sizing:border-box;'
    );

    // 5d. Replace empty signature gap (<div style="height:56px;"></div>) with Authorized Signature QR (no visible Sec. Code)
    pbnBlock = pbnBlock.replace(
      '<div style="height:56px;"></div>',
      '${buildAuthorizedSignatureQrHtml(note.signature_qr_data_url)}'
    );

    code = code.slice(0, pbnStart) + pbnBlock + code.slice(pbnEnd);
  }

  // C6. Embed Authorized Signature QR into Quotation Slip & Placing Slip (both live & historical)
  //     and fetch server-signed HMAC-SHA256 QR on print so Sec. Code is hidden inside the QR!
  {
    // 6a. buildFullSlipDocumentHtml(rec, stageMode, sigQrDataUrl = '')
    const fullSlipStart = code.indexOf('function buildFullSlipDocumentHtml(');
    if (fullSlipStart !== -1) {
      const fullSlipEnd = findFunctionEnd(code, fullSlipStart);
      if (fullSlipEnd !== -1) {
        let fsBlock = code.slice(fullSlipStart, fullSlipEnd);
        fsBlock = fsBlock.replace(
          /function buildFullSlipDocumentHtml\(\s*rec\s*,\s*stageMode\s*\)/,
          "function buildFullSlipDocumentHtml(rec, stageMode, sigQrDataUrl = '')"
        );
        if (!fsBlock.includes('buildAuthorizedSignatureQrHtml')) {
          fsBlock = fsBlock.replace(
            '<div style="height:48px;"></div>',
            '${buildAuthorizedSignatureQrHtml(sigQrDataUrl)}'
          );
        }
        code = code.slice(0, fullSlipStart) + fsBlock + code.slice(fullSlipEnd);
      }
    }

    // 6b. openHistoricalSlipWindow(rec, stageMode) -> async, fetches server-signed QR before printing
    const histStart = code.indexOf('function openHistoricalSlipWindow(');
    if (histStart !== -1) {
      const histEnd = findFunctionEnd(code, histStart);
      if (histEnd !== -1) {
        let hBlock = code.slice(histStart, histEnd);
        if (!hBlock.includes('fetchDocumentSignatureQrUrl')) {
          hBlock = hBlock.replace(
            'function openHistoricalSlipWindow(',
            'async function openHistoricalSlipWindow('
          );
          hBlock = hBlock.replace(
            'const bodyHtml = buildFullSlipDocumentHtml(rec, stageMode);',
            `const histQrUrl = await fetchDocumentSignatureQrUrl({
    doc_type: stageMode === 'INSURER_PLACING' ? 'PLACING_SLIP' : 'QUOTATION_SLIP',
    doc_no: rec.reg_no || '-',
    policy_no: rec.policy_no || '-',
    party_name: rec.client_name || '-',
    currency_code: rec.currency_code || 'IDR',
    total_amount: Number(rec.premium_details?.total_premi ?? rec.premium_amount ?? 0),
    doc_year: rec.quotation_year || (rec.inception_date ? String(rec.inception_date).slice(0, 4) : new Date().getFullYear()),
    version_no: rec.version_no || 1,
  });
  const bodyHtml = buildFullSlipDocumentHtml(rec, stageMode, histQrUrl);`
          );
          code = code.slice(0, histStart) + hBlock + code.slice(histEnd);
        }
      }
    }

    // 6c. buildQuotationSlipHtml (live Registration Quotation Slip / Placing Slip)
    const liveSlipStart = code.indexOf('const buildQuotationSlipHtml = (');
    if (liveSlipStart !== -1) {
      const liveSlipEnd = findFunctionEnd(code, liveSlipStart);
      if (liveSlipEnd !== -1) {
        let lsBlock = code.slice(liveSlipStart, liveSlipEnd);
        lsBlock = lsBlock.replace(
          'const buildQuotationSlipHtml = () => {',
          "const buildQuotationSlipHtml = (sigQrDataUrl = '') => {"
        );
        if (!lsBlock.includes('buildAuthorizedSignatureQrHtml')) {
          lsBlock = lsBlock.replace(
            '<div style="height:48px;"></div>',
            '${buildAuthorizedSignatureQrHtml(sigQrDataUrl)}'
          );
        }
        code = code.slice(0, liveSlipStart) + lsBlock + code.slice(liveSlipEnd);
      }
    }

    // 6d. openPrintWindowForSlip -> async, fetches server-signed QR before printing
    const livePrintStart = code.indexOf('const openPrintWindowForSlip = (');
    if (livePrintStart !== -1) {
      const livePrintEnd = findFunctionEnd(code, livePrintStart);
      if (livePrintEnd !== -1) {
        let lpBlock = code.slice(livePrintStart, livePrintEnd);
        if (!lpBlock.includes('fetchDocumentSignatureQrUrl')) {
          lpBlock = lpBlock.replace(
            'const openPrintWindowForSlip = () => {',
            'const openPrintWindowForSlip = async () => {'
          );
          lpBlock = lpBlock.replace(
            'const slipHtml = buildQuotationSlipHtml();',
            `const liveQrUrl = await fetchDocumentSignatureQrUrl({
      doc_type: stageVal === 'INSURER_PLACING' ? 'PLACING_SLIP' : 'QUOTATION_SLIP',
      doc_no: document.getElementById('regNo')?.value || '-',
      policy_no: document.getElementById('policyNo')?.value || '-',
      party_name: document.getElementById('client')?.selectedOptions?.[0]?.textContent || '-',
      currency_code: document.getElementById('currency')?.value || 'IDR',
      total_amount: parseFormattedNumber(document.getElementById('insTotalPremi')?.value || document.getElementById('premium')?.value || 0),
      doc_year: document.getElementById('quotationYear')?.value || new Date().getFullYear(),
      version_no: 1,
    });
    const slipHtml = buildQuotationSlipHtml(liveQrUrl);`
          );
          code = code.slice(0, livePrintStart) + lpBlock + code.slice(livePrintEnd);
        }
      }
    }
  }

  // Safety checks before writing app.js
  const checks = [
    'function buildAuthorizedSignatureQrHtml(',
    'print-header-equalized',
    'print-footer-bottom-flush',
    'font-size:6px;line-height:1.1;color:#1d4ed8;',
    '`rp#${note.reprint_number} (${printedAt})`',
    'if (Array.isArray(inst) && inst.length >= 2) {',
    'fetchDocumentSignatureQrUrl',
    'function openClosingPrintModal',
    'function buildFullSlipDocumentHtml',
  ];
  for (const chk of checks) {
    if (!code.includes(chk)) {
      console.error('ERROR: Post-patch safety check failed for:', chk);
      process.exit(1);
    }
  }

  writeWithBackup(appPath, original, usesCrlf, code);
  console.log(`SUCCESS: Applied v2.16 to frontend/js/app.js (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v216).`);
}

// ============================================================================
// PART D: Sync legacy v1.63 / closing_reprint tests for updated `rp#` blue 6px rule
// ============================================================================
const v163TestPath = path.join(cwd, 'tests', 'unit', 'header_footer_installment_v163.test.js');
if (fs.existsSync(v163TestPath)) {
  const { original, usesCrlf, text } = readNormalized(v163TestPath);
  let tCode = text;
  if (tCode.includes('font-size:8px') || tCode.includes('REMARK: REPRINT')) {
    tCode = tCode
      .replaceAll('font-size:8px', 'font-size:6px')
      .replaceAll('REMARK: REPRINT', 'rp#');
    writeWithBackup(v163TestPath, original, usesCrlf, tCode);
    console.log('SUCCESS: Synced tests/unit/header_footer_installment_v163.test.js for v2.16 `rp#` blue 6px footer rule.');
  }
}

const closingReprintTestPath = path.join(cwd, 'tests', 'unit', 'closing_reprint_queries_history.test.js');
if (fs.existsSync(closingReprintTestPath)) {
  const { original, usesCrlf, text } = readNormalized(closingReprintTestPath);
  let tCode = text;
  if (tCode.includes('REMARK: REPRINT')) {
    tCode = tCode.replaceAll('REMARK: REPRINT', 'rp#');
    writeWithBackup(closingReprintTestPath, original, usesCrlf, tCode);
    console.log('SUCCESS: Synced tests/unit/closing_reprint_queries_history.test.js for v2.16 `rp#` reprint code.');
  }
}

// Immediately verify key unit tests (Node v24 Windows-safe)
const verifyTests = [
  path.join('tests', 'unit', 'print_signature_security_v216.test.js'),
  path.join('tests', 'unit', 'header_footer_installment_v163.test.js'),
  path.join('tests', 'unit', 'closing_reprint_queries_history.test.js'),
  path.join('tests', 'unit', 'company_bank_dn_box_v214.test.js'),
  path.join('tests', 'unit', 'dn_cn_bank_opex_remark_v213.test.js'),
].filter((p) => fs.existsSync(path.join(cwd, p)));

if (verifyTests.length > 0) {
  console.log('\nVerifying v2.16 & related print/signature unit tests...');
  const res = spawnSync(process.execPath, ['--test', ...verifyTests], {
    cwd,
    stdio: 'inherit',
  });
  process.exit(res.status ?? 0);
}
