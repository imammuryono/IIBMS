const test = require('node:test');
const assert = require('node:assert/strict');
const {
  calculateAcquisitionCost,
  buildMonthlyProductionWithAcquisition,
} = require('../../frontend/js/acquisition_cost_v188.js');

test('Acquisition Cost isolates slip & client/insurer totals and deducts from Net Brokerage', () => {
  const calc = calculateAcquisitionCost({
    grossPremium: 10000000,
    brokerageAmount: 1500000,
    acquisitionCostPct: 5,
    basis: 'brokerage',
    commissionScheme: { id: 3, code: 'COMM-MV' },
  });

  assert.equal(calc.commission_scheme_id, 3);
  assert.equal(calc.acquisition_cost_amount, 75000);
  assert.equal(calc.net_brokerage, 1425000);
  assert.equal(calc.exclude_from_slip, true);
  assert.equal(calc.affects_client_payable, false);
  assert.equal(calc.affects_insurer_payable, false);

  const reportRows = buildMonthlyProductionWithAcquisition([
    { policy_no: 'POL-01', gross_premium: 10000000, brokerage_amount: 1500000, acquisition_cost_amount: 75000 },
  ]);
  assert.equal(reportRows[0].net_brokerage, 1425000);
});
