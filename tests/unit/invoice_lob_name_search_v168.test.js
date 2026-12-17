const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Transactions -> Invoice Recorded Official Policies resolves lines_of_business.name and provides real-time search tool', () => {
  const appPath = path.join(__dirname, '../../frontend/js/app.js');
  const code = fs.readFileSync(appPath, 'utf8');
  const fnStart = code.indexOf('async function renderTxnInvoiceView(container)');
  assert.ok(fnStart !== -1, 'renderTxnInvoiceView must exist');
  const nextFnStart = code.indexOf('async function renderQuotationsFilteredView(', fnStart);
  const fnSlice = nextFnStart !== -1 ? code.slice(fnStart, nextFnStart) : code.slice(fnStart, fnStart + 20000);
  assert.ok(fnSlice.includes('const resolveLobName = (lobId, lobCode, fallbackName'), 'Should define resolveLobName helper mapped to lines_of_business.name');
  assert.ok(fnSlice.includes('resolveLobName(pol.lob_id, pol.lob_code, pol.lob_name)'), 'Should resolve LoB name for underwriting policies');
  assert.ok(fnSlice.includes('resolveLobName(rec.cob_id, rec.cob_code, rec.cob_name)'), 'Should resolve LoB name for closed quotation records');
  assert.ok(fnSlice.includes('id="invoicePolicySearch"'), 'Should include search input for Recorded Official Policies');
  assert.ok(fnSlice.includes('const applyPolicySearchFilter = () =>'), 'Should wire real-time filter logic for Recorded Official Policies');
});
