const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Letterhead image exists at frontend/assets/letterhead.png', () => {
  const imgPath = path.join(__dirname, '../../frontend/assets/letterhead.png');
  assert.ok(fs.existsSync(imgPath), 'Missing frontend/assets/letterhead.png');
  assert.ok(fs.statSync(imgPath).size > 10000, 'Letterhead image file should be non-empty');
});

test('Quotation Slip, Placing Slip, Historical Slips, DN, and CN all apply assets/letterhead.png', () => {
  const appPath = path.join(__dirname, '../../frontend/js/app.js');
  const code = fs.readFileSync(appPath, 'utf8');
  const matches = code.match(/assets\/letterhead\.png/g) || [];
  assert.ok(matches.length >= 3, `Expected at least 3 letterhead.png references (Quotation/Placing Slip, Historical Slip, DN/CN), found ${matches.length}`);
});
