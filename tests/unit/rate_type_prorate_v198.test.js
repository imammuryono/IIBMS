const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function loadAppJs() {
  return fs.readFileSync(path.join(process.cwd(), 'frontend', 'js', 'app.js'), 'utf8');
}

function loadProrateHelpers() {
  const source = loadAppJs();
  const start = source.indexOf('function calculateProrateDetails(');
  const end = source.indexOf('function detectMainCoverType(', start);
  assert.ok(start !== -1 && end !== -1, 'calculateProrateDetails helper must exist in frontend/js/app.js');
  const snippet = source.slice(start, end);
  const factory = new Function(`${snippet}\nreturn { calculateProrateDetails, calculateProrateFactor };`);
  return factory();
}

test('v1.98 Rate Type dropdown exposes Flat and Prorate (replaces Progressive)', () => {
  const source = loadAppJs();
  assert.ok(source.includes('<option value="Flat">Flat</option>'), 'Rate Type dropdown must include Flat');
  assert.ok(source.includes('<option value="Prorate">Prorate</option>'), 'Rate Type dropdown must include Prorate');
  assert.ok(!source.includes('<option value="Progressive">Progressive</option>'), 'Rate Type dropdown must no longer show Progressive');
  assert.ok(source.includes("const rateTypeEl = document.getElementById('rateType');"), 'Rate Type change listener must trigger premium recalculation');
});

test('v1.98 Flat rate calculates full annual premium (rate * Sum Insured)', () => {
  const { calculateProrateDetails, calculateProrateFactor } = loadProrateHelpers();
  const details = calculateProrateDetails('2026-01-01', '2026-01-31', 'Flat', 365);
  assert.equal(details.factor, 1);
  assert.equal(calculateProrateFactor('2026-01-01', '2026-01-31', 'Flat', 365), 1);

  const tsi = 100000000;
  const ratePct = 2.5;
  const premium = ((tsi * ratePct) / 100) * details.factor;
  assert.equal(premium, 2500000);
});

test('v1.98 Prorate rate includes both inception and expiry dates divided by 365 days', () => {
  const { calculateProrateDetails } = loadProrateHelpers();

  // 1 Jan 2026 to 31 Jan 2026 -> 31 inclusive days / 365
  const jan = calculateProrateDetails('2026-01-01', '2026-01-31', 'Prorate', 365);
  assert.equal(jan.days, 31);
  assert.equal(jan.yearDays, 365);
  assert.ok(Math.abs(jan.factor - 31 / 365) < 1e-12);

  // Full non-leap year 1 Jan 2026 to 31 Dec 2026 -> 365 inclusive days / 365 = 1
  const fullYear = calculateProrateDetails('2026-01-01', '2026-12-31', 'Prorate', 365);
  assert.equal(fullYear.days, 365);
  assert.equal(fullYear.factor, 1);

  // Same-day policy -> 1 inclusive day / 365
  const oneDay = calculateProrateDetails('2026-05-10', '2026-05-10', 'Prorate', 365);
  assert.equal(oneDay.days, 1);
  assert.ok(Math.abs(oneDay.factor - 1 / 365) < 1e-12);

  // Expiry before inception -> clamped to 0 days
  const invalidRange = calculateProrateDetails('2026-05-10', '2026-05-01', 'Prorate', 365);
  assert.equal(invalidRange.days, 0);
  assert.equal(invalidRange.factor, 0);

  // Premium verification: TSI 365,000,000 * 1% * (31 / 365) = 310,000
  const premium = ((365000000 * 1) / 100) * jan.factor;
  assert.ok(Math.abs(premium - 310000) < 1e-6);
});

test('v1.98 Slip & live recalculation apply prorate factor consistently', () => {
  const source = loadAppJs();
  assert.ok(source.includes('const prorateFactor = calculateProrateFactor('), 'recalcFromObjectsAndCoverages must apply calculateProrateFactor');
  assert.ok(source.includes('const slipProrateFactor = calculateProrateFactor('), 'buildQuotationSlipHtml must apply calculateProrateFactor');
  assert.ok(source.includes('const histProrateFactor = calculateProrateFactor('), 'buildFullSlipDocumentHtml must apply calculateProrateFactor');
});
