const assert = require('node:assert/strict');
const {
  extractInsuranceCompanyName,
  getConfirmedAndAcceptedBySignatory
} = require('../../frontend/js/quotation_slip_signatory_v182.js');

assert.equal(
  getConfirmedAndAcceptedBySignatory({
    slipType: 'QUOTATION_SLIP_TO_INSURER',
    insuranceCompany: 'PT. Asuransi Bhakti Bhayangkara'
  }),
  'PT. Asuransi Bhakti Bhayangkara'
);

assert.equal(
  getConfirmedAndAcceptedBySignatory({
    slipType: 'PLACING_SLIP',
    insurance_company: 'PT. Asuransi Bhakti Bhayangkara'
  }),
  'PT. Asuransi Bhakti Bhayangkara'
);

assert.equal(
  extractInsuranceCompanyName({
    insurers: [{ insurer_name: 'PT. Asuransi Bhakti Bhayangkara' }]
  }),
  'PT. Asuransi Bhakti Bhayangkara'
);

console.log('v1.82 signatory root-cause & fallback tests passed.');
