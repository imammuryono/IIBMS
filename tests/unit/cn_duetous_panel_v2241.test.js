const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const qsService = require('../../backend/modules/underwriting/quotation_slip.service');

test('CN Due To Us subtracts PPh from brokerage and does not subtract PPN', () => {
  assert.equal(qsService.calculateCreditNoteDueToUs(150, 3), 147);
  assert.equal(qsService.calculateCreditNoteDueToUs(150, 3.3), 146.7);

  const notes = qsService.splitCreditNoteByCoInsurance({
    gross_premium: 1000,
    discount_pct: 0,
    discount_amount: 0,
    brokerage_pct: 18,
    pph_pct: 2,
    ppn_pct: 2.2,
    total_amount: 180,
  }, [
    { insurer_id: 1, insurer_name: 'Insurer A', share_pct: 60 },
    { insurer_id: 2, insurer_name: 'Insurer B', share_pct: 40 },
  ]);
  assert.equal(notes[0].total_amount, 105.84);
  assert.equal(notes[1].total_amount, 70.56);
  assert.equal(notes.reduce((sum, note) => sum + note.total_amount, 0), 176.4);
  const differentRates = qsService.splitCreditNoteByCoInsurance({
    gross_premium: 1000,
    discount_pct: 0,
    brokerage_pct: 18,
    pph_pct: 2,
    ppn_pct: 2.2,
  }, [
    { insurer_id: 1, insurer_name: 'Insurer A', share_pct: 60, discount_pct: 10, brokerage_pct: 15 },
    { insurer_id: 2, insurer_name: 'Insurer B', share_pct: 40, discount_pct: 5, brokerage_pct: 20 },
  ], true);
  assert.equal(differentRates[0].discount_amount, 60);
  assert.equal(differentRates[0].brokerage_amount, 81);
  assert.equal(differentRates[0].total_amount, 79.38);
  assert.equal(differentRates[1].discount_amount, 20);
  assert.equal(differentRates[1].brokerage_amount, 76);
  assert.equal(differentRates[1].total_amount, 74.48);
  assert.equal(differentRates[0].vat_amount, 1.78);
  assert.equal(differentRates[1].vat_amount, 1.67);
  const insurerDiscountTotal = differentRates.reduce((sum, note) => sum + note.discount_amount, 0);
  assert.equal(qsService.resolveDebitNoteDiscountAmount(insurerDiscountTotal, {
    discount_amount: 125,
    discount_amount_override: 1,
  }, true), 125);
  assert.equal(qsService.resolveDebitNoteDiscountAmount(insurerDiscountTotal, {
    discount_amount: 125,
    discount_amount_override: 1,
  }, false), 80);
  assert.throws(
    () => qsService.splitCreditNoteByCoInsurance({
      gross_premium: 1000,
      discount_pct: 0,
      brokerage_pct: 18,
      pph_pct: 2,
      ppn_pct: 2.2,
    }, [
      { insurer_id: 1, insurer_name: 'Insurer A', share_pct: 60 },
      { insurer_id: 2, insurer_name: 'Insurer B', share_pct: 30 },
    ]),
    (err) => err.code === 'ERR_INVALID_INSURER_SHARE'
  );
});

test('CN print corrects stored Due To Us and the UI renderer is wired to Insurance share panels', () => {
  const appJs = fs.readFileSync(path.join(process.cwd(), 'frontend', 'js', 'app.js'), 'utf8');
  const serviceJs = fs.readFileSync(path.join(process.cwd(), 'backend', 'modules', 'underwriting', 'quotation_slip.service.js'), 'utf8');

  assert.ok(serviceJs.includes('note.total_amount = calculateCreditNoteDueToUs(note.brokerage_amount, note.wht_amount);'));
  assert.ok(appJs.includes('function renderCoInsurancePremiumPanelsV2241(formState)'));
  assert.ok(appJs.includes('CN Due To Us (Brokerage - PPh)'));
  assert.ok(appJs.includes('VAT / PPN (Paid by Insurer, Excluded)'));
  assert.ok(appJs.includes('DUE TO US</td>') && appJs.includes('${formatEnglishDecimal(totalAmt)}</td>'));
  assert.ok(appJs.includes('id="coInsurancePremiumPanelsContainer"'));
});
