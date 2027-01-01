/**
 * Surgical, CRLF/LF-safe, idempotent test-sync script for IIBMS v2.05.1:
 * Aligns the legacy empty-state colspan assertion in
 *   tests/unit/queries_closed_search_history_v174.test.js
 * from 10 columns to 9 columns to match the CEO-approved v2.05 9-column layout of
 * Transactions -> Queries -> Closed Quotations (Production Records) (#txnClosedQueryTable).
 *
 * - Creates tests/unit/queries_closed_search_history_v174.test.js.bak.v2051 before editing.
 * - Preserves all functional assertions (search tool, Reg No. history modal, slips) intact.
 * - Immediately runs `node --test tests/unit/queries_closed_search_history_v174.test.js`.
 * - Does NOT modify frontend/js/app.js, backend code, or any other unit test.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const cwd = process.cwd();
const relPath = path.join('tests', 'unit', 'queries_closed_search_history_v174.test.js');
const fullPath = path.join(cwd, relPath);

if (!fs.existsSync(fullPath)) {
  console.error(`ERROR: ${relPath} not found at ${fullPath}`);
  process.exit(1);
}

const original = fs.readFileSync(fullPath, 'utf8');
const usesCrlf = original.includes('\r\n');
let content = original.replace(/\r\n/g, '\n');

// Update colspan="10" -> colspan="9" and assertion message 10 -> 9
const updated = content
  .replace(/colspan="10"/g, 'colspan="9"')
  .replace(/colspan=\\"10\\"/g, 'colspan=\\"9\\"')
  .replace(/span all 10 columns/g, 'span all 9 columns');

if (updated === content) {
  console.log(`INFO: ${relPath} is already aligned to 9-column colspan.`);
} else {
  const backupPath = `${fullPath}.bak.v2051`;
  if (!fs.existsSync(backupPath)) {
    fs.writeFileSync(backupPath, original, 'utf8');
  }
  const finalText = usesCrlf ? updated.replace(/\n/g, '\r\n') : updated;
  fs.writeFileSync(fullPath, finalText, 'utf8');
  console.log(`SUCCESS: Synced empty-state colspan (10 -> 9) in ${relPath} (backup: ${relPath}.bak.v2051).`);
}

console.log('\nVerifying tests/unit/queries_closed_search_history_v174.test.js...');
const res = spawnSync(process.execPath, ['--test', relPath], {
  cwd,
  stdio: 'inherit',
});
process.exit(res.status ?? 0);
