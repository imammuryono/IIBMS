const test = require('node:test');
const assert = require('node:assert/strict');
const { validateCurrencyPayload } = require('../../backend/modules/master/master.service');

test('Currency Management validation accepts full GIBSYSNET payload', () => {
  const clean = validateCurrencyPayload({
    iso_alpha_3: 'EUR',
    country: 'European Union',
    currency_code: 'EUR',
    currency_name: 'Euro',
    currency_symbol: '€',
    note: 'Euro zone currency',
  });
  assert.equal(clean.code, 'EUR');
  assert.equal(clean.iso_alpha_3, 'EUR');
  assert.equal(clean.country_name, 'European Union');
  assert.equal(clean.name, 'Euro');
  assert.equal(clean.symbol, '€');
});

test('Currency Management validation rejects missing Currency Name or code', () => {
  assert.throws(
    () => validateCurrencyPayload({ iso_alpha_3: 'JPY', currency_name: '' }),
    (err) => err.statusCode === 422 && err.code === 'ERR_VALIDATION_FAILED'
  );
});
