const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function loadFile(relPath) {
  return fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
}

function loadV209Helpers() {
  const src = loadFile('frontend/js/app.js');
  const start = src.indexOf('function classifyTxnBusinessType(');
  const end = src.indexOf('function wireQueriesTableUniformFilters(', start);
  assert.ok(start !== -1 && end !== -1, 'v2.09 uniform filter helpers must exist in frontend/js/app.js');
  const stubEscape = 'const escapeHtml = (s) => String(s ?? "");';
  return new Function(`${stubEscape}\n${src.slice(start, end)}\nreturn { classifyTxnBusinessType, extractTxnFilterOptions, filterTxnRecordsUniform, buildUniformTxnToolbarHtml };`)();
}

test('v2.09 Transactions -> Rollback removes Transaction Audit & Reversal Log table while keeping Rollback table intact', () => {
  const src = loadFile('frontend/js/app.js');
  const rbStart = src.indexOf('async function renderTxnRollbackView(container) {');
  const rbEnd = src.indexOf('async function renderTxnInvoiceView(container) {', rbStart);
  assert.ok(rbStart !== -1 && rbEnd !== -1, 'renderTxnRollbackView must exist');
  const rbBlock = src.slice(rbStart, rbEnd);

  assert.ok(!rbBlock.includes('Transaction Audit & Reversal Log'), 'Transaction Audit & Reversal Log table must be removed from Rollback view');
  assert.ok(rbBlock.includes('id="rollbackQuotationTable"'), 'Rollback Closed Quotations table must remain intact');
});

test('v2.09 all 7 Underwriting transaction tables expose uniform Year, Marketing, Agent, and Type filters with Rollback-style toolbar', () => {
  const src = loadFile('frontend/js/app.js');
  const requiredControls = [
    // Queries -> Risk Register
    'id="txnQueryYearFilter"', 'id="txnQueryMarketingFilter"', 'id="txnQueryAgentFilter"', 'id="txnQueryTypeFilter"',
    // Queries -> Closed Quotations
    'id="txnClosedQueryYearFilter"', 'id="txnClosedQueryMarketingFilter"', 'id="txnClosedQueryAgentFilter"', 'id="txnClosedQueryTypeFilter"',
    // Registration Quotation -> Quotation List
    'id="quotListYearFilter"', 'id="quotListMarketingFilter"', 'id="quotListAgentFilter"', 'id="quotListTypeFilter"',
    // Renewal -> Submit Renewal Quotation to Insurer
    "yearId: 'renewalSubmitYearFilter'", "marketingId: 'renewalSubmitMarketingFilter'", "agentId: 'renewalSubmitAgentFilter'", "typeId: 'renewalSubmitTypeFilter'",
    // Renewal -> Policies & Renewal Schedule
    "yearId: 'renewalSchedYearFilter'", "marketingId: 'renewalSchedMarketingFilter'", "agentId: 'renewalSchedAgentFilter'", "typeId: 'renewalSchedTypeFilter'",
    // Closed Quotation
    "yearId: 'closedTableYearFilter'", "marketingId: 'closedTableMarketingFilter'", "agentId: 'closedTableAgentFilter'", "typeId: 'closedTableTypeFilter'",
    // Deleted Quotation
    "yearId: 'deletedTableYearFilter'", "marketingId: 'deletedTableMarketingFilter'", "agentId: 'deletedTableAgentFilter'", "typeId: 'deletedTableTypeFilter'",
  ];
  for (const ctrl of requiredControls) {
    assert.ok(src.includes(ctrl), `frontend/js/app.js must contain ${ctrl}`);
  }
});

test('v2.09 backend quotation_slip.service supports optional Year, Marketing, Agent, and business_type filters for Quotation List 10-row paging', () => {
  const svc = loadFile('backend/modules/underwriting/quotation_slip.service.js');
  assert.ok(svc.includes("business_type = ''"), 'listQuotationRecords must accept business_type parameter');
  assert.ok(svc.includes("YEAR(CASE WHEN qr.transaction_type = 'ENDORSEMENT'"), 'listQuotationRecords must filter endorsement reports by effective date');
  assert.ok(svc.includes('AND m.name = ?') && svc.includes('AND a.name = ?'), 'listQuotationRecords must support Marketing & Agent filters');
});

test('v2.09 filterTxnRecordsUniform & buildUniformTxnToolbarHtml filter accurately and render Rollback-aligned toolbar', () => {
  const { classifyTxnBusinessType, extractTxnFilterOptions, filterTxnRecordsUniform, buildUniformTxnToolbarHtml } = loadV209Helpers();
  const sample = [
    { reg_no: 'QUOT/001', client_name: 'PT Satu', inception_date: '2026-01-10', marketing_name: 'Andi', agent_name: 'Agen A', endors: '' },
    { reg_no: 'QUOT/002', client_name: 'PT Dua', inception_date: '2025-06-15', marketing_name: 'Budi', agent_name: 'Agen B', endors: 'RENEWAL', renewal_source_id: 5 },
  ];
  const endorsement = {
    reg_no: 'END/001',
    transaction_type: 'ENDORSEMENT',
    inception_date: '2021-01-01',
    effective_date: '2026-06-01',
    marketing_name: 'Andi',
    agent_name: 'Agen A',
  };

  assert.equal(classifyTxnBusinessType(sample[0]), 'New Business');
  assert.equal(classifyTxnBusinessType(sample[1]), 'Renewal');
  assert.equal(classifyTxnBusinessType(endorsement), 'Endorsement');
  assert.equal(filterTxnRecordsUniform([endorsement], [], { year: '2026', type: 'Endorsement' }).length, 1);
  assert.deepEqual(extractTxnFilterOptions([endorsement]).years, ['2026']);
  assert.equal(filterTxnRecordsUniform(sample, [], { year: '2026', marketing: 'Andi', agent: 'Agen A', type: 'New Business' }).length, 1);
  assert.equal(filterTxnRecordsUniform(sample, [], { type: 'Renewal' }).length, 1);

  const html = buildUniformTxnToolbarHtml({
    searchId: 's1', clearId: 'c1', yearId: 'y1', marketingId: 'm1', agentId: 'a1', typeId: 't1',
    yearOptions: ['2026'], marketingOptions: ['Andi'], agentOptions: ['Agen A'],
  });
  assert.ok(html.includes('bg-slate-50/70'), 'Uniform toolbar must match Rollback styling');
  assert.ok(html.includes('New Business') && html.includes('Renewal'), 'Type dropdown must include New Business and Renewal');
});
