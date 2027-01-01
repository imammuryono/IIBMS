/**
 * Surgical, CRLF/LF-safe, idempotent fixer for IIBMS v1.99 (ER_WRONG_VALUE_COUNT_ON_ROW):
 * - Scans backend INSERT INTO statements (especially quotation_slip.service.js) to detect
 *   column-count vs VALUES-placeholder-count mismatches causing MySQL ER_WRONG_VALUE_COUNT_ON_ROW.
 * - When column count minus literal values (e.g. version_no=1, is_active=1) matches the JS
 *   parameter array length, safely rebuilds the exact VALUES (...) placeholder list while
 *   preserving literal positions and creating a .bak.v199 backup.
 * - Does not alter any working queries, frontend code, or unrelated modules.
 */
const fs = require('node:fs');
const path = require('node:path');

function splitTopLevel(text) {
  const items = [];
  let cur = '';
  let depthParen = 0;
  let depthBrack = 0;
  let depthBrace = 0;
  let inStr = null;
  let escaped = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (escaped) {
      cur += ch;
      escaped = false;
      continue;
    }
    if (inStr) {
      cur += ch;
      if (ch === '\\') {
        escaped = true;
      } else if (ch === inStr) {
        inStr = null;
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      inStr = ch;
      cur += ch;
      continue;
    }
    if (ch === '(') depthParen += 1;
    else if (ch === ')') depthParen -= 1;
    else if (ch === '[') depthBrack += 1;
    else if (ch === ']') depthBrack -= 1;
    else if (ch === '{') depthBrace += 1;
    else if (ch === '}') depthBrace -= 1;

    if (ch === ',' && depthParen === 0 && depthBrack === 0 && depthBrace === 0) {
      const trimmed = cur.trim();
      if (trimmed) items.push(trimmed);
      cur = '';
    } else {
      cur += ch;
    }
  }
  const tail = cur.trim();
  if (tail) items.push(tail);
  return items;
}

function stripJsComments(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
}

function collectBackendJsFiles(rootDir) {
  const results = [];
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.endsWith('.js')) results.push(full);
    }
  };
  walk(rootDir);
  return results;
}

function rebuildValuesList(cols, oldVals) {
  const literals = oldVals
    .map((val, idx) => ({ val, idx, fromEnd: oldVals.length - 1 - idx }))
    .filter((entry) => entry.val !== '?');

  const newVals = new Array(cols.length).fill('?');
  const usedIndices = new Set();

  // First map well-known literal columns by exact column name if present
  const knownLiteralCols = {
    version_no: '1',
    is_active: '1',
  };

  const remainingLiterals = [];
  for (const lit of literals) {
    let placed = false;
    for (const [colName, expectedLit] of Object.entries(knownLiteralCols)) {
      const colIdx = cols.findIndex((c) => c.replace(/`/g, '').trim().toLowerCase() === colName);
      if (colIdx !== -1 && !usedIndices.has(colIdx) && lit.val.trim() === expectedLit) {
        newVals[colIdx] = lit.val;
        usedIndices.add(colIdx);
        placed = true;
        break;
      }
    }
    if (!placed) remainingLiterals.push(lit);
  }

  // Place any other literals preserving their offset from the end of VALUES (...)
  for (const lit of remainingLiterals) {
    const targetIdx = cols.length - 1 - lit.fromEnd;
    if (targetIdx >= 0 && targetIdx < cols.length && !usedIndices.has(targetIdx)) {
      newVals[targetIdx] = lit.val;
      usedIndices.add(targetIdx);
    } else {
      return null;
    }
  }

  return newVals;
}

function inspectAndFixFile(filePath, dryRun = false) {
  const original = fs.readFileSync(filePath, 'utf8');
  const usesCrlf = original.includes('\r\n');
  let content = original.replace(/\r\n/g, '\n');

  const insertRegex = /`(\s*INSERT\s+INTO\s+([a-zA-Z0-9_`]+)\s*\(([\s\S]*?)\)\s*VALUES\s*\()([\s\S]*?)(\)\s*)`(\s*,\s*\[([\s\S]*?)\]\s*\))/gi;

  let modified = false;
  const findings = [];

  content = content.replace(insertRegex, (fullMatch, prefix, tableName, colBlock, valBlock, suffix, paramBlock, paramInner) => {
    const cols = splitTopLevel(colBlock);
    const vals = splitTopLevel(valBlock);
    const params = splitTopLevel(stripJsComments(paramInner));
    const placeholderCount = vals.filter((v) => v === '?').length;
    const literalCount = vals.length - placeholderCount;

    if (cols.length === vals.length && placeholderCount === params.length) {
      return fullMatch;
    }

    const relPath = path.relative(process.cwd(), filePath);
    const finding = {
      file: relPath,
      table: tableName.replace(/`/g, ''),
      colCount: cols.length,
      valCount: vals.length,
      placeholderCount,
      literalCount,
      paramCount: params.length,
      cols,
      fixed: false,
    };

    if (cols.length - literalCount === params.length) {
      const rebuilt = rebuildValuesList(cols, vals);
      if (rebuilt && rebuilt.length === cols.length && rebuilt.filter((v) => v === '?').length === params.length) {
        finding.fixed = true;
        findings.push(finding);
        if (!dryRun) {
          modified = true;
          return '`' + prefix + rebuilt.join(', ') + suffix + '`' + paramBlock;
        }
        return fullMatch;
      }
    }

    findings.push(finding);
    return fullMatch;
  });

  if (modified && !dryRun) {
    const backupPath = `${filePath}.bak.v199`;
    if (!fs.existsSync(backupPath)) {
      fs.writeFileSync(backupPath, original, 'utf8');
    }
    const finalText = usesCrlf ? content.replace(/\n/g, '\r\n') : content;
    fs.writeFileSync(filePath, finalText, 'utf8');
  }

  return findings;
}

if (require.main === module) {
  const backendDir = path.join(process.cwd(), 'backend');
  const files = collectBackendJsFiles(backendDir);
  if (files.length === 0) {
    console.error('ERROR: backend/ directory not found in', process.cwd());
    process.exit(1);
  }

  let totalFixed = 0;
  let totalUnresolved = 0;

  for (const file of files) {
    const findings = inspectAndFixFile(file, false);
    for (const f of findings) {
      if (f.fixed) {
        totalFixed += 1;
        console.log(
          `SUCCESS: Fixed ER_WRONG_VALUE_COUNT_ON_ROW in ${f.file} (table: ${f.table}) — cols=${f.colCount}, oldVals=${f.valCount}, params=${f.paramCount} -> rebuilt VALUES(${f.colCount}) [backup: ${f.file}.bak.v199]`
        );
      } else {
        totalUnresolved += 1;
        console.error(
          `MISMATCH (MANUAL REVIEW NEEDED) in ${f.file} (table: ${f.table}): cols=${f.colCount}, vals=${f.valCount} (placeholders=${f.placeholderCount}, literals=${f.literalCount}), params=${f.paramCount}`
        );
        console.error('Columns:', f.cols.join(', '));
      }
    }
  }

  if (totalFixed === 0 && totalUnresolved === 0) {
    console.log('INFO: All scanned backend INSERT INTO statements already have matching column, VALUES, and parameter counts.');
  } else if (totalUnresolved > 0) {
    process.exit(1);
  }
}

module.exports = {
  splitTopLevel,
  stripJsComments,
  rebuildValuesList,
  inspectAndFixFile,
};
