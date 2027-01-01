const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  isClosedPolicyRecord,
  getRenewalPlacementCandidates,
  getRenewalScheduleRows,
  isLapsedRenewal,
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
  { id: 7, policy_no: 'POL-TODAY', status: 'Closed', expiry_date: '2026-12-18' },
  { id: 8, policy_no: 'POL-ACTIVE', status: 'Active', expiry_date: '2026-12-20' },
];

assert.equal(isClosedPolicyRecord(sample[0]), false);
assert.equal(isClosedPolicyRecord(sample[1]), false);
assert.equal(isClosedPolicyRecord(sample[3]), true);
assert.equal(isClosedPolicyRecord(sample[7]), true);

const sorted = filterAndSortRenewalSchedule(sample, refDate);
assert.deepEqual(
  sorted.map((r) => r.policy_no),
  ['POL-OVERDUE', 'POL-TODAY', 'POL-ACTIVE', 'POL-SOON', 'POL-LATER', 'POL-NODATE']
);
assert.equal(sorted[0].is_overdue, true);
assert.equal(sorted[1].days_until_due, 0);
assert.equal(sorted[2].days_until_due, 2);
assert.equal(sorted[3].days_until_due, 7);
assert.equal(sorted[5].days_until_due, null);

const candidates = getRenewalPlacementCandidates(sample, refDate, 45);
assert.deepEqual(candidates.map((r) => r.policy_no), ['POL-OVERDUE', 'POL-TODAY', 'POL-ACTIVE', 'POL-SOON']);
assert.equal(candidates[0].days_until_due, -3);
assert.equal(isLapsedRenewal(candidates[0]), true);
assert.equal(isLapsedRenewal(candidates[1]), true);
assert.equal(isLapsedRenewal(candidates[2]), false);

const scheduleRows = getRenewalScheduleRows(sample, refDate, 45);
assert.deepEqual(scheduleRows.map((r) => r.policy_no), ['POL-LATER', 'POL-NODATE']);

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
assert.ok(renewalSlice.includes('>Renewal Due</th>') && renewalSlice.includes('>Expiry date</th>') && renewalSlice.includes('>Actions</th>'), 'Renewal Schedule must include standardized v2.03 Renewal Due, Expiry date, and Actions columns');
assert.ok(renewalSlice.includes('>Reg No</th>') && renewalSlice.includes('>Policy No.</th>') && renewalSlice.includes('>QQ Name</th>') && renewalSlice.includes('>Status</th>'), 'Renewal Schedule must include standardized v2.03 Reg No, Policy No., QQ Name, and Status columns');
assert.ok(renewalSlice.includes('>Reg No</th>') && renewalSlice.includes('>Policy No.</th>') && renewalSlice.includes('>QQ Name</th>') && renewalSlice.includes('>Status</th>'), 'Renewal Schedule must include standardized v2.03 Reg No, Policy No., QQ Name, and Status columns');
assert.ok(renewalSlice.includes('>Reg No</th>') && renewalSlice.includes('>Policy No.</th>') && renewalSlice.includes('>QQ Name</th>') && renewalSlice.includes('>Status</th>'), 'Renewal Schedule must include standardized v2.03 Reg No, Policy No., QQ Name, and Status columns');
assert.ok(renewalSlice.includes('>Status</th>'), 'Both Renewal tables must include Status');
assert.ok(renewalSlice.includes('renewalPlacementPage - 1) * renewalPageSize'), 'Placement numbering must follow the active page');
assert.ok(renewalSlice.includes('renewalSchedulePage - 1) * renewalPageSize'), 'Renewal Schedule numbering must follow the active page');
assert.ok(renewalSlice.includes('renewalPlacementCandidates'), 'Policies under 45 days must be promoted to the placement section');
assert.ok(renewalSlice.includes('calculateRenewalDueDays(') && renewalSlice.includes('formatRenewalDueText('), 'Renewal Due must compute and format remaining/overdue calendar days via v2.06 helpers');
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
assert.ok(renewalSlice.includes('renewalPlacementSearch'), 'Placement table must include a dedicated search tool');
assert.ok(renewalSlice.includes('renewalScheduleSearch'), 'Renewal Schedule table must include a dedicated search tool');
assert.ok(renewalSlice.includes("renderStatusBadge('Lapsed')"), 'Policies at 0 or overdue ageing must show Lapsed status');
assert.ok(renewalSlice.includes('btn-renewal-restore'), 'Lapsed policies must include a Restore action');
assert.ok(renewalSlice.includes('isLapsedRenewal'), 'Renewal UI must use the explicit Lapsed ageing rule');
assert.ok(renewalSlice.includes("!placementSearch"), 'Placement search must filter the combined under-45 and under-1 renewal data');

console.log('v1.83 Renewal Schedule filter & sort tests passed.');
