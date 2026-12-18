const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const appSource = fs.readFileSync(
  path.join(__dirname, '../../frontend/js/app.js'),
  'utf8'
);

assert.ok(
  appSource.includes("document.getElementById('insCompanySingle')?.selectedOptions?.[0]"),
  'Quotation Registration must read the selected Insurance Company field'
);

assert.ok(
  appSource.includes('const foundLeader = allInsurers.find'),
  'Quotation Registration co-insurance must resolve the leader insurer name'
);

assert.ok(
  appSource.includes('? (activeInsurerFromTab ? escapeHtml(activeInsurerFromTab) : \'Insurance Company\')'),
  'Insurer slips must use the resolved company name instead of a static approval label'
);

console.log('Quotation Registration confirmed-by insurer checks passed.');
