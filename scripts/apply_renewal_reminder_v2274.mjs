/**
 * IIBMS v2.27.4 — Report -> Renewal Reminder Print UI Polish:
 * 1) Proportional A4 Landscape letterhead rendering (object-fit: contain / background-size: contain)
 *    so the letterhead graphic never stretches or distorts horizontally in landscape print.
 * 2) Confirmed and Accepted by signatory displays Marketing / Agent name (never Insurer or Client).
 * Safely updates ONLY printRenewalReminderTable inside renderReportRenewals in frontend/js/app.js.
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
const norm = (s) => s.replace(/\r\n/g, '\n');
let work = norm(original);

// 1. Replace Confirmed and Accepted by resolution (Insurer -> Marketing / Agent)
const oldSignatoryBlock = `    const firstInsurerFromRows = filtered
      .map((r) => Array.isArray(r.insurers) && r.insurers[0] ? (r.insurers[0].insurer_name || r.insurers[0].name || '') : '')
      .find((nm) => String(nm || '').trim() !== '');
    const confirmedByDisplay = String(
      firstInsurerFromRows
      || (Array.isArray(lookups?.insurers) && lookups.insurers[0]?.name)
      || 'PT. Asuransi Bhakti Bhayangkara'
    ).trim();`;

const newSignatoryBlock = `    const resolveCustNameById = (id) => {
      if (!id) return '';
      const found = customersMaster.find((c) => String(c.id) === String(id));
      return String(found?.name || '').trim();
    };
    const mktNameForSign = String(
      state.marketing
      || filtered.map((r) => String(r.marketing_name || resolveCustNameById(r.marketing_id) || '').trim()).find(Boolean)
      || ''
    ).trim();
    const agtNameForSign = String(
      state.agent
      || filtered.map((r) => String(r.agent_name || resolveCustNameById(r.agent_id) || '').trim()).find(Boolean)
      || ''
    ).trim();
    const confirmedByParts = [mktNameForSign, agtNameForSign].filter(Boolean);
    const confirmedByDisplay = confirmedByParts.length > 0
      ? confirmedByParts.join(' / ')
      : 'Marketing / Agent';`;

// 2. Replace Landscape Letterhead CSS & inline sheet style to keep proportional aspect ratio
const oldLandscapeCss = `        @media print {
          .print-letterhead-page-bg {
            width: 297mm !important;
            height: 210mm !important;
          }`;

const newLandscapeCss = `        @media print {
          .print-letterhead-page-bg {
            width: 297mm !important;
            height: 210mm !important;
            object-fit: contain !important;
            object-position: center center !important;
          }`;

const oldInlineSheetStyle = `background-color:#ffffff;background-image:url('\${lhUrl}');background-repeat:repeat-y;background-position:top center;background-size:100% 794px;`;
const newInlineSheetStyle = `background-color:#ffffff;background-image:url('\${lhUrl}');background-repeat:no-repeat;background-position:center center;background-size:contain;`;

let changed = false;

if (work.includes(norm(oldSignatoryBlock))) {
  work = work.replace(norm(oldSignatoryBlock), norm(newSignatoryBlock));
  console.log('[OK] Updated Confirmed and Accepted by signatory to Marketing / Agent.');
  changed = true;
} else if (work.includes('const confirmedByParts = [mktNameForSign, agtNameForSign].filter(Boolean);')) {
  console.log('[OK] Signatory Marketing / Agent is already applied.');
} else {
  console.error('[ERROR] Could not locate oldSignatoryBlock in frontend/js/app.js');
  process.exit(1);
}

if (work.includes(norm(oldLandscapeCss))) {
  work = work.replace(norm(oldLandscapeCss), norm(newLandscapeCss));
  console.log('[OK] Updated @media print landscape letterhead to proportional object-fit: contain.');
  changed = true;
} else if (work.includes('object-fit: contain !important;')) {
  console.log('[OK] Landscape letterhead @media print CSS is already applied.');
} else {
  console.error('[ERROR] Could not locate oldLandscapeCss in frontend/js/app.js');
  process.exit(1);
}

if (work.includes(norm(oldInlineSheetStyle))) {
  work = work.replace(norm(oldInlineSheetStyle), norm(newInlineSheetStyle));
  console.log('[OK] Updated screen preview letterhead background-size to contain.');
  changed = true;
} else if (work.includes('background-repeat:no-repeat;background-position:center center;background-size:contain;')) {
  console.log('[OK] Screen preview letterhead background-size is already applied.');
} else {
  console.error('[ERROR] Could not locate oldInlineSheetStyle in frontend/js/app.js');
  process.exit(1);
}

if (changed) {
  const backupPath = `${targetPath}.bak_v2274`;
  fs.writeFileSync(backupPath, original, 'utf8');
  const finalOutput = newline === '\r\n' ? work.replace(/\n/g, '\r\n') : work;
  fs.writeFileSync(targetPath, finalOutput, 'utf8');
  console.log(`[SUCCESS] Patched ${targetPath} (v2.27.4). Backup saved at ${backupPath}`);
} else {
  console.log('[OK] No changes needed; v2.27.4 is already up to date.');
}
