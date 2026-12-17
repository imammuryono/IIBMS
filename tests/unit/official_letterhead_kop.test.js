const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Superseded by SOT v1.60+ (clean print layout without printed A4 letterhead background image)
test('Deprecated printed A4 letterhead (background_sau.jpg) is disabled across Quotation Slip, Placing Slip, DN, and CN', () => {
  const appPath = path.join(__dirname, '../../frontend/js/app.js');
  const code = fs.readFileSync(appPath, 'utf8');
  assert.ok(!code.includes('background_sau.jpg'), 'Printed A4 letterhead background_sau.jpg must remain disabled per SOT v1.60+');
});
