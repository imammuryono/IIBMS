const test = require('node:test');
const assert = require('node:assert/strict');
const { validateInsurerPayload } = require('../../backend/modules/master/master.service');

test('Insurer validation accepts full address, branch_name, underwriting email & marketing_email', () => {
  const clean = validateInsurerPayload({
    name: 'PT Asuransi Umum Nusantara',
    branch_name: 'Cabang Jakarta Sudirman',
    ojk_code: 'KEP-101/NB.1/2026',
    npwp: '01.234.567.8-001.000',
    email: 'uw.sudirman@nusantara.test',
    marketing_email: 'mkt.sudirman@nusantara.test',
    phone: '021-5550101',
    address: 'Gedung Nusantara Lt. 8, Jl. Jend. Sudirman Kav. 10, Jakarta Selatan',
  });
  assert.equal(clean.name, 'PT Asuransi Umum Nusantara');
  assert.equal(clean.branch_name, 'Cabang Jakarta Sudirman');
  assert.equal(clean.email, 'uw.sudirman@nusantara.test');
  assert.equal(clean.marketing_email, 'mkt.sudirman@nusantara.test');
  assert.ok(clean.address.includes('Sudirman'));
});

test('Insurer validation rejects missing full address', () => {
  assert.throws(
    () => validateInsurerPayload({ name: 'PT Asuransi Test', branch_name: 'Cabang Bandung' }),
    (err) => err.statusCode === 422 && err.code === 'ERR_VALIDATION_FAILED'
  );
});
