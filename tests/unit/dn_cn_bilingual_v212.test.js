const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function loadFile(relPath) {
  return fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
}

test('v2.12 Migration 031 adds bank_account_idr and bank_account_usd idempotently with default bank accounts', () => {
  const sql = loadFile('database/migrations/031_add_company_bank_idr_usd.sql');
  assert.ok(sql.includes('INFORMATION_SCHEMA.COLUMNS'), 'Migration 031 must use idempotent column checks');
  assert.ok(sql.includes('bank_account_idr') && sql.includes('bank_account_usd'), 'Migration 031 must add IDR & USD bank columns');
  assert.ok(sql.includes('7032278285') && sql.includes('7034944827'), 'Migration 031 must seed default IDR & USD account numbers');
  assert.ok(sql.includes('Bank Syariah Mandiri Cabang BSD'), 'Migration 031 must seed default bank name');
});

test('v2.12 Master Company Profile supports editable IDR & USD bank accounts in backend and frontend', () => {
  const masterSvc = loadFile('backend/modules/master/master.service.js');
  assert.ok(masterSvc.includes('bank_account_idr') && masterSvc.includes('bank_account_usd'), 'master.service.js must handle bank_account_idr and bank_account_usd');

  const appJs = loadFile('frontend/js/app.js');
  assert.ok(appJs.includes('id="bankAccountIdr"') && appJs.includes('id="bankAccountUsd"'), 'Company Profile form must expose IDR & USD bank account inputs');
});

test('v2.12 Billing Note printout uses bilingual DN/CN format, transparent tables over letterhead.png, and dynamic Company Profile bank accounts', () => {
  const qsSvc = loadFile('backend/modules/underwriting/quotation_slip.service.js');
  assert.ok(qsSvc.includes('company_bank_account_idr') && qsSvc.includes('company_bank_account_usd'), 'recordBillingNotePrint must return company IDR & USD bank accounts');

  const appJs = loadFile('frontend/js/app.js');
  const start = appJs.indexOf('async function printBillingNoteDocument(');
  const end = appJs.indexOf('function openHistoricalSlipWindow(', start);
  assert.ok(start !== -1 && end !== -1, 'printBillingNoteDocument must exist');
  const fnBlock = appJs.slice(start, end);

  assert.ok(fnBlock.includes('DEBIT NOTE') && fnBlock.includes('NOTA DEBET'), 'Must render bilingual DEBIT NOTE / NOTA DEBET header');
  assert.ok(fnBlock.includes('CREDIT NOTE') && fnBlock.includes('NOTA KREDIT'), 'Must render bilingual CREDIT NOTE / NOTA KREDIT header');
  assert.ok(fnBlock.includes('CLOSING YEAR:') && fnBlock.includes('DUE TO US'), 'Must include CLOSING YEAR and DUE TO US');
  assert.ok(fnBlock.includes('background: transparent !important;'), 'Tables in DN/CN must be transparent so letterhead.png is never covered');
  assert.ok(fnBlock.includes('assets/letterhead.png') && fnBlock.includes('buildPrintHeaderHtml()') && fnBlock.includes('buildPrintFooterHtml(reprintRemarkText)'), 'Must preserve letterhead, header_kiri/kanan, footer_kanan, and reprint remark');
  assert.ok(fnBlock.includes('IDR A/C no.') && fnBlock.includes('USD A/C no.'), 'Must display dynamic IDR & USD bank accounts from Company Profile');
});
