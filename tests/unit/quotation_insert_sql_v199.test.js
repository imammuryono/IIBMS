const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { inspectAndFixFile } = require('../../scripts/fix_quotation_insert_v199.js');

test('v1.99 quotation_slip.service.js INSERT statements have matching column, VALUES, and parameter counts (prevents ER_WRONG_VALUE_COUNT_ON_ROW)', () => {
  const servicePath = path.join(process.cwd(), 'backend', 'modules', 'underwriting', 'quotation_slip.service.js');
  assert.ok(fs.existsSync(servicePath), 'backend/modules/underwriting/quotation_slip.service.js must exist');

  const mismatches = inspectAndFixFile(servicePath, true);
  assert.equal(
    mismatches.length,
    0,
    `Found INSERT column/value mismatch(es) in quotation_slip.service.js: ${JSON.stringify(mismatches)}`
  );
});
