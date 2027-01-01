const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Transactions -> Invoice provides real-time search tools for Debit Notes (DN) and Credit Notes (CN)', () => {
  const appPath = path.join(__dirname, '../../frontend/js/app.js');
  const code = fs.readFileSync(appPath, 'utf8');
  const fnStart = code.indexOf('async function renderTxnInvoiceView(container)');
  assert.ok(fnStart !== -1, 'renderTxnInvoiceView must exist');
  const nextFnStart = code.indexOf('async function renderQuotationsFilteredView(', fnStart);
  const fnSlice = nextFnStart !== -1 ? code.slice(fnStart, nextFnStart) : code.slice(fnStart, fnStart + 40000);
  assert.ok(fnSlice.includes('id="invoiceDnSearch"'), 'Should include DN search input');
  assert.ok(fnSlice.includes('id="invoiceCnSearch"'), 'Should include CN search input');
  assert.ok(fnSlice.includes('invoice-dn-row'), 'DN rows should have searchable class');
  assert.ok(fnSlice.includes('invoice-cn-row'), 'CN rows should have searchable class');
  assert.ok(fnSlice.includes('setupNoteTablePagination') && fnSlice.includes('applyFilterAndPage'), 'Should wire real-time filter helper for DN and CN');
});
