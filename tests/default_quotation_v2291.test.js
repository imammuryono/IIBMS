const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { extractWordingFromLines } = require('../backend/modules/master/default_quotation.routes');
const appJsPath = path.resolve(process.cwd(), 'frontend', 'js', 'app.js');

test('v2.29.1 Cross-page PDF wording extractor ignores repeating headers/footers and merges split item numbers', () => {
  const sampleMultiPageLines = [
    'Territorial Limit : Within The Republic of Indonesia',
    'Extended Coverage : 1.',
    'Third Party Liability',
    '2.',
    'Theft by Own Driver',
    'Deductible : 1. Material Damage: IDR 150.000',
    'Additional Clauses : 1. 30 days Notice Cancellation Clause',
    'OFFICE:',
    'Graha AS No. 45H,',
    'Jl. Prof. Dr. Soepomo - Tebet Barat',
    'Jakarta Selatan-12810',
    'Telp. (021) 38825460',
    'PT SINERGI ADI UTAMA',
    'Insurance Brokers & Consultants',
    '(Izin OJK: No. KEP-179/KM.10/2012)',
    'Tanggal: 18 April 2012',
    '2. Sister Car Clause',
    'Exclude Perils : Standard Policy Exclusions per PSAKBI',
    'Premium Rate : Item #1: 2%',
  ];
  const extracted = extractWordingFromLines(sampleMultiPageLines);
  assert.equal(extracted.territorial_limit, 'Within The Republic of Indonesia');
  assert.match(extracted.extended_coverage, /1\. Third Party Liability/);
  assert.match(extracted.extended_coverage, /2\. Theft by Own Driver/);
  assert.equal(extracted.deductible, '1. Material Damage: IDR 150.000');
  assert.match(extracted.additional_clauses, /1\. 30 days Notice Cancellation Clause/);
  assert.match(extracted.additional_clauses, /2\. Sister Car Clause/);
  assert.doesNotMatch(extracted.additional_clauses, /Graha AS|SINERGI ADI UTAMA|Izin OJK/);
  assert.equal(extracted.exclude_perils, 'Standard Policy Exclusions per PSAKBI');
});

test('v2.29.1 Frontend wires client-side pdf.js extraction for both PDF upload and Re-extract Wording from PDF button', () => {
  const appJs = fs.readFileSync(appJsPath, 'utf8');
  assert.match(appJs, /ensurePdfJsLibV2291/);
  assert.match(appJs, /extractWordingFromPdfArrayBufferV2291/);
  assert.match(appJs, /applyExtractedWordingToInputsV2291/);
  assert.match(appJs, /Reference Wording re-extracted from PDF\./);
});
