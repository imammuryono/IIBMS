const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function loadAppJs() {
  return fs.readFileSync(path.join(process.cwd(), 'frontend', 'js', 'app.js'), 'utf8');
}

function getRollbackBlock() {
  const src = loadAppJs();
  const start = src.indexOf('let rollbackQuotationPage = 1;');
  const end = src.indexOf('async function renderTxnInvoiceView(container) {', start);
  assert.ok(start !== -1 && end !== -1, 'renderTxnRollbackView v2.08 block must exist in frontend/js/app.js');
  return src.slice(start, end);
}

function loadRollbackHelpers() {
  const block = getRollbackBlock();
  const endHelpers = block.indexOf('async function renderTxnRollbackView(container) {');
  assert.ok(endHelpers !== -1, 'Rollback helpers must precede renderTxnRollbackView');
  const snippet = block.slice(0, endHelpers);
  return new Function(`${snippet}\nreturn { classifyRollbackBusinessType, filterRollbackQuotations };`)();
}

test('v2.08 Rollback Closed Quotations removes old subtitle and uses exact 12-column headers', () => {
  const block = getRollbackBlock();
  assert.ok(
    !block.includes('Closed Quotations Eligible for Rollback'),
    'Subtitle "Closed Quotations Eligible for Rollback" must be removed'
  );

  const tblStart = block.indexOf('id="rollbackQuotationTable"');
  const tblEnd = block.indexOf('</table>', tblStart);
  assert.ok(tblStart !== -1 && tblEnd !== -1, '#rollbackQuotationTable must exist');
  const tblHtml = block.slice(tblStart, tblEnd);

  const theadMatch = tblHtml.match(/<thead[\s\S]*?<\/thead>/i);
  assert.ok(theadMatch, '#rollbackQuotationTable must have a <thead>');
  const headers = Array.from(theadMatch[0].matchAll(/<th[^>]*>([\s\S]*?)<\/th>/gi))
    .map((m) => m[1].replace(/<[^>]+>/g, '').trim());

  assert.deepEqual(headers, [
    'No',
    'Reg No',
    'Policy No.',
    'Client',
    'QQ Name',
    'COB',
    'Inception date',
    'Expiry date',
    'Quotation Late',
    'Status',
    'Reason',
    'Actions',
  ]);
  assert.ok(tblHtml.includes('colspan="12"'), 'Empty state must span all 12 columns');
});

test('v2.08 Rollback Closed Quotations provides Search, 4 Filters (Year, Marketing, Agent, Type), and 10-row Pagination', () => {
  const block = getRollbackBlock();
  assert.ok(block.includes('id="rollbackSearchInput"'), 'Must include search input');
  assert.ok(block.includes('id="rollbackYearFilter"'), 'Must include Year filter');
  assert.ok(block.includes('id="rollbackMarketingFilter"'), 'Must include Marketing filter');
  assert.ok(block.includes('id="rollbackAgentFilter"'), 'Must include Agent filter');
  assert.ok(block.includes('id="rollbackTypeFilter"'), 'Must include Type filter');
  assert.ok(block.includes('value="New Business"') && block.includes('value="Renewal"'), 'Type filter must contain New Business and Renewal options');
  assert.ok(block.includes('const pageSize = 10;'), 'Pagination must use 10 rows per page');
  assert.ok(block.includes('id="rollbackQuotationPagination"'), 'Must render pagination controls');
});

test('v2.08 filterRollbackQuotations filters by Search, Year, Marketing, Agent, and Type accurately', () => {
  const { classifyRollbackBusinessType, filterRollbackQuotations } = loadRollbackHelpers();

  const records = [
    { reg_no: 'QUOT/MV/0001', policy_no: 'POL-001', client_name: 'PT Alpha', client_qq: 'Div A', cob_name: 'Motor', inception_date: '2026-02-01', marketing_name: 'Andi', agent_name: 'Agen X', endors: '' },
    { reg_no: 'QUOT/PR/0002', policy_no: 'POL-002', client_name: 'PT Beta', client_qq: 'Div B', cob_name: 'Property', inception_date: '2025-05-10', marketing_name: 'Budi', agent_name: 'Agen Y', endors: 'RENEWAL', renewal_source_id: 12 },
  ];

  assert.equal(classifyRollbackBusinessType(records[0]), 'New Business');
  assert.equal(classifyRollbackBusinessType(records[1]), 'Renewal');

  assert.equal(filterRollbackQuotations(records, [], { type: 'Renewal' }).length, 1);
  assert.equal(filterRollbackQuotations(records, [], { year: '2026', marketing: 'Andi', agent: 'Agen X', type: 'New Business' }).length, 1);
  assert.equal(filterRollbackQuotations(records, [], { search: 'div b' }).length, 1);
  assert.equal(filterRollbackQuotations(records, [], { search: 'nonexistent' }).length, 0);
});
