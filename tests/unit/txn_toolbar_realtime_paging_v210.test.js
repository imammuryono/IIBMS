const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function loadAppJs() {
  return fs.readFileSync(path.join(process.cwd(), 'frontend', 'js', 'app.js'), 'utf8');
}

test('v2.10 Quotation List places #searchInput inside #quotListSearchSlot (w-full sm:w-80) aligned with the 4 filters', () => {
  const src = loadAppJs();
  const regStart = src.indexOf('async function renderTxnRegistrationQuotationView(container) {');
  const regEnd = src.indexOf('async function renderTxnRenewalQuotationView(container) {', regStart);
  assert.ok(regStart !== -1 && regEnd !== -1, 'renderTxnRegistrationQuotationView must exist');
  const regBlock = src.slice(regStart, regEnd);

  assert.ok(
    regBlock.includes('id="quotListSearchSlot" class="relative w-full sm:w-80"')
      && regBlock.includes('id="searchInput"')
      && regBlock.includes('id="quotListSearchClear"'),
    'Quotation List #searchInput must live inside the aligned #quotListSearchSlot wrapper'
  );
  assert.ok(
    !regBlock.includes('slotEl.replaceWith(searchEl)'),
    'Must not unwrap #searchInput out of its sm:w-80 flex container'
  );
});

test('v2.10 Renewal Quotation removes duplicate header search inputs and keeps only uniform toolbar searches', () => {
  const src = loadAppJs();
  const renStart = src.indexOf('async function renderTxnRenewalQuotationView(container) {');
  const renEnd = src.indexOf('async function renderTxnEndorsementView(container) {', renStart);
  assert.ok(renStart !== -1 && renEnd !== -1, 'renderTxnRenewalQuotationView must exist');
  const renBlock = src.slice(renStart, renEnd);

  assert.ok(renBlock.includes("searchId: 'renewalSubmitSearchInput'"), 'Top renewal table must keep uniform search');
  assert.ok(renBlock.includes("searchId: 'renewalSchedSearchInput'"), 'Bottom renewal table must keep uniform search');

  // Ensure no legacy <input ... id="...Search..." /> remains in the HTML template outside buildUniformTxnToolbarHtml
  const legacyInputs = Array.from(renBlock.matchAll(/<input\b[^>]*id="([^"]*search[^"]*)"[^>]*>/gi)).map((m) => m[1]);
  assert.deepEqual(legacyInputs, [], 'No duplicate legacy search inputs should remain in Renewal Quotation headers');
});

test('v2.10 Closed Quotation top table filters query the database in real time and sync 10-row pagination', () => {
  const src = loadAppJs();
  const clStart = src.indexOf('async function renderTxnClosedQuotationView(container) {');
  const clEnd = src.indexOf('async function renderTxnDeletedQuotationView(container) {', clStart);
  assert.ok(clStart !== -1 && clEnd !== -1, 'renderTxnClosedQuotationView must exist');
  const clBlock = src.slice(clStart, clEnd);
  const helperStart = src.indexOf('async function fetchAllQuotationRecords(');
  const helperEnd = src.indexOf('async function renderReportProduction(', helperStart);
  const helperBlock = src.slice(helperStart, helperEnd);

  assert.ok(clBlock.includes('v210RealTimeClosedTableRes'), 'Closed Quotation view must fetch real-time filtered rows from DB API');
  assert.ok(clBlock.includes("fetchAllQuotationRecords('CLOSED', v210ClosedFilters)"), 'Must retrieve every page that matches real-time filters');
  assert.ok(clBlock.includes('business_type: closedTableTypeFilter'), 'Must send business_type filter to backend API');
  assert.ok(clBlock.includes('marketing: closedTableMarketingFilter') && clBlock.includes('agent: closedTableAgentFilter'), 'Must send marketing & agent filters to backend API');
  assert.ok(helperBlock.includes('Object.entries(filters)') && helperBlock.includes("cache: 'no-store'"), 'Filtered pagination must forward backend filters and bypass browser cache');
  assert.ok(clBlock.includes('Showing ${v210ClosedFrom}-${v210ClosedTo} of ${v210ClosedTotal} records'), 'Pagination summary must reflect real-time filtered count');
});

test('v2.10 Deleted Quotation enforces synced 10-row pagination with Previous and Next controls', () => {
  const src = loadAppJs();
  const delStart = src.indexOf('async function renderTxnDeletedQuotationView(container) {');
  const delEnd = src.indexOf('let rollbackQuotationPage = 1;', delStart);
  assert.ok(delStart !== -1 && delEnd !== -1, 'renderTxnDeletedQuotationView must exist');
  const delBlock = src.slice(delStart, delEnd);

  assert.ok(delBlock.includes('Math.ceil(v210DelTotal / 10)'), 'Deleted Quotation must paginate strictly at 10 rows per page');
  assert.ok(delBlock.includes('Showing ${v210DelFrom}-${v210DelTo} of ${v210DelTotal} records'), 'Deleted Quotation pagination must show filtered range');
  assert.ok(delBlock.includes('id="deletedQuotationPrev"') && delBlock.includes('id="deletedQuotationNext"'), 'Deleted Quotation must provide Previous and Next pagination buttons');
});
