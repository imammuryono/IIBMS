const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function loadFile(relPath) {
  return fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
}

test('v2.15 backend master.service dynamically syncs Bank Premium & Bank Opex columns on create/update and enriches listCompanies', () => {
  const svc = loadFile('backend/modules/master/master.service.js');
  assert.ok(svc.includes('async function syncCompanyBankColumns('), 'master.service.js must define syncCompanyBankColumns');
  assert.ok(svc.includes('async function enrichCompaniesWithBankColumns('), 'master.service.js must define enrichCompaniesWithBankColumns');
  assert.ok(svc.includes('INFORMATION_SCHEMA.COLUMNS'), 'syncCompanyBankColumns must inspect actual table columns safely');
  assert.ok(svc.includes('syncCompanyBankColumns(conn, res.insertId, clean)'), 'createCompany must persist Bank Premium & Bank Opex columns');
  assert.ok(svc.includes('syncCompanyBankColumns(conn, id, clean)'), 'updateCompany must persist Bank Premium & Bank Opex columns');
  assert.ok(svc.includes('enrichCompaniesWithBankColumns(rows)'), 'listCompanies must return all Bank Premium & Bank Opex columns');
});

test('v2.15 frontend Company Profile merges Bank Premium & Bank Opex fields into Save payload and formats Company Entities List with No. before Code and Bank columns before Actions', () => {
  const appJs = loadFile('frontend/js/app.js');
  const compApiIdx = appJs.indexOf("'/master/companies'");
  const compStart = appJs.lastIndexOf('async function ', compApiIdx);
  const compNext = appJs.indexOf('\nasync function ', compStart + 20);
  const compBlock = appJs.slice(compStart, compNext !== -1 ? compNext : appJs.length);

  assert.ok(compBlock.includes('readCompanyBankPayloadV215'), 'Company Profile must define readCompanyBankPayloadV215');
  assert.ok(compBlock.includes('...readCompanyBankPayloadV215()'), 'Company Profile submit must merge Bank Premium & Bank Opex into request body');
  assert.ok(compBlock.includes('fillCompanyBankFieldsV215'), 'Company Profile must populate all Bank Premium & Bank Opex fields');
  assert.ok(compBlock.includes("cache: 'no-store'"), 'Company Profile list fetch must bypass browser cache');

  const tblStart = compBlock.indexOf('v215-company-entities-table');
  const tblEnd = compBlock.indexOf('</table>', tblStart);
  assert.ok(tblStart !== -1 && tblEnd !== -1, 'Company Entities List table must exist with v215 marker');
  const tblHtml = compBlock.slice(tblStart, tblEnd);

  const theadMatch = tblHtml.match(/<thead[\s\S]*?<\/thead>/i);
  assert.ok(theadMatch, 'Company Entities List must have <thead>');
  const headers = Array.from(theadMatch[0].matchAll(/<th[^>]*>([\s\S]*?)<\/th>/gi))
    .map((m) => m[1].replace(/<[^>]+>/g, '').trim());

  assert.deepEqual(headers, [
    'No.', 'Code', 'Company Name', 'Status', 'Bank Premium (DN)', 'Bank Opex (CN)', 'Actions',
  ]);
});
