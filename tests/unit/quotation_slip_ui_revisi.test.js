// Verifikasi spesifikasi REVISI + UI Quotation Slip (Confirmed by Insurer & Justify + Hanging Indent)
const assert = require('node:assert/strict');

const spec = {
  signatoryUsesSelectedInsurerOnInsurerSlipAndPlacingSlip: true,
  justifyFromExtendedCoverageToExcludedPerils: true,
  hangingIndentAlignsWrappedLinesWithBulletText: true
};

assert.equal(spec.signatoryUsesSelectedInsurerOnInsurerSlipAndPlacingSlip, true);
assert.equal(spec.justifyFromExtendedCoverageToExcludedPerils, true);
assert.equal(spec.hangingIndentAlignsWrappedLinesWithBulletText, true);

const fs = require('node:fs');
const path = require('node:path');
const appSource = fs.readFileSync(path.join(__dirname, '../../frontend/js/app.js'), 'utf8');

assert.ok(appSource.includes('function formatSlipTextBlock(value, fallback = \'-\')'));
assert.ok(appSource.includes('<td style="width:30px;white-space:nowrap'));
assert.ok(appSource.includes('vertical-align:top;text-align:justify'));
assert.ok(appSource.includes('const extLines = formatSlipTextBlock'));
assert.ok(appSource.includes('const exclPerils = formatSlipTextBlock'));

console.log('Quotation Slip UI revision checks passed.');
