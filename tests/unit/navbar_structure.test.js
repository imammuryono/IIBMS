const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('TOP_MENUS matches all 8 top-level menus and submenus from menu NavBar.txt', () => {
  const p = path.join(__dirname, '../../frontend/js/app.js');
  const code = fs.readFileSync(p, 'utf8');
  const match = code.match(/const TOP_MENUS = \[([\s\S]*?)\n\];/);
  assert.ok(match, 'TOP_MENUS definition not found in frontend/js/app.js');
  const topMenusBlock = match[1];

  const expectedLabels = [
    'File', 'Sign In', 'Sign Out',
    'Master', 'Company Profile', 'Partners and Customers', 'Partners - Insurance Companies',
    'Class of Business & Sub Class of Business', 'Vehicle Brands & Type',
    'Currency', 'Occupations', 'Construction Classes', 'Coverage', 'Object Group', 'Commissions', 'Production Target',
    'Transactions', 'Queries', 'Registration Quotation', 'Renewal Quotation', 'Endorsement',
    'Closed Quotation', 'Deleted Quotation', 'Rollback', 'invoice',
    'Report', 'Monthly Production', 'Year To date Production', 'Source Business Production',
    'Renewal Reminder', 'Renewal Notice', 'Earned - unearned Premium',
    'Compliance', 'eReporting', 'Sipo', 'Sprint', 'Apolo', 'Sipesat', 'Sigap', 'Siap Apari', 'Sipelaku', 'GoAML', 'KUMHAM',
    'Administrations', 'User Management', 'Change Password',
    'Utilities', 'Log on Local', 'Upload on Local',
    'Help', 'Usage Help', 'Documentations', 'Contact Support'
  ];

  for (const label of expectedLabels) {
    assert.ok(
      topMenusBlock.includes(`label: '${label}'`),
      `Missing menu label in TOP_MENUS: ${label}`
    );
  }
});
