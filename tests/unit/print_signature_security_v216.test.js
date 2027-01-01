const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  generateDocumentSecurityCode,
  verifyDocumentSignature,
  buildDocumentSignatureBundle,
} = require('../../backend/utils/document_security');

function loadFile(relPath) {
  return fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
}

test('Document Security Engine generates tamper-evident HMAC-SHA256 Sec. Code embedded inside QR payload for supported document types', () => {
  const dnParams = {
    doc_type: 'DEBIT_NOTE',
    doc_no: 'DN/202612/0009',
    policy_no: '18022218000525/000',
    party_name: 'Citatah, Tbk PT.',
    currency_code: 'IDR',
    total_amount: 3693350,
    doc_year: '2026',
    version_no: 1,
  };

  const bundle = buildDocumentSignatureBundle(dnParams);
  assert.match(bundle.security_code, /^SAU-DN-2026-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/, 'Security code must match SAU-DN-YYYY-XXXX-XXXX-XXXX format');
  assert.ok(bundle.qr_payload.includes('Muryono'), 'QR payload must include signer identity from attached barcode');
  assert.ok(bundle.qr_payload.includes('CIIB/12020-0846'), 'QR payload must include CIIB credential from attached barcode');
  assert.ok(bundle.qr_payload.includes(`Sec. Code: ${bundle.security_code}`), 'Sec. Code must be embedded inside QR payload');
  assert.ok(bundle.qr_data_url.startsWith('data:image/svg+xml;base64,'), 'Must generate pure-JS SVG QR data URL');

  // Authentic document passes verification
  assert.equal(verifyDocumentSignature(dnParams, bundle.security_code).valid, true);

  // Tampered amount or policy number must FAIL verification
  assert.equal(verifyDocumentSignature({ ...dnParams, total_amount: 3693351 }, bundle.security_code).valid, false);
  assert.equal(verifyDocumentSignature({ ...dnParams, policy_no: '18022218000525/999' }, bundle.security_code).valid, false);

  // All 4 document types produce distinct prefixes
  assert.ok(generateDocumentSecurityCode({ ...dnParams, doc_type: 'QUOTATION_SLIP' }).startsWith('SAU-QS-'));
  assert.ok(generateDocumentSecurityCode({ ...dnParams, doc_type: 'PLACING_SLIP' }).startsWith('SAU-PS-'));
  assert.ok(generateDocumentSecurityCode({ ...dnParams, doc_type: 'ENDORSEMENT' }).startsWith('SAU-EN-'));
  assert.ok(generateDocumentSecurityCode({ ...dnParams, doc_type: 'CREDIT_NOTE' }).startsWith('SAU-CN-'));
  const endorsementParams = { ...dnParams, doc_type: 'ENDORSEMENT' };
  const endorsementBundle = buildDocumentSignatureBundle(endorsementParams);
  assert.equal(verifyDocumentSignature(endorsementParams, endorsementBundle.security_code).valid, true);
  assert.equal(verifyDocumentSignature({ ...endorsementParams, doc_type: 'QUOTATION_SLIP' }, endorsementBundle.security_code).valid, false);
});

test('v2.16 Authorized Signature fallback QR asset exists and backend routes/services wire QR bundle', () => {
  assert.ok(
    fs.existsSync(path.join(process.cwd(), 'frontend', 'assets', 'authorized_signature_qr.png')),
    'frontend/assets/authorized_signature_qr.png must exist'
  );
  const qsSvc = loadFile('backend/modules/underwriting/quotation_slip.service.js');
  assert.ok(qsSvc.includes('signature_qr_data_url') && qsSvc.includes('signature_security_code'), 'recordBillingNotePrint must return signature_qr_data_url and signature_security_code');

  const mRoutes = loadFile('backend/modules/master/master.routes.js');
  assert.ok(mRoutes.includes("'/document-signature'") && mRoutes.includes("'/verify-document-signature'"), 'master.routes.js must expose document-signature and verify-document-signature endpoints');
});

test('v2.16 Frontend printouts equalize header left/right, set DN Remark to "-" when < 2 installments, flush footer at bottom 0 with blue 6px rp#N, and embed QR without visible Sec. Code', () => {
  const appJs = loadFile('frontend/js/app.js');

  assert.ok(appJs.includes('print-header-equalized') && appJs.includes('height:66px;width:auto;max-width:100%'), 'Header left and right must use equalized 66px dimensions');
  assert.ok(appJs.includes('print-footer-bottom-flush') && appJs.includes('bottom: 0 !important;'), 'Footer must be anchored flush to bottom margin 0');
  assert.ok(appJs.includes('font-size:6px;line-height:1.1;color:#1d4ed8;'), 'Reprint code must be blue (#1d4ed8) at 6px');
  assert.ok(appJs.includes('`rp#${note.reprint_number} (${printedAt})`'), 'Reprint code must use rp#N (timestamp) format');
  assert.ok(appJs.includes('if (Array.isArray(inst) && inst.length >= 2) {'), 'DN Remark must default to "-" when there is 0 or 1 installment row');

  // Ensure Sec. Code is NOT visibly rendered in buildAuthorizedSignatureQrHtml / buildAuthorizedSecCodeHtml (v2.18)
  const sigFnStart = appJs.indexOf('function buildAuthorizedSignatureQrHtml(');
  const sigFnEnd = appJs.indexOf('async function fetchDocumentSignatureQrUrl(', sigFnStart);
  assert.ok(sigFnStart !== -1 && sigFnEnd !== -1, 'buildAuthorizedSignatureQrHtml must exist');
  const sigFnBlock = appJs.slice(sigFnStart, sigFnEnd);
  assert.ok(
    appJs.includes('function buildAuthorizedSecCodeHtml()')
      && !sigFnBlock.includes('authorized-sig-seccode')
      && !sigFnBlock.includes('Sec. Code: ${'),
    'Sec. Code must remain hidden from visible print text and embedded inside QR barcode (v2.18)'
  );
});
