const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function loadAppJs() {
  return fs.readFileSync(path.join(process.cwd(), 'frontend', 'js', 'app.js'), 'utf8');
}

function loadWordingHelpers() {
  const source = loadAppJs();
  const start = source.indexOf('const DEFAULT_QUOTATION_WORDING = {');
  const end = source.indexOf('function buildFullSlipDocumentHtml(', start);
  assert.ok(start !== -1 && end !== -1, 'Wording helpers must exist in frontend/js/app.js');
  const snippet = source.slice(start, end);
  const factory = new Function('lookups', `${snippet}\nreturn { DEFAULT_QUOTATION_WORDING, getDefaultQuotationWording, resolveSlipWording };`);
  return factory({});
}

test('v2.01 Quotation Slip & Placing Slip tables use transparent background so letterhead remains visible', () => {
  const source = loadAppJs();

  const fullStart = source.indexOf('function buildFullSlipDocumentHtml(');
  const fullEnd = source.indexOf('function openHistoricalSlipWindow(rec, stageMode) {', fullStart);
  assert.ok(fullStart !== -1 && fullEnd !== -1, 'buildFullSlipDocumentHtml must exist');
  const fullBlock = source.slice(fullStart, fullEnd);

  const liveStart = source.indexOf('const buildQuotationSlipHtml = (');
  const liveEnd = source.indexOf('const renderSlipPreviewFresh = () => {', liveStart);
  assert.ok(liveStart !== -1 && liveEnd !== -1, 'buildQuotationSlipHtml must exist');
  const liveBlock = source.slice(liveStart, liveEnd);

  assert.ok(!fullBlock.includes('rgba(255,255,255,0.92)'), 'buildFullSlipDocumentHtml tables must not use opaque white background');
  assert.ok(!fullBlock.includes('#f1f5f9'), 'buildFullSlipDocumentHtml table headers must not use solid #f1f5f9 background');
  assert.ok(fullBlock.includes('background:transparent;'), 'buildFullSlipDocumentHtml tables must use transparent background');

  assert.ok(!liveBlock.includes('rgba(255,255,255,0.92)'), 'buildQuotationSlipHtml tables must not use opaque white background');
  assert.ok(!liveBlock.includes('#f1f5f9'), 'buildQuotationSlipHtml table headers must not use solid #f1f5f9 background');
  assert.ok(liveBlock.includes('background:transparent;'), 'buildQuotationSlipHtml tables must use transparent background');
});

test('v2.01 Slip wording uses Tab Word when populated and falls back to Default Quotation only when Tab Word is completely empty', () => {
  const { DEFAULT_QUOTATION_WORDING, resolveSlipWording } = loadWordingHelpers();

  // Case 1: Tab Word completely empty -> fallback to Default Quotation
  const emptyResult = resolveSlipWording({
    territorial: '   ',
    exclude_perils: '',
    extended_coverage: '',
    deductible: '',
    additional_clauses: '',
  });
  assert.equal(emptyResult.source, 'default_quotation');
  assert.equal(emptyResult.territorial, DEFAULT_QUOTATION_WORDING.territorial);
  assert.equal(emptyResult.extended_coverage, DEFAULT_QUOTATION_WORDING.extended_coverage);
  assert.equal(emptyResult.deductible, DEFAULT_QUOTATION_WORDING.deductible);
  assert.equal(emptyResult.additional_clauses, DEFAULT_QUOTATION_WORDING.additional_clauses);
  assert.equal(emptyResult.exclude_perils, DEFAULT_QUOTATION_WORDING.exclude_perils);

  // Case 2: Tab Word updated for the active risk -> use Tab Word verbatim (do not inject defaults into blank fields)
  const customResult = resolveSlipWording({
    territorial: 'Jabodetabek Only',
    exclude_perils: '',
    extended_coverage: '1. Custom TPL IDR 200.000.000',
    deductible: '1. Own Risk IDR 300.000',
    additional_clauses: '',
  });
  assert.equal(customResult.source, 'tab_word');
  assert.equal(customResult.territorial, 'Jabodetabek Only');
  assert.equal(customResult.extended_coverage, '1. Custom TPL IDR 200.000.000');
  assert.equal(customResult.deductible, '1. Own Risk IDR 300.000');
  assert.equal(customResult.exclude_perils, '');
  assert.equal(customResult.additional_clauses, '');
});

test('v2.01 both live and saved Slip renderers invoke resolveSlipWording', () => {
  const source = loadAppJs();
  assert.ok(source.includes('const resolvedWc = resolveSlipWording(wc, getDefaultQuotationWording());'), 'buildFullSlipDocumentHtml must resolve wording via resolveSlipWording');
  assert.ok(source.includes('const resolvedTabWord = resolveSlipWording(tabWordValues, getDefaultQuotationWording());'), 'buildQuotationSlipHtml must resolve wording via resolveSlipWording');
});
