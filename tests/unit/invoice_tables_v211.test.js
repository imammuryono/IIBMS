const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function getInvoiceViewBlock() {
  const src = fs.readFileSync(path.join(process.cwd(), 'frontend', 'js', 'app.js'), 'utf8');
  const start = src.indexOf('async function renderTxnInvoiceView(container) {');
  const end = src.indexOf('async function renderQuotationsFilteredView(', start);
  assert.ok(start !== -1 && end !== -1, 'renderTxnInvoiceView must exist in frontend/js/app.js');
  return src.slice(start, end);
}

function extractHeadersById(block, tableId) {
  const s = block.indexOf(`id="${tableId}"`);
  const e = block.indexOf('</table>', s);
  assert.ok(s !== -1 && e !== -1, `Table #${tableId} must exist`);
  const tbl = block.slice(s, e);
  const theadMatch = tbl.match(/<thead[\s\S]*?<\/thead>/i);
  assert.ok(theadMatch, `Table #${tableId} must have a <thead>`);
  return Array.from(theadMatch[0].matchAll(/<th[^>]*>([\s\S]*?)<\/th>/gi))
    .map((m) => m[1].replace(/<[^>]+>/g, '').trim());
}

test('v2.11 Debit Notes (8 cols) & Credit Notes (9 cols) use stacked anti-overlap layout and 10-row pagination', () => {
  const block = getInvoiceViewBlock();

  assert.deepEqual(extractHeadersById(block, 'invoiceDebitNotesTable'), [
    'No.', 'DN No.', 'Policy No.', 'Client', 'QQ Name', 'Total Due', 'Status', 'Action',
  ]);
  assert.deepEqual(extractHeadersById(block, 'invoiceCreditNotesTable'), [
    'No.', 'CN No.', 'Policy No.', 'Client', 'QQ Name', 'Insurer', 'Brokerage', 'Status', 'Action',
  ]);

  assert.ok(!block.includes('lg:grid-cols-2'), 'DN & CN cards must stack vertically full-width to prevent text overlap');
  assert.ok(block.includes('id="invoiceDnPagination"') && block.includes('id="invoiceCnPagination"'), 'DN & CN must include pagination containers');
  assert.ok(block.includes('const pageSize = 10;'), 'DN & CN must paginate strictly at 10 rows per page');
});

test('v2.11 Recorded Official Policies uses exact 9-column headers, uniform Rollback-style Search + 4 Filters, and 10-row pagination', () => {
  const block = getInvoiceViewBlock();

  assert.deepEqual(extractHeadersById(block, 'invoiceRecordedPoliciesTable'), [
    'No', 'Reg No', 'Policy No.', 'Client', 'QQ Name', 'COB', 'Inception date', 'Expiry date', 'Status',
  ]);

  assert.ok(block.includes('id="invoicePolicyUniformToolbar"') && block.includes('bg-slate-50/70'), 'Recorded Official Policies must use uniform Rollback-style toolbar');
  assert.ok(block.includes('id="invoicePolicySearch"'), 'Must keep real-time search input');
  assert.ok(
    block.includes('id="invoicePolicyYearFilter"')
      && block.includes('id="invoicePolicyMarketingFilter"')
      && block.includes('id="invoicePolicyAgentFilter"')
      && block.includes('id="invoicePolicyTypeFilter"'),
    'Must provide Year, Marketing, Agent, and Type (New Business / Renewal) filters'
  );
  assert.ok(block.includes('id="invoicePolicyPagination"') && block.includes('id="invoicePolicyPrev"') && block.includes('id="invoicePolicyNext"'), 'Recorded Official Policies must provide 10-row pagination controls');
});
