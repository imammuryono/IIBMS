const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Migration 013 contains all 84 Sub COBs including updated Motor, Marine Hull, and General Health entries', () => {
  const sqlPath = path.join(__dirname, '../../database/migrations/013_sync_updated_cob_subcob_catalog.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');
  const insertMatches = sql.match(/INSERT INTO sub_lines_of_business/g) || [];
  assert.equal(insertMatches.length, 84);
  assert.ok(sql.includes("'GI-002-01', 'Commercial Use'"));
  assert.ok(sql.includes("'GI-002-02', 'Private Use'"));
  assert.ok(sql.includes("'GI-002-03', 'Special Use'"));
  assert.ok(sql.includes("'GI-004-02', 'Builder''s Risk'"));
  assert.ok(sql.includes("'GI-010-01', 'Individual health'"));
  assert.ok(sql.includes("'GI-010-04', 'Group Health'"));
});
