// Verifikasi penandatangan Confirmed and accepted by pada Quotation Slip to Insurer & Placing Slip
const assert = require('node:assert/strict');

function resolveInsurerSignatory({ slipType, insuranceCompanyFromTab }) {
  const cleanCompany = (insuranceCompanyFromTab || '').trim();
  if ((slipType === 'QUOTATION_SLIP_TO_INSURER' || slipType === 'PLACING_SLIP') && cleanCompany) {
    return cleanCompany;
  }
  return cleanCompany || 'Approved by Insurer';
}

assert.equal(
  resolveInsurerSignatory({
    slipType: 'QUOTATION_SLIP_TO_INSURER',
    insuranceCompanyFromTab: 'PT Asuransi Umum Mega'
  }),
  'PT Asuransi Umum Mega'
);

assert.equal(
  resolveInsurerSignatory({
    slipType: 'PLACING_SLIP',
    insuranceCompanyFromTab: 'PT Asuransi Central Asia'
  }),
  'PT Asuransi Central Asia'
);

console.log('Insurer signatory test passed.');
