const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function loadAppJs() {
  return fs.readFileSync(path.join(process.cwd(), 'frontend', 'js', 'app.js'), 'utf8');
}

function loadRenewalHelpers() {
  const src = loadAppJs();
  const start = src.indexOf('function calculateRenewalDueDays(');
  const end = src.indexOf('async function renderTxnRenewalQuotationView(container) {', start);
  assert.ok(start !== -1 && end !== -1, 'Renewal Due helpers must exist in frontend/js/app.js');
  const snippet = src.slice(start, end);
  return new Function(`${snippet}\nreturn { calculateRenewalDueDays, formatRenewalDueText, splitRenewalSchedulePolicies };`)();
}

test('v2.06 calculateRenewalDueDays counts inclusively from current date to expiry date and formatRenewalDueText omits (Closed)', () => {
  const { calculateRenewalDueDays, formatRenewalDueText } = loadRenewalHelpers();
  const refDate = new Date(2026, 11, 27); // 2026-12-27

  assert.equal(calculateRenewalDueDays('2026-12-27', refDate), 1, 'Same day must count as 1 inclusive day');
  assert.equal(calculateRenewalDueDays('2026-12-28', refDate), 2, 'Next day must count as 2 inclusive days');
  assert.equal(calculateRenewalDueDays('2027-02-08', refDate), 44, '43 days ahead + 1 inclusive = 44 days');
  assert.equal(calculateRenewalDueDays('2027-02-09', refDate), 45, '44 days ahead + 1 inclusive = 45 days');
  assert.equal(calculateRenewalDueDays('2026-12-26', refDate), -1, 'Yesterday must be -1 (1 day overdue)');
  assert.equal(calculateRenewalDueDays('', refDate), null);

  assert.equal(formatRenewalDueText(1), '1 day left');
  assert.equal(formatRenewalDueText(44), '44 days left');
  assert.equal(formatRenewalDueText(-3), '3 days overdue');
  assert.equal(formatRenewalDueText(null), '-');
  assert.ok(!formatRenewalDueText(10).includes('Closed'), 'Renewal Due must never contain (Closed)');
});

test('v2.06 splitRenewalSchedulePolicies moves < 45 days exclusively to Submit Renewal Quotation to Insurer', () => {
  const { splitRenewalSchedulePolicies } = loadRenewalHelpers();
  const refDate = new Date(2026, 11, 27); // 2026-12-27

  const sample = [
    { policy_number: 'POL-OVERDUE', expiry_date: '2026-12-20' }, // -7 -> top table
    { policy_number: 'POL-44D', expiry_date: '2027-02-08' },     // 44 -> top table
    { policy_number: 'POL-45D', expiry_date: '2027-02-09' },     // 45 -> bottom table
    { policy_number: 'POL-90D', expiry_date: '2027-03-26' },     // 90 -> bottom table
  ];

  const { submitToInsurerRows, renewalScheduleRows } = splitRenewalSchedulePolicies(sample, refDate);
  assert.deepEqual(submitToInsurerRows.map((p) => p.policy_number), ['POL-OVERDUE', 'POL-44D']);
  assert.deepEqual(renewalScheduleRows.map((p) => p.policy_number), ['POL-45D', 'POL-90D']);
});

test('v2.06 Renewal Quotation uses "Submit Renewal Quotation to Insurer" title and Closed Quotation strips QQ from Client column', () => {
  const src = loadAppJs();
  const rStart = src.indexOf('async function renderTxnRenewalQuotationView(container) {');
  const rEnd = src.indexOf('async function renderTxnEndorsementView(container) {', rStart);
  const rBlock = src.slice(rStart, rEnd);

  assert.ok(rBlock.includes('Submit Renewal Quotation to Insurer'), 'Top renewal table must be titled "Submit Renewal Quotation to Insurer"');
  assert.ok(!rBlock.includes('Ajukan Insurance Placement'), 'Indonesian title "Ajukan Insurance Placement" must be removed');
  assert.ok(!rBlock.includes('computeQuotationAgeText('), 'Renewal Due column must not call computeQuotationAgeText (no Closed text)');

  const cStart = src.indexOf('id="closedQuotationTable"');
  const cEnd = src.indexOf('</table>', cStart);
  const cBlock = src.slice(cStart, cEnd);
  assert.ok(
    cBlock.includes("String(rawClientVal).replace(/\\s+QQ\\s+[\\s\\S]*$/i, '').trim()"),
    'Closed Quotation Client column must strip any appended QQ Name so it is not duplicated'
  );
});
