const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('All 8 Transactions submenu views are handled in frontend/js/app.js', () => {
  const p = path.join(__dirname, '../../frontend/js/app.js');
  const code = fs.readFileSync(p, 'utf8');
  const expectedViews = [
    'risks',
    'quotations',
    'placements',
    'policies',
    'txn_closed_quotation',
    'txn_deleted_quotation',
    'txn_rollback',
    'txn_invoice',
  ];
  for (const v of expectedViews) {
    assert.ok(code.includes(`activeView === '${v}'`), `Missing handler for Transactions view: ${v}`);
  }
});
