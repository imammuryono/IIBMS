const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function getQueriesClosedTableHtml() {
  const src = fs.readFileSync(path.join(process.cwd(), 'frontend', 'js', 'app.js'), 'utf8');
  const start = src.indexOf('id="txnClosedQueryTable"');
  const end = src.indexOf('</table>', start);
  assert.ok(start !== -1 && end !== -1, 'txnClosedQueryTable must exist in frontend/js/app.js');
  return src.slice(start, end);
}

test('v2.05/v2.06 Transactions -> Queries Closed Quotations table uses 10-column header (with No, without Quotation Late)', () => {
  const tableHtml = getQueriesClosedTableHtml();
  const theadMatch = tableHtml.match(/<thead[\s\S]*?<\/thead>/i);
  assert.ok(theadMatch, 'txnClosedQueryTable must have a <thead>');

  const headers = Array.from(theadMatch[0].matchAll(/<th[^>]*>([\s\S]*?)<\/th>/gi))
    .map((m) => m[1].replace(/<[^>]+>/g, '').trim());

  assert.deepEqual(headers, [
    'No',
    'Reg No',
    'Policy No.',
    'Client',
    'QQ Name',
    'COB',
    'Inception / Effective date',
    'Expiry date',
    'Status',
    'Actions',
  ]);
  assert.ok(!tableHtml.includes('Quotation Late'), 'txnClosedQueryTable must not display Quotation Late');
  assert.ok(tableHtml.includes('colspan="10"'), 'Empty state row must span all 10 columns');
  assert.ok(
    tableHtml.includes('id="txnClosedQueryNoMatchRow" class="hidden"><td colspan="10"'),
    'No-match search row must span all 10 columns'
  );
});
