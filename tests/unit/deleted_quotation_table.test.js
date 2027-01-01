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
  assert.ok(fnSlice.includes('>Reg No</th>') && fnSlice.includes('>QQ Name</th>'), 'Deleted table must include standardized v2.03 Reg No & QQ Name headers');
  assert.ok(fnSlice.includes('>Reg No</th>') && fnSlice.includes('>Policy No.</th>'), 'Deleted table must include Reg No and Policy No. headers (v2.03)');
  assert.ok(fnSlice.includes('>Policy No.<'), 'Deleted table must include Policy No. header');
  assert.ok(fnSlice.includes('>COB</th>') && fnSlice.includes('>Inception date</th>') && fnSlice.includes('>Expiry date</th>') && fnSlice.includes('>Quotation Late</th>') && fnSlice.includes('>Status</th>') && fnSlice.includes('>Actions</th>'), 'Deleted table must include standardized v2.03 headers');
  assert.ok(fnSlice.includes('>COB</th>') && fnSlice.includes('>Inception date</th>') && fnSlice.includes('>Expiry date</th>') && fnSlice.includes('>Quotation Late</th>') && fnSlice.includes('>Status</th>') && fnSlice.includes('>Actions</th>'), 'Deleted table must include standardized v2.03 headers');
  assert.ok(fnSlice.includes('>COB</th>') && fnSlice.includes('>Inception date</th>') && fnSlice.includes('>Expiry date</th>') && fnSlice.includes('>Quotation Late</th>') && fnSlice.includes('>Status</th>') && fnSlice.includes('>Actions</th>'), 'Deleted table must include standardized v2.03 headers');
  assert.ok(fnSlice.includes('>COB</th>') && fnSlice.includes('>Inception date</th>') && fnSlice.includes('>Expiry date</th>') && fnSlice.includes('>Quotation Late</th>') && fnSlice.includes('>Status</th>') && fnSlice.includes('>Actions</th>'), 'Deleted table must include standardized v2.03 headers');
  assert.ok(fnSlice.includes('>COB</th>') && fnSlice.includes('>Inception date</th>') && fnSlice.includes('>Expiry date</th>') && fnSlice.includes('>Quotation Late</th>') && fnSlice.includes('>Status</th>') && fnSlice.includes('>Actions</th>'), 'Deleted table must include standardized v2.03 headers');
  assert.ok(fnSlice.includes('/restore'), 'Restore action must call the restore endpoint');
  assert.ok(fnSlice.includes('Quotation restored successfully'), 'Restore action must show success feedback');
});
