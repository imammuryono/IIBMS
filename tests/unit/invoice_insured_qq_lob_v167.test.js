const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('quotation_slip.service joins quotation_records to return client_qq for DN/CN print and list', () => {
  const svcPath = path.join(__dirname, '../../backend/modules/underwriting/quotation_slip.service.js');
  const svcCode = fs.readFileSync(svcPath, 'utf8');
  assert.ok(
    svcCode.includes('LEFT JOIN quotation_records qr ON qr.id = qbn.quotation_record_id'),
    'quotation_slip.service must join quotation_records on quotation_record_id'
  );
  assert.ok(
    svcCode.includes('qr.client_qq'),
    'quotation_slip.service must return client_qq for DN/CN print and list'
  );
});

test('DN/CN printout includes Insured Name with QQ row below Policy No. and Recorded Official Policies shows Insured QQ & LoB Name', () => {
  const appPath = path.join(__dirname, '../../frontend/js/app.js');
  const code = fs.readFileSync(appPath, 'utf8');

  const pbnStart = code.indexOf('async function printBillingNoteDocument(');
  const pbnEnd = code.indexOf('function openClosingPrintModal', pbnStart);
  assert.ok(pbnStart !== -1 && pbnEnd !== -1, 'printBillingNoteDocument must exist');
  const pbnBlock = code.slice(pbnStart, pbnEnd);

  assert.ok(
    pbnBlock.includes('>Insured Name</td>') && pbnBlock.includes('insuredDisplay') && pbnBlock.includes('note.client_qq'),
    'DN/CN printout must include Insured Name row'
  );

  const invStart = code.indexOf('async function renderTxnInvoiceView(container)');
  const invEnd = code.indexOf('async function renderQuotationsFilteredView(', invStart);
  assert.ok(invStart !== -1 && invEnd !== -1, 'renderTxnInvoiceView must exist');
  const invBlock = code.slice(invStart, invEnd);

  assert.ok(invBlock.includes('formatInsuredWithQq'), 'Recorded Official Policies must support Insured QQ formatting');
  assert.ok(invBlock.includes('resolveLobName'), 'Recorded Official Policies must prefer LoB Name over LoB Code');
});
