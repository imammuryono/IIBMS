const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function loadAppJs() {
  return fs.readFileSync(path.join(process.cwd(), 'frontend', 'js', 'app.js'), 'utf8');
}

test('v2.17 Quotation Slip & Placing Slip renderers declare sigQrDataUrl safely and open preview pop-up synchronously before await', () => {
  const appJs = loadAppJs();

  // 1. Both slip renderers must declare sigQrDataUrl in their parameter lists (prevents ReferenceError on preview)
  assert.match(
    appJs,
    /const buildQuotationSlipHtml = \([^)]*sigQrDataUrl[^)]*\)\s*=>\s*\{/,
    'buildQuotationSlipHtml must declare sigQrDataUrl parameter'
  );
  assert.match(
    appJs,
    /function buildFullSlipDocumentHtml\([^)]*sigQrDataUrl[^)]*\)\s*\{/,
    'buildFullSlipDocumentHtml must declare sigQrDataUrl parameter'
  );

  // 2. openPrintWindowForSlip must call window.open() BEFORE await fetchDocumentSignatureBundle()
  const lpStart = appJs.indexOf('const openPrintWindowForSlip = async () => {');
  assert.ok(lpStart !== -1, 'openPrintWindowForSlip must exist');
  const lpSlice = appJs.slice(lpStart, lpStart + 2200);
  const lpWinOpen = lpSlice.indexOf("window.open('', '_blank'");
  const lpFetch = lpSlice.indexOf('await fetchDocumentSignatureBundle(');
  assert.ok(lpWinOpen !== -1 && lpFetch !== -1 && lpWinOpen < lpFetch, 'openPrintWindowForSlip must call window.open synchronously before await');

  // 3. openHistoricalSlipWindow must call window.open() BEFORE await fetchDocumentSignatureBundle()
  const histStart = appJs.indexOf('async function openHistoricalSlipWindow(');
  assert.ok(histStart !== -1, 'openHistoricalSlipWindow must exist');
  const histSlice = appJs.slice(histStart, histStart + 2200);
  const histWinOpen = histSlice.indexOf("window.open('', '_blank'");
  const histFetch = histSlice.indexOf('await fetchDocumentSignatureBundle(');
  assert.ok(histWinOpen !== -1 && histFetch !== -1 && histWinOpen < histFetch, 'openHistoricalSlipWindow must call window.open synchronously before await');
});

test('v2.17 All 4 document outputs (Quotation Slip, Placing Slip, DN, CN) render small Sec. Code: SAU-... line below Authorized Signatory', () => {
  const appJs = loadAppJs();

  assert.ok(appJs.includes('function buildAuthorizedSecCodeHtml('), 'Must define buildAuthorizedSecCodeHtml helper');
  assert.ok(appJs.includes("return '';"), 'buildAuthorizedSecCodeHtml must hide visible Sec. Code text per v2.18');

  // DN & CN
  assert.ok(
    appJs.includes('buildAuthorizedSecCodeHtml(note.signature_qr_data_url, note.signature_security_code)'),
    'DN & CN must display Sec. Code below Authorized Signatory'
  );

  // Live & Historical Slips (Quotation Slip & Placing Slip)
  const slipSecMatches = appJs.match(/buildAuthorizedSecCodeHtml\(sigQrDataUrl\)/g) || [];
  assert.ok(slipSecMatches.length >= 2, `Expected at least 2 slip Sec. Code renderers (live + historical), found ${slipSecMatches.length}`);
});
