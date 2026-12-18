const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Insurance Companies table uses the requested English headers', () => {
  const appSource = fs.readFileSync(path.join(__dirname, '../../frontend/js/app.js'), 'utf8');
  const fnStart = appSource.indexOf('async function renderInsurers(container)');
  const fnEnd = appSource.indexOf('async function renderRisks(container)', fnStart);
  const fnSlice = appSource.slice(fnStart, fnEnd);

  assert.ok(fnSlice.includes('<th class="py-3 px-4">No</th>'));
  assert.ok(fnSlice.includes('<th class="py-3 px-4">Code</th>'));
  assert.ok(fnSlice.includes('<th class="py-3 px-4">Insurance Company &amp; Branch</th>') || fnSlice.includes('<th class="py-3 px-4">Insurance Company & Branch</th>'));
  assert.ok(fnSlice.includes('<th class="py-3 px-4">OJK / NPWP Code</th>'));
  assert.ok(fnSlice.includes('<th class="py-3 px-4">Address</th>'));
  assert.ok(fnSlice.includes('<th class="py-3 px-4">Email UW & Marketing</th>'));
  assert.ok(fnSlice.includes('<th class="py-3 px-4">Phone</th>'));
  assert.ok(fnSlice.includes('<th class="py-3 px-4">Status</th>'));
  assert.ok(fnSlice.includes('<th class="py-3 px-4">Actions</th>'));
  assert.ok(fnSlice.includes('data.map((ins, idx)'), 'Insurance Companies table must show row numbers');
});
