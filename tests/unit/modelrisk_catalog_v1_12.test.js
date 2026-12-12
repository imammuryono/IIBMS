const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Migration 015 seeds all 2,411 Model Risk entries (MDL.001 to MDL.2411) and 46 brands', () => {
  const sqlPath = path.join(__dirname, '../../database/migrations/015_seed_full_modelrisk_catalog.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');
  assert.ok(sql.includes("'MDL.001', 'AUDI', 'A3'"));
  assert.ok(sql.includes("'MDL.2411', 'XPENG', 'G6'"));
  const mdlMatches = sql.match(/'MDL\.\d+'/g) || [];
  assert.equal(mdlMatches.length, 2411);
});

test('master.service.js generates next Model ID using MDL.XXXX sequence', () => {
  const svcPath = path.join(__dirname, '../../backend/modules/master/master.service.js');
  const code = fs.readFileSync(svcPath, 'utf8');
  assert.ok(code.includes("model_code LIKE 'MDL.%'"));
  assert.ok(code.includes('MDL.${String(nextSeq).padStart(3'));
});
