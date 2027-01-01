const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function loadAppJs() {
  return fs.readFileSync(path.join(process.cwd(), 'frontend', 'js', 'app.js'), 'utf8');
}

function extractHeadersFromBlock(block) {
  const theadMatch = block.match(/<thead[\s\S]*?<\/thead>/i);
  assert.ok(theadMatch, 'Table must have a <thead> section');
  const thMatches = Array.from(theadMatch[0].matchAll(/<th[^>]*>([\s\S]*?)<\/th>/gi));
  return thMatches.map((m) => m[1].replace(/<[^>]+>/g, '').trim());
}

const EXPECTED_11_QUOT_HEADERS = [
  'No', 'Reg No', 'Policy No.', 'Client', 'QQ Name', 'COB',
  'Inception date', 'Expiry date', 'Quotation Late', 'Status', 'Actions',
];

const EXPECTED_11_QUERY_HEADERS = [
  'No', 'Reg No', 'Policy No.', 'Client', 'QQ Name', 'COB',
  'Inception / Effective date', 'Expiry date', 'Quotation Late', 'Status', 'Actions',
];

const EXPECTED_11_RENEWAL_HEADERS = [
  'No', 'Reg No', 'Policy No.', 'Client', 'QQ Name', 'COB',
  'Inception date', 'Expiry date', 'Renewal Due', 'Status', 'Actions',
];

const EXPECTED_10_CLOSED_WITH_NO_HEADERS = [
  'No', 'Reg No', 'Policy No.', 'Client', 'QQ Name', 'COB',
  'Inception / Effective date', 'Expiry date', 'Status', 'Actions',
];

const EXPECTED_12_DELETED_HEADERS = [
  'No', 'Reg No', 'Policy No.', 'Client', 'QQ Name', 'COB',
  'Inception date', 'Expiry date', 'Quotation Late', 'Status', 'Reason', 'Actions',
];

test('v2.03/v2.06 Transactions -> Queries tables have standardized headers', () => {
  const src = loadAppJs();

  const t1Start = src.indexOf('id="txnQueryTable"');
  const t1End = src.indexOf('</table>', t1Start);
  assert.ok(t1Start !== -1 && t1End !== -1, 'txnQueryTable must exist');
  assert.deepEqual(extractHeadersFromBlock(src.slice(t1Start, t1End)), EXPECTED_11_QUERY_HEADERS);

  const t2Start = src.indexOf('id="txnClosedQueryTable"');
  const t2End = src.indexOf('</table>', t2Start);
  assert.ok(t2Start !== -1 && t2End !== -1, 'txnClosedQueryTable must exist');
  assert.deepEqual(extractHeadersFromBlock(src.slice(t2Start, t2End)), EXPECTED_10_CLOSED_WITH_NO_HEADERS);
});

test('v2.03/v2.06 Transactions -> Renewal Quotation tables have standardized headers', () => {
  const src = loadAppJs();
  const rStart = src.indexOf('async function renderTxnRenewalQuotationView(container) {');
  const rEnd = src.indexOf('async function renderTxnEndorsementView(container) {', rStart);
  assert.ok(rStart !== -1 && rEnd !== -1, 'renderTxnRenewalQuotationView must exist');
  const rBlock = src.slice(rStart, rEnd);

  const tables = Array.from(rBlock.matchAll(/<table[\s\S]*?<\/table>/gi)).map((m) => m[0]);
  assert.ok(tables.length >= 2, 'Renewal Quotation view must contain both renewal tables');
  assert.deepEqual(extractHeadersFromBlock(tables[0]), EXPECTED_11_RENEWAL_HEADERS);
  assert.deepEqual(extractHeadersFromBlock(tables[1]), EXPECTED_11_RENEWAL_HEADERS);
});

test('v2.03/v2.06 Transactions -> Registration Quotation -> Quotation List has standardized headers', () => {
  const src = loadAppJs();
  const t4Start = src.indexOf('id="quotationTable"');
  const t4End = src.indexOf('</table>', t4Start);
  assert.ok(t4Start !== -1 && t4End !== -1, 'quotationTable must exist');
  assert.deepEqual(extractHeadersFromBlock(src.slice(t4Start, t4End)), EXPECTED_11_QUOT_HEADERS);
});

test('v2.03/v2.06 Transactions -> Closed Quotation table has standardized 10-column headers with No', () => {
  const src = loadAppJs();
  const t5Start = src.indexOf('id="closedQuotationTable"');
  const t5End = src.indexOf('</table>', t5Start);
  assert.ok(t5Start !== -1 && t5End !== -1, 'closedQuotationTable must exist');
  assert.deepEqual(extractHeadersFromBlock(src.slice(t5Start, t5End)), EXPECTED_10_CLOSED_WITH_NO_HEADERS);
});

test('v2.03/v2.07 Transactions -> Deleted Quotation table has standardized 12-column headers with No and Reason', () => {
  const src = loadAppJs();
  const dStart = src.indexOf('async function renderTxnDeletedQuotationView(container) {');
  const dEnd = src.indexOf('async function renderTxnRollbackView(container) {', dStart);
  assert.ok(dStart !== -1 && dEnd !== -1, 'renderTxnDeletedQuotationView must exist');
  const dBlock = src.slice(dStart, dEnd);
  assert.deepEqual(extractHeadersFromBlock(dBlock), EXPECTED_12_DELETED_HEADERS);
});
