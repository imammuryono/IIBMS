const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Dashboard closed quotation distribution uses COB and marketing totals', () => {
  const appSource = fs.readFileSync(path.join(__dirname, '../../frontend/js/app.js'), 'utf8');
  const serviceSource = fs.readFileSync(path.join(__dirname, '../../backend/modules/underwriting/underwriting.service.js'), 'utf8');

  assert.ok(appSource.includes('Closed Quotation by COB'), 'Dashboard must show COB pie chart');
  assert.ok(appSource.includes('Closed Quotation by Marketing'), 'Dashboard must show marketing pie chart');
  assert.ok(appSource.includes('COB Distribution'), 'Sidebar distribution title must use COB');
  assert.ok(appSource.includes('lob.quotation_count'), 'COB distribution must use closed quotation counts');
  assert.ok(serviceSource.includes('SUM(premium_amount)'), 'Gross premium total must come from quotation records');
  assert.ok(serviceSource.includes('SUM(tsi_amount)'), 'TSI total must come from quotation records');
  assert.ok(serviceSource.includes('LOWER(qr.closing_status) = \'closed\' AND LOWER(qr.status) = \'closed\''), 'Distribution must filter closed quotations');
  assert.ok(serviceSource.includes('FROM quotation_records qr\n+     LEFT JOIN customers c ON c.id = qr.marketing_id'.replace(/\n\+/g, '\n')), 'Marketing distribution must join the marketing customer record');
  assert.ok(serviceSource.includes('WHERE company_id = ? AND is_active = 1\n+       AND LOWER(closing_status) = \'closed\' AND LOWER(status) = \'closed\'\n+       AND YEAR(inception_date)'.replace(/\n\+/g, '\n')), 'Monthly production must use closed quotations');
});

test('Company Profile and risk detail do not reference renewal placement variables outside their scope', () => {
  const appSource = fs.readFileSync(path.join(__dirname, '../../frontend/js/app.js'), 'utf8');
  const companyStart = appSource.indexOf('async function renderCompanyProfile(container)');
  const companyEnd = appSource.indexOf('// ====================', companyStart + 1);
  const companySlice = appSource.slice(companyStart, companyEnd);

  const riskStart = appSource.indexOf('async function openRiskDetailModal');
  const riskEnd = appSource.indexOf('async function', riskStart + 1);
  const riskSlice = appSource.slice(riskStart, riskEnd);

  assert.ok(!companySlice.includes('renewalPlacementCandidates'), 'Company Profile must not reference renewal placement state');
  assert.ok(!riskSlice.includes('renewalPlacementCandidates'), 'Risk detail must not reference renewal placement state');
});
