const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function loadFile(relPath) {
  return fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
}

test('v2.13 Migration 032 adds bank_opex_name, bank_opex_account_idr, and bank_opex_account_usd idempotently', () => {
  const sql = loadFile('database/migrations/032_add_company_bank_opex_columns.sql');
  assert.ok(sql.includes('INFORMATION_SCHEMA.COLUMNS'), 'Migration 032 must use idempotent INFORMATION_SCHEMA checks');
  assert.ok(sql.includes('bank_opex_name'), 'Migration 032 must add bank_opex_name');
  assert.ok(sql.includes('bank_opex_account_idr') && sql.includes('bank_opex_account_usd'), 'Migration 032 must add Bank Opex IDR & USD columns');
});

test('v2.13 Recorded Official Policies makes Reg No clickable to open Read-Only Quotation Registration History', () => {
  const appJs = loadFile('frontend/js/app.js');
  const invStart = appJs.indexOf('async function renderTxnInvoiceView(container) {');
  const invEnd = appJs.indexOf('async function renderQuotationsFilteredView(', invStart);
  assert.ok(invStart !== -1 && invEnd !== -1, 'renderTxnInvoiceView must exist');
  const invBlock = appJs.slice(invStart, invEnd);

  assert.ok(invBlock.includes('btn-inv-policy-reg-history'), 'Reg No must render clickable button in Recorded Official Policies');
  assert.ok(invBlock.includes('openQuotationFormHistoryModal(rec)'), 'Clicking Reg No must open Read-Only Quotation Registration History modal');
});

test('v2.13 Master Company Profile separates Bank Premium (IDR/USD) and Bank Opex (IDR/USD)', () => {
  const masterSvc = loadFile('backend/modules/master/master.service.js');
  assert.ok(
    masterSvc.includes('bank_opex_name') && masterSvc.includes('bank_opex_account_idr') && masterSvc.includes('bank_opex_account_usd'),
    'master.service.js must handle Bank Opex fields'
  );

  const appJs = loadFile('frontend/js/app.js');
  assert.ok(appJs.includes('Bank Premium'), 'Company Profile must label existing bank fields as Bank Premium');
  assert.ok(
    appJs.includes('id="bankOpexName"') && appJs.includes('id="bankOpexAccountIdr"') && appJs.includes('id="bankOpexAccountUsd"'),
    'Company Profile must expose Bank Opex Name, IDR, and USD account inputs'
  );
});

test('v2.13 DN & CN center title block, DN Remark uses Tab Installment, and DN shows Bank Premium while CN shows Bank Opex', () => {
  const qsSvc = loadFile('backend/modules/underwriting/quotation_slip.service.js');
  assert.ok(qsSvc.includes('qr.installments_json AS installments_json'), 'recordBillingNotePrint must return installments_json');
  assert.ok(
    qsSvc.includes('company_bank_opex_name') && qsSvc.includes('company_bank_opex_account_idr') && qsSvc.includes('company_bank_opex_account_usd'),
    'recordBillingNotePrint must return company Bank Opex fields'
  );

  const appJs = loadFile('frontend/js/app.js');
  const pbnStart = appJs.indexOf('async function printBillingNoteDocument(');
  const pbnEnd = appJs.indexOf('function openClosingPrintModal', pbnStart);
  assert.ok(pbnStart !== -1 && pbnEnd !== -1, 'printBillingNoteDocument must exist');
  const pbnBlock = appJs.slice(pbnStart, pbnEnd);

  assert.ok(pbnBlock.includes('dn-cn-title-block" style="text-align:center;'), 'DN & CN title block must be center-aligned');
  assert.ok(pbnBlock.includes('resolveInstallmentRemark') && pbnBlock.includes('note.installments_json'), 'DN Remark must read from Tab Installment (installments_json)');
  assert.ok(
    pbnBlock.includes('const activeBankIdr = isDn ? premiumBankIdr : opexBankIdr;')
      && pbnBlock.includes('const activeBankUsd = isDn ? premiumBankUsd : opexBankUsd;')
      && pbnBlock.includes("const activeBankLabel = isDn ? 'Bank Premium' : 'Bank Opex';"),
    'DN must show Bank Premium ONLY and CN must show Bank Opex ONLY'
  );
});
