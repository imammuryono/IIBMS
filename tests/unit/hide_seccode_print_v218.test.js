const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  buildDocumentSignatureBundle,
  verifyDocumentSignature,
} = require('../../backend/utils/document_security');

test('v2.18 buildAuthorizedSecCodeHtml hides visible Sec. Code line below Authorized Signatory across QS, PS, DN, and CN', () => {
  const appJs = fs.readFileSync(path.join(process.cwd(), 'frontend', 'js', 'app.js'), 'utf8');
  const start = appJs.indexOf('function buildAuthorizedSecCodeHtml(');
  const end = appJs.indexOf('async function fetchDocumentSignatureBundle(', start);
  assert.ok(start !== -1 && end !== -1, 'buildAuthorizedSecCodeHtml must exist in frontend/js/app.js');

  const fnSnippet = appJs.slice(start, end);
  assert.ok(!fnSnippet.includes('authorized-sig-seccode'), 'buildAuthorizedSecCodeHtml must not render visible .authorized-sig-seccode element');
  assert.ok(!fnSnippet.includes('Sec. Code: ${'), 'buildAuthorizedSecCodeHtml must not print Sec. Code text on document');

  const fn = new Function(`${fnSnippet}\nreturn buildAuthorizedSecCodeHtml;`)();
  assert.equal(fn({ security_code: 'SAU-DN-2026-1111-2222-3333' }, 'SAU-DN-2026-1111-2222-3333'), '');
  assert.equal(fn(), '');
});

test('v2.18 HMAC-SHA256 Sec. Code remains embedded inside QR payload for QS, PS, DN, and CN', () => {
  for (const docType of ['QUOTATION_SLIP', 'PLACING_SLIP', 'DEBIT_NOTE', 'CREDIT_NOTE']) {
    const params = {
      doc_type: docType,
      doc_no: 'DOC/2026/001',
      policy_no: 'POL-2026-001',
      party_name: 'PT. Contoh Tertanggung',
      currency_code: 'IDR',
      total_amount: 1500000,
      doc_year: '2026',
      version_no: 1,
    };
    const bundle = buildDocumentSignatureBundle(params);
    assert.ok(bundle.qr_payload.includes(`Sec. Code: ${bundle.security_code}`), `${docType} QR payload must still contain hidden Sec. Code`);
    assert.equal(verifyDocumentSignature(params, bundle.security_code).valid, true);
    assert.equal(verifyDocumentSignature({ ...params, total_amount: 1500001 }, bundle.security_code).valid, false);
  }
});
