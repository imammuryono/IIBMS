const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  isClosedQuotationRecord,
  buildClosedQuotationRows,
} = require('../../frontend/js/closed_quotation_v184.js');

const quotRows = [
  { id: 10, reg_no: 'QUOT/001', policy_no: 'POL-001', client_name: 'PT Maju', client_qq: 'Cabang Jkt', cob_name: 'Motor Vehicle', status: 'Closed', closing_status: 'Closed', currency_code: 'IDR', premium_details: { gross_premium: 15000000, discount_pct: 10 } },
  { id: 11, reg_no: 'QUOT/002', policy_no: 'POL-002', client_name: 'PT Open', status: 'Not Closed', closing_status: 'Not Closed', premium_amount: 5000000 },
  { id: 12, reg_no: 'QUOT/003', policy_no: 'POL-003', client_name: 'PT SoftDel', status: 'Closed', closing_status: 'Closed', is_active: 0, premium_amount: 8000000 },
];

const legacyRows = [
  { id: 20, policy_number: 'pol-001', customer_name: 'PT Maju Legacy', lob_code: 'MV', status: 'ACTIVE', gross_premium: 1000 },
  { id: 21, policy_number: 'POL-009', customer_name: 'PT Legacy Closed', lob_name: 'Fire', status: 'Closed', gross_premium: 25000000 },
];

assert.equal(isClosedQuotationRecord(quotRows[0]), true);
assert.equal(isClosedQuotationRecord(quotRows[1]), false);
assert.equal(isClosedQuotationRecord(quotRows[2]), false);

const result = buildClosedQuotationRows(quotRows, legacyRows);
assert.equal(result.length, 2);
assert.equal(result[0].policy_no, 'POL-001');
assert.equal(result[0].client_name, 'PT Maju QQ Cabang Jkt');
assert.equal(result[0].gross_premium, 15000000);
assert.equal(result[1].policy_no, 'POL-009');
assert.equal(result[1].source, 'policies');
assert.equal(typeof buildClosedQuotationRows, 'function');

const appSource = fs.readFileSync(path.join(__dirname, '../../frontend/js/app.js'), 'utf8');
const fnStart = appSource.indexOf('async function renderTxnClosedQuotationView(container)');
const fnEnd = appSource.indexOf('async function renderTxnDeletedQuotationView(container)', fnStart);
const fnSlice = appSource.slice(fnStart, fnEnd);
assert.ok(fnSlice.includes('status_filter=CLOSED'), 'Closed Quotation page must load Closed quotation records');
assert.ok(fnSlice.includes('closedQuotationPageSize = 10'), 'Closed Quotation page must use 10 rows per page');
assert.ok(fnSlice.includes('id="closedQuotationPagination"'), 'Closed Quotation page must render pagination');
assert.ok(fnSlice.includes('>No.<'), 'Closed Quotation table must include No. header');
assert.ok(fnSlice.includes('>Reg No.<'), 'Closed Quotation table must include Reg No. header');
assert.ok(fnSlice.includes('>Policy No.<'), 'Closed Quotation table must include Policy No. header');
assert.ok(fnSlice.includes('>Inception Date<'), 'Closed Quotation table must include Inception Date header');
assert.ok(fnSlice.includes('>Expiry Date<'), 'Closed Quotation table must include Expiry Date header');
assert.ok(fnSlice.includes('>TSI<'), 'Closed Quotation table must include TSI header');
assert.ok(fnSlice.includes('>Earned Premium<'), 'Closed Quotation table must include Earned Premium header');
assert.ok(fnSlice.includes('>Unearned Premium<'), 'Closed Quotation table must include Unearned Premium header');
assert.ok(fnSlice.includes('closed-quotation-table'), 'Closed Quotation table must use a fixed professional column layout');
assert.ok(fnSlice.includes('whitespace-nowrap'), 'Closed Quotation numeric and date values must stay on one line');
assert.ok(fnSlice.includes('data-close-query-reg='), 'Closed Quotation Reg No. must carry the target REG number');
assert.ok(fnSlice.includes('btn-open-closed-reg-history'), 'Closed Quotation Reg No. must be clickable');
assert.ok(fnSlice.includes('openQuotationFormHistoryModal(rec)'), 'Closed Quotation Reg No. must open Quotation Registration history');
assert.ok(fnSlice.includes('View Quotation Registration Form History (Read-Only)'), 'Closed Quotation Reg No. must indicate read-only mode');
assert.ok(fnSlice.includes('cq-policy-value') && fnSlice.includes('cq-client-value'), 'Policy No. and Client values must use bounded table spans');
assert.ok(!fnSlice.includes("activeView = 'risks'"), 'Closed Quotation Reg No. must not navigate to Queries');

const cssSource = fs.readFileSync(path.join(__dirname, '../../frontend/css/custom.css'), 'utf8');
assert.ok(cssSource.includes('width: 1920px'), 'Closed Quotation table must provide enough horizontal width');
assert.ok(cssSource.includes('width: 300px'), 'Reg No. and Client columns must have sufficient fixed widths');
assert.ok(cssSource.includes('.closed-quotation-table .cq-col-reg button'), 'Closed Quotation REG No. must allow wrapped button text');

console.log('v1.84 Closed Quotation consolidation tests passed.');
