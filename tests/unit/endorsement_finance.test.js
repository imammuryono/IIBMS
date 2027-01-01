const test = require('node:test');
const assert = require('node:assert/strict');
const {
  calculateEndorsementAccounting,
  calculateEndorsementPremium,
} = require('../../backend/modules/underwriting/underwriting.service');

test('financial endorsement prorates sum-insured change and adds fees on decreases', () => {
  const increase = calculateEndorsementPremium({
    endorsementType: 'FINANCIAL',
    financialType: 'PREMIUM_ADJUSTMENT',
    policy: { sum_insured: 100000 },
    details: { new_sum_insured: 120000, rate_pct: 2, discount_pct: 10, prorata_days: 365, policy_fee: 50, stamp_duty: 25 },
  });
  assert.deepEqual(
    { grossDelta: increase.grossDelta, discountDelta: increase.discountDelta, netDelta: increase.netDelta },
    { grossDelta: 400, discountDelta: 40, netDelta: 435 }
  );

  const decrease = calculateEndorsementPremium({
    endorsementType: 'FINANCIAL',
    financialType: 'PREMIUM_ADJUSTMENT',
    policy: { sum_insured: 100000 },
    details: { new_sum_insured: 80000, rate_pct: 2, discount_pct: 10, prorata_days: 365, policy_fee: 50, stamp_duty: 25 },
  });
  assert.deepEqual(
    { grossDelta: decrease.grossDelta, discountDelta: decrease.discountDelta, netDelta: decrease.netDelta },
    { grossDelta: -400, discountDelta: -40, netDelta: -285 }
  );
});

test('cancellation computes pro-rata and short-period return premiums', () => {
  const proRata = calculateEndorsementPremium({
    endorsementType: 'FINANCIAL',
    financialType: 'CANCELLATION',
    effectiveDate: '2025-04-01',
    policy: { inception_date: '2025-01-01', gross_premium: 1200 },
    details: { discount_pct: 10, refund_basis: 'PRO_RATA' },
  });
  assert.equal(proRata.daysOnRisk, 90);
  assert.equal(proRata.grossDelta, -904.11);
  assert.equal(proRata.discountDelta, -90.41);
  assert.equal(proRata.netDelta, -813.7);

  const shortPeriod = calculateEndorsementPremium({
    endorsementType: 'FINANCIAL',
    financialType: 'CANCELLATION',
    effectiveDate: '2025-01-31',
    policy: { inception_date: '2025-01-01', gross_premium: 1200 },
    details: { discount_pct: 0, refund_basis: 'SHORT_PERIOD' },
  });
  assert.equal(shortPeriod.daysOnRisk, 30);
  assert.equal(shortPeriod.grossDelta, -1000);
  assert.equal(shortPeriod.netDelta, -1000);
});

test('short-period cancellation keeps all premium earned after nine months', () => {
  const result = calculateEndorsementPremium({
    endorsementType: 'FINANCIAL',
    financialType: 'CANCELLATION',
    effectiveDate: '2025-10-28',
    policy: { inception_date: '2025-01-01', gross_premium: 1200 },
    details: { discount_pct: 0, refund_basis: 'SHORT_PERIOD' },
  });
  assert.equal(result.earnedFraction, 1);
  assert.equal(result.grossDelta, 0);
  assert.equal(result.netDelta, 0);
});

test('endorsement accounting applies quoted commission and tax rates with signed CN amounts', () => {
  const insurers = [
    { share_pct: 60, commission_pct: 10 },
    { share_pct: 40, commission_pct: 5 },
  ];
  const debit = calculateEndorsementAccounting({
    grossDelta: 1000, discountDelta: 50, policyFee: 20, stampDuty: 10,
    insurers, pphPct: 2, ppnPct: 11,
  });
  assert.deepEqual(
    { commission: debit.commissionAmount, tax: debit.taxAmount, receivable: debit.totalReceivable, payable: debit.netPayableInsurer },
    { commission: 76, tax: 9.88, receivable: 980, payable: 874 }
  );

  const credit = calculateEndorsementAccounting({
    grossDelta: -1000, discountDelta: -50, policyFee: 20, stampDuty: 10,
    insurers, pphPct: 2, ppnPct: 11,
  });
  assert.deepEqual(
    { commission: credit.commissionAmount, tax: credit.taxAmount, receivable: credit.totalReceivable, payable: credit.netPayableInsurer },
    { commission: -76, tax: -9.88, receivable: -920, payable: -874 }
  );
});
