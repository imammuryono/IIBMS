const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { extractWordingFromLines } = require('../backend/modules/master/default_quotation.routes');
const routePath = path.resolve(process.cwd(), 'backend', 'modules', 'master', 'default_quotation.routes.js');
const appJsPath = path.resolve(process.cwd(), 'frontend', 'js', 'app.js');

test('v2.29.0 Backend supports PDF upload, best-effort PDF wording extraction, and preserves user-edited Reference Wording', () => {
  const routeCode = fs.readFileSync(routePath, 'utf8');
  assert.match(routeCode, /ext !== '\.pdf'/);
  assert.match(routeCode, /async function extractPdfTextBestEffort\(buf\)/);
  assert.match(routeCode, /inline=1|req\.query\.inline/);

  const extracted = extractWordingFromLines([
    'Territorial Limit : Within The Republic of Indonesia',
    'Extended Coverage : 1. Third Party Liability',
    'Deductible : 1. Material Damage: IDR 150,000',
    'Additional Clauses : 1. 30 days Notice Cancellation Clause',
    'Premium Rate : 2%',
  ]);
  assert.equal(extracted.territorial_limit, 'Within The Republic of Indonesia');
  assert.equal(extracted.extended_coverage, '1. Third Party Liability');
  assert.equal(extracted.deductible, '1. Material Damage: IDR 150,000');
  assert.equal(extracted.additional_clauses, '1. 30 days Notice Cancellation Clause');
  assert.equal(extracted.exclude_perils, '');
});

test('v2.29.0 Frontend Master -> Default Quotation uses PDF upload, inline native PDF viewer, and editable Reference Wording fields', () => {
  const appJs = fs.readFileSync(appJsPath, 'utf8');
  assert.match(appJs, /id="dqFileInputV2280" accept="\.pdf,application\/pdf"/);
  assert.match(appJs, /id="dqPdfViewerFrameV2290"/);
  assert.match(appJs, /URL\.createObjectURL/);
  assert.match(appJs, /Editable — Exported to Tab Word/);
  assert.doesNotMatch(appJs, /id="dqTerritorialV2280" readonly/);
  assert.doesNotMatch(appJs, /id="dqExcludePerilsV2280" readonly/);
  assert.doesNotMatch(appJs, /id="dqExtendedCoverageV2280" readonly/);
  assert.doesNotMatch(appJs, /id="dqDeductibleV2280" readonly/);
  assert.doesNotMatch(appJs, /id="dqAdditionalClausesV2280" readonly/);
});
