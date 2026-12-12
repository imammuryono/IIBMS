const test = require('node:test');
const assert = require('node:assert/strict');
const { validateCoInsuranceShares, round2 } = require('../../backend/utils/money');
const { validateMotorPayload, validatePropertyPayload } = require('../../backend/modules/underwriting/underwriting.service');

test('Co-insurance placement accepts single insurer with 100% share', () => {
  const total = validateCoInsuranceShares([
    { insurer_id: 1, is_leader: true, share_percentage: 100, commission_rate: 15 },
  ]);
  assert.equal(total, 100);
});

test('Co-insurance placement accepts multi-insurer summing to 100% with 1 leader', () => {
  const total = validateCoInsuranceShares([
    { insurer_id: 1, is_leader: true, share_percentage: 60, commission_rate: 15 },
    { insurer_id: 2, is_leader: false, share_percentage: 40, commission_rate: 15 },
  ]);
  assert.equal(total, 100);
});

test('Co-insurance placement rejects total share != 100%', () => {
  assert.throws(
    () => validateCoInsuranceShares([
      { insurer_id: 1, is_leader: true, share_percentage: 50 },
      { insurer_id: 2, is_leader: false, share_percentage: 40 },
    ]),
    (err) => err.statusCode === 422 && err.code === 'ERR_VALIDATION_FAILED'
  );
});

test('Co-insurance placement rejects multiple insurers without single leader', () => {
  assert.throws(
    () => validateCoInsuranceShares([
      { insurer_id: 1, is_leader: true, share_percentage: 50 },
      { insurer_id: 2, is_leader: true, share_percentage: 50 },
    ]),
    (err) => err.statusCode === 422 && err.code === 'ERR_VALIDATION_FAILED'
  );
});

test('Motor Vehicle validation rejects missing required fields', () => {
  assert.throws(
    () => validateMotorPayload({ customer_id: 1, plate_number: 'B 1234 XY' }),
    (err) => err.statusCode === 422 && err.code === 'ERR_VALIDATION_FAILED'
  );
});

test('Property validation calculates exact Sum Insured from components', () => {
  const tsi = validatePropertyPayload({
    customer_id: 1,
    owner_name: 'PT Maju',
    risk_location: 'Jakarta',
    property_type_id: 1,
    occupation_id: 1,
    construction_class_id: 1,
    building_value: 5000000000,
    machinery_value: 1500000000,
    contents_value: 500000000,
    stock_value: 1000000000,
  });
  assert.equal(round2(tsi), 8000000000);
});
