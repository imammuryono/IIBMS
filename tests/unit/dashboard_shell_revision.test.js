const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Dashboard shell and recent tables use revised labels and row numbering', () => {
  const appSource = fs.readFileSync(path.join(__dirname, '../../frontend/js/app.js'), 'utf8');
  const serviceSource = fs.readFileSync(path.join(__dirname, '../../backend/modules/underwriting/underwriting.service.js'), 'utf8');
  const masterSource = fs.readFileSync(path.join(__dirname, '../../backend/modules/master/master.service.js'), 'utf8');

  assert.ok(appSource.includes('Dashboard Underwriting'), 'Shell must show Dashboard Underwriting');
  assert.ok(appSource.includes('Dashboard Modul'), 'Portal switch must show Dashboard Modul');
  assert.ok(appSource.includes('Entity: <strong>${escapeHtml(companyName)}</strong>'), 'Entity must use company name');
  assert.ok(!appSource.includes('Pilot LoB: <strong>Motor Vehicle & Property</strong>'), 'Pilot LoB text must be hidden');
  assert.ok(appSource.includes('Welcome back, ${escapeHtml(getDisplayUserName(user))}!'), 'Welcome message must show only the user name');
  assert.ok(appSource.includes("replace(/\\s*\\([^)]*\\)\\s*$/, '').trim()"), 'Welcome name must strip trailing role text');
  assert.ok(appSource.includes('<th class="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">No.</th>'), 'Recent and renewal tables must include No.');
  assert.ok(appSource.includes('data.recent_quotations.map((q, index)'), 'Recent quotations must display row numbers');
  assert.ok(appSource.includes('data.upcoming_renewals.map((pol, index)'), 'Renewal reminders must display row numbers');
  assert.ok(serviceSource.includes('COUNT(*) AS total'), 'Dashboard service must remain available');
  assert.ok(serviceSource.includes('FROM quotation_records qr'), 'Recent quotations and renewals must use quotation records');
  assert.ok(serviceSource.includes('recentWorkingDays < 10'), 'Recent quotations must use a 10-working-day window');
  assert.ok(serviceSource.includes('NOT (LOWER(qr.closing_status) = \'closed\' AND LOWER(qr.status) = \'closed\')'), 'Recent quotations must exclude Closed quotations');
  assert.ok(serviceSource.includes('INTERVAL 45 DAY'), 'Renewal reminders must use a 45-day window');
  assert.ok(serviceSource.includes("LOWER(qr.status) IN ('lapse', 'lapsed')"), 'Renewal reminders must include lapse records');
  assert.ok(serviceSource.includes('row.days_left <= 45'), 'Renewal reminders must remain within 45 days');
  assert.ok(masterSource.includes('company_name: String(companyProfile?.name'), 'Lookups must return the company name');
});
