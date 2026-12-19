const assert = require('node:assert/strict');
const { computeDashboardMetrics, RENEWAL_DUE_LABEL } = require('../../frontend/js/dashboard_metrics_v185.js');

const refDate = new Date('2026-12-19T00:00:00');
const quotations = [
  { id: 1, status: 'Closed', closing_status: 'Closed', is_active: 1, expiry_date: '2027-01-10' },
  { id: 2, status: 'Closed', closing_status: 'Closed', is_active: 1, expiry_date: '2026-12-01' },
  { id: 3, status: 'Not Closed', closing_status: 'Not Closed', is_active: 1, expiry_date: '2027-06-01' },
  { id: 4, status: 'Closed', closing_status: 'Closed', is_active: 0, expiry_date: '2027-01-01' },
];
const renewals = [
  { id: 1, status: 'Closed', is_active: 1, expiry_date: '2027-01-10' },
  { id: 2, status: 'Lapse', is_active: 1, expiry_date: '2026-10-01' },
  { id: 3, status: 'Closed', is_active: 1, expiry_date: '2027-05-01' },
];

const metrics = computeDashboardMetrics(quotations, renewals, refDate);
assert.equal(metrics.totalPolicies, 2);
assert.equal(metrics.activeClients, 3);
assert.equal(metrics.pendingQuotations, 1);
assert.equal(metrics.renewalsDue, 2);
assert.equal(metrics.renewalsDueLabel, 'within 45 days');
assert.equal(RENEWAL_DUE_LABEL, 'within 45 days');

console.log('v1.85 Dashboard metrics tests passed.');
