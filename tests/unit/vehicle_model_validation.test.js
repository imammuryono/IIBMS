const test = require('node:test');
const assert = require('node:assert/strict');
const { validateVehicleModelPayload } = require('../../backend/modules/master/master.service');

test('Vehicle Model (Model Risk) validation accepts Brand, Model, Type, Series & Sub Series', () => {
  const clean = validateVehicleModelPayload({
    brand: 'Toyota',
    model: 'Kijang Innova Zenix',
    type: 'Sedan / MPV / SUV',
    series: '2.0 V Hybrid',
    sub_series: 'Modelista CVT',
  });
  assert.equal(clean.brand_name, 'Toyota');
  assert.equal(clean.model_name, 'Kijang Innova Zenix');
  assert.equal(clean.type_name, 'Sedan / MPV / SUV');
  assert.equal(clean.series_name, '2.0 V Hybrid');
  assert.equal(clean.sub_series_name, 'Modelista CVT');
});

test('Vehicle Model validation rejects missing required Brand, Model, or Type', () => {
  assert.throws(
    () => validateVehicleModelPayload({ brand: '', model: 'Avanza', type: 'MPV' }),
    (err) => err.statusCode === 422 && err.code === 'ERR_VALIDATION_FAILED'
  );
  assert.throws(
    () => validateVehicleModelPayload({ brand: 'Toyota', model: '', type: 'MPV' }),
    (err) => err.statusCode === 422 && err.code === 'ERR_VALIDATION_FAILED'
  );
});
