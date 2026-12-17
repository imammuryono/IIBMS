const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validateQuotationRecordPayload } = require('../../backend/modules/underwriting/quotation_slip.service');

test('validateQuotationRecordPayload blocks Closing when Policy No. is empty', () => {
  assert.throws(
    () => validateQuotationRecordPayload({
      type_ins: 'GI',
      cob: '1',
      sub_cob: '1',
      client: '1',
      effective_date: '2026-12-16',
      policy_no: '',
      closing_status: 'Closed',
      status: 'Closed',
    }),
    (err) => err.statusCode === 422 && err.code === 'ERR_POLICY_NO_REQUIRED'
  );
});

test('validateQuotationRecordPayload syncs Status = Closed when Policy No. is filled and Closing Status = Closed', () => {
  const clean = validateQuotationRecordPayload({
    type_ins: 'GI',
    cob: '1',
    sub_cob: '1',
    client: '1',
    effective_date: '2026-12-16',
    policy_no: 'POL-MV-2026-0099',
    closing_status: 'Closed',
    status: 'Not Closed',
  });
  assert.equal(clean.closing_status, 'Closed');
  assert.equal(clean.status, 'Closed');
  assert.equal(clean.policy_no, 'POL-MV-2026-0099');
});

test('Slip Discount displays percentage only without repeated label and parentheses minus format in Premium Calculation', () => {
  const appPath = path.join(__dirname, '../../frontend/js/app.js');
  const code = fs.readFileSync(appPath, 'utf8');
  assert.ok(code.includes('<strong>${escapeHtml(formatEnglishDecimal(discPctVal))}%</strong></td>'));
  assert.ok(code.includes('(${formatSlipCommaDecimal(discAmt)})</td>'));
});
