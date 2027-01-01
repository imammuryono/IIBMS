const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('User Management contains complete account and RBAC controls', () => {
  const appPath = path.join(__dirname, '../../frontend/js/app.js');
  const code = fs.readFileSync(appPath, 'utf8');

  assert.match(code, /<th class="py-2\.5 px-4">No<\/th>/);
  assert.match(code, /<th class="py-2\.5 px-4">Username<\/th>/);
  assert.match(code, /<th class="py-2\.5 px-4">Nama Lengkap<\/th>/);
  assert.match(code, /<th class="py-2\.5 px-4">Email<\/th>/);
  assert.match(code, /<th class="py-2\.5 px-4">Assigned Roles<\/th>/);
  assert.match(code, /<th class="py-2\.5 px-4">Status<\/th>/);
  assert.ok(!code.includes('System Settings & Policy Placeholders (SOT)'));
  assert.match(code, /name="role_ids"/);
  assert.match(code, /id="access-module"/);
  assert.match(code, /id="access-menu-table"/);
  assert.match(code, /type="checkbox"[\s\S]*data-menu-code/);
  assert.match(code, /underwriting: 'Underwriting'/);
  assert.match(code, /finance: 'Finance'/);
  assert.match(code, /accounting: 'Accounting'/);
  assert.match(code, /claims: 'Claims'/);
  assert.match(code, /underwriting: 'transactions'/);
  assert.match(code, /const getVisibleItemsForGroup/);
  assert.match(code, /getVisibleItemsForGroup\(grp\)/);
  assert.match(code, /function canUserAccessView/);
  assert.match(code, /New Motor Risk/);
  assert.match(code, /New Property Risk/);
  assert.match(code, /Quotations Comparison/);
  assert.match(code, /Placement &amp; Co-Ins|Placement & Co-Ins/);
});

test('User Management backend exposes CRUD and access endpoints', () => {
  const routesPath = path.join(__dirname, '../../backend/modules/master/master.routes.js');
  const servicePath = path.join(__dirname, '../../backend/modules/master/master.service.js');
  const routes = fs.readFileSync(routesPath, 'utf8');
  const service = fs.readFileSync(servicePath, 'utf8');

  assert.match(routes, /router\.post\('\/admin\/users'/);
  assert.match(routes, /router\.put\('\/admin\/users\/:id'/);
  assert.match(routes, /router\.patch\('\/admin\/users\/:id\/status'/);
  assert.match(routes, /router\.put\('\/admin\/users\/:id\/access'/);
  assert.match(service, /async function createAdminUser/);
  assert.match(service, /async function updateAdminUser/);
  assert.match(service, /async function updateAdminUserStatus/);
  assert.match(service, /async function updateAdminUserAccess/);
  assert.match(service, /risk_motor_form/);
  assert.match(service, /risk_property_form/);
  assert.match(service, /quotations_comparison/);
});
