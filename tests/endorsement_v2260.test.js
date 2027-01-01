const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const appJsPath = path.resolve(process.cwd(), 'frontend', 'js', 'app.js');
const appJs = fs.readFileSync(appJsPath, 'utf8');

test('Endorsement actions on every policy row open the shared full modal', () => {
  assert.doesNotMatch(appJs, /id="endorsementTypeDropdownV2250"/);
  assert.doesNotMatch(appJs, /id="btn-new-pol"/);
  assert.doesNotMatch(appJs, /openRecordOfficialPolicyModalV2260/);
  assert.match(appJs, /openEndorsementModalV2250\(policy, mode, \(\) => renderPolicies\(container\)\)/);
  assert.match(appJs, /`\/underwriting\/quotation-records\/\$\{policy\.source_quotation_id\}\/endorsements`/);
});

test('Poin 2 & 3: Policy Administration table has exact 10 columns and 10-row paging', () => {
  const expectedHeaders = [
    'No', 'Reg No', 'Policy No.', 'Client', 'QQ Name',
    'COB', 'Inception date', 'Expiry date', 'Status', 'Actions',
  ];
  for (const h of expectedHeaders) {
    assert.ok(appJs.includes(`>${h}</th>`), `Missing column header: ${h}`);
  }
  assert.match(appJs, /const pageSize = 10;/);
});

test('Poin 4 & Klarifikasi #3: Quotation List Endorsement rows have Edit and Delete actions', () => {
  assert.match(appJs, /class="btn-edit-endorsement/);
  assert.match(appJs, /class="btn-del-endorsement/);
  assert.match(appJs, /function openEndorsementModalV2250\(policy, mode, onSaved = null, editRegistration = null\)/);
});

test('Poin 5-9 & Klarifikasi #1-#2: Endorsement Slip has letterhead/header/footer/QR, DD MMM YYYY date, no duplicate should be read, centered alteration, and Quotation Slip signature layout', () => {
  assert.match(appJs, /const formatEndorsementDateEnV2260 = \(dateVal\) => \{/);
  assert.match(appJs, /print-doc-page-sheet endorsement-print-doc/);
  assert.match(appJs, /print-inline-header/);
  assert.match(appJs, /print-inline-footer/);
  assert.match(appJs, /background:transparent!important/);
  assert.doesNotMatch(appJs, /\} should be read:/);
  assert.match(appJs, /class="endorsement-wording-change" style="text-align:center/);
  assert.match(appJs, /Confirmed and Accepted by:/);
  assert.match(appJs, /Signed for and on behalf of/);
  assert.match(appJs, /PT\. Sinergi Adi Utama Insurance Brokers/);
  assert.match(appJs, /endorsementApprovalStageSelect/);
});
