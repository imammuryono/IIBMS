const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('v2.19 @media print reserves exact header/footer safe padding so Save as PDF matches on-screen DN/CN/Slip preview without overlap', () => {
  const appJs = fs.readFileSync(path.join(process.cwd(), 'frontend', 'js', 'app.js'), 'utf8');
  const start = appJs.indexOf('function buildPrintLetterheadPageCss()');
  const end = appJs.indexOf('function buildPrintHeaderHtml()', start);
  assert.ok(start !== -1 && end !== -1, 'buildPrintLetterheadPageCss must exist');
  const cssBlock = appJs.slice(start, end);

  assert.ok(
    cssBlock.includes('padding: 114px 48px 88px 48px !important;'),
    '@media print must reserve 114px top padding (below fixed header) and 88px bottom padding (above fixed footer)'
  );
  assert.ok(
    cssBlock.includes('padding: 24px 48px 0 48px !important;')
      && cssBlock.includes('padding: 0 48px 0 48px !important;'),
    'Fixed print header and footer must share identical 48px left/right margins with document content'
  );
  assert.ok(
    cssBlock.includes('min-height: auto !important;'),
    '@media print must reset min-height to auto so single-page DN/CN never spills onto a blank page 2'
  );
  assert.ok(
    cssBlock.includes('mix-blend-mode: multiply;'),
    'Header and footer PNG logos must blend transparently over letterhead.png'
  );
  assert.ok(
    cssBlock.includes('bottom: 0 !important;')
      && cssBlock.includes('width: 210mm !important;')
      && cssBlock.includes('height: 297mm !important;'),
    'Must preserve full-A4 letterhead and bottom-0 footer positioning'
  );
});
