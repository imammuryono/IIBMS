const test = require('node:test');
const assert = require('node:assert/strict');
const { validateQuotationRecordPayload } = require('../../backend/modules/underwriting/quotation_slip.service');

test('validateQuotationRecordPayload supports separated insured object and coverage breakdowns', () => {
  const clean = validateQuotationRecordPayload({
    type_ins: 'GI',
    cob: '1',
    sub_cob: '1',
    client: '1',
    effective_date: '2026-12-13',
    status: 'Not Closed',
    vehicle_breakdown: [{ unit_desc: '15 Unit Truck Hongyan Head Tractor - Pool Marunda', qty: 15, sum_insured: 9000000000 }],
    coverage_breakdown: [{ coverage_key: 'OPT_II_COMP', coverage_opt: 'Option II : Comprehensive + Extended Cover', rate: 1.35 }],
  });
  assert.equal(clean.cob_id, 1);
  assert.equal(clean.sub_cob_id, 1);
  assert.equal(clean.client_id, 1);
  assert.equal(clean.vehicle_breakdown.length, 1);
  assert.equal(clean.coverage_breakdown.length, 1);
});

test('validateQuotationRecordPayload preserves quotation_late and status fields', () => {
  const clean = validateQuotationRecordPayload({
    type_ins: 'GI',
    cob: '1',
    sub_cob: '1',
    client: '1',
    effective_date: '2026-12-13',
    quotation_late: '5 hari (Open)',
    status: 'Not Closed',
  });
  assert.equal(clean.quotation_late, '5 hari (Open)');
  assert.equal(clean.status, 'Not Closed');
});

test('validateQuotationRecordPayload persists a valid manual co-insurance discount total and rejects amounts above gross premium', () => {
  const payload = {
    type_ins: 'GI',
    cob: '1',
    sub_cob: '1',
    client: '1',
    effective_date: '2026-12-13',
    co_insurance: 'Yes',
    premium_num: 1000,
    premium_details: {
      gross_premium: 1000,
      discount_amount: 125,
      discount_amount_override: 1,
    },
  };
  const clean = validateQuotationRecordPayload(payload);
  assert.equal(clean.premium_details.discount_amount, 125);
  assert.equal(clean.premium_details.discount_amount_override, 1);
  assert.throws(
    () => validateQuotationRecordPayload({
      ...payload,
      premium_details: { ...payload.premium_details, discount_amount: 1001 },
    }),
    (err) => err.code === 'ERR_INVALID_DISCOUNT_AMOUNT'
  );
});
