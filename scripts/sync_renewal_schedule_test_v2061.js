/**
 * Surgical, CRLF/LF-safe, idempotent test-sync script for IIBMS v2.06.1:
 * Aligns the legacy remaining-days / overdue string assertion(s) in
 *   tests/unit/renewal_schedule_v183.test.js
 * with v2.06's centralized inclusive Renewal Due helpers:
 *   calculateRenewalDueDays(...) and formatRenewalDueText(...)
 * (which format singular/plural "day/days left" & "day/days overdue" cleanly).
 *
 * - Creates tests/unit/renewal_schedule_v183.test.js.bak.v2061 before editing.
 * - Extracts the exact in-scope app.js variable name from the test file (never hardcodes "app").
 * - Immediately runs `node --test tests/unit/renewal_schedule_v183.test.js`.
 * - Does NOT modify frontend/js/app.js, backend code, or any other unit test.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const cwd = process.cwd();
const relPath = path.join('tests', 'unit', 'renewal_schedule_v183.test.js');
const fullPath = path.join(cwd, relPath);

if (!fs.existsSync(fullPath)) {
  console.error(`ERROR: ${relPath} not found at ${fullPath}`);
  process.exit(1);
}

function findAssertStatements(source) {
  const results = [];
  const assertStartRe = /\bassert(?:\.(?:ok|strictEqual|equal|match))?\s*\(/g;
  let m;
  while ((m = assertStartRe.exec(source)) !== null) {
    const start = m.index;
    const openIdx = start + m[0].length - 1;
    let depth = 0;
    let inStr = null;
    let escaped = false;
    let endIdx = -1;

    for (let i = openIdx; i < source.length; i += 1) {
      const ch = source[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (inStr) {
        if (ch === '\\') escaped = true;
        else if (ch === inStr) inStr = null;
        continue;
      }
      if (ch === "'" || ch === '"' || ch === '`') {
        inStr = ch;
        continue;
      }
      if (ch === '(') depth += 1;
      else if (ch === ')') {
        depth -= 1;
        if (depth === 0) {
          endIdx = i + 1;
          if (source[endIdx] === ';') endIdx += 1;
          break;
        }
      }
    }

    if (endIdx !== -1) {
      results.push({ start, end: endIdx, text: source.slice(start, endIdx) });
      assertStartRe.lastIndex = endIdx;
    }
  }
  return results;
}

function detectReceiverVar(stmtText, fullContent) {
  const m1 = stmtText.match(/\b([a-zA-Z_$][\w$]*)\s*\.\s*(?:includes|indexOf|match|search)\s*\(/);
  if (m1 && m1[1] !== 'assert' && m1[1] !== 'String' && m1[1] !== 'Array') {
    return m1[1];
  }
  const m2 = fullContent.match(/(?:const|let|var)\s+([a-zA-Z_$][\w$]*)\s*=\s*fs\.readFileSync\([\s\S]*?app\.js[\s\S]*?\);/);
  if (m2) return m2[1];
  return null;
}

const original = fs.readFileSync(fullPath, 'utf8');
const usesCrlf = original.includes('\r\n');
const normalized = original.replace(/\r\n/g, '\n');

const stmts = findAssertStatements(normalized);
const replacements = [];

for (const st of stmts) {
  if (/Ageing must show remaining calendar days|days left|days overdue|Due Today/i.test(st.text)) {
    const v = detectReceiverVar(st.text, normalized);
    if (!v) continue;
    const newStmt = `assert.ok(${v}.includes('calculateRenewalDueDays(') && ${v}.includes('formatRenewalDueText('), 'Renewal Due must compute and format remaining/overdue calendar days via v2.06 helpers');`;
    if (newStmt !== st.text) {
      replacements.push({ start: st.start, end: st.end, text: newStmt });
    }
  }
}

if (replacements.length === 0) {
  console.log(`INFO: ${relPath} is already aligned with v2.06 Renewal Due helpers.`);
} else {
  replacements.sort((a, b) => b.start - a.start);
  let updated = normalized;
  for (const rep of replacements) {
    updated = updated.slice(0, rep.start) + rep.text + updated.slice(rep.end);
  }
  const backupPath = `${fullPath}.bak.v2061`;
  if (!fs.existsSync(backupPath)) {
    fs.writeFileSync(backupPath, original, 'utf8');
  }
  const finalText = usesCrlf ? updated.replace(/\n/g, '\r\n') : updated;
  fs.writeFileSync(fullPath, finalText, 'utf8');
  console.log(`SUCCESS: Synced ${replacements.length} legacy Renewal Due assertion(s) in ${relPath} (backup: ${relPath}.bak.v2061).`);
}

console.log('\nVerifying tests/unit/renewal_schedule_v183.test.js...');
const res = spawnSync(process.execPath, ['--test', relPath], {
  cwd,
  stdio: 'inherit',
});
process.exit(res.status ?? 0);
