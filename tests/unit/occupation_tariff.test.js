const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validateOccupationPayload } = require('../../backend/modules/master/master.service');

test('Occupation tariff validation normalizes codes and Class 1-3 rates', () => {
  const clean = validateOccupationPayload({
    occ_code_2: '20',
    occ_code_3: '200',
    occ_code_46: '200',
    description: 'Mining of precious metal',
    class1_low: '0.490',
    class1_high: '0.613',
    class2_low: '0.735',
    class2_high: '0.919',
    class3_low: '0.980',
    class3_high: '1.225',
  });
  assert.equal(clean.code, '200');
  assert.equal(clean.class1_low, 0.49);
  assert.equal(clean.class3_high, 1.225);
});

test('Migration 019 seeds OJK property occupation tariffs from Lampiran I', () => {
  const migPath = path.join(__dirname, '../../database/migrations/019_seed_ojk_property_occupations.sql');
  const sql = fs.readFileSync(migPath, 'utf8');
  assert.ok(sql.includes('INSERT INTO occupations'));
});
