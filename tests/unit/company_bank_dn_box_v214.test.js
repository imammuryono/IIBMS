const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function loadFile(relPath) {
  return fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
}

test('v2.14 Master Company Profile uses BANK PREMIUM (DEBIT NOTE / DN) header, removes legacy #bankAccount input, and adds No. + Bank Premium/Opex to Company Entities List', () => {
  const appJs = loadFile('frontend/js/app.js');
  const compApiIdx = appJs.indexOf("'/master/companies'");
  const compStart = appJs.lastIndexOf('async function ', compApiIdx);
  const compNext = appJs.indexOf('\nasync function ', compStart + 20);
  const compBlock = appJs.slice(compStart, compNext !== -1 ? compNext : appJs.length);

  assert.ok(compBlock.includes('Bank Premium (Debit Note / DN)'), 'Company Profile must display Bank Premium (Debit Note / DN) section header');
  assert.ok(!compBlock.includes('id="bankAccount"'), 'Legacy standalone #bankAccount input must be removed');
  assert.ok(compBlock.includes('id="bankAccountIdr"') && compBlock.includes('id="bankAccountUsd"'), 'Must keep Bank Premium IDR & USD account inputs');
  assert.ok(compBlock.includes('id="bankOpexName"') && compBlock.includes('id="bankOpexAccountIdr"') && compBlock.includes('id="bankOpexAccountUsd"'), 'Must keep Bank Opex Name, IDR & USD inputs');
  assert.ok(compBlock.includes('v214-company-entities-table'), 'Company Entities List must be updated with v2.14 columns');
  assert.ok(compBlock.includes('>No.</th>') && compBlock.includes('>Bank Premium (DN)</th>') && compBlock.includes('>Bank Opex (CN)</th>'), 'Company Entities List must show No., Bank Premium (DN), and Bank Opex (CN)');
});

test('v2.14 DN & CN tighten centered title spacing, use full bordered Premium table, DN Remark shows Installment + Due Date + Amount, and payment box is centered with border', () => {
  const appJs = loadFile('frontend/js/app.js');
  const pbnStart = appJs.indexOf('async function printBillingNoteDocument(');
  const pbnEnd = appJs.indexOf('function openClosingPrintModal', pbnStart);
  assert.ok(pbnStart !== -1 && pbnEnd !== -1, 'printBillingNoteDocument must exist');
  const pbnBlock = appJs.slice(pbnStart, pbnEnd);

  assert.ok(pbnBlock.includes('dn-cn-title-block" style="text-align:center;margin-bottom:10px;line-height:1.12;'), 'Title block must be centered with tightened spacing');
  assert.ok(
    pbnBlock.includes('class="dn-cn-premium-table"')
      && pbnBlock.includes('border:1px solid #111827;')
      && pbnBlock.includes('text-decoration:underline;font-weight:bold;">DESCRIPTION</div>')
      && pbnBlock.includes('border-right:1px solid #111827;'),
    'Premium table must match full bordered DESCRIPTION/URAIAN | AMOUNT/JUMLAH design'
  );
  assert.ok(pbnBlock.includes('row?.due_date') && pbnBlock.includes('row?.amount') && pbnBlock.includes('resolveInstallmentRemark'), 'DN Remark must include Installment label, due date, and premium amount');
  assert.ok(pbnBlock.includes('class="dn-cn-payment-box"') && pbnBlock.includes('border:1px solid #111827;padding:8px 12px;text-align:center;'), 'Payment instruction must be inside a centered bordered box');
  assert.ok(pbnBlock.includes('Payment or by transfer:</div>'), 'Payment text must omit "(Bank Premium)" / "(Bank Opex)" label');
  assert.ok(!pbnBlock.includes('Payment or by transfer (${escapeHtml(activeBankLabel)}):'), 'Old bank label suffix in payment sentence must be removed');
});
