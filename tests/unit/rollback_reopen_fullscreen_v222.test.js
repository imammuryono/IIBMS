const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('v2.22.1 openQuotationReadOnlyModal bypasses read-only modal for Re Open records and opens full-screen editable form', () => {
  const appJs = fs.readFileSync(path.join(process.cwd(), 'frontend', 'js', 'app.js'), 'utf8');
  const start = appJs.indexOf('function openQuotationReadOnlyModal(');
  assert.ok(start !== -1, 'openQuotationReadOnlyModal must exist');
  const slice = appJs.slice(start, start + 600);
  assert.ok(
    slice.includes('isReOpenQuotationStatus(rec)') && slice.includes('openReOpenQuotationFullScreen(rec)'),
    'openQuotationReadOnlyModal must redirect Re Open records to openReOpenQuotationFullScreen'
  );
  assert.ok(appJs.includes('function openReOpenQuotationFullScreen('), 'Must define openReOpenQuotationFullScreen');
  assert.ok(appJs.includes("el.removeAttribute('readonly')"), 'setQuotationFormReadOnlyMode must clear readonly when unlocking');
});
