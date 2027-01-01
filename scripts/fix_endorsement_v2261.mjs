/**
 * IIBMS v2.26.1 — Hotfix for isolated unit test (endorsement_closed_policy_workflow.test.js)
 * Makes formatEndorsementDateEnV2260 self-contained inside buildEndorsementPrintHtmlV2250
 * so vm/evalmachine tests never throw ReferenceError.
 */
import fs from 'node:fs';
import path from 'node:path';

const targetPath = path.resolve(process.cwd(), 'frontend', 'js', 'app.js');
if (!fs.existsSync(targetPath)) {
  console.error(`[ERROR] File not found: ${targetPath}`);
  process.exit(1);
}

const original = fs.readFileSync(targetPath, 'utf8');
const newline = original.includes('\r\n') ? '\r\n' : '\n';
let work = original.replace(/\r\n/g, '\n');

const externalHelperBlock = `function formatEndorsementDateEnV2260(dateVal) {
  if (!dateVal) return '-';
  const raw = String(dateVal).trim();
  const m = raw.slice(0, 10).match(/^(\\d{4})-(\\d{2})-(\\d{2})$/);
  if (!m) return raw;
  const monthsEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monIdx = Math.max(0, Math.min(11, Number(m[2]) - 1));
  return \`\${Number(m[3])} \${monthsEn[monIdx]} \${m[1]}\`;
}

function buildEndorsementPrintHtmlV2250(record, signatureBundle = null) {`;

const inlinedBlock = `function buildEndorsementPrintHtmlV2250(record, signatureBundle = null) {
  const formatEndorsementDateEnV2260 = (dateVal) => {
    if (!dateVal) return '-';
    const raw = String(dateVal).trim();
    const m = raw.slice(0, 10).match(/^(\\d{4})-(\\d{2})-(\\d{2})$/);
    if (!m) return raw;
    const monthsEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monIdx = Math.max(0, Math.min(11, Number(m[2]) - 1));
    return \`\${Number(m[3])} \${monthsEn[monIdx]} \${m[1]}\`;
  };`;

if (work.includes(externalHelperBlock)) {
  work = work.replace(externalHelperBlock, inlinedBlock);
  const out = newline === '\r\n' ? work.replace(/\n/g, '\r\n') : work;
  fs.writeFileSync(targetPath, out, 'utf8');
  console.log('[OK] Inlined formatEndorsementDateEnV2260 inside buildEndorsementPrintHtmlV2250.');
} else if (work.includes('const formatEndorsementDateEnV2260 = (dateVal) => {')) {
  console.log('[OK] formatEndorsementDateEnV2260 is already inlined inside buildEndorsementPrintHtmlV2250.');
} else {
  console.error('[ERROR] Could not locate formatEndorsementDateEnV2260 block in frontend/js/app.js');
  process.exit(1);
}
