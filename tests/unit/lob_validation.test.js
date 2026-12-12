const test = require('node:test');
const assert = require('node:assert/strict');
const { validateLobPayload } = require('../../backend/modules/master/master.service');

test('Line of Business validation accepts General Insurance (GI) & Life Insurance (LI)', () => {
  const gi = validateLobPayload({ type: 'GI', cob: 'Marine Cargo Insurance' });
  assert.equal(gi.insurance_type, 'GI');
  assert.equal(gi.name, 'Marine Cargo Insurance');
  assert.equal(gi.description, 'General Insurance - Marine Cargo Insurance');

  const li = validateLobPayload({ type: 'LI', cob: 'Group Term Life' });
  assert.equal(li.insurance_type, 'LI');
  assert.equal(li.name, 'Group Term Life');
});

test('Line of Business validation rejects invalid type or empty COB name', () => {
  assert.throws(
    () => validateLobPayload({ type: 'INVALID', cob: 'Engineering' }),
    (err) => err.statusCode === 422 && err.code === 'ERR_VALIDATION_FAILED'
  );
  assert.throws(
    () => validateLobPayload({ type: 'GI', cob: '' }),
    (err) => err.statusCode === 422 && err.code === 'ERR_VALIDATION_FAILED'
  );
});
