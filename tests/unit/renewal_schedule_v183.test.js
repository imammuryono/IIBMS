const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  isClosedPolicyRecord,
  getRenewalPlacementCandidates,
  filterAndSortRenewalSchedule,
} = require('../../frontend/js/renewal_schedule_v183.js');

const refDate = new Date('2026-12-18T00:00:00');
const sample = [
  { id: 1, policy_no: 'POL-OPEN', status: 'Not Closed', expiry_date: '2026-12-19' },
  { id: 2, policy_no: 'POL-DEL', status: 'Closed', is_active: 0, expiry_date: '2026-12-20' },
  { id: 3, policy_no: 'POL-LATER', status: 'Closed', expiry_date: '2027-02-01' },
  { id: 4, policy_no: 'POL-SOON', closing_status: 'Closed', expiry_date: '2026-12-25' },
  { id: 5, policy_no: 'POL-NODATE', status: 'Closed', expiry_date: '' },
  { id: 6, policy_no: 'POL-OVERDUE', status: 'Closed', expiry_date: '2026-12-15' },
];

assert.equal(isClosedPolicyRecord(sample[0]), false);
assert.equal(isClosedPolicyRecord(sample[1]), false);
assert.equal(isClosedPolicyRecord(sample[3]), true);

const sorted = filterAndSortRenewalSchedule(sample, refDate);
assert.deepEqual(
  sorted.map((r) => r.policy_no),
  ['POL-OVERDUE', 'POL-SOON', 'POL-LATER', 'POL-NODATE']
);
assert.equal(sorted[0].is_overdue, true);
assert.equal(sorted[1].days_until_due, 7);
assert.equal(sorted[3].days_until_due, null);

const candidates = getRenewalPlacementCandidates(sample, refDate, 45);
assert.deepEqual(candidates.map((r) => r.policy_no), ['POL-OVERDUE', 'POL-SOON']);
assert.equal(candidates[0].days_until_due, -3);

const appPath = path.join(__dirname, '../../frontend/js/app.js');
const indexPath = path.join(__dirname, '../../frontend/index.html');
const appSource = fs.readFileSync(appPath, 'utf8');
const indexSource = fs.readFileSync(indexPath, 'utf8');
const renewalStart = appSource.indexOf('async function renderTxnRenewalQuotationView(container)');
const renewalEnd = appSource.indexOf('async function renderTxnRollbackView(container)', renewalStart);
const renewalSlice = appSource.slice(renewalStart, renewalEnd);

assert.ok(indexSource.includes('/js/renewal_schedule_v183.js'), 'Renewal Schedule helper must load before app');
assert.ok(renewalSlice.includes('status_filter=CLOSED'), 'Renewal Schedule must load closed quotation records');
assert.ok(renewalSlice.includes('filterAndSortRenewalSchedule'), 'Renewal Schedule must apply the closed-policy filter and expiry sort');
assert.ok(renewalSlice.includes('No closed policies recorded for renewal'), 'Renewal Schedule must state when closed policies are empty');
assert.ok(renewalSlice.includes('Ageing'), 'Renewal Schedule must include an Ageing column');
assert.ok(renewalSlice.includes('renewalPlacementCandidates'), 'Policies under 45 days must be promoted to the placement section');
assert.ok(renewalSlice.includes('days left'), 'Ageing must show remaining calendar days');
assert.ok(renewalSlice.includes('btn-renewal-policy'), 'Policy No. in placement candidates must be clickable');
assert.ok(appSource.includes('let pendingRenewalData'), 'Renewal source data must be retained across navigation');
assert.ok(renewalSlice.includes("activeView = 'quotations'"), 'Policy No. click must navigate to Quotation Registration');
assert.ok(renewalSlice.includes('data-renewal-expiry'), 'Policy No. click must retain the existing expiry date');
assert.ok(appSource.includes('<label class="form-label" for="endors">Renewal</label>'), 'Quotation form must label the field Renewal');
assert.ok(appSource.includes('value="00"'), 'New quotation Renewal default must be 00');
assert.ok(appSource.includes('resolveNextRenewalCode(source.endors)'), 'Renewal quotation must calculate the next renewal code');
assert.ok(appSource.includes("nextInception.setDate(nextInception.getDate() + 1)"), 'Renewal inception must start after the previous expiry');
assert.ok(appSource.includes('renewalPlacementPage'), 'Placement candidates must have pagination state');
assert.ok(appSource.includes('renewalSchedulePage'), 'Renewal Schedule must have pagination state');
assert.ok(appSource.includes('renewalPageSize = 10'), 'Both Renewal tables must display 10 policies per page');
assert.ok(appSource.includes('id="renewalSchedulePagination"'), 'Renewal Schedule table must render pagination controls');

console.log('v1.83 Renewal Schedule filter & sort tests passed.');
