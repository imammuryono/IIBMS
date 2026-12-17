const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Quotation Slip, Placing Slip, DN, and CN repeat full Letterhead, Header (kiri & kanan), and Footer on every printed page', () => {
  const appPath = path.join(__dirname, '../../frontend/js/app.js');
  const code = fs.readFileSync(appPath, 'utf8');

  assert.ok(code.includes('.print-page-header-fixed'), 'CSS must define fixed per-page header');
  assert.ok(code.includes('.print-page-footer-fixed'), 'CSS must define fixed per-page footer');
  assert.ok(code.includes('display: table-header-group !important;'), 'Must reserve repeating header space via thead');
  assert.ok(code.includes('display: table-footer-group !important;'), 'Must reserve repeating footer space via tfoot');
  assert.ok(code.includes('.print-inline-header, .print-inline-footer { display: none !important; }'), 'Must hide inline header/footer in @media print to prevent duplication');

  const fixedHdrMatches = code.match(/class="print-page-header-fixed"/g) || [];
  assert.ok(fixedHdrMatches.length >= 3, `Expected at least 3 print-page-header-fixed layers (DN/CN, Historical Slip, Registration Slip), found ${fixedHdrMatches.length}`);

  const fixedFtrMatches = code.match(/class="print-page-footer-fixed"/g) || [];
  assert.ok(fixedFtrMatches.length >= 3, `Expected at least 3 print-page-footer-fixed layers (DN/CN, Historical Slip, Registration Slip), found ${fixedFtrMatches.length}`);

  const frameMatches = code.match(/class="print-page-frame"/g) || [];
  assert.ok(frameMatches.length >= 3, `Expected at least 3 print-page-frame wrappers, found ${frameMatches.length}`);
});
