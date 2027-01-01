/**
 * IIBMS v2.26.2 — Hotfix for formatEndorsementDateEnV2260
 * 1) Inlines formatEndorsementDateEnV2260 inside buildEndorsementPrintHtmlV2250 (fixes isolated unit test)
 * 2) Fixes the date regex to /^(\d{4})-(\d{2})-(\d{2})$/ so ISO dates format cleanly to "29 Dec 2026"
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

const inlinedBlock = [
  'function buildEndorsementPrintHtmlV2250(record, signatureBundle = null) {',
  '  const formatEndorsementDateEnV2260 = (dateVal) => {',
  "    if (!dateVal) return '-';",
  '    const raw = String(dateVal).trim();',
  '    const m = raw.slice(0, 10).match(/^(\\d{4})-(\\d{2})-(\\d{2})$/);',
  '    if (!m) return raw;',
  "    const monthsEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];",
  '    const monIdx = Math.max(0, Math.min(11, Number(m[2]) - 1));',
  '    return `${Number(m[3])} ${monthsEn[monIdx]} ${m[1]}`;',
  '  };',
].join('\n');

const pattern = /function formatEndorsementDateEnV2260\s*\([\s\S]*?function buildEndorsementPrintHtmlV2250\s*\(record,\s*signatureBundle\s*=\s*null\)\s*\{/;
const alreadyInlinedPattern = /function buildEndorsementPrintHtmlV2250\s*\(record,\s*signatureBundle\s*=\s*null\)\s*\{\s*const formatEndorsementDateEnV2260\s*=\s*\(dateVal\)\s*=>\s*\{[\s\S]*?\};/;

if (pattern.test(work)) {
  work = work.replace(pattern, inlinedBlock);
  const out = newline === '\r\n' ? work.replace(/\n/g, '\r\n') : work;
  fs.writeFileSync(targetPath, out, 'utf8');
  console.log('[OK] Inlined formatEndorsementDateEnV2260 and fixed date regex inside buildEndorsementPrintHtmlV2250.');
} else if (alreadyInlinedPattern.test(work)) {
  work = work.replace(alreadyInlinedPattern, inlinedBlock);
  const out = newline === '\r\n' ? work.replace(/\n/g, '\r\n') : work;
  fs.writeFileSync(targetPath, out, 'utf8');
  console.log('[OK] Updated inlined formatEndorsementDateEnV2260 date regex inside buildEndorsementPrintHtmlV2250.');
} else {
  console.error('[ERROR] Could not locate buildEndorsementPrintHtmlV2250 / formatEndorsementDateEnV2260 in frontend/js/app.js');
  process.exit(1);
}
