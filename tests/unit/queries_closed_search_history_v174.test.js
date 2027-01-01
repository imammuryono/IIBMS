const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Transactions -> Queries Closed Quotations provides dedicated search tool and clickable Reg No. Quotation Registration History modal', () => {
  const appPath = path.join(__dirname, '../../frontend/js/app.js');
  const code = fs.readFileSync(appPath, 'utf8');

  assert.ok(code.includes('function openQuotationFormHistoryModal(rec)'), 'Must define openQuotationFormHistoryModal');
  const hStart = code.indexOf('function openQuotationFormHistoryModal(rec)');
  const hEnd = code.indexOf('async function renderTxnQueriesView(container)', hStart);
  const hSlice = code.slice(hStart, hEnd);

  assert.ok(hSlice.includes('Quotation Registration Form History'), 'Modal must show Quotation Registration Form History header');
  assert.ok(hSlice.includes('qh-tab-risk') && hSlice.includes('qh-tab-insurance') && hSlice.includes('qh-tab-installment') && hSlice.includes('qh-tab-closing'), 'Modal must include Quotation Registration tabs');
  assert.ok(hSlice.includes('readonly'), 'Modal inputs must be read-only');
  assert.ok(!hSlice.includes('type="submit"'), 'Read-only history modal must not have submit button');
  assert.ok(hSlice.includes("roInput('Renewal'"), 'Closed Quotation history must label endors renewal code as Renewal');

  const qStart = code.indexOf('async function renderTxnQueriesView(container)');
  const qEnd = code.indexOf('// ==================== QUOTATION MANAGEMENT', qStart);
  const qSlice = code.slice(qStart, qEnd);

  assert.ok(qSlice.includes('id="txnClosedQuerySearch"'), 'Closed Quotations table must include dedicated search input');
  assert.ok(qSlice.includes('id="txnClosedQuerySearchClear"'), 'Closed Quotations search must include clear button');
  assert.ok(qSlice.includes('const applyClosedQueryFilter = () =>'), 'Closed Quotations search must wire real-time filter');
  assert.ok(qSlice.includes('id="txnClosedQueryTable"') && qSlice.includes('>Reg No</th>') && qSlice.includes('>Policy No.</th>') && qSlice.includes('>QQ Name</th>') && qSlice.includes('>Actions</th>'), 'Closed Quotations table must include standardized v2.03 headers');
  assert.ok(qSlice.includes('id="txnClosedQueryTable"') && qSlice.includes('>Reg No</th>') && qSlice.includes('>Policy No.</th>') && qSlice.includes('>QQ Name</th>') && qSlice.includes('>Actions</th>'), 'Closed Quotations table must include standardized v2.03 headers');
  assert.ok(qSlice.includes('colspan="10"'), 'Closed Quotations empty states must span all 10 columns');
  assert.ok(qSlice.includes('btn-closed-reg-history'), 'Reg No. in Closed Quotations must be clickable to open form history');
  assert.ok(qSlice.includes('openQuotationFormHistoryModal(rec)'), 'Clicking Reg No. must invoke openQuotationFormHistoryModal');
});
