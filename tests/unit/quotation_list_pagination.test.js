const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Quotation Management list paginates 10 records per page', () => {
  const appPath = path.join(__dirname, '../../frontend/js/app.js');
  const code = fs.readFileSync(appPath, 'utf8');
  const fnStart = code.indexOf('async function renderTxnRegistrationQuotationView(container)');
  const nextFn = code.indexOf('async function renderTxnRenewalQuotationView', fnStart);
  const fnSlice = nextFn !== -1
    ? code.slice(fnStart, nextFn)
    : code.slice(fnStart, fnStart + 30000);

  assert.ok(fnSlice.includes('limit=10'), 'Quotation List API must request 10 rows');
  assert.ok(fnSlice.includes('limit=10') && fnSlice.includes('Number(meta.limit || 10)') && fnSlice.includes('id="quotationTable"'), 'Quotation list must paginate 10 records per page (v2.03 standardized headers)');
  assert.ok(fnSlice.includes('id="prevBtn"'), 'Quotation List must include Previous control');
  assert.ok(fnSlice.includes('id="nextBtn"'), 'Quotation List must include Next control');
});
