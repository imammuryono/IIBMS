const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function loadFile(relPath) {
  return fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
}

function extractHeadersFromBlock(block) {
  const theadMatch = block.match(/<thead[\s\S]*?<\/thead>/i);
  assert.ok(theadMatch, 'Table must have a <thead> section');
  const thMatches = Array.from(theadMatch[0].matchAll(/<th[^>]*>([\s\S]*?)<\/th>/gi));
  return thMatches.map((m) => m[1].replace(/<[^>]+>/g, '').trim());
}

function loadV207Helpers() {
  const src = loadFile('frontend/js/app.js');
  const start = src.indexOf('function isClosedQuotationLocked(');
  const end = src.indexOf('function openDeleteQuotationReasonModal(', start);
  assert.ok(start !== -1 && end !== -1, 'v2.07 helper functions must exist in frontend/js/app.js');
  const snippet = src.slice(start, end);
  const stubEscape = 'const escapeHtml = (s) => String(s ?? ""); const formatCurrency = (v) => String(v);';
  return new Function(`${stubEscape}\n${snippet}\nreturn { isClosedQuotationLocked, isRenewalActionEnabled, normalizeClientSegmentCategory, buildClosedQuotationChartStats, renderClosedQuotationPieSvg };`)();
}

test('v2.07 Migration 030 adds delete_reason, renewal_source_id, and renewal_source_reg_no idempotently', () => {
  const sql = loadFile('database/migrations/030_add_quotation_delete_reason_and_renewal_link.sql');
  assert.ok(sql.includes('INFORMATION_SCHEMA.COLUMNS'), 'Migration 030 must use idempotent INFORMATION_SCHEMA checks');
  assert.ok(sql.includes('delete_reason'), 'Migration 030 must add delete_reason');
  assert.ok(sql.includes('renewal_source_id'), 'Migration 030 must add renewal_source_id');
  assert.ok(sql.includes('renewal_source_reg_no'), 'Migration 030 must add renewal_source_reg_no');
});

test('v2.07 Closed quotations are locked read-only on frontend & backend (Rollback required to edit/delete)', () => {
  const { isClosedQuotationLocked } = loadV207Helpers();
  assert.equal(isClosedQuotationLocked({ status: 'Closed' }), true);
  assert.equal(isClosedQuotationLocked({ closing_status: 'Closed' }), true);
  assert.equal(isClosedQuotationLocked({ status: 'Not Closed' }), false);
  assert.equal(isClosedQuotationLocked({ status: 'Re Open' }), false);

  const appJs = loadFile('frontend/js/app.js');
  assert.ok(appJs.includes('if (isClosedQuotationLocked(rec)) {\n        openQuotationFormHistoryModal(rec);') || appJs.includes('if (isClosedQuotationLocked(rec)) {\r\n        openQuotationFormHistoryModal(rec);'), 'Queries Risk Register must open read-only history modal for Closed quotations');
  assert.ok(appJs.includes('if (isClosedQuotationLocked(item))'), 'loadQuotationRecordIntoForm must guard Closed records globally');

  const svcJs = loadFile('backend/modules/underwriting/quotation_slip.service.js');
  assert.ok(svcJs.includes('ERR_QUOTATION_CLOSED_LOCKED'), 'Backend must reject direct update/delete on Closed quotations');
  assert.ok(svcJs.includes('ERR_DELETE_REASON_REQUIRED'), 'Backend must enforce mandatory delete reason');
  assert.ok(svcJs.includes('async function initiateRenewalDraft('), 'Backend must support persisted renewal draft creation');
});

test('v2.07 Renewal Schedule button activates strictly when Renewal Due < 90 days', () => {
  const { isRenewalActionEnabled } = loadV207Helpers();
  assert.equal(isRenewalActionEnabled(89), true, '89 days must enable Renewal button');
  assert.equal(isRenewalActionEnabled(45), true, '45 days must enable Renewal button');
  assert.equal(isRenewalActionEnabled(90), false, '90 days must disable Renewal button');
  assert.equal(isRenewalActionEnabled(120), false, '120 days must disable Renewal button');
  assert.equal(isRenewalActionEnabled(null), false, 'null due days must disable Renewal button');

  const appJs = loadFile('frontend/js/app.js');
  assert.ok(appJs.includes('isRenewalActionEnabled(dueDays)'), 'Policies & Renewal Schedule must check isRenewalActionEnabled(dueDays)');
  assert.ok(appJs.includes('/master/quotation-records/initiate-renewal'), 'Submit Renewal Quotation to Insurer must persist renewal draft via API');
  assert.ok(appJs.includes('!pol.has_renewal_draft'), 'Submit Renewal Quotation to Insurer must exclude already-initiated renewal Reg Nos');
});

test('v2.07 Closed Quotation dual pie charts classify COB & Client Segments and support Policy Count / Gross Premium toggle', () => {
  const { normalizeClientSegmentCategory, buildClosedQuotationChartStats, renderClosedQuotationPieSvg } = loadV207Helpers();

  assert.equal(normalizeClientSegmentCategory('CORPORATE', 'PT Maju'), 'Corporate');
  assert.equal(normalizeClientSegmentCategory('INDIVIDUAL', 'Budi'), 'Individual');
  assert.equal(normalizeClientSegmentCategory('GOVERNMENT', 'Kementerian Keuangan'), 'Government');
  assert.equal(normalizeClientSegmentCategory('OTHER', 'Yayasan'), 'Others');

  const sample = [
    { cob_name: 'Motor Vehicle', client_type: 'CORPORATE', inception_date: '2026-03-01', marketing_name: 'Andi', agent_name: 'Agen A', premium_amount: 10000000 },
    { cob_name: 'Property', client_type: 'INDIVIDUAL', inception_date: '2026-04-01', marketing_name: 'Andi', agent_name: 'Agen B', premium_amount: 25000000 },
    { cob_name: 'Motor Vehicle', client_type: 'GOVERNMENT', inception_date: '2025-05-01', marketing_name: 'Budi', agent_name: 'Agen A', premium_amount: 5000000 },
  ];

  const stats2026 = buildClosedQuotationChartStats(sample, [], { year: '2026', metric: 'PREMIUM' });
  assert.equal(stats2026.filteredCount, 2);
  assert.equal(stats2026.totalPremium, 35000000);
  assert.equal(stats2026.cobSeries[0].label, 'Property');

  const svgHtml = renderClosedQuotationPieSvg(stats2026.cobSeries, 'PREMIUM');
  assert.ok(svgHtml.includes('<svg'), 'Pie chart renderer must emit SVG');

  const appJs = loadFile('frontend/js/app.js');
  assert.ok(appJs.includes('id="closedQuotationAnalyticsSection"'), 'Closed Quotation view must include dual pie chart section');
  assert.ok(appJs.includes('id="closedChartMetricCount"') && appJs.includes('id="closedChartMetricPremium"'), 'Closed Quotation analytics must provide Policy Count / Gross Premium toggle');
  assert.ok(appJs.includes('id="closedChartYearSelect"') && appJs.includes('id="closedChartMarketingSelect"') && appJs.includes('id="closedChartAgentSelect"'), 'Closed Quotation analytics must provide Year, Marketing, and Agent filters');
});

test('v2.07 Deleted Quotation (12 cols with No & Reason) and Rollback (12 cols with No & Reason) have exact headers', () => {
  const appJs = loadFile('frontend/js/app.js');

  const delStart = appJs.indexOf('id="deletedQuotationTable"');
  const delEnd = appJs.indexOf('</table>', delStart);
  assert.ok(delStart !== -1 && delEnd !== -1, 'deletedQuotationTable must exist');
  assert.deepEqual(extractHeadersFromBlock(appJs.slice(delStart, delEnd)), [
    'No', 'Reg No', 'Policy No.', 'Client', 'QQ Name', 'COB',
    'Inception date', 'Expiry date', 'Quotation Late', 'Status', 'Reason', 'Actions',
  ]);
  assert.ok(appJs.includes('btn-deleted-reg-history'), 'Deleted Quotation Reg No must open Read-Only Form History with Audit Info');

  const rbStart = appJs.indexOf('id="rollbackQuotationTable"');
  if (rbStart !== -1) {
    const rbEnd = appJs.indexOf('</table>', rbStart);
    assert.deepEqual(extractHeadersFromBlock(appJs.slice(rbStart, rbEnd)), [
      'No', 'Reg No', 'Policy No.', 'Client', 'QQ Name', 'COB',
      'Inception date', 'Expiry date', 'Quotation Late', 'Status', 'Reason', 'Actions',
    ]);
  }
});
