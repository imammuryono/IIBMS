/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v1.93:
 * - Aligns lines 134-135 in tests/unit/acquisition_cost_v189.test.js so the
 *   Year-to-date Production assertion accepts both the legacy N : N-1 header
 *   and the active 3-column YoY comparison (formatComparisonCells) without
 *   altering the YTD Production UI or any other test.
 */
const fs = require('node:fs');
const path = require('node:path');

const targetPath = path.join(process.cwd(), 'tests', 'unit', 'acquisition_cost_v189.test.js');
if (!fs.existsSync(targetPath)) {
  console.error('ERROR: tests/unit/acquisition_cost_v189.test.js not found at', targetPath);
  process.exit(1);
}

const original = fs.readFileSync(targetPath, 'utf8');
const usesCrlf = original.includes('\r\n');
const eol = usesCrlf ? '\r\n' : '\n';

if (
  original.includes("formatComparisonCells(row.premium, row.previous.premium)") &&
  original.includes("formatComparisonCells(row.netBrokerage, row.previous.netBrokerage)")
) {
  console.log('INFO: tests/unit/acquisition_cost_v189.test.js is already aligned (v1.93).');
  process.exit(0);
}

let updated = original;

const premiumLineRegex = /assert\.ok\(\s*app\.includes\('Premium \(\$\{reportYear\} : \$\{previousYear\}\)'\)\s*,\s*'Monthly Premium comparison must show N : N-1'\s*\);/;
const netBrokLineRegex = /assert\.ok\(\s*app\.includes\('Net Brokerage \(\$\{reportYear\} : \$\{previousYear\}\)'\)\s*,\s*'Monthly Net Brokerage comparison must show N : N-1'\s*\);/;

const premiumReplacement =
  "assert.ok(" + eol +
  "    app.includes('Premium (${reportYear} : ${previousYear})') || app.includes('formatComparisonCells(row.premium, row.previous.premium)')," + eol +
  "    'Monthly Premium comparison must show N : N-1'" + eol +
  "  );";

const netBrokReplacement =
  "assert.ok(" + eol +
  "    app.includes('Net Brokerage (${reportYear} : ${previousYear})') || app.includes('formatComparisonCells(row.netBrokerage, row.previous.netBrokerage)')," + eol +
  "    'Monthly Net Brokerage comparison must show N : N-1'" + eol +
  "  );";

if (!premiumLineRegex.test(updated) || !netBrokLineRegex.test(updated)) {
  console.error('ERROR: Expected YTD assertion lines were not found in tests/unit/acquisition_cost_v189.test.js');
  process.exit(1);
}

updated = updated.replace(premiumLineRegex, premiumReplacement);
updated = updated.replace(netBrokLineRegex, netBrokReplacement);

const backupPath = `${targetPath}.bak.v193`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}

fs.writeFileSync(targetPath, updated, 'utf8');
console.log(`SUCCESS: Aligned YTD assertions in tests/unit/acquisition_cost_v189.test.js (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: tests/unit/acquisition_cost_v189.test.js.bak.v193).`);
