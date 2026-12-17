const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Quotation Slip, Placing Slip, DN, and CN use clean print layout without printed A4 letterhead background image', () => {
  const appPath = path.join(__dirname, '../../frontend/js/app.js');
  const code = fs.readFileSync(appPath, 'utf8');
  assert.ok(!code.includes('background_sau.jpg'), 'Printed letterhead background_sau.jpg should be removed');
  assert.ok(code.includes('id="printableQuotationSlip"'), 'Quotation/Placing Slip container must remain intact');
  assert.ok(code.includes('function printBillingNoteDocument'), 'DN/CN print function must remain intact');
  assert.ok(code.includes('function openHistoricalSlipWindow'), 'Historical slip preview function must remain intact');
});
