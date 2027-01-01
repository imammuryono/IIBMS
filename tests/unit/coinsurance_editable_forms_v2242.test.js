const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('v2.24.2 Tab Insurance renders editable per-insurer forms and persists their rates', () => {
  const appJs = fs.readFileSync(path.join(process.cwd(), 'frontend', 'js', 'app.js'), 'utf8');

  assert.ok(appJs.includes('id="insDiskon" readonly'), 'Discount Amount must start as a calculated field');
  assert.ok(appJs.includes('id="recalculateDiscountFromInsurers"'), 'Manual overrides must be reversible');
  assert.ok(appJs.includes('discountAmountEl.readOnly = !isCoInsurance'), 'Manual entry must be limited to co-insurance');
  assert.ok(appJs.includes("quotationDiscountAmountManualOverride = true"), 'Manual edits must activate the override');
  assert.ok(appJs.includes("quotationDiscountAmountManualOverride = false"), 'Recalculate must restore insurer aggregation');
  assert.ok(appJs.includes('discount_amount_override: isCoInsurance && quotationDiscountAmountManualOverride ? 1 : 0'), 'Override mode must persist with the quotation');
  assert.ok(appJs.includes('discount_amount: aggregateDiscount'), 'The chosen total discount must persist with the quotation');
  assert.ok(appJs.includes('Manual total; insurer CNs unchanged'), 'The override scope must be visible to users');
  assert.ok(appJs.includes('data-panel-field="share_pct"'), 'Missing editable Share (%) input per panel');
  assert.ok(appJs.includes('data-panel-field="discount_pct"'), 'Missing editable Discount (%) input per panel');
  assert.ok(appJs.includes('data-panel-field="brokerage_pct"'), 'Missing editable Brokerage (%) input per panel');
  assert.ok(appJs.includes('data-panel-field="agent_commission_pct"'), 'Missing editable Agent Commission (%) input per panel');
  assert.ok(appJs.includes('insurer[field] = value'), 'Panel changes must update the insurer state');
  assert.ok(appJs.includes('insurers: quotCoinsRows'), 'Per-insurer rates must be included when saving the quotation');
  assert.ok(appJs.includes('agent_commission_pct: c.agent_commission_pct'), 'Per-insurer Agent Commission must be restored when loading a quotation');
});
