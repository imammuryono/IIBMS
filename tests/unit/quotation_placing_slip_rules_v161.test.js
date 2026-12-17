const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('v1.61 Quotation & Placing Slip rules: no repeated label after colon, percentage only, parentheses minus on Discount table row', () => {
  const appPath = path.join(__dirname, '../../frontend/js/app.js');
  const code = fs.readFileSync(appPath, 'utf8');
  assert.ok(!code.includes('Brokerage : <strong>'), 'Should not repeat Brokerage after colon');
  assert.ok(!code.includes('Discount : <strong>'), 'Should not repeat Discount after colon');
  assert.ok(code.includes('(${formatSlipCommaDecimal(discAmt)})</td>'), 'Premium Calculation Discount row should use parentheses minus format');
  assert.ok(code.includes('Quotation Slip to Client cannot be issued before Insurer Approval is set to Approved.'), 'Client slip requires Insurer Approval');
  assert.ok(code.includes('Placing Slip cannot be issued to Insurer unless Client Accept is set to Yes.'), 'Placing slip requires Client Accept');
});
