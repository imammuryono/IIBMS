const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('path');

test('Deleted Quotation table loads deleted records and provides Restore action', () => {
  const appSource = fs.readFileSync(path.join(__dirname, '../../frontend/js/app.js'), 'utf8');
  const fnStart = appSource.indexOf('async function renderTxnDeletedQuotationView(container)');
  const fnEnd = appSource.indexOf('async function renderTxnRollbackView(container)', fnStart);
  const fnSlice = appSource.slice(fnStart, fnEnd);

  assert.ok(fnSlice.includes('status_filter=DELETED'), 'Deleted Quotation must load data with DELETED filter');
  assert.ok(fnSlice.includes('deletedQuotationPageSize = 10'), 'Deleted Quotation must use 10 rows per page');
  assert.ok(fnSlice.includes('>No.<'), 'Deleted table must include No. header');
  assert.ok(fnSlice.includes('>Reg No.<'), 'Deleted table must include Reg No. header');
  assert.ok(fnSlice.includes('>Policy No.<'), 'Deleted table must include Policy No. header');
  assert.ok(fnSlice.includes('>Inception Date<'), 'Deleted table must include Inception Date header');
  assert.ok(fnSlice.includes('>Expiry Date<'), 'Deleted table must include Expiry Date header');
  assert.ok(fnSlice.includes('>TSI<'), 'Deleted table must include TSI header');
  assert.ok(fnSlice.includes('>Premium<'), 'Deleted table must include Premium header');
  assert.ok(fnSlice.includes('>Action<'), 'Deleted table must include Action header');
  assert.ok(fnSlice.includes('/restore'), 'Restore action must call the restore endpoint');
  assert.ok(fnSlice.includes('Quotation restored successfully'), 'Restore action must show success feedback');
});
