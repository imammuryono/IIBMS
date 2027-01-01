const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  resolveAcquisitionCost,
  buildMonthlyProductionAcquisitionSummary,
} = require('../../frontend/js/acquisition_cost_v189.js');

test('v1.89 migration uses MySQL-compatible idempotent column checks', () => {
  const migration = fs.readFileSync(
    path.join(__dirname, '../../database/migrations/031_add_acquisition_cost_to_quotation_records.sql'),
    'utf8'
  );

  assert.ok(!migration.includes('ADD COLUMN IF NOT EXISTS'), 'Migration must not use unsupported ADD COLUMN IF NOT EXISTS syntax');
  assert.ok(migration.includes('INFORMATION_SCHEMA.COLUMNS'), 'Migration must check column existence');
  assert.ok(migration.includes('commission_scheme_id'), 'Migration must add commission_scheme_id');
  assert.ok(migration.includes('acquisition_cost_pct'), 'Migration must add acquisition_cost_pct');
  assert.ok(migration.includes('acquisition_cost_amount'), 'Migration must add acquisition_cost_amount');
  assert.ok(migration.includes('acquisition_cost_is_override'), 'Migration must add acquisition_cost_is_override');
});

const sampleCommissions = [
  { id: 1, marketing_name: 'Budi', comm_code: 'COM-01', lower_range: 0, upper_range: 50000000, year_1: 5, year_2: 3, year_3: 2, is_active: 1 },
  { id: 2, marketing_name: 'Ani', comm_code: 'COM-02', lower_range: 0, upper_range: 100000000, year_1: 7.5, year_2: 5, year_3: 3, is_active: 1 },
];

test('v1.89 blank Acquisition Cost defaults to Master Commissions scheme', () => {
  const res = resolveAcquisitionCost({
    grossPremium: 10000000,
    brokerageAmount: 1500000,
    manualPct: '',
    manualAmount: '',
    commissionsList: sampleCommissions,
    marketingName: 'Budi',
    policyYear: 1,
  });

  assert.equal(res.source, 'COMMISSION_SCHEME');
  assert.equal(res.is_override, false);
  assert.equal(res.commission_scheme_id, 1);
  assert.equal(res.acquisition_cost_pct, 5);
  assert.equal(res.acquisition_cost_amount, 500000);
  assert.equal(res.net_brokerage, 1000000);
  assert.equal(res.exclude_from_slip, true);
  assert.equal(res.affects_client_payable, false);
  assert.equal(res.affects_insurer_payable, false);
});

test('v1.89 filled Acquisition Cost (%) overrides Master Commissions scheme', () => {
  const res = resolveAcquisitionCost({
    grossPremium: 10000000,
    brokerageAmount: 1500000,
    manualPct: 2.5,
    manualAmount: '',
    commissionsList: sampleCommissions,
    marketingName: 'Budi',
  });

  assert.equal(res.source, 'MANUAL_OVERRIDE_PCT');
  assert.equal(res.is_override, true);
  assert.equal(res.acquisition_cost_pct, 2.5);
  assert.equal(res.acquisition_cost_amount, 250000);
  assert.equal(res.net_brokerage, 1250000);
});

test('v1.89 explicit zero Acquisition Cost Amount is respected as manual override (not fallback)', () => {
  const res = resolveAcquisitionCost({
    grossPremium: 10000000,
    brokerageAmount: 1500000,
    manualAmount: 0,
    commissionsList: sampleCommissions,
    marketingName: 'Budi',
  });

  assert.equal(res.source, 'MANUAL_OVERRIDE_AMOUNT');
  assert.equal(res.is_override, true);
  assert.equal(res.acquisition_cost_amount, 0);
  assert.equal(res.net_brokerage, 1500000);
});

test('v1.89 Monthly Production deducts resolved Acquisition Cost from Net Brokerage across rows', () => {
  const summary = buildMonthlyProductionAcquisitionSummary(
    [
      { policy_no: 'POL-1', marketing_name: 'Budi', gross_premium: 10000000, brokerage_amount: 1500000 },
      { policy_no: 'POL-2', marketing_name: 'Budi', gross_premium: 20000000, brokerage_amount: 3000000, acquisition_cost_is_override: 1, acquisition_cost_amount: 400000 },
    ],
    sampleCommissions
  );

  assert.equal(summary.rows[0].acquisition_cost_amount, 500000);
  assert.equal(summary.rows[0].net_brokerage, 1000000);
  assert.equal(summary.rows[1].acquisition_cost_amount, 400000);
  assert.equal(summary.rows[1].net_brokerage, 2600000);
  assert.equal(summary.grandTotal.brokerage_amount, 4500000);
  assert.equal(summary.grandTotal.acquisition_cost_amount, 900000);
  assert.equal(summary.grandTotal.net_brokerage, 3600000);
});

test('Quotation Insurance tab exposes editable Agent Commission and keeps PPN default at 2.2%', () => {
  const app = fs.readFileSync(
    path.join(__dirname, '../../frontend/js/app.js'),
    'utf8'
  );

  assert.ok(app.includes('for="insAcqCostPct"'), 'Agent Commission percentage field must exist');
  assert.ok(app.includes('for="insAcqCostAmt"'), 'Agent Commission amount field must exist');
  assert.ok(app.includes('agent_commission_amount'), 'Agent Commission amount must be persisted');
  assert.ok(app.includes('id="insPpnPct"'), 'VAT/PPN percentage field must exist');
  assert.ok(app.includes('value="2.20"'), 'VAT/PPN default must remain 2.20');
});

test('Monthly Production Net Brokerage subtracts PPH 2 percent and Agent Commission', () => {
  const app = fs.readFileSync(
    path.join(__dirname, '../../frontend/js/app.js'),
    'utf8'
  );

  assert.ok(
    app.includes('resolveBrokerage(rec) - resolvePph(rec) - resolveAgentCommission(rec)'),
    'Net Brokerage must be Brokerage minus PPH minus Agent Commission'
  );
});

test('Year-to-date Production report compares current and previous year for monthly and portfolio totals', () => {
  const app = fs.readFileSync(
    path.join(__dirname, '../../frontend/js/app.js'),
    'utf8'
  );

  assert.ok(app.includes('const previousYear = Number(reportYear) - 1'), 'Report must calculate N-1');
  assert.ok(app.includes('applyReportFilters(previousYearRecords)'), 'Previous year must use the same report filters');
  assert.ok(
    app.includes('Premium (${reportYear} : ${previousYear})') || app.includes('formatComparisonCells(row.premium, row.previous.premium)'),
    'Monthly Premium comparison must show N : N-1'
  );
  assert.ok(
    app.includes('Net Brokerage (${reportYear} : ${previousYear})') || app.includes('formatComparisonCells(row.netBrokerage, row.previous.netBrokerage)'),
    'Monthly Net Brokerage comparison must show N : N-1'
  );
  assert.ok(app.includes('Comparison (${reportYear} : ${previousYear})'), 'Closed Portfolio must show a current vs previous year comparison footer');
  assert.ok(app.includes('formatComparison(grandTotal.premium, previousGrandTotal.premium)'), 'Portfolio totals must compare Premium');
  assert.ok(app.includes('formatComparison(grandTotal.netBrokerage, previousGrandTotal.netBrokerage)'), 'Portfolio totals must compare Net Brokerage');
});
