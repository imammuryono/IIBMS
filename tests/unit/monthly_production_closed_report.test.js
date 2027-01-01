const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Monthly Production report uses Closed records and displays monthly/closed portfolio tables', () => {
  const appSource = fs.readFileSync(path.join(__dirname, '../../frontend/js/app.js'), 'utf8');
  const fnStart = appSource.indexOf('async function renderReportProduction(container)');
  const fnEnd = appSource.indexOf('async function renderReportRenewals(container)', fnStart);
  const fnSlice = appSource.slice(fnStart, fnEnd);

  assert.ok(fnSlice.includes("fetchAllQuotationRecords('CLOSED')"), 'Monthly Production must load every page of closed quotation records');
  assert.ok(fnSlice.includes("rec.transaction_type === 'ENDORSEMENT' ? rec.effective_date : rec.inception_date"), 'Endorsements must display their effective date in production');
  assert.ok(fnSlice.includes('Monthly Closed Policy Production'), 'Monthly Production must show monthly closed-policy summary');
  assert.ok(fnSlice.includes('Closed Policy Portfolio'), 'Monthly Production must show closed-policy portfolio');
  assert.ok(fnSlice.includes('>Premium<'), 'Monthly pivot must include Premium column');
  assert.ok(fnSlice.includes('Grand Total'), 'Monthly summary must include grand total');
  assert.ok(fnSlice.includes('reportProductionYear'), 'Monthly Production must include year filter');
  assert.ok(fnSlice.includes('Inception'), 'Closed portfolio must include inception date');
  assert.ok(fnSlice.includes('Expiry'), 'Closed portfolio must include expiry date');
  assert.ok(fnSlice.includes('PPh 2%'), 'Monthly pivot must include PPh 2% column');
  assert.ok(fnSlice.includes('PPN 2.2%'), 'Monthly pivot must include PPN 2.2% column');
  assert.ok(fnSlice.includes('text-center font-bold text-gray-600 uppercase whitespace-nowrap w-12">No.</th>'), 'Closed Policy Portfolio must include No. before Policy No.');
  assert.ok(fnSlice.includes('closedPolicyPortfolioPageRows.map((rec, index)'), 'Closed Policy Portfolio must show sequential row numbers');
  assert.ok(fnSlice.includes('closedPolicyPortfolioPageSize = 10'), 'Closed Policy Portfolio must paginate 10 records per page');
  assert.ok(fnSlice.includes('id="closedPolicyPortfolioPagination"'), 'Closed Policy Portfolio must render pagination controls');
  assert.ok(fnSlice.includes('>Agent Commission<'), 'Closed Policy Portfolio must include Agent Commission');
  assert.ok(fnSlice.includes('>Net Brokerage<'), 'Closed Policy Portfolio must include Net Brokerage');
  assert.ok(fnSlice.includes('Agent Commission'), 'Monthly pivot must include Agent Commission column');
  assert.ok(fnSlice.includes('Net Brokerage'), 'Monthly pivot must include Net Brokerage column');
  assert.ok(fnSlice.includes('reportProductionMarketing'), 'Monthly pivot must include Marketing filter');
  assert.ok(fnSlice.includes('reportProductionAgent'), 'Monthly pivot must include Agent filter');
  assert.ok(fnSlice.includes('reportProductionRenewal'), 'Monthly pivot must include Renewal/New Business filter');
});
