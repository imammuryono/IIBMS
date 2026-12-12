const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Migration 017 seeds all 15 major currencies from Currency.xlsx', () => {
  const sqlPath = path.join(__dirname, '../../database/migrations/017_seed_top15_global_currencies.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');
  const expectedCodes = ['USD', 'EUR', 'JPY', 'GBP', 'CNY', 'AUD', 'CAD', 'CHF', 'SGD', 'IDR', 'KRW', 'INR', 'MYR', 'THB', 'SAR'];
  for (const code of expectedCodes) {
    assert.ok(sql.includes(`'${code}'`), `Missing currency code ${code} in migration 017`);
  }
  const inserts = sql.match(/INSERT INTO currencies/g) || [];
  assert.equal(inserts.length, 15);
});
