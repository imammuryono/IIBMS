const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('v2.22.2 Edit on Re Open routes to full-screen editable mode and Delete remains visible in disabled state with tooltip', () => {
  const appJs = fs.readFileSync(path.join(process.cwd(), 'frontend', 'js', 'app.js'), 'utf8');
  assert.ok(appJs.includes('openReOpenQuotationFullScreen'), 'Edit flow must support openReOpenQuotationFullScreen');
  assert.ok(
    appJs.includes('Re Open quotations cannot be deleted. Complete re-closing instead.'),
    'Disabled Delete button must include clear tooltip message'
  );
  assert.ok(
    appJs.includes('cursor-not-allowed') && appJs.includes('opacity-50'),
    'Delete button must stay visible in disabled state for Re Open records'
  );
});
