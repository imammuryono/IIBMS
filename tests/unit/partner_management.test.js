const test = require('node:test');
const assert = require('node:assert/strict');
const { validatePartnerPayload } = require('../../backend/modules/master/master.service');

test('Partner validation accepts complete GIBSYSNET partner payload', () => {
  const clean = validatePartnerPayload({
    name: 'PT Mitra Sejahtera Abadi',
    identity_type: 'NPWP',
    identity_no: '01.234.567.8-012.000',
    type: 'corporate',
    category: 'client',
    address: 'Jl. Jend. Sudirman Kav. 25',
    city: 'Jakarta Selatan',
    province: 'DKI Jakarta',
    postal_code: '12920',
    phone: '021-5551234',
    email: 'corp@mitra.test',
    pic: 'Andi Wijaya',
    bank: 'Bank Mandiri',
    bank_account: '1230009876543',
  });
  assert.equal(clean.customer_type, 'CORPORATE');
  assert.equal(clean.category, 'client');
  assert.equal(clean.identity_type, 'NPWP');
  assert.equal(clean.bank_name, 'Bank Mandiri');
});

test('Partner validation rejects missing required identity_type or identity_no', () => {
  assert.throws(
    () => validatePartnerPayload({ name: 'PT Test', type: 'corporate', category: 'client' }),
    (err) => err.statusCode === 422 && err.code === 'ERR_VALIDATION_FAILED'
  );
});

test('Partner validation normalizes individu to INDIVIDUAL', () => {
  const clean = validatePartnerPayload({
    name: 'Budi Santoso',
    identity_type: 'KTP',
    identity_no: '3174010101850001',
    type: 'individu',
    category: 'agent',
  });
  assert.equal(clean.customer_type, 'INDIVIDUAL');
  assert.equal(clean.category, 'agent');
});
