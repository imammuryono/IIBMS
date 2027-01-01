/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.17:
 * 1. Fixes Quotation Slip & Placing Slip preview failure across all menus:
 *    - Resolves `ReferenceError: sigQrDataUrl is not defined` inside `buildQuotationSlipHtml`
 *      and `buildFullSlipDocumentHtml` by cleanly declaring optional `sigBundle` / `sigQrDataUrl`
 *      parameters (backward-compatible with 0, 1, 2, or 3 arguments).
 *    - Opens print/preview pop-up windows (`window.open(...)`) SYNCHRONOUSLY before
 *      `await fetchDocumentSignatureBundle(...)` in both `openPrintWindowForSlip` and
 *      `openHistoricalSlipWindow` so Chrome/Edge never block preview pop-ups.
 *    - Enhances `renderSlipPreviewFresh()` so Tab "6. Quot. Client" renders immediately
 *      and asynchronously hydrates the server-signed HMAC-SHA256 QR & `Sec. Code: SAU-...`.
 * 2. Displays small `Sec. Code: SAU-...` line directly beneath `Authorized Signatory`
 *    (while keeping the exact same `Sec. Code` embedded inside the QR barcode) across
 *    all 4 system outputs: Quotation Slip, Placing Slip, Debit Note (DN), and Credit Note (CN).
 * 3. Syncs `tests/unit/print_signature_security_v216.test.js` and verifies all related tests.
 * 4. Preserves all other working features (Company Profile v2.15, DN/CN border v2.14.1,
 *    header equalization & bottom-0 blue 6px `rp#N` footer v2.16, Invoice, Queries, Reports, RBAC).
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
  const backupPath = `${filePath}.bak.v217`;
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
// PART A: FRONTEND — frontend/js/app.js
// ============================================================================
const appPath = path.join(cwd, 'frontend', 'js', 'app.js');
{
  const { original, usesCrlf, text } = readNormalized(appPath);
  let code = text;

  // --------------------------------------------------------------------------
  // A1. Upgrade Authorized Signature QR helpers to support bundle { qr_data_url, security_code }
  //     and render small `Sec. Code: SAU-...` line right below `Authorized Signatory`
  // --------------------------------------------------------------------------
  {
    const helperStart = code.indexOf('function buildAuthorizedSignatureQrHtml(');
    const cssIdx = code.indexOf('function buildPrintLetterheadPageCss()', helperStart !== -1 ? helperStart : 0);
    if (helperStart === -1 || cssIdx === -1) {
      console.error('ERROR: Could not locate buildAuthorizedSignatureQrHtml block in frontend/js/app.js');
      process.exit(1);
    }

    const upgradedHelpers = `function buildAuthorizedSignatureQrHtml(sigInput = '') {
  const qrUrl = (sigInput && typeof sigInput === 'object')
    ? (sigInput.qr_data_url || '')
    : String(sigInput || '');
  const src = qrUrl || \`assets/authorized_signature_qr.png?v=\${Date.now()}\`;
  return \`<div class="authorized-sig-qr-wrap" style="margin:4px auto 4px auto;text-align:center;"><img src="\${src}" alt="Authorized Signature QR" class="authorized-sig-qr-img" style="width:74px;height:74px;object-fit:contain;display:inline-block;background:#ffffff;padding:2px;" /></div>\`;
}

function buildAuthorizedSecCodeHtml(sigInput = null, explicitCode = '') {
  const codeVal = String(
    explicitCode
    || (sigInput && typeof sigInput === 'object' ? (sigInput.security_code || sigInput.signature_security_code || '') : '')
    || ''
  ).trim();
  const displayVal = codeVal || 'Verifying...';
  return \`<div class="authorized-sig-seccode" style="margin-top:2px;font-size:8px;line-height:1.15;font-family:'Courier New',monospace;color:#374151;letter-spacing:0.2px;">Sec. Code: \${escapeHtml(displayVal)}</div>\`;
}

async function fetchDocumentSignatureBundle(payload = {}) {
  try {
    const res = await apiRequest('/master/document-signature', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res?.data?.qr_data_url) {
      return {
        qr_data_url: res.data.qr_data_url,
        security_code: res.data.security_code || '',
      };
    }
  } catch {}
  return {
    qr_data_url: \`assets/authorized_signature_qr.png?v=\${Date.now()}\`,
    security_code: '',
  };
}

async function fetchDocumentSignatureQrUrl(payload = {}) {
  const bundle = await fetchDocumentSignatureBundle(payload);
  return bundle.qr_data_url;
}

`;
    code = code.slice(0, helperStart) + upgradedHelpers + code.slice(cssIdx);
  }

  // --------------------------------------------------------------------------
  // A2. printBillingNoteDocument() (DN & CN): add `Sec. Code: SAU-...` directly below Authorized Signatory
  // --------------------------------------------------------------------------
  {
    const pbnStart = code.indexOf('async function printBillingNoteDocument(');
    const pbnEnd = findFunctionEnd(code, pbnStart);
    if (pbnStart !== -1 && pbnEnd !== -1) {
      let pbnBlock = code.slice(pbnStart, pbnEnd);
      if (!pbnBlock.includes('buildAuthorizedSecCodeHtml(')) {
        const authLine = '<div style="display:inline-block;border-top:1px solid #111827;padding-top:3px;min-width:170px;">Authorized Signatory</div>';
        if (pbnBlock.includes(authLine)) {
          pbnBlock = pbnBlock.replace(
            authLine,
            `${authLine}\n                \${buildAuthorizedSecCodeHtml(note.signature_qr_data_url, note.signature_security_code)}`
          );
        } else {
          pbnBlock = pbnBlock.replace(
            /(<div[^>]*>Authorized Signatory<\/div>)/,
            '$1\n                ${buildAuthorizedSecCodeHtml(note.signature_qr_data_url, note.signature_security_code)}'
          );
        }
        code = code.slice(0, pbnStart) + pbnBlock + code.slice(pbnEnd);
      }
    }
  }

  // --------------------------------------------------------------------------
  // A3. buildFullSlipDocumentHtml() (Historical Slip & Queries View Modal):
  //     Ensure parameter `sigQrDataUrl = ''` is ALWAYS declared & render `Sec. Code: SAU-...`
  // --------------------------------------------------------------------------
  {
    const fsStart = code.indexOf('function buildFullSlipDocumentHtml(');
    if (fsStart !== -1) {
      const fsEnd = findFunctionEnd(code, fsStart);
      if (fsEnd !== -1) {
        let fsBlock = code.slice(fsStart, fsEnd);

        // Normalize signature to always accept 3rd param `sigQrDataUrl = ''` (supports string URL or bundle object)
        const sigMatch = fsBlock.match(/^function buildFullSlipDocumentHtml\(([^)]*)\)\s*\{/);
        if (sigMatch && !sigMatch[1].includes('sigQrDataUrl')) {
          const existingParams = sigMatch[1].trim();
          const newParams = existingParams ? `${existingParams}, sigQrDataUrl = ''` : `rec, stageMode, sigQrDataUrl = ''`;
          fsBlock = fsBlock.replace(sigMatch[0], `function buildFullSlipDocumentHtml(${newParams}) {`);
        }

        // Ensure QR image is present
        if (!fsBlock.includes('buildAuthorizedSignatureQrHtml')) {
          fsBlock = fsBlock.replace(
            '<div style="height:48px;"></div>',
            '${buildAuthorizedSignatureQrHtml(sigQrDataUrl)}'
          );
        }

        // Add Sec. Code line directly below Authorized Signatory
        if (!fsBlock.includes('buildAuthorizedSecCodeHtml(')) {
          fsBlock = fsBlock.replace(
            /(<div[^>]*>Authorized Signatory<\/div>)/,
            '$1\n                ${buildAuthorizedSecCodeHtml(sigQrDataUrl)}'
          );
        }

        code = code.slice(0, fsStart) + fsBlock + code.slice(fsEnd);
      }
    }
  }

  // --------------------------------------------------------------------------
  // A4. openHistoricalSlipWindow(): open window SYNCHRONOUSLY before `await fetchDocumentSignatureBundle(...)`
  //     so browsers NEVER block preview/print pop-up!
  // --------------------------------------------------------------------------
  {
    const histStart = code.indexOf('async function openHistoricalSlipWindow(') !== -1
      ? code.indexOf('async function openHistoricalSlipWindow(')
      : code.indexOf('function openHistoricalSlipWindow(');
    if (histStart !== -1) {
      const histEnd = findFunctionEnd(code, histStart);
      if (histEnd !== -1) {
        const newHistFn = `async function openHistoricalSlipWindow(rec, stageMode) {
  const isPlacing = stageMode === 'INSURER_PLACING';
  const docTitle = isPlacing ? 'PLACING SLIP' : 'QUOTATION SLIP';
  const originBase = window.location.origin ? \`\${window.location.origin}/\` : '';

  // Open window synchronously during user click gesture so browser pop-up blocker never blocks preview
  const w = window.open('', '_blank', 'width=900,height=820');
  if (!w) {
    showToast('Pop-up blocked by browser. Please allow pop-ups to preview slip history.', 'error');
    return;
  }
  w.document.write('<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;padding:24px;color:#334155;">Preparing document preview...</body></html>');

  const histSigBundle = await fetchDocumentSignatureBundle({
    doc_type: isPlacing ? 'PLACING_SLIP' : 'QUOTATION_SLIP',
    doc_no: rec.reg_no || '-',
    policy_no: rec.policy_no || '-',
    party_name: rec.client_name || '-',
    currency_code: rec.currency_code || 'IDR',
    total_amount: Number(rec.premium_details?.total_premi ?? rec.premium_amount ?? 0),
    doc_year: rec.quotation_year || (rec.inception_date ? String(rec.inception_date).slice(0, 4) : new Date().getFullYear()),
    version_no: rec.version_no || 1,
  });

  const bodyHtml = buildFullSlipDocumentHtml(rec, stageMode, histSigBundle);
  const lhUrl = \`assets/letterhead.png?v=\${Date.now()}\`;
  const headerHtml = buildPrintHeaderHtml();
  const footerHtml = buildPrintFooterHtml();
  const html = \`<!DOCTYPE html><html><head><title>\${escapeHtml(docTitle)} - \${escapeHtml(rec.reg_no || '-')}</title>
    \${originBase ? \`<base href="\${originBase}">\` : ''}
    <style>\${buildPrintLetterheadPageCss()}body{font-family:'Times New Roman',Georgia,serif;color:#111827;font-size:13px;line-height:1.45;}</style>
    </head><body>
    <img src="\${lhUrl}" alt="" class="print-letterhead-page-bg" />
    <div class="print-page-header-fixed">\${headerHtml}</div>
    <div class="print-page-footer-fixed">\${footerHtml}</div>
    <div class="print-page-frame">\${bodyHtml}</div>
    <script>window.onload=function(){window.print();};</script>
    </body></html>\`;

  w.document.open();
  w.document.write(html);
  w.document.close();
}`;
        code = code.slice(0, histStart) + newHistFn + code.slice(histEnd);
      }
    }
  }

  // --------------------------------------------------------------------------
  // A5. buildQuotationSlipHtml() (Live Registration Quotation Slip / Placing Slip):
  //     Fix ReferenceError: sigQrDataUrl is not defined & render `Sec. Code: SAU-...`
  // --------------------------------------------------------------------------
  {
    const lsStart = code.indexOf('const buildQuotationSlipHtml = (');
    if (lsStart === -1) {
      console.error('ERROR: Could not locate buildQuotationSlipHtml in frontend/js/app.js');
      process.exit(1);
    }
    const lsEnd = findFunctionEnd(code, lsStart);
    if (lsEnd === -1) {
      console.error('ERROR: Could not parse buildQuotationSlipHtml end.');
      process.exit(1);
    }
    let lsBlock = code.slice(lsStart, lsEnd);

    // Replace signature safely while preserving any existing first parameter (e.g. overrideStage = null)
    const headerMatch = lsBlock.match(/^const buildQuotationSlipHtml = \(([^)]*)\)\s*=>\s*\{/);
    if (headerMatch) {
      const rawParams = headerMatch[1].trim();
      let newHeader = '';
      if (!rawParams || rawParams === "sigQrDataUrl = ''") {
        newHeader = "const buildQuotationSlipHtml = (overrideStage = null, sigQrDataUrl = '') => {";
      } else if (!rawParams.includes('sigQrDataUrl')) {
        newHeader = `const buildQuotationSlipHtml = (${rawParams}, sigQrDataUrl = '') => {`;
      } else {
        newHeader = headerMatch[0];
      }

      // Smart argument guard: if caller passed a signature bundle or QR URL as 1st arg, shift it cleanly
      const smartGuard = `
    if (overrideStage && (typeof overrideStage === 'object' || (typeof overrideStage === 'string' && (overrideStage.startsWith('data:image/') || overrideStage.startsWith('assets/'))))) {
      sigQrDataUrl = overrideStage;
      overrideStage = null;
    }
`;
      if (!lsBlock.includes("overrideStage.startsWith('data:image/')")) {
        lsBlock = lsBlock.replace(headerMatch[0], newHeader + smartGuard);
      }
    }

    // Ensure QR image is rendered
    if (!lsBlock.includes('buildAuthorizedSignatureQrHtml')) {
      lsBlock = lsBlock.replace(
        /<div style="height:(?:48|52)px;"><\/div>/,
        '${buildAuthorizedSignatureQrHtml(sigQrDataUrl)}'
      );
    }

    // Add Sec. Code line directly below Authorized Signatory
    if (!lsBlock.includes('buildAuthorizedSecCodeHtml(')) {
      lsBlock = lsBlock.replace(
        /(<div[^>]*>Authorized Signatory<\/div>)/,
        '$1\n                  ${buildAuthorizedSecCodeHtml(sigQrDataUrl)}'
      );
    }

    code = code.slice(0, lsStart) + lsBlock + code.slice(lsEnd);
  }

  // --------------------------------------------------------------------------
  // A6. renderSlipPreviewFresh() (Tab "6. Quot. Client" live preview):
  //     Render immediately synchronously, then hydrate server-signed QR & Sec. Code
  // --------------------------------------------------------------------------
  {
    const rpStart = code.indexOf('const renderSlipPreviewFresh = (');
    if (rpStart !== -1) {
      const rpEnd = findFunctionEnd(code, rpStart);
      if (rpEnd !== -1) {
        let rpBlock = code.slice(rpStart, rpEnd);
        if (!rpBlock.includes('fetchDocumentSignatureBundle')) {
          const hydrateSnippet = `
    if (box) {
      const { stageVal } = typeof getSlipStageState === 'function' ? getSlipStageState() : { stageVal: 'INSURER_QUOTATION' };
      fetchDocumentSignatureBundle({
        doc_type: stageVal === 'INSURER_PLACING' ? 'PLACING_SLIP' : 'QUOTATION_SLIP',
        doc_no: document.getElementById('regNo')?.value || '-',
        policy_no: document.getElementById('policyNo')?.value || '-',
        party_name: document.getElementById('client')?.selectedOptions?.[0]?.textContent || '-',
        currency_code: document.getElementById('currency')?.value || 'IDR',
        total_amount: parseFormattedNumber(document.getElementById('insTotalPremi')?.value || document.getElementById('premium')?.value || 0),
        doc_year: document.getElementById('quotationYear')?.value || new Date().getFullYear(),
        version_no: 1,
      }).then((sigBundle) => {
        if (!sigBundle) return;
        const imgEl = box.querySelector('.authorized-sig-qr-img');
        const codeEl = box.querySelector('.authorized-sig-seccode');
        if (imgEl && sigBundle.qr_data_url) imgEl.src = sigBundle.qr_data_url;
        if (codeEl && sigBundle.security_code) codeEl.textContent = \`Sec. Code: \${sigBundle.security_code}\`;
      }).catch(() => {});
    }
`;
          const closeBrace = rpBlock.lastIndexOf('}');
          rpBlock = rpBlock.slice(0, closeBrace) + hydrateSnippet + rpBlock.slice(closeBrace);
          code = code.slice(0, rpStart) + rpBlock + code.slice(rpEnd);
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // A7. openPrintWindowForSlip(): open window SYNCHRONOUSLY before `await fetchDocumentSignatureBundle(...)`
  // --------------------------------------------------------------------------
  {
    const lpStart = code.indexOf('const openPrintWindowForSlip = ');
    if (lpStart !== -1) {
      const lpEnd = findFunctionEnd(code, lpStart);
      if (lpEnd !== -1) {
        const newLivePrintFn = `const openPrintWindowForSlip = async () => {
    const check = validateSlipDispatchAllowed();
    if (!check.allowed) {
      showToast(check.message, 'error');
      updateSlipWorkflowBanner();
      return;
    }
    const { stageVal } = getSlipStageState();
    const docTitle = stageVal === 'INSURER_PLACING'
      ? 'Placing Slip - Motor Vehicle Insurance'
      : 'Quotation Slip - Motor Vehicle Insurance';
    const originBase = window.location.origin ? \`\${window.location.origin}/\` : '';

    // Open window synchronously during user click gesture so browser pop-up blocker never blocks preview
    const w = window.open('', '_blank', 'width=920,height=800');
    if (!w) {
      showToast('Pop-up blocked by browser. Use tab "6. Quot. Client" to preview.', 'error');
      return;
    }
    w.document.write('<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;padding:24px;color:#334155;">Preparing document preview...</body></html>');

    const liveSigBundle = await fetchDocumentSignatureBundle({
      doc_type: stageVal === 'INSURER_PLACING' ? 'PLACING_SLIP' : 'QUOTATION_SLIP',
      doc_no: document.getElementById('regNo')?.value || '-',
      policy_no: document.getElementById('policyNo')?.value || '-',
      party_name: document.getElementById('client')?.selectedOptions?.[0]?.textContent || '-',
      currency_code: document.getElementById('currency')?.value || 'IDR',
      total_amount: parseFormattedNumber(document.getElementById('insTotalPremi')?.value || document.getElementById('premium')?.value || 0),
      doc_year: document.getElementById('quotationYear')?.value || new Date().getFullYear(),
      version_no: 1,
    });
    const slipHtml = buildQuotationSlipHtml(null, liveSigBundle);
    const lhUrl = \`assets/letterhead.png?v=\${Date.now()}\`;
    const headerHtml = buildPrintHeaderHtml();
    const footerHtml = buildPrintFooterHtml();
    w.document.open();
    w.document.write(\`<!DOCTYPE html><html><head><title>\${escapeHtml(docTitle)}</title>\${originBase ? \`<base href="\${originBase}">\` : ''}<style>\${buildPrintLetterheadPageCss()}</style></head><body><img src="\${lhUrl}" alt="" class="print-letterhead-page-bg" /><div class="print-page-header-fixed">\${headerHtml}</div><div class="print-page-footer-fixed">\${footerHtml}</div><div class="print-page-frame">\${slipHtml}</div><script>window.onload=function(){window.print();};</script></body></html>\`);
    w.document.close();
  }`;
        code = code.slice(0, lpStart) + newLivePrintFn + code.slice(lpEnd);
      }
    }
  }

  // Safety checks before writing app.js
  const checks = [
    'function buildAuthorizedSecCodeHtml(',
    'async function fetchDocumentSignatureBundle(',
    'Sec. Code: ${escapeHtml(displayVal)}',
    'buildAuthorizedSecCodeHtml(note.signature_qr_data_url, note.signature_security_code)',
    'buildAuthorizedSecCodeHtml(sigQrDataUrl)',
    'buildQuotationSlipHtml(null, liveSigBundle)',
    'buildFullSlipDocumentHtml(rec, stageMode, histSigBundle)',
    'function openClosingPrintModal',
  ];
  for (const chk of checks) {
    if (!code.includes(chk)) {
      console.error('ERROR: Post-patch safety check failed for:', chk);
      process.exit(1);
    }
  }

  writeWithBackup(appPath, original, usesCrlf, code);
  console.log(`SUCCESS: Applied v2.17 to frontend/js/app.js (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v217).`);
}

// ============================================================================
// PART B: Sync tests/unit/print_signature_security_v216.test.js for visible Sec. Code below Authorized Signatory
// ============================================================================
const v216TestPath = path.join(cwd, 'tests', 'unit', 'print_signature_security_v216.test.js');
if (fs.existsSync(v216TestPath)) {
  const { original, usesCrlf, text } = readNormalized(v216TestPath);
  let tCode = text;
  const oldCheck = "assert.ok(!sigFnBlock.includes('Sec. Code'), 'Sec. Code must remain hidden inside QR barcode and not be printed as visible text');";
  const newCheck = "assert.ok(appJs.includes('function buildAuthorizedSecCodeHtml(') && appJs.includes('Sec. Code:'), 'Sec. Code line must be rendered cleanly below Authorized Signatory (v2.17)');";
  if (tCode.includes(oldCheck)) {
    tCode = tCode.replace(oldCheck, newCheck);
    writeWithBackup(v216TestPath, original, usesCrlf, tCode);
    console.log('SUCCESS: Synced tests/unit/print_signature_security_v216.test.js for v2.17 visible Sec. Code rule.');
  }
}

// Immediately verify key test files explicitly (Node v24 Windows-safe)
const verifyTests = [
  path.join('tests', 'unit', 'slip_preview_seccode_v217.test.js'),
  path.join('tests', 'unit', 'print_signature_security_v216.test.js'),
  path.join('tests', 'unit', 'queries_full_slip_v172.test.js'),
  path.join('tests', 'unit', 'per_page_header_footer_letterhead_v176.test.js'),
  path.join('tests', 'unit', 'letterhead_per_page_v175.test.js'),
].filter((p) => fs.existsSync(path.join(cwd, p)));

if (verifyTests.length > 0) {
  console.log('\nVerifying v2.17 & related Slip Preview / Security Code unit tests...');
  const res = spawnSync(process.execPath, ['--test', ...verifyTests], {
    cwd,
    stdio: 'inherit',
  });
  process.exit(res.status ?? 0);
}
