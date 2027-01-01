const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function loadAppJs() {
  return fs.readFileSync(path.join(process.cwd(), 'frontend', 'js', 'app.js'), 'utf8');
}

function getSlipBlocks() {
  const source = loadAppJs();
  const fullStart = source.indexOf('function buildFullSlipDocumentHtml(');
  const fullEnd = source.indexOf('function openHistoricalSlipWindow(rec, stageMode) {', fullStart);
  assert.ok(fullStart !== -1 && fullEnd !== -1, 'buildFullSlipDocumentHtml must exist');

  const liveStart = source.indexOf('const buildQuotationSlipHtml = (');
  const liveEnd = source.indexOf('const renderSlipPreviewFresh = () => {', liveStart);
  assert.ok(liveStart !== -1 && liveEnd !== -1, 'buildQuotationSlipHtml must exist');

  return {
    fullBlock: source.slice(fullStart, fullEnd),
    liveBlock: source.slice(liveStart, liveEnd),
  };
}

test('v2.02 Quotation Slip and Placing Slip show Address below Insured Name and remove Pool Location', () => {
  const { fullBlock, liveBlock } = getSlipBlocks();

  for (const [name, blk] of [['buildFullSlipDocumentHtml', fullBlock], ['buildQuotationSlipHtml', liveBlock]]) {
    const insuredIdx = blk.indexOf('>Insured Name</td>');
    const addressIdx = blk.indexOf('>Address</td>');
    const periodIdx = blk.indexOf('>Period of Insurance</td>');

    assert.ok(insuredIdx !== -1, `${name} must contain Insured Name row`);
    assert.ok(addressIdx !== -1, `${name} must contain Address row`);
    assert.ok(periodIdx !== -1, `${name} must contain Period of Insurance row`);
    assert.ok(insuredIdx < addressIdx && addressIdx < periodIdx, `${name} must place Address directly below Insured Name and before Period of Insurance`);
    assert.ok(!blk.includes('Pool Location'), `${name} must not display Pool Location`);
  }
});

test('v2.02 Quotation Slip and Placing Slip hide Exclude Perils row and title when Exclude Perils is empty', () => {
  const { fullBlock, liveBlock } = getSlipBlocks();

  for (const [name, blk] of [['buildFullSlipDocumentHtml', fullBlock], ['buildQuotationSlipHtml', liveBlock]]) {
    assert.ok(blk.includes('const hasExcludePerils = Boolean('), `${name} must check whether exclude_perils is non-empty`);
    assert.ok(blk.includes('const excludePerilsRowHtml = hasExcludePerils'), `${name} must conditionally build Exclude Perils row`);
    assert.ok(blk.includes('${excludePerilsRowHtml}'), `${name} must interpolate conditional excludePerilsRowHtml`);
    // Ensure static unconditional Exclude Perils row is no longer present after excludePerilsRowHtml declaration
    const afterDecl = blk.slice(blk.indexOf('const excludePerilsRowHtml =') + 200);
    assert.ok(!afterDecl.includes('>Exclude Perils</td>'), `${name} must not render an unconditional Exclude Perils row`);
  }
});
