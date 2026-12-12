const test = require('node:test');
const assert = require('node:assert/strict');
const { validateCommissionPayload } = require('../../backend/modules/master/master.service');

test('validateCommissionPayload accepts single-character Comm. Code such as A', () => {
  const clean = validateCommissionPayload({
    marketing_name: 'Maman',
    comm_code: 'A',
    lower_range: '0',
    upper_range: '500000000',
    year_1: '30',
    year_2: '20',
    year_3: '10',
  });
  assert.equal(clean.comm_code, 'A');
  assert.equal(clean.marketing_name, 'Maman');
  assert.equal(clean.year_1, 30);
});
