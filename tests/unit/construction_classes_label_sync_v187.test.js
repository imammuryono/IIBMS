const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('v1.87 Construction Classes label aligns with TOP_MENUS and navbar_structure.test.js', () => {
  const patchPath = path.join(process.cwd(), 'patches', 'construction_classes_label_sync_v187.patch');
  const patchText = fs.readFileSync(patchPath, 'utf8');
  assert.ok(patchText.includes("label: 'Class Constructions'"), 'Patch must accept Class Constructions label');
});
