const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Endorsement screen lists Closed policies, includes search, and separates financial/non-financial workflows', () => {
  const appPath = path.join(__dirname, '../../frontend/js/app.js');
  const servicePath = path.join(__dirname, '../../backend/modules/underwriting/underwriting.service.js');
  const appSource = fs.readFileSync(appPath, 'utf8');
  const serviceSource = fs.readFileSync(servicePath, 'utf8');

  const fnStart = appSource.indexOf('async function renderPolicies(container)');
  const fnEnd = appSource.indexOf('async function renderAudit(container)', fnStart);
  const policySlice = appSource.slice(fnStart, fnEnd);

  assert.ok(policySlice.includes('status_filter=CLOSED'), 'Closed quotation policies must be included');
  assert.ok(policySlice.includes('id="endorsementPolicySearch"'), 'Endorsement table must have policy search');
  assert.ok(policySlice.includes('No closed policies recorded'), 'Endorsement table must only show closed policies');
  assert.ok(policySlice.includes('A. Non Financial Endorsement'), 'Non-Financial endorsement type must exist');
  assert.ok(policySlice.includes('B. Financial Endorsement'), 'Financial endorsement type must exist');
  assert.ok(policySlice.includes('CANCELLATION'), 'Cancellation/refund workflow must exist');
  assert.ok(policySlice.includes('PREMIUM_ADJUSTMENT'), 'Premium addition/reduction workflow must exist');
  assert.ok(policySlice.includes('premiumDelta'), 'Financial workflow must calculate premium delta');
  assert.ok(policySlice.includes('class="btn-endorse'), 'Every Closed policy row must include an Endorsement action');
  assert.ok(policySlice.includes('Recording this Closed Quotation as an Official Policy before endorsement'), 'Unregistered Closed quotation must open Official Policy recording');
  assert.ok(serviceSource.includes('Refund or premium reduction cannot exceed gross premium'), 'Refund/reduction must not create negative gross premium');
  assert.ok(serviceSource.includes('Jenis endorsement tidak valid'), 'Backend must validate endorsement type');
  assert.ok(serviceSource.includes("'CANCELLED'"), 'Cancellation must update policy status');
});
