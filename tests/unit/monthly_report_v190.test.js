const test = require('node:test');
const assert = require('node:assert/strict');
const {
  MONTHLY_REPORT_TITLE,
  MONTHLY_CLOSED_POLICY_TITLE,
  MONTHLY_CLOSED_POLICY_PAGE_SIZE,
  INSURED_COLUMN_STYLE,
  isYoYOrGrowthHeader,
  stripYoYComparisonColumns,
  paginateMonthlyClosedPolicy,
} = require('../../frontend/js/monthly_report_v190.js');

test('v1.90 titles match Monthly Report and Monthly Closed Policy', () => {
  assert.equal(MONTHLY_REPORT_TITLE, 'Monthly Report');
  assert.equal(MONTHLY_CLOSED_POLICY_TITLE, 'Monthly Closed Policy');
  assert.equal(MONTHLY_CLOSED_POLICY_PAGE_SIZE, 10);
});

test('v1.90 strips YoY comparison and % growth columns while preserving PPH 2% and PPN 2.2%', () => {
  const inputCols = [
    'MONTH',
    'PREMIUM',
    'LAST YEAR PREMIUM',
    'YoY Growth (%)',
    'BROKERAGE',
    'DISCOUNT',
    'PPH 2%',
    'PPN 2.2%',
    'AGENT COMMISSION',
    'NET BROKERAGE',
    '% Kenaikan/Penurunan',
  ];

  assert.equal(isYoYOrGrowthHeader('PPH 2%'), false);
  assert.equal(isYoYOrGrowthHeader('PPN 2.2%'), false);
  assert.equal(isYoYOrGrowthHeader('LAST YEAR PREMIUM'), true);
  assert.equal(isYoYOrGrowthHeader('YoY Growth (%)'), true);
  assert.equal(isYoYOrGrowthHeader('% Kenaikan/Penurunan'), true);

  const cleaned = stripYoYComparisonColumns(inputCols);
  assert.deepEqual(cleaned, [
    'MONTH',
    'PREMIUM',
    'BROKERAGE',
    'DISCOUNT',
    'PPH 2%',
    'PPN 2.2%',
    'AGENT COMMISSION',
    'NET BROKERAGE',
  ]);
});

test('v1.90 INSURED column style prevents text overlap', () => {
  assert.equal(INSURED_COLUMN_STYLE.whiteSpace, 'normal');
  assert.equal(INSURED_COLUMN_STYLE.wordBreak, 'break-word');
  assert.equal(INSURED_COLUMN_STYLE.minWidth, '220px');
});

test('v1.90 Monthly Closed Policy paginates strictly at 10 rows per page with continuous numbering', () => {
  const items = Array.from({ length: 23 }, (_, i) => ({ policy_no: `POL-${i + 1}`, insured: `PT Insured ${i + 1}` }));

  const p1 = paginateMonthlyClosedPolicy(items, 1);
  assert.equal(p1.rows.length, 10);
  assert.equal(p1.totalPages, 3);
  assert.equal(p1.numberedRows[0]._rowNo, 1);
  assert.equal(p1.numberedRows[9]._rowNo, 10);

  const p2 = paginateMonthlyClosedPolicy(items, 2);
  assert.equal(p2.rows.length, 10);
  assert.equal(p2.numberedRows[0]._rowNo, 11);
  assert.equal(p2.numberedRows[9]._rowNo, 20);

  const p3 = paginateMonthlyClosedPolicy(items, 3);
  assert.equal(p3.rows.length, 3);
  assert.equal(p3.numberedRows[0]._rowNo, 21);
  assert.equal(p3.numberedRows[2]._rowNo, 23);
});
