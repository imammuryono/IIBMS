const test = require('node:test');
const assert = require('node:assert/strict');
const { validateSubCobPayload } = require('../../backend/modules/master/master.service');

test('Sub COB validation accepts valid Parent COB ID, Sub COB name, and description', () => {
  const clean = validateSubCobPayload({
    lob_id: 1,
    sub_cob: 'Motor Fleet Comprehensive',
    description: 'Comprehensive coverage for corporate fleet vehicles.',
  });
  assert.equal(clean.lob_id, 1);
  assert.equal(clean.name, 'Motor Fleet Comprehensive');
  assert.equal(clean.description, 'Comprehensive coverage for corporate fleet vehicles.');
});

test('Sub COB validation rejects missing Parent COB or empty Sub COB name', () => {
  assert.throws(
    () => validateSubCobPayload({ lob_id: '', sub_cob: 'Test Sub COB' }),
    (err) => err.statusCode === 422 && err.code === 'ERR_VALIDATION_FAILED'
  );
  assert.throws(
    () => validateSubCobPayload({ lob_id: 2, sub_cob: '' }),
    (err) => err.statusCode === 422 && err.code === 'ERR_VALIDATION_FAILED'
  );
});
