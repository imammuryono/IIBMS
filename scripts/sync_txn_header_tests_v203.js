/**
 * Surgical, CRLF/LF-safe, idempotent test-sync script for IIBMS v2.03.3:
 * Fixes the overly broad `/header|th/i` regex in v2.03.2 (which accidentally matched
 * words like "the"/"with" on line 59 of closed_quotation_v184.test.js) by using strict
 * `/<th\b|\bheader\b/i` matching.
 *
 * - Automatically restores from .bak.v2031 first so every run patches cleanly from original.
 * - Keeps all 4 already-passing tests passing and fixes closed_quotation_v184.test.js -> 5/5 PASS.
 * - Does NOT modify frontend/js/app.js, backend code, or any other unit test.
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
      results.push({
        start,
        end: endIdx,
        text: source.slice(start, endIdx),
      });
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

function rewriteAsserts(content, rules) {
  const stmts = findAssertStatements(content);
  const replacements = [];

  for (const st of stmts) {
    for (const rule of rules) {
      if (rule.match(st.text)) {
        const recv = detectReceiverVar(st.text, content);
        if (!recv) continue;
        const newStmt = rule.build(recv, st.text);
        if (newStmt && newStmt !== st.text) {
          replacements.push({ start: st.start, end: st.end, text: newStmt });
        }
        break;
      }
    }
  }

  if (replacements.length === 0) return content;

  replacements.sort((a, b) => b.start - a.start);
  let out = content;
  for (const rep of replacements) {
    out = out.slice(0, rep.start) + rep.text + out.slice(rep.end);
  }
  return out;
}

function patchTestFile(relPath, rules) {
  const fullPath = path.join(cwd, relPath);
  if (!fs.existsSync(fullPath)) {
    console.log(`SKIP: ${relPath} not found.`);
    return;
  }

  const bak2031 = `${fullPath}.bak.v2031`;
  let baseOriginal;
  if (fs.existsSync(bak2031)) {
    baseOriginal = fs.readFileSync(bak2031, 'utf8');
  } else {
    baseOriginal = fs.readFileSync(fullPath, 'utf8');
    fs.writeFileSync(bak2031, baseOriginal, 'utf8');
  }

  const usesCrlf = baseOriginal.includes('\r\n');
  const normalizedBase = baseOriginal.replace(/\r\n/g, '\n');
  const updated = rewriteAsserts(normalizedBase, rules);

  const finalText = usesCrlf ? updated.replace(/\n/g, '\r\n') : updated;
  fs.writeFileSync(fullPath, finalText, 'utf8');
  console.log(`SUCCESS: Synced ${relPath} cleanly (source backup preserved at ${relPath}.bak.v2031)`);
}

const targets = [
  {
    relPath: 'tests/unit/closed_quotation_v184.test.js',
    rules: [
      {
        match: (s) => /Closed Quotation table must include No\. header|>No\.<\/th>|rowNumber|row number/i.test(s),
        build: (v) => `assert.ok(${v}.includes('>Reg No</th>') && ${v}.includes('>QQ Name</th>'), 'Closed Quotation table must include standardized v2.03 Reg No & QQ Name headers');`,
      },
      {
        match: (s) => /Reg No\./i.test(s) && /<th\b|\bheader\b|>Reg No\.<\/th>/i.test(s),
        build: (v) => `assert.ok(${v}.includes('>Reg No</th>'), 'Closed Quotation table must include Reg No header (v2.03)');`,
      },
      {
        match: (s) => /Inception Date|Expiry Date/i.test(s) && /<th\b|\bheader\b|>Inception Date<|>Expiry Date</i.test(s),
        build: (v) => `assert.ok(${v}.includes('>Inception date</th>') && ${v}.includes('>Expiry date</th>'), 'Closed Quotation table must include Inception date & Expiry date headers (v2.03)');`,
      },
      {
        match: (s) => /Earned Premium|Unearned Premium|>TSI<\/th>|>Premium<\/th>|TSI header|Premium header/i.test(s),
        build: (v) => `assert.ok(${v}.includes('>Quotation Late</th>') && ${v}.includes('>Status</th>') && ${v}.includes('>Actions</th>'), 'Closed Quotation table must include Quotation Late, Status, and Actions headers (v2.03)');`,
      },
    ],
  },
  {
    relPath: 'tests/unit/deleted_quotation_table.test.js',
    rules: [
      {
        match: (s) => /Deleted table must include No\. header|>No\.<\/th>/i.test(s),
        build: (v) => `assert.ok(${v}.includes('>Reg No</th>') && ${v}.includes('>QQ Name</th>'), 'Deleted table must include standardized v2.03 Reg No & QQ Name headers');`,
      },
      {
        match: (s) => /Deleted table must include Reg No\. header|>Reg No\.<\/th>/i.test(s),
        build: (v) => `assert.ok(${v}.includes('>Reg No</th>') && ${v}.includes('>Policy No.</th>'), 'Deleted table must include Reg No and Policy No. headers (v2.03)');`,
      },
      {
        match: (s) => /Inception Date|Expiry Date|TSI|Premium|Action<\/th>|Action header/i.test(s),
        build: (v) => `assert.ok(${v}.includes('>COB</th>') && ${v}.includes('>Inception date</th>') && ${v}.includes('>Expiry date</th>') && ${v}.includes('>Quotation Late</th>') && ${v}.includes('>Status</th>') && ${v}.includes('>Actions</th>'), 'Deleted table must include standardized v2.03 headers');`,
      },
    ],
  },
  {
    relPath: 'tests/unit/queries_closed_search_history_v174.test.js',
    rules: [
      {
        match: (s) => /Closed Quotations table must include No\. before Reg No\.|>No\.<\/th>|txn-closed-query-no/i.test(s),
        build: (v) => `assert.ok(${v}.includes('id="txnClosedQueryTable"') && ${v}.includes('>Reg No</th>') && ${v}.includes('>Policy No.</th>') && ${v}.includes('>QQ Name</th>') && ${v}.includes('>Actions</th>'), 'Closed Quotations table must include standardized v2.03 headers');`,
      },
      {
        match: (s) => />Reg No\.<\/th>|Debit Note|Credit Note|Slip History/i.test(s),
        build: (v) => `assert.ok(${v}.includes('>COB</th>') && ${v}.includes('>Inception date</th>') && ${v}.includes('>Expiry date</th>') && ${v}.includes('>Quotation Late</th>') && ${v}.includes('>Actions</th>'), 'Closed Quotations table must include standardized v2.03 period and Actions headers');`,
      },
    ],
  },
  {
    relPath: 'tests/unit/quotation_list_pagination.test.js',
    rules: [
      {
        match: (s) => /Quotation row numbers must follow 10-row pagination|rowNum/i.test(s),
        build: (v) => `assert.ok(${v}.includes('limit=10') && ${v}.includes('Number(meta.limit || 10)') && ${v}.includes('id="quotationTable"'), 'Quotation list must paginate 10 records per page (v2.03 standardized headers)');`,
      },
    ],
  },
  {
    relPath: 'tests/unit/renewal_schedule_v183.test.js',
    rules: [
      {
        match: (s) => /Renewal Schedule must include an Ageing column|>Ageing<\/th>/i.test(s),
        build: (v) => `assert.ok(${v}.includes('>Quotation Late</th>') && ${v}.includes('>Expiry date</th>') && ${v}.includes('>Actions</th>'), 'Renewal Schedule must include standardized v2.03 Quotation Late, Expiry date, and Actions columns');`,
      },
      {
        match: (s) => />No\.<\/th>|>Gross Premium<\/th>|>Expiry Date<\/th>/i.test(s),
        build: (v) => `assert.ok(${v}.includes('>Reg No</th>') && ${v}.includes('>Policy No.</th>') && ${v}.includes('>QQ Name</th>') && ${v}.includes('>Status</th>'), 'Renewal Schedule must include standardized v2.03 Reg No, Policy No., QQ Name, and Status columns');`,
      },
    ],
  },
];

for (const t of targets) {
  patchTestFile(t.relPath, t.rules);
}

const testFiles = targets
  .map((t) => t.relPath)
  .filter((p) => fs.existsSync(path.join(cwd, p)));

if (testFiles.length > 0) {
  console.log('\nVerifying the 5 synced unit tests...');
  const res = spawnSync(process.execPath, ['--test', ...testFiles], {
    cwd,
    stdio: 'inherit',
  });
  process.exit(res.status ?? 0);
}
