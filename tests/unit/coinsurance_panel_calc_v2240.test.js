const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const appJs = fs.readFileSync(path.join(process.cwd(), 'frontend', 'js', 'app.js'), 'utf8');
const engineStart = appJs.indexOf('// === v2.24.0 CO-INSURANCE PANEL CALCULATION ENGINE ===');
const rendererEnd = appJs.indexOf('// === END v2.24.1 CO-INSURANCE PANEL DOM RENDERER ===') + '// === END v2.24.1 CO-INSURANCE PANEL DOM RENDERER ==='.length;
const calculationCode = appJs.slice(engineStart, rendererEnd);

function loadCalculationContext(host = null) {
  const context = {
    document: { getElementById: () => host },
    escapeHtml: (value) => String(value),
    formatEnglishDecimal: (value) => Number(value || 0).toFixed(2),
  };
  vm.runInNewContext(calculationCode, context);
  return context;
}

test('co-insurance panels split premium amounts by share, exclude fees, and calculate CN Due To Us without PPN', () => {
  const context = loadCalculationContext();
  const result = context.calculateCoInsurancePanelsV2240({
    is_co_insurance: true,
    gross_premium: 1000,
    policy_fee: 200,
    stamp_duty: 10,
    discount_pct: 10,
    brokerage_pct: 20,
    agent_commission_pct: 5,
    agent_commission_amount: 9,
    wht_pct: 2,
    vat_pct: 2.2,
  }, [
    { insurer_id: 1, insurer_name: 'Insurer A', share_pct: 60 },
    { insurer_id: 2, insurer_name: 'Insurer B', share_pct: 40 },
  ]);

  assert.equal(result.isCoInsurance, true);
  assert.equal(result.panels.length, 2);
  assert.equal(result.panels[0].gross_premium, 600);
  assert.equal(result.panels[0].discount_amount, 60);
  assert.equal(result.panels[0].brokerage_amount, 108);
  assert.equal(result.panels[0].agent_commission_amount, 5.4);
  assert.equal(result.panels[0].wht_amount, 2.16);
  assert.equal(result.panels[0].vat_amount, 2.38);
  assert.equal(result.panels[0].cn_due_to_us, 105.84);
  assert.equal(result.panels[1].gross_premium, 400);
  assert.equal(result.panels[1].brokerage_amount, 72);
  assert.equal(result.panels[1].wht_amount, 1.44);
  assert.equal(result.panels[1].vat_amount, 1.58);
  assert.equal(result.panels[1].cn_due_to_us, 70.56);
  assert.equal(result.panels[0].policy_fee, 0);
  assert.equal(result.panels[1].stamp_duty, 0);
  assert.equal(result.dnSummary.total_payable_by_client, 1110);
  assert.equal(result.panels.reduce((sum, panel) => sum + panel.cn_due_to_us, 0), 176.4);

  const incompleteShareResult = context.calculateCoInsurancePanelsV2240({
    is_co_insurance: true,
    gross_premium: 1000,
    brokerage_pct: 20,
  }, [
    { insurer_name: 'Insurer A', share_pct: 60 },
    { insurer_name: 'Insurer B', share_pct: 30 },
  ]);
  assert.equal(incompleteShareResult.panels[0].gross_premium, 600);
  assert.equal(incompleteShareResult.panels[1].gross_premium, 300);
});

test('each insurer uses its own editable discount, brokerage, and share rates', () => {
  const context = loadCalculationContext();
  const result = context.calculateCoInsurancePanelsV2240({
    is_co_insurance: true,
    gross_premium: 1000,
    policy_fee: 200,
    stamp_duty: 10,
    brokerage_pct: 15,
    discount_pct: 10,
    wht_pct: 2,
    vat_pct: 2.2,
  }, [
    { insurer_name: 'Insurer A', share_pct: 60, discount_pct: 10, brokerage_pct: 15 },
    { insurer_name: 'Insurer B', share_pct: 40, discount_pct: 5, brokerage_pct: 20 },
  ]);

  assert.equal(result.panels[0].discount_amount, 60);
  assert.equal(result.panels[0].brokerage_amount, 81);
  assert.equal(result.panels[0].cn_due_to_us, 79.38);
  assert.equal(result.panels[1].discount_amount, 20);
  assert.equal(result.panels[1].brokerage_amount, 76);
  assert.equal(result.panels[1].cn_due_to_us, 74.48);
  assert.equal(result.dnSummary.discount_amount, 80);
  assert.equal(result.dnSummary.total_payable_by_client, 1130);
});

test('renderer uses the live Insurance form state and displays one premium panel per insurer', () => {
  const htmlHost = {
    innerHTML: '',
    hidden: true,
    classList: {
      add(name) { if (name === 'hidden') htmlHost.hidden = true; },
      remove(name) { if (name === 'hidden') htmlHost.hidden = false; },
    },
  };
  const context = loadCalculationContext(htmlHost);
  context.renderCoInsurancePremiumPanelsV2241({
    co_insurance: 'Yes',
    gross_premium: 1000,
    policy_fee: 200,
    stamp_duty: 10,
    discount_pct: 10,
    brokerage_pct: 20,
    agent_commission_pct: 0,
    agent_commission_amount: 0,
    wht_pct: 2,
    vat_pct: 2.2,
    insurers: [
      { insurer_name: 'Insurer A', share_pct: 60, discount_pct: 10, brokerage_pct: 15 },
      { insurer_name: 'Insurer B', share_pct: 40, discount_pct: 5, brokerage_pct: 20 },
    ],
  });

  assert.equal(htmlHost.hidden, false);
  assert.equal((htmlHost.innerHTML.match(/<section/g) || []).length, 2);
  assert.match(htmlHost.innerHTML, /Premium Calculation Details: Insurer A/);
  assert.match(htmlHost.innerHTML, /Premium Calculation Details: Insurer B/);
  assert.match(htmlHost.innerHTML, /data-panel-field="share_pct"/);
  assert.match(htmlHost.innerHTML, /data-panel-field="discount_pct"/);
  assert.match(htmlHost.innerHTML, /data-panel-field="brokerage_pct"/);
  assert.match(htmlHost.innerHTML, /CN Due To Us \(Brokerage - PPh\)/);
  assert.match(htmlHost.innerHTML, /VAT \/ PPN \(Info Only\)/);
  assert.match(htmlHost.innerHTML, /79\.38/);

  context.renderCoInsurancePremiumPanelsV2241({ co_insurance: 'No' });
  assert.equal(htmlHost.hidden, true);
  assert.equal(htmlHost.innerHTML, '');

  assert.match(appJs, /co_insurance: document\.getElementById\('coInsurance'\)\.value/);
  assert.match(appJs, /insurers: quotCoinsRows/);
  assert.match(appJs, /id="coInsurancePremiumPanelsContainer"/);
  assert.match(appJs, /insurer\[field\] = value/);
});
