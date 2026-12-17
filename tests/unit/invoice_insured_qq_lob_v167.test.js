const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('quotation_slip.service joins quotation_records to return client_qq for DN/CN print and list', () => {
  const svcPath = path.join(__dirname, '../../backend/modules/underwriting/quotation_slip.service.js');
  const code = fs.readFileSync(svcPath, 'utf8');
  assert.ok(code.includes('qr.client_qq AS client_qq'), 'Should select qr.client_qq AS client_qq');
  assert.ok(code.includes('LEFT JOIN quotation_records qr ON qr.id = qbn.quotation_record_id'), 'Should join quotation_records');
});

test('DN/CN printout includes Insured Name with QQ row below Policy No. and Recorded Official Policies shows Insured QQ & LoB Name', () => {
  const appPath = path.join(__dirname, '../../frontend/js/app.js');
  const code = fs.readFileSync(appPath, 'utf8');
  assert.ok(code.includes('<tr><td style="padding:4px 0;font-weight:bold;">Insured Name</td><td>:</td><td><strong>'), 'DN/CN printout must include Insured Name row');
  assert.ok(code.includes('const formatInsuredWithQq = (nameVal, qqVal) =>'), 'Recorded Official Policies must format Insured Name with QQ');
  assert.ok(
    code.includes('const lobDisplay = resolveLobName(rec.cob_id, rec.cob_code, rec.cob_name)') ||
    code.includes('const lobDisplay = rec.cob_name || rec.cob_code ||'),
    'Recorded Official Policies must prefer LoB Name over LoB Code'
  );
});
