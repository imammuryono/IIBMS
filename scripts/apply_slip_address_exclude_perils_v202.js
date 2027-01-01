/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.02:
 * 1. Adds "Address" row directly below "Insured Name" (and before "Period of Insurance")
 *    on both Quotation Slip and Placing Slip (buildFullSlipDocumentHtml & buildQuotationSlipHtml),
 *    and removes the "Pool Location" row completely.
 * 2. Hides the entire "Exclude Perils" row (including its title/label) on both Quotation Slip
 *    and Placing Slip whenever Exclude Perils is empty.
 * 3. Preserves all existing features (v1.98-v2.01, transparent letterhead, Tab Word/Default
 *    Quotation fallback, multi-tab persistence, anti-stale cache, Rate Type, Reports, DN/CN,
 *    Master Data, RBAC) and all existing unit tests untouched.
 */
const fs = require('node:fs');
const path = require('node:path');

const cwd = process.cwd();
const appJsPath = path.join(cwd, 'frontend', 'js', 'app.js');

if (!fs.existsSync(appJsPath)) {
  console.error('ERROR: frontend/js/app.js not found at', appJsPath);
  process.exit(1);
}

const original = fs.readFileSync(appJsPath, 'utf8');
const usesCrlf = original.includes('\r\n');
let content = original.replace(/\r\n/g, '\n');

// Helper to patch a single slip block safely
function patchSlipBlock(block, { isLive }) {
  let out = block;

  // 1. Address variable (replace poolLoc or define insuredAddress)
  if (isLive) {
    if (out.includes("const poolLoc = document.getElementById('address').value.trim() || 'As Above';")) {
      out = out.replace(
        "const poolLoc = document.getElementById('address').value.trim() || 'As Above';",
        "const insuredAddress = document.getElementById('address').value.trim() || '-';"
      );
    } else if (!out.includes('const insuredAddress =')) {
      console.error('ERROR: Could not locate poolLoc/insuredAddress in buildQuotationSlipHtml.');
      process.exit(1);
    }
  } else {
    if (out.includes("const poolLoc = String(rec.address || '').trim() || 'As Above';")) {
      out = out.replace(
        "const poolLoc = String(rec.address || '').trim() || 'As Above';",
        "const insuredAddress = String(rec.address || '').trim() || '-';"
      );
    } else if (!out.includes('const insuredAddress =')) {
      console.error('ERROR: Could not locate poolLoc/insuredAddress in buildFullSlipDocumentHtml.');
      process.exit(1);
    }
  }

  // 2. Insert Address row directly below Insured Name (before Period of Insurance)
  const indent = isLive ? '            ' : '          ';
  const tdIndent = isLive ? '              ' : '            ';
  const addressRowMarker = '>Address</td>';
  if (!out.includes(addressRowMarker)) {
    const periodRowAnchor = `${indent}<tr>\n${tdIndent}<td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Period of Insurance</td>`;
    if (!out.includes(periodRowAnchor)) {
      console.error(`ERROR: Could not locate Period of Insurance row in ${isLive ? 'buildQuotationSlipHtml' : 'buildFullSlipDocumentHtml'}.`);
      process.exit(1);
    }
    const addressRowHtml =
      `${indent}<tr>\n` +
      `${tdIndent}<td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Address</td>\n` +
      `${tdIndent}<td style="padding:5px 2px;vertical-align:top;">:</td>\n` +
      `${tdIndent}<td style="padding:5px 4px;vertical-align:top;">\${escapeHtml(insuredAddress)}</td>\n` +
      `${indent}</tr>\n`;
    out = out.replace(periodRowAnchor, addressRowHtml + periodRowAnchor);
  }

  // 3. Remove Pool Location row completely
  const poolLocationRegex = /\n?[ \t]*<tr>\s*<td[^>]*>Pool Location<\/td>\s*<td[^>]*>:<\/td>\s*<td[^>]*>[\s\S]*?<\/td>\s*<\/tr>/g;
  out = out.replace(poolLocationRegex, '');

  // 4. Conditional Exclude Perils row (hide entire row + title when empty)
  if (!out.includes('const excludePerilsRowHtml =')) {
    const exclVarExpr = isLive
      ? (out.includes('resolvedTabWord') ? "String(resolvedTabWord.exclude_perils || '').trim()" : "String(document.getElementById('wqExcludePerils')?.value || '').trim()")
      : (out.includes('resolvedWc') ? "String(resolvedWc.exclude_perils || '').trim()" : "String(wc.exclude_perils || '').trim()");

    const exclPerilsLine = isLive
      ? '    const exclPerils = formatSlipTextBlock('
      : '  const exclPerils = formatSlipTextBlock(';
    const exclLineIdx = out.indexOf(exclPerilsLine);
    if (exclLineIdx === -1) {
      console.error(`ERROR: Could not locate exclPerils declaration in ${isLive ? 'buildQuotationSlipHtml' : 'buildFullSlipDocumentHtml'}.`);
      process.exit(1);
    }
    const exclLineEnd = out.indexOf('\n', exclLineIdx);
    const varIndent = isLive ? '    ' : '  ';
    const exclRowDecl =
      `\n${varIndent}const hasExcludePerils = Boolean(${exclVarExpr});\n` +
      `${varIndent}const excludePerilsRowHtml = hasExcludePerils\n` +
      `${varIndent}  ? \`<tr>\n` +
      `${tdIndent}<td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Exclude Perils</td>\n` +
      `${tdIndent}<td style="padding:5px 2px;vertical-align:top;">:</td>\n` +
      `${tdIndent}<td style="padding:5px 4px;vertical-align:top;">\${exclPerils}</td>\n` +
      `${indent}</tr>\`\n` +
      `${varIndent}  : '';`;

    out = out.slice(0, exclLineEnd) + exclRowDecl + out.slice(exclLineEnd);

    const staticExclRowRegex = /[ \t]*<tr>\s*<td style="padding:5px 4px;font-weight:bold;vertical-align:top;">Exclude Perils<\/td>\s*<td style="padding:5px 2px;vertical-align:top;">:<\/td>\s*<td style="padding:5px 4px;vertical-align:top;">\$\{exclPerils\}<\/td>\s*<\/tr>/g;
    // Only replace the table row inside the returned HTML (after the declaration)
    const declEndIdx = out.indexOf("  : '';", exclLineEnd);
    const beforeHtml = out.slice(0, declEndIdx + 7);
    const afterHtml = out.slice(declEndIdx + 7);
    if (!staticExclRowRegex.test(afterHtml)) {
      console.error(`ERROR: Could not locate static Exclude Perils table row in ${isLive ? 'buildQuotationSlipHtml' : 'buildFullSlipDocumentHtml'}.`);
      process.exit(1);
    }
    out = beforeHtml + afterHtml.replace(staticExclRowRegex, `${indent}\${excludePerilsRowHtml}`);
  }

  return out;
}

// Patch buildFullSlipDocumentHtml
const fullStart = content.indexOf("function buildFullSlipDocumentHtml(rec, stageMode = 'CLIENT_QUOTATION') {");
const fullEnd = content.indexOf('function openHistoricalSlipWindow(rec, stageMode) {', fullStart);
if (fullStart === -1 || fullEnd === -1) {
  console.error('ERROR: Could not locate buildFullSlipDocumentHtml boundaries in frontend/js/app.js');
  process.exit(1);
}
const patchedFull = patchSlipBlock(content.slice(fullStart, fullEnd), { isLive: false });
content = content.slice(0, fullStart) + patchedFull + content.slice(fullEnd);

// Patch buildQuotationSlipHtml
const liveStart = content.indexOf('  const buildQuotationSlipHtml = (overrideStage = null) => {');
const liveEnd = content.indexOf('  const renderSlipPreviewFresh = () => {', liveStart);
if (liveStart === -1 || liveEnd === -1) {
  console.error('ERROR: Could not locate buildQuotationSlipHtml boundaries in frontend/js/app.js');
  process.exit(1);
}
const patchedLive = patchSlipBlock(content.slice(liveStart, liveEnd), { isLive: true });
content = content.slice(0, liveStart) + patchedLive + content.slice(liveEnd);

const finalContent = usesCrlf ? content.replace(/\n/g, '\r\n') : content;

const backupPath = `${appJsPath}.bak.v202`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}

fs.writeFileSync(appJsPath, finalContent, 'utf8');

// Immediate verification
const verify = fs.readFileSync(appJsPath, 'utf8');
const vFull = verify.slice(
  verify.indexOf("function buildFullSlipDocumentHtml(rec, stageMode = 'CLIENT_QUOTATION') {"),
  verify.indexOf('function openHistoricalSlipWindow(rec, stageMode) {')
);
const vLive = verify.slice(
  verify.indexOf('const buildQuotationSlipHtml = (overrideStage = null) => {'),
  verify.indexOf('const renderSlipPreviewFresh = () => {')
);

for (const [label, blk] of [['buildFullSlipDocumentHtml', vFull], ['buildQuotationSlipHtml', vLive]]) {
  const insuredIdx = blk.indexOf('>Insured Name</td>');
  const addressIdx = blk.indexOf('>Address</td>');
  const periodIdx = blk.indexOf('>Period of Insurance</td>');
  if (
    insuredIdx === -1 ||
    addressIdx === -1 ||
    periodIdx === -1 ||
    !(insuredIdx < addressIdx && addressIdx < periodIdx) ||
    blk.includes('Pool Location') ||
    !blk.includes('const excludePerilsRowHtml =') ||
    !blk.includes('${excludePerilsRowHtml}')
  ) {
    console.error(`ERROR: Verification failed for ${label}`);
    process.exit(1);
  }
}

console.log(`SUCCESS: Applied Slip Address Row, Pool Location Removal & Conditional Exclude Perils (v2.02) in frontend/js/app.js (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v202).`);
