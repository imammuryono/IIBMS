// Verifikasi penandatangan Confirmed and accepted by pada Quotation Slip to Insurer & Placing Slip (v1.79)
const assert = require('node:assert/strict');

function resolveInsurerSignatory({ mode, insuranceTabInsurerName, recordInsurerName }) {
  if (mode === 'INSURER_QUOTATION_SLIP' || mode === 'PLACING_SLIP') {
    const resolved = (insuranceTabInsurerName || recordInsurerName || '').trim();
    assert.ok(resolved.length > 0, 'Nama Perusahaan Asuransi wajib tersedia');
    assert.notEqual(resolved.toLowerCase(), 'approved by insurer');
    return resolved;
  }
  return 'Client / Insured';
}

assert.equal(
  resolveInsurerSignatory({
    mode: 'INSURER_QUOTATION_SLIP',
    insuranceTabInsurerName: 'PT Asuransi Umum Mega',
    recordInsurerName: 'PT Asuransi Lama'
  }),
  'PT Asuransi Umum Mega'
);

assert.equal(
  resolveInsurerSignatory({
    mode: 'PLACING_SLIP',
    insuranceTabInsurerName: 'PT Asuransi Central Asia',
    recordInsurerName: ''
  }),
  'PT Asuransi Central Asia'
);

console.log('v1.79 insurer signatory resolution passed.');
