const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('quotation_slip.service supports ALL_ACTIVE status_filter and searches policy_no & client_qq', () => {
  const svcPath = path.join(__dirname, '../../backend/modules/underwriting/quotation_slip.service.js');
  const code = fs.readFileSync(svcPath, 'utf8');
  assert.ok(code.includes("if (status_filter === 'ALL_ACTIVE')"), 'Should support ALL_ACTIVE status_filter');
  assert.ok(code.includes('qr.policy_no LIKE ?'), 'Should search by policy_no');
  assert.ok(code.includes('qr.client_qq LIKE ?'), 'Should search by client_qq');
});

test('Transactions -> Queries displays all Quotation Registration statuses (Closed, Not Closed, Re Open) in Read-Only mode with search tool', () => {
  const appPath = path.join(__dirname, '../../frontend/js/app.js');
  const code = fs.readFileSync(appPath, 'utf8');
  const fnStart = code.indexOf('async function renderTxnQueriesView(container)');
  assert.ok(fnStart !== -1, 'renderTxnQueriesView must exist');
  const nextFn = code.indexOf('// ==================== QUOTATION MANAGEMENT', fnStart);
  const fnSlice = nextFn !== -1 ? code.slice(fnStart, nextFn) : code.slice(fnStart, fnStart + 15000);
  assert.ok(fnSlice.includes("fetchAllQuotationRecords('ALL_ACTIVE')"), 'Should load every page of active quotation records');
  assert.ok(fnSlice.includes("record.transaction_type !== 'ENDORSEMENT'"), 'Open/reopened endorsements must stay out of quotation counts');
  assert.ok(fnSlice.includes("record.status || '').toLowerCase() === 'closed'"), 'Only closed endorsements should appear in production inquiry');
  assert.ok(fnSlice.includes('btn-query-closed-endorsement'), 'Closed endorsements must have an endorsement action in production inquiry');
  assert.ok(fnSlice.includes('id="txnQuerySearch"'), 'Should include real-time search input');
  assert.ok(fnSlice.includes('id="txnQueryStatusFilter"'), 'Should include status filter dropdown');
  assert.ok(fnSlice.includes('btn-view-quot-ro'), 'Should include Read-Only View button');
  assert.ok(fnSlice.includes('openQuotationReadOnlyModal('), 'Should open Read-Only Quotation modal');
  assert.ok(fnSlice.includes('btn-edit-query-reg'), 'Reg No. must be clickable to open Quotation Registration');
  assert.ok(fnSlice.includes('pendingQuotationEditId'), 'Reg No. click must pass the selected record for edit');
  assert.ok(fnSlice.includes("activeView = 'quotations'"), 'Reg No. click must navigate to Quotation Registration');
  assert.ok(fnSlice.includes('txnQueryPageSize = 10'), 'Risk Register must paginate 10 rows per page');
  assert.ok(fnSlice.includes('txnClosedQueryPageSize = 10'), 'Closed Production table must paginate 10 rows per page');
  assert.ok(fnSlice.includes('txnQueryPagination'), 'Risk Register must render pagination controls');
  assert.ok(fnSlice.includes('txnClosedQueryPagination'), 'Closed Production table must render pagination controls');
  assert.ok(!fnSlice.includes('btn-edit-quot'), 'Queries table must not expose Edit button');
  assert.ok(!fnSlice.includes('btn-del-quot'), 'Queries table must not expose Delete button');
});
