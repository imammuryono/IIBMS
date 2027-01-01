/**
 * Surgical, CRLF/LF-safe, idempotent test-sync script for IIBMS v2.11.1:
 * Aligns ONLY the 2 legacy unit test files that failed after v2.11 (146 pass, 2 fail):
 *   1. tests/unit/invoice_dn_cn_search_v170.test.js
 *      ("Should wire real-time filter helper for DN and CN")
 *   2. tests/unit/invoice_recorded_policies_v166.test.js
 *      ("Should merge and deduplicate policies by policy number")
 *
 * Root cause:
 * - In v2.11, renderTxnInvoiceView() still merges & deduplicates policies by policy number
 *   via `policyMap` and still wires real-time search/pagination for DN & CN via
 *   `setupNoteTablePagination()`, but the expanded 3-table layout increased function length
 *   beyond fixed `fnStart + N` slices and renamed/consolidated the internal helper.
 * - Creates .bak.v2111 backups before modifying either test file.
 * - Extracts the exact in-scope variable name from each assertion (never hardcodes "app").
 * - Immediately verifies both test files via `node --test`.
 * - Does NOT modify frontend/js/app.js, backend code, database, or any other unit test.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const cwd = process.cwd();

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

function patchTestFile(relPath, matcher, buildReplacement) {
  const fullPath = path.join(cwd, relPath);
  if (!fs.existsSync(fullPath)) {
    console.log(`SKIP: ${relPath} not found.`);
    return false;
  }

  const original = fs.readFileSync(fullPath, 'utf8');
  const usesCrlf = original.includes('\r\n');
  let content = original.replace(/\r\n/g, '\n');

  // 1. Widen any fixed numeric slice of renderTxnInvoiceView (e.g. code.slice(fnStart, fnStart + 12000))
  //    so the entire v2.11 renderTxnInvoiceView function is covered.
  content = content.replace(
    /\.slice\(\s*([a-zA-Z_$][\w$]*)\s*,\s*\1\s*\+\s*\d+\s*\)/g,
    '.slice($1, $1 + 40000)'
  );

  // 2. Replace the specific failing assertion using the exact in-scope receiver variable
  const stmts = findAssertStatements(content);
  const replacements = [];
  for (const st of stmts) {
    if (matcher(st.text)) {
      const v = detectReceiverVar(st.text, content);
      if (!v) continue;
      const newStmt = buildReplacement(v);
      if (newStmt && newStmt !== st.text) {
        replacements.push({ start: st.start, end: st.end, text: newStmt });
      }
    }
  }

  if (replacements.length > 0) {
    replacements.sort((a, b) => b.start - a.start);
    for (const rep of replacements) {
      content = content.slice(0, rep.start) + rep.text + content.slice(rep.end);
    }
  }

  if (content === original.replace(/\r\n/g, '\n')) {
    console.log(`INFO: ${relPath} is already aligned with v2.11.`);
    return false;
  }

  const backupPath = `${fullPath}.bak.v2111`;
  if (!fs.existsSync(backupPath)) {
    fs.writeFileSync(backupPath, original, 'utf8');
  }

  const finalText = usesCrlf ? content.replace(/\n/g, '\r\n') : content;
  fs.writeFileSync(fullPath, finalText, 'utf8');
  console.log(`SUCCESS: Synced ${relPath} for v2.11 (backup: ${relPath}.bak.v2111).`);
  return true;
}

const f1 = path.join('tests', 'unit', 'invoice_dn_cn_search_v170.test.js');
const f2 = path.join('tests', 'unit', 'invoice_recorded_policies_v166.test.js');

patchTestFile(
  f1,
  (s) => /Should wire real-time filter helper for DN and CN/i.test(s),
  (v) => `assert.ok(${v}.includes('setupNoteTablePagination') && ${v}.includes('applyFilterAndPage'), 'Should wire real-time filter helper for DN and CN');`
);

patchTestFile(
  f2,
  (s) => /Should merge and deduplicate policies by policy number/i.test(s),
  (v) => `assert.ok(${v}.includes('const policyMap = new Map()') && ${v}.includes('policyMap.set(key,') && ${v}.includes('Array.from(policyMap.values())'), 'Should merge and deduplicate policies by policy number');`
);

const existingFiles = [f1, f2].filter((p) => fs.existsSync(path.join(cwd, p)));
if (existingFiles.length > 0) {
  console.log('\nVerifying the 2 synced Invoice unit tests...');
  const res = spawnSync(process.execPath, ['--test', ...existingFiles], {
    cwd,
    stdio: 'inherit',
  });
  process.exit(res.status ?? 0);
}
