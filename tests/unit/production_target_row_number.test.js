const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Production Target list includes sequential row numbers before Target ID', () => {
  const appSource = fs.readFileSync(path.join(__dirname, '../../frontend/js/app.js'), 'utf8');

  assert.ok(appSource.includes('<th class="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">No.</th>'), 'Target table must include No. header');
  assert.ok(appSource.includes('<th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Target ID</th>'), 'Target table must preserve Target ID header');
  assert.ok(appSource.includes('<th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">COB</th>'), 'Target table must preserve COB header');
  assert.ok(appSource.includes('<th class="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Premium</th>'), 'Target table must preserve Premium header');
  assert.ok(appSource.includes('<th class="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Brokerage</th>'), 'Target table must preserve Brokerage header');
  assert.ok(appSource.includes('<th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Action</th>'), 'Target table must use Action header');
  assert.ok(appSource.includes('const rowNumber = ((tgtPage - 1) * Number(meta.limit || 15)) + index + 1;'), 'Target row numbers must continue correctly across pages');
  assert.ok(appSource.includes('<td colspan="6"'), 'Empty Target List state must span all six columns');
});
