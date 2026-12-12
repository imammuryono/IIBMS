const test = require('node:test');
const assert = require('node:assert/strict');
const { validateCompanyPayload } = require('../../backend/modules/master/master.service');

test('Company Profile validation accepts complete PT. Sinergi Adi Utama payload', () => {
  const clean = validateCompanyPayload({
    name: 'PT. Sinergi Adi Utama Insurance Brokers',
    nib: '1123456777',
    npwp: '909900000',
    address: 'Graha AS lantai 2, Jl. Prof Dr. Soepomo No 45h',
    city: 'Jakarta Selatan',
    province: 'DKI Jakarta',
    postal_code: '11123',
    phone: '021456788',
  });
  assert.equal(clean.name, 'PT. Sinergi Adi Utama Insurance Brokers');
  assert.equal(clean.nib, '1123456777');
  assert.equal(clean.npwp, '909900000');
  assert.equal(clean.city, 'Jakarta Selatan');
});

test('Company Profile validation rejects missing mandatory fields', () => {
  assert.throws(
    () => validateCompanyPayload({ name: 'PT Test', nib: '123' }),
    (err) => err.statusCode === 422 && err.code === 'ERR_VALIDATION_FAILED'
  );
});
