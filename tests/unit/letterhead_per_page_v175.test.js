const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Quotation Slip, Placing Slip, DN, and CN render letterhead per printed A4 page via fixed @media print layer', () => {
  const appPath = path.join(__dirname, '../../frontend/js/app.js');
  const code = fs.readFileSync(appPath, 'utf8');

  assert.ok(code.includes('function buildPrintLetterheadPageCss()'), 'Must define buildPrintLetterheadPageCss helper');
  assert.ok(code.includes('position: fixed !important;'), 'Print letterhead must use fixed positioning to repeat on every printed page');
  assert.ok(code.includes('width: 210mm !important;') && code.includes('height: 297mm !important;'), 'Print letterhead must span full A4 page dimensions');

  const fixedBgMatches = code.match(/class="print-letterhead-page-bg"/g) || [];
  assert.ok(fixedBgMatches.length >= 3, `Expected at least 3 print-letterhead-page-bg layers (DN/CN, Historical Slip, Registration Slip), found ${fixedBgMatches.length}`);

  const repeatYMatches = code.match(/background-repeat:repeat-y;background-position:top center;background-size:100% 1123px;/g) || [];
  assert.ok(repeatYMatches.length >= 3, `Expected at least 3 on-screen per-page repeat-y letterhead containers, found ${repeatYMatches.length}`);
});
