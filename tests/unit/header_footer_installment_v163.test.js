const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Header & Footer image assets exist in frontend/assets/', () => {
  for (const fn of ['header_kiri.png', 'header_kanan.png', 'footer_kanan.png']) {
    const p = path.join(__dirname, '../../frontend/assets', fn);
    assert.ok(fs.existsSync(p), `Missing frontend/assets/${fn}`);
    assert.ok(fs.statSync(p).size > 1000, `Asset ${fn} should be non-empty`);
  }
});

test('All printouts apply header_kiri.png, header_kanan.png, footer_kanan.png and DN/CN reprint remark is in footer at 8px', () => {
  const appPath = path.join(__dirname, '../../frontend/js/app.js');
  const code = fs.readFileSync(appPath, 'utf8');
  assert.ok(code.includes('function buildPrintHeaderHtml()'));
  assert.ok(code.includes('function buildPrintFooterHtml('));
  assert.ok(code.includes('assets/header_kiri.png'));
  assert.ok(code.includes('assets/header_kanan.png'));
  assert.ok(code.includes('assets/footer_kanan.png'));
  assert.ok(code.includes('font-size:8px;'));
  assert.ok(code.includes('buildPrintFooterHtml(reprintRemarkText)'));
});

test('Installment default label is Installment 100% premium for 1 row and Installment #1, #2 for multiple rows', () => {
  const appPath = path.join(__dirname, '../../frontend/js/app.js');
  const code = fs.readFileSync(appPath, 'utf8');
  assert.ok(code.includes('Installment 100% premium'));
  assert.ok(code.includes('function normalizeInstallmentRowLabels(rows)'));
});
