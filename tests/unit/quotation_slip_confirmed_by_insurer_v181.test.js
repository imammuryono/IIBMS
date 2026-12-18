const assert = require('node:assert/strict');
const { resolveConfirmedAndAcceptedByName } = require('../../frontend/js/quotation_slip_signatory_v181.js');

assert.equal(
  resolveConfirmedAndAcceptedByName({
    slipMode: 'INSURER',
    insuranceCompany: 'PT. Asuransi Bhakti Bhayangkara'
  }),
  'PT. Asuransi Bhakti Bhayangkara'
);

assert.equal(
  resolveConfirmedAndAcceptedByName({
    slipMode: 'PLACING_SLIP',
    insuranceCompany: 'PT. Asuransi Bhakti Bhayangkara'
  }),
  'PT. Asuransi Bhakti Bhayangkara'
);

console.log('v1.81 Confirmed and Accepted by signatory tests passed.');
