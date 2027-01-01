const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function loadAppJs() {
  return fs.readFileSync(path.join(process.cwd(), 'frontend', 'js', 'app.js'), 'utf8');
}

test('v2.20 Quotation Slip & Placing Slip print windows wrap content in repeating thead/tfoot table.print-page-frame so pages 2+ start below header line', () => {
  const appJs = loadAppJs();

  // 1. Historical Slip window (Queries / Closed Quotation)
  const histStart = appJs.indexOf('async function openHistoricalSlipWindow(');
  assert.ok(histStart !== -1, 'openHistoricalSlipWindow must exist');
  const histSlice = appJs.slice(histStart, histStart + 4500);
  assert.ok(
    histSlice.includes('<table class="print-page-frame">')
      && histSlice.includes('<thead class="print-page-header-spacer-group"><tr><td class="print-page-header-spacer">&nbsp;</td></tr></thead>')
      && histSlice.includes('<tfoot class="print-page-footer-spacer-group"><tr><td class="print-page-footer-spacer">&nbsp;</td></tr></tfoot>')
      && histSlice.includes('${bodyHtml}'),
    'openHistoricalSlipWindow must wrap bodyHtml inside repeating thead/tfoot table.print-page-frame'
  );

  // 2. Live Registration Slip window (Registration Quotation -> Quotation Slip / Placing Slip)
  const liveStart = appJs.indexOf('const openPrintWindowForSlip = ');
  assert.ok(liveStart !== -1, 'openPrintWindowForSlip must exist');
  const liveSlice = appJs.slice(liveStart, liveStart + 4500);
  assert.ok(
    liveSlice.includes('<table class="print-page-frame">')
      && liveSlice.includes('<thead class="print-page-header-spacer-group"><tr><td class="print-page-header-spacer">&nbsp;</td></tr></thead>')
      && liveSlice.includes('<tfoot class="print-page-footer-spacer-group"><tr><td class="print-page-footer-spacer">&nbsp;</td></tr></tfoot>')
      && liveSlice.includes('${slipHtml}'),
    'openPrintWindowForSlip must wrap slipHtml inside repeating thead/tfoot table.print-page-frame'
  );
});

test('v2.20 buildPrintLetterheadPageCss defines 118px repeating header spacer, 88px repeating footer spacer, and removes double-padding inside table.print-page-frame', () => {
  const appJs = loadAppJs();
  const cssStart = appJs.indexOf('function buildPrintLetterheadPageCss()');
  const cssEnd = appJs.indexOf('function buildPrintHeaderHtml()', cssStart);
  assert.ok(cssStart !== -1 && cssEnd !== -1, 'buildPrintLetterheadPageCss must exist');
  const cssBlock = appJs.slice(cssStart, cssEnd);

  assert.ok(cssBlock.includes('height: 118px !important;'), 'Repeating thead header spacer must reserve 118px below header line on every PDF page');
  assert.ok(cssBlock.includes('height: 88px !important;'), 'Repeating tfoot footer spacer must reserve 88px above footer on every PDF page');
  assert.ok(
    cssBlock.includes('table.print-page-frame .print-doc-page-sheet,')
      && cssBlock.includes('table.print-page-frame #printableQuotationSlip')
      && cssBlock.includes('padding: 0 48px 0 48px !important;'),
    'table.print-page-frame slip containers must clear vertical padding in @media print to prevent double padding on page 1'
  );
});
