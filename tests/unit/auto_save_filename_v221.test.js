const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function loadAppJs() {
  return fs.readFileSync(path.join(process.cwd(), 'frontend', 'js', 'app.js'), 'utf8');
}

function loadFilenameHelper() {
  const source = loadAppJs();
  const start = source.indexOf('function buildDocumentSaveFilename(');
  const end = source.indexOf('function buildAuthorizedSignatureQrHtml(', start);
  assert.ok(start !== -1 && end !== -1, 'buildDocumentSaveFilename must exist in frontend/js/app.js');
  const snippet = source.slice(start, end);
  return new Function(`${snippet}\nreturn buildDocumentSaveFilename;`)();
}

test('v2.21.1 buildDocumentSaveFilename strips partner_id/codes, formats QQ cleanly, and sanitizes Windows-illegal characters', () => {
  const buildDocumentSaveFilename = loadFilenameHelper();

  assert.equal(
    buildDocumentSaveFilename('QS', {
      cob: 'GI-002 - Motor Vehicle Insurance',
      client: 'PTN.0001 - PT. BCA Finance Indonesia',
      qq: 'Ngadiman Sastro',
    }),
    'QS Motor Vehicle Insurance PT. BCA Finance Indonesia QQ Ngadiman Sastro'
  );

  assert.equal(
    buildDocumentSaveFilename('PS', {
      cob: 'Motor Vehicle Insurance',
      client: 'CUST-0042 - PT. BCA Finance Indonesia',
      qq: 'QQ Ngadiman Sastro',
    }),
    'PS Motor Vehicle Insurance PT. BCA Finance Indonesia QQ Ngadiman Sastro'
  );

  assert.equal(
    buildDocumentSaveFilename('PS', {
      cob: 'Property Insurance',
      client: 'PT. Sinar Jaya (PRT-009)',
      qq: 'Budi Santoso',
    }),
    'PS Property Insurance PT. Sinar Jaya QQ Budi Santoso'
  );

  assert.equal(
    buildDocumentSaveFilename('DN', {
      cob: 'Motor Vehicle Insurance',
      client: 'PT. BCA Finance Indonesia',
      qq: '-',
    }),
    'DN Motor Vehicle Insurance PT. BCA Finance Indonesia'
  );

  assert.equal(
    buildDocumentSaveFilename('CN', {
      cob: 'Marine / Cargo: All Risks',
      client: 'PT. Logistik* Nusantara?',
      qq: 'Cabang <Jakarta>',
    }),
    'CN Marine Cargo All Risks PT. Logistik Nusantara QQ Cabang Jakarta'
  );
});

test('v2.21.1 All 4 document output printers (QS, PS, DN, CN) wire buildDocumentSaveFilename without partner_id into print window <title>', () => {
  const appJs = loadAppJs();

  // DN & CN
  const pbnStart = appJs.indexOf('async function printBillingNoteDocument(');
  assert.ok(pbnStart !== -1, 'printBillingNoteDocument must exist');
  const pbnSlice = appJs.slice(pbnStart, pbnStart + 12000);
  assert.ok(
    pbnSlice.includes("buildDocumentSaveFilename(isDn ? 'DN' : 'CN'")
      && pbnSlice.includes('<title>${escapeHtml(autoSaveTitle)}</title>'),
    'printBillingNoteDocument must set auto-generated DN/CN filename in <title>'
  );

  // Historical QS & PS
  const histStart = appJs.indexOf('async function openHistoricalSlipWindow(');
  assert.ok(histStart !== -1, 'openHistoricalSlipWindow must exist');
  const histSlice = appJs.slice(histStart, histStart + 4500);
  assert.ok(
    histSlice.includes("buildDocumentSaveFilename(isPlacing ? 'PS' : 'QS'")
      && histSlice.includes('<title>${escapeHtml(autoSaveTitle)}</title>'),
    'openHistoricalSlipWindow must set auto-generated QS/PS filename in <title>'
  );

  // Live QS & PS — must look up pure client.name via liveClientLookup (excluding partner_id)
  const liveStart = appJs.indexOf('const openPrintWindowForSlip = ');
  assert.ok(liveStart !== -1, 'openPrintWindowForSlip must exist');
  const liveSlice = appJs.slice(liveStart, liveStart + 5500);
  assert.ok(
    liveSlice.includes('const liveClientLookup =')
      && liveSlice.includes('liveClientLookup?.name')
      && liveSlice.includes("buildDocumentSaveFilename(stageVal === 'INSURER_PLACING' ? 'PS' : 'QS'")
      && liveSlice.includes('<title>${escapeHtml(autoSaveTitle)}</title>'),
    'openPrintWindowForSlip must resolve pure client.name without partner_id and set <title>'
  );
});
