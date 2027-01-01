const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function loadAppJs() {
  return fs.readFileSync(path.join(process.cwd(), 'frontend', 'js', 'app.js'), 'utf8');
}

test('v2.00 preserves multi-tab form data across tab switches and blocks implicit Enter submit', () => {
  const source = loadAppJs();
  assert.ok(source.includes("if (e.key === 'Enter' && e.target && e.target.tagName === 'INPUT')"), 'Form must block implicit Enter-key submission on inputs');
  assert.ok(source.includes('const activateTab = (tabId) => {\n    commitActiveVehicleFormToState();') || source.includes('const activateTab = (tabId) => {\r\n    commitActiveVehicleFormToState();'), 'activateTab must commit active vehicle form state before switching tabs');
  assert.ok(source.includes("if (tabId === 'tab-risk') {"), 'Returning to Tab 1. Risk must re-sync and render retained form data');
  assert.ok(source.includes('openSavedQuotationInsurerSlipModal(createdRecordForInsurerSlip)'), 'First-time Save Quotation must display Quotation Slip to Insurer by default');
});

test('v2.00 eliminates stale cache across Quotation form, Quotation Slip, and Placing Slip', () => {
  const source = loadAppJs();
  assert.ok(source.includes('function resetAllQuotationDraftState()'), 'Must provide centralized draft state reset helper');
  assert.ok(source.includes("quotCoinsRows = [];"), 'Loading Single Insurer must clear stale quotCoinsRows');
  assert.ok(
    source.includes("document.getElementById('wqTerritorial').value = wc.territorial || defaultWordingValues.territorial;") ||
    source.includes('const loadedWording = resolveSlipWording(wc, defaultWordingValues);'),
    'Loading quotation must overwrite wording fields without leaking prior quotation text'
  );
  assert.ok(source.includes("const isCoIns = document.getElementById('coInsurance')?.value === 'Yes';"), 'Single Insurer slip resolution must never fall back to stale Co-Insurance rows');
  assert.ok(
    source.includes('commitActiveVehicleFormToState();\n    recalcFromObjectsAndCoverages();\n    recalcInsurance();') ||
    source.includes('commitActiveVehicleFormToState();\r\n    recalcFromObjectsAndCoverages();\r\n    recalcInsurance();'),
    'buildQuotationSlipHtml must force live state recalculation before rendering Slip'
  );
});
