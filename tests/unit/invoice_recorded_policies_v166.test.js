const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Transactions -> Invoice Recorded Official Policies loads closed quotation records alongside underwriting policies', () => {
  const appPath = path.join(__dirname, '../../frontend/js/app.js');
  const code = fs.readFileSync(appPath, 'utf8');
  const fnStart = code.indexOf('async function renderTxnInvoiceView(container)');
  assert.ok(fnStart !== -1, 'renderTxnInvoiceView must exist');
  const fnSlice = code.slice(fnStart, fnStart + 40000);
  assert.ok(fnSlice.includes("apiRequest('/underwriting/policies')"), 'Should fetch /underwriting/policies');
  assert.ok(
    fnSlice.includes("apiRequest('/master/quotation-records?page=1&limit=100&status_filter=CLOSED')"),
    'Should fetch closed quotation_records for Recorded Official Policies'
  );
  assert.ok(fnSlice.includes('const policyMap = new Map()') && fnSlice.includes('policyMap.set(key,') && fnSlice.includes('Array.from(policyMap.values())'), 'Should merge and deduplicate policies by policy number');
});
