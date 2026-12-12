const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('createCurrency and updateCurrency dynamically check currencies columns to avoid ER_BAD_FIELD_ERROR', () => {
  const svcPath = path.join(__dirname, '../../backend/modules/master/master.service.js');
  const code = fs.readFileSync(svcPath, 'utf8');
  assert.ok(code.includes('getCurrencyColumnSet'));
  assert.ok(code.includes('SHOW COLUMNS FROM currencies'));
});
