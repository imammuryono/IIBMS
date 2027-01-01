/**
 * IIBMS v2.27.5 — Report -> Renewal Reminder Print Layout Polish:
 * 1) Keeps Landscape A4 letterhead proportional (object-fit: contain; object-position: center center).
 * 2) Positions the footer cleanly with a 0.5 cm (5mm) bottom margin in both print and screen preview,
 *    with proportional footer image sizing and safe footer spacer height.
 * Safely updates ONLY the print CSS and inline sheet padding of printRenewalReminderTable in frontend/js/app.js.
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

const oldPrintBlockV2274 = `        @media print {
          .print-letterhead-page-bg {
            width: 297mm !important;
            height: 210mm !important;
            object-fit: contain !important;
            object-position: center center !important;
          }
          .print-page-header-fixed { padding: 18px 36px 0 36px !important; }
          .print-page-footer-fixed { padding: 0 36px 0 36px !important; }
          .print-page-header-spacer { height: 106px !important; }
          .print-page-footer-spacer { height: 82px !important; }
          table.print-page-frame .rr-print-sheet { padding: 0 36px 0 36px !important; }
        }`;

const oldPrintBlockV2273 = `        @media print {
          .print-letterhead-page-bg {
            width: 297mm !important;
            height: 210mm !important;
          }
          .print-page-header-fixed { padding: 18px 36px 0 36px !important; }
          .print-page-footer-fixed { padding: 0 36px 0 36px !important; }
          .print-page-header-spacer { height: 106px !important; }
          .print-page-footer-spacer { height: 82px !important; }
          table.print-page-frame .rr-print-sheet { padding: 0 36px 0 36px !important; }
        }`;

const newPrintBlockV2275 = `        .rr-print-sheet .print-inline-footer img,
        .print-page-footer-fixed img { height: 54px !important; width: auto !important; max-width: 100% !important; object-fit: contain !important; }
        @media print {
          .print-letterhead-page-bg {
            top: 0 !important;
            left: 0 !important;
            width: 297mm !important;
            height: 210mm !important;
            object-fit: contain !important;
            object-position: center center !important;
          }
          .print-page-header-fixed { padding: 18px 36px 0 36px !important; }
          .print-page-footer-fixed { bottom: 5mm !important; padding: 0 36px 0 36px !important; }
          .print-page-header-spacer { height: 106px !important; }
          .print-page-footer-spacer { height: 92px !important; }
          table.print-page-frame .rr-print-sheet { padding: 0 36px 5mm 36px !important; }
        }`;

const oldSheetPadding = `max-width:1123px;min-height:794px;margin:0 auto;padding:22px 36px 0 36px;`;
const newSheetPadding = `max-width:1123px;min-height:794px;margin:0 auto;padding:22px 36px 5mm 36px;`;

let changed = false;

if (work.includes(norm(oldPrintBlockV2274))) {
  work = work.replace(norm(oldPrintBlockV2274), norm(newPrintBlockV2275));
  console.log('[OK] Updated Renewal Reminder @media print letterhead & footer (5mm bottom margin).');
  changed = true;
} else if (work.includes(norm(oldPrintBlockV2273))) {
  work = work.replace(norm(oldPrintBlockV2273), norm(newPrintBlockV2275));
  console.log('[OK] Updated Renewal Reminder @media print letterhead & footer (5mm bottom margin).');
  changed = true;
} else if (work.includes('.print-page-footer-fixed { bottom: 5mm !important; padding: 0 36px 0 36px !important; }')) {
  console.log('[OK] Renewal Reminder @media print footer 5mm bottom margin is already applied.');
} else {
  console.error('[ERROR] Could not locate Renewal Reminder @media print block in frontend/js/app.js');
  process.exit(1);
}

if (work.includes(oldSheetPadding)) {
  work = work.replace(oldSheetPadding, newSheetPadding);
  console.log('[OK] Updated Renewal Reminder screen preview bottom padding to 5mm.');
  changed = true;
} else if (work.includes(newSheetPadding)) {
  console.log('[OK] Renewal Reminder screen preview bottom padding (5mm) is already applied.');
}

if (changed) {
  const backupPath = `${targetPath}.bak_v2275`;
  fs.writeFileSync(backupPath, original, 'utf8');
  const finalOutput = newline === '\r\n' ? work.replace(/\n/g, '\r\n') : work;
  fs.writeFileSync(targetPath, finalOutput, 'utf8');
  console.log(`[SUCCESS] Patched ${targetPath} (v2.27.5). Backup saved at ${backupPath}`);
} else {
  console.log('[OK] No changes needed; v2.27.5 is already up to date.');
}
