const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Queries View modal and Closed Quotation Slip History render complete Quotation/Placing Slip via buildFullSlipDocumentHtml', () => {
  const appPath = path.join(__dirname, '../../frontend/js/app.js');
  const code = fs.readFileSync(appPath, 'utf8');
  assert.ok(code.includes('function buildFullSlipDocumentHtml(rec, stageMode'), 'Must define buildFullSlipDocumentHtml helper');
  const fnStart = code.indexOf('function buildFullSlipDocumentHtml(rec, stageMode');
  const fnEnd = code.indexOf('function openHistoricalSlipWindow(rec, stageMode)', fnStart);
  const fullSlipSlice = code.slice(fnStart, fnEnd);

  assert.ok(fullSlipSlice.includes('Insured Interest'), 'Full slip must include Insured Interest section');
  assert.ok(fullSlipSlice.includes('Item#${itemNo} - Detail'), 'Full slip must include Item detail breakdown');
  assert.ok(fullSlipSlice.includes('Item#${itemNo} - Coverage'), 'Full slip must include Coverage & Premium breakdown');
  assert.ok(fullSlipSlice.includes('Territorial Limit'), 'Full slip must include Territorial Limit');
  assert.ok(fullSlipSlice.includes('Extended Coverage'), 'Full slip must include Extended Coverage');
  assert.ok(fullSlipSlice.includes('Additional Clauses'), 'Full slip must include Additional Clauses');
  assert.ok(fullSlipSlice.includes('Exclude Perils'), 'Full slip must include Exclude Perils');
  assert.ok(fullSlipSlice.includes('Premium Rate'), 'Full slip must include Premium Rate');
  assert.ok(fullSlipSlice.includes('Confirmed and Accepted by:'), 'Full slip must include dual signature block');
  assert.ok(fullSlipSlice.includes('const policyLineHtml = isPlacing && rec.policy_no'), 'Placing Slip policy number must use a separate line');
  assert.ok(fullSlipSlice.includes('<div style="font-size:12px;margin-top:2px;">Policy No.'), 'Policy No. must render below No Reg.');
  assert.ok(!fullSlipSlice.includes('| Policy No.'), 'Policy No. must not remain inline beside No Reg.');
  assert.ok(!fullSlipSlice.includes('.replace(/\n/g'), 'Regex in buildFullSlipDocumentHtml must use escaped \\n, not literal newline');

  const histStart = code.indexOf('function openHistoricalSlipWindow(rec, stageMode)');
  const histEnd = code.indexOf('function openQuotationReadOnlyModal(rec)', histStart);
  assert.ok(code.slice(histStart, histEnd).includes('buildFullSlipDocumentHtml(rec, stageMode)'), 'openHistoricalSlipWindow must use buildFullSlipDocumentHtml');

  const roStart = code.indexOf('function openQuotationReadOnlyModal(rec)');
  const roEnd = code.indexOf('async function renderTxnQueriesView(container)', roStart);
  const roSlice = code.slice(roStart, roEnd);
  assert.ok(roSlice.includes('buildFullSlipDocumentHtml(rec, activeStage)'), 'openQuotationReadOnlyModal must render full Quotation/Placing Slip');
  assert.ok(roSlice.includes('id="btnRoTabQSlip"') && roSlice.includes('id="btnRoTabPSlip"'), 'Read-Only modal must allow toggling Quotation Slip and Placing Slip');
});
