const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const appJsPath = path.resolve(process.cwd(), 'frontend', 'js', 'app.js');
const appJs = fs.readFileSync(appJsPath, 'utf8');

test('v2.27.0-v2.27.5 Report -> Renewal Reminder uses non-stacking auto-width Ageing table with Overdue and > 120 buckets', () => {
  assert.match(appJs, /if \(activeView !== 'report_renewals'\)/);
  assert.match(appJs, /id="renewalReminderAgeingTable" class="w-max min-w-full table-auto/);
  assert.match(appJs, /colspan="6"[^>]*>Ageing \(days\)<\/th>/);
  const expectedMainHeaders = [
    'No', 'Reg No', 'Policy No.', 'Client', 'QQ Name', 'COB', 'Inception date', 'Expiry date',
  ];
  for (const h of expectedMainHeaders) {
    assert.ok(appJs.includes(`>${h}</th>`), `Missing main header: ${h}`);
  }
  const expectedBuckets = ['Overdue', '0-30', '31-60', '61-90', '91-120', '&gt; 120'];
  for (const b of expectedBuckets) {
    assert.ok(appJs.includes(`>${b}</th>`), `Missing Ageing bucket: ${b}`);
  }
});

test('v2.27.2-v2.27.5 Report -> Renewal Reminder includes Rollback-style Search + 4 Filters, Proportional Landscape Letterhead & Footer (0.5cm / 5mm bottom margin), Marketing/Agent Signatory, and Clickable Reg No Read-Only History', () => {
  assert.match(appJs, /id="renewalReminderUniformToolbarV2272"/);
  assert.match(appJs, /id="renewalReminderYearV2272"/);
  assert.match(appJs, /id="renewalReminderMarketingV2272"/);
  assert.match(appJs, /id="renewalReminderAgentV2272"/);
  assert.match(appJs, /id="renewalReminderTypeV2272"/);
  assert.match(appJs, /id="renewalReminderPrintV2272"/);
  assert.match(appJs, /@page \{ size: A4 landscape; margin: 0; \}/);
  assert.match(appJs, /object-fit: contain !important;/);
  assert.match(appJs, /background-size:contain;/);
  assert.match(appJs, /\.print-page-footer-fixed \{ bottom: 5mm !important; padding: 0 36px 0 36px !important; \}/);
  assert.match(appJs, /padding:22px 36px 5mm 36px;/);
  assert.match(appJs, /const confirmedByParts = \[mktNameForSign, agtNameForSign\]\.filter\(Boolean\);/);
  assert.match(appJs, /PT\. Sinergi Adi Utama Insurance Brokers/);
  assert.match(appJs, /Confirmed and Accepted by:/);
  assert.match(appJs, /Signed for and on behalf of/);
  assert.match(appJs, /class="btn-rr-reg-history/);
  assert.match(appJs, /openQuotationFormHistoryModal\(rec\)/);
  assert.match(appJs, /id="renewalReminderTfootV2270"/);
  assert.match(appJs, /colspan="8"[^>]*>Total<\/td>/);
  assert.match(appJs, /id="renewalReminderPaginationV2270"/);
  assert.match(appJs, /const pageSize = 10;/);
});
