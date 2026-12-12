const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('master.service.js queries risk_motor_details instead of nonexistent motor_risk_details', () => {
  const svcPath = path.join(__dirname, '../../backend/modules/master/master.service.js');
  const code = fs.readFileSync(svcPath, 'utf8');
  assert.ok(!code.includes('motor_risk_details'), 'Should not reference motor_risk_details');
  assert.ok(code.includes('risk_motor_details'), 'Should reference risk_motor_details');
});
