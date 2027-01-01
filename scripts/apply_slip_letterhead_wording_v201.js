/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.01:
 * 1. Makes Insured Interest, Coverage, and Premium Calculation tables (and their headers)
 *    transparent (background:transparent) inside both Quotation Slip and Placing Slip
 *    (buildFullSlipDocumentHtml & buildQuotationSlipHtml) so letterhead.png stays
 *    continuously visible behind tables without interruption.
 * 2. Adds getDefaultQuotationWording() and resolveSlipWording(rawWording, defaultWording):
 *    - Primary source: Tab 4 (Word Quot.) / rec.wording_clauses for the active risk.
 *      If at least 1 of the 5 wording fields is non-empty, Slip uses Tab Word verbatim.
 *    - Fallback: If ALL 5 wording fields in Tab Word are completely empty, Slip
 *      automatically falls back to Default Quotation.
 * 3. Preserves all existing features (v1.98-v2.00, DN/CN, Reports, Master Data, RBAC)
 *    and unit tests untouched.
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

// 1. Insert DEFAULT_QUOTATION_WORDING, getDefaultQuotationWording(), resolveSlipWording()
const wordingHelperBlock = `const DEFAULT_QUOTATION_WORDING = {
  territorial: 'Within The Republic of Indonesia',
  exclude_perils: 'Unless otherwise stated therein, the insurance subject to Standard Policy Exclusions per Polis Standard Asuransi Kendaraan Bermotor Indonesia (PSAKBI)',
  extended_coverage: \`1. Third Party Liability and Passenger Legal Liability — Limit : IDR. 110,000,000 any one occurrence/accident
2. Personal Accident for Driver and Passenger (a. Accidental Death, b. Accident Disablement for unnamed driver) — Limit IDR 50.000.000 anyone accident person
3. Medical Expense — Maximum 10% of Personal Accident Limit any one accident for motor vehicle on reimbursement of actual medical expenses
4. Typhoon, Storm, Flood, Water Damage, Landslide & Earthquake & Volcanic Eruption
5. Riot, Strike, Civil Commotion, Terrorism & Sabotage
6. Theft by Own Driver
7. Taxi Allowance\`,
  deductible: \`1. Material Damage : IDR. 150.000 anyone accident
2. Typhoon, Storm, Flood, Water Damage, Hail, Landslide, Riot, Strike, Civil Commotion : 10% of claim, minimum IDR 500,000 any one accident
3. Waived Kaidetserse : 5% of recoverable claim amount
4. No Deductible shall apply for Third Party Liability, Passenger Legal Liability, Personal Accident & Medical Expenses Coverage.\`,
  additional_clauses: \`1. 30 days Notice Cancellation Clause
2. Typhoon, Storm, Flood, Hail & Landslide Extension Coverage
3. Automatic (Cover) for Additions and Deletion Clause (30 days)
4. Ambulance Service Allowance (IDR 1.000.000 any one accident) for Comprehensive Cover
5. Average Relief Clause (85%)
6. Cover Includes Sun Protection Film as Non - Standard Accessories (maximum 10% of TSI)
7. Constructive Total Loss Clause (75%) as per ASKBI
8. Deferred Premium Clause 3 x Installment with 30 days grace period for each instalment (1st: 40% + policy cost, 2nd: 30%, 3rd: 30%)
9. Error and Omission Clause
10. Earthquake, Volcanic Eruption, Windstorm, Flood, Landslide and Subsidence.
11. Important Notice
12. Loss Notification Clause (30days)
13. Loss as a consequence of embezzlement (Theft by employee/theft by own driver) with deductible 10% of Sum Insured
14. Memorandum of Dispute Clause (30 days)
15. Medical Expenses Clause
16. New for Old in respect of vehicle(s) in use during the first 6 (six) months from the date of purchase (applicable only for brand new vehicle)
17. Non Standard Accessories (Automatic cover up to 20% of sum insured and subject to be declared)
18. Notice Cancellation Clause (30 days)
19. Personal Accident Clause
20. Pair & Set Clause
21. Pro-rata Return Premium Clause (as per ASKBI Wording - subject to no claim reported)
22. Riots, Strike, Civil Commotion Extension Coverage
23. Sister Car Clause
24. Spare part Clause
25. Paint & Genuine part guarantee Clause
26. Personal accident clause
27. Transit extension (including by vessel as per PSAKBI)
28. Towing Fee 0.5% of Sum Insured any one accident
29. Wheel & Tire Clause
30. Waive of Kaditserse document Endorsement, with 5% of recoverable claim amount
31. Waiver clause (against subsidiary only)\`,
};

function getDefaultQuotationWording() {
  const dq = (typeof lookups === 'object' && lookups && lookups.default_quotation && typeof lookups.default_quotation === 'object')
    ? lookups.default_quotation
    : {};
  return {
    territorial: String(dq.territorial_limit || dq.territorial || DEFAULT_QUOTATION_WORDING.territorial),
    exclude_perils: String(dq.exclude_perils || DEFAULT_QUOTATION_WORDING.exclude_perils),
    extended_coverage: String(dq.extended_coverage || DEFAULT_QUOTATION_WORDING.extended_coverage),
    deductible: String(dq.deductible || DEFAULT_QUOTATION_WORDING.deductible),
    additional_clauses: String(dq.additional_clauses || DEFAULT_QUOTATION_WORDING.additional_clauses),
  };
}

function resolveSlipWording(rawWording = {}, fallbackWording = null) {
  const raw = rawWording && typeof rawWording === 'object' ? rawWording : {};
  const territorial = String(raw.territorial ?? raw.territorial_limit ?? '').trim();
  const excludePerils = String(raw.exclude_perils ?? '').trim();
  const extendedCoverage = String(raw.extended_coverage ?? '').trim();
  const deductible = String(raw.deductible ?? '').trim();
  const additionalClauses = String(raw.additional_clauses ?? '').trim();

  const hasAnyTabWordValue = Boolean(
    territorial || excludePerils || extendedCoverage || deductible || additionalClauses
  );

  if (hasAnyTabWordValue) {
    return {
      territorial,
      exclude_perils: excludePerils,
      extended_coverage: extendedCoverage,
      deductible,
      additional_clauses: additionalClauses,
      source: 'tab_word',
    };
  }

  const def = fallbackWording && typeof fallbackWording === 'object'
    ? fallbackWording
    : getDefaultQuotationWording();

  return {
    territorial: String(def.territorial ?? def.territorial_limit ?? ''),
    exclude_perils: String(def.exclude_perils ?? ''),
    extended_coverage: String(def.extended_coverage ?? ''),
    deductible: String(def.deductible ?? ''),
    additional_clauses: String(def.additional_clauses ?? ''),
    source: 'default_quotation',
  };
}`;

if (!content.includes('function resolveSlipWording(')) {
  const slipFnAnchor = 'function buildFullSlipDocumentHtml(rec, stageMode = \'CLIENT_QUOTATION\') {';
  if (!content.includes(slipFnAnchor)) {
    console.error('ERROR: Could not locate buildFullSlipDocumentHtml in frontend/js/app.js');
    process.exit(1);
  }
  content = content.replace(slipFnAnchor, `${wordingHelperBlock}\n\n${slipFnAnchor}`);
}

// 2. Make tables transparent inside buildFullSlipDocumentHtml
const fullSlipStart = content.indexOf("function buildFullSlipDocumentHtml(rec, stageMode = 'CLIENT_QUOTATION') {");
const fullSlipEnd = content.indexOf('function openHistoricalSlipWindow(rec, stageMode) {', fullSlipStart);
if (fullSlipStart === -1 || fullSlipEnd === -1) {
  console.error('ERROR: Could not locate buildFullSlipDocumentHtml block boundaries.');
  process.exit(1);
}

let fullSlipBlock = content.slice(fullSlipStart, fullSlipEnd);
fullSlipBlock = fullSlipBlock
  .replaceAll('background:rgba(255,255,255,0.92);', 'background:transparent;')
  .replaceAll('background:#f1f5f9;', 'background:transparent;');

const oldFullSlipWording = `  const extLines = formatSlipTextBlock(wc.extended_coverage);
  const dedLines = formatSlipTextBlock(wc.deductible);
  const clauseLines = formatSlipTextBlock(wc.additional_clauses);
  const terrLimit = formatSlipTextBlock(wc.territorial_limit || wc.territorial || 'Indonesia');
  const exclPerils = formatSlipTextBlock(wc.exclude_perils);`;

const newFullSlipWording = `  const resolvedWc = resolveSlipWording(wc, getDefaultQuotationWording());
  const extLines = formatSlipTextBlock(resolvedWc.extended_coverage);
  const dedLines = formatSlipTextBlock(resolvedWc.deductible);
  const clauseLines = formatSlipTextBlock(resolvedWc.additional_clauses);
  const terrLimit = formatSlipTextBlock(resolvedWc.territorial);
  const exclPerils = formatSlipTextBlock(resolvedWc.exclude_perils);`;

if (fullSlipBlock.includes(oldFullSlipWording)) {
  fullSlipBlock = fullSlipBlock.replace(oldFullSlipWording, newFullSlipWording);
} else if (!fullSlipBlock.includes('const resolvedWc = resolveSlipWording(')) {
  console.error('ERROR: Could not locate wording block in buildFullSlipDocumentHtml.');
  process.exit(1);
}

content = content.slice(0, fullSlipStart) + fullSlipBlock + content.slice(fullSlipEnd);

// 3. Make tables transparent & wire resolveSlipWording inside buildQuotationSlipHtml
const liveSlipStart = content.indexOf('  const buildQuotationSlipHtml = (overrideStage = null) => {');
const liveSlipEnd = content.indexOf('  const renderSlipPreviewFresh = () => {', liveSlipStart);
if (liveSlipStart === -1 || liveSlipEnd === -1) {
  console.error('ERROR: Could not locate buildQuotationSlipHtml block boundaries.');
  process.exit(1);
}

let liveSlipBlock = content.slice(liveSlipStart, liveSlipEnd);
liveSlipBlock = liveSlipBlock
  .replaceAll('background:rgba(255,255,255,0.92);', 'background:transparent;')
  .replaceAll('background:#f1f5f9;', 'background:transparent;');

const oldLiveSlipWording = `    const extLines = formatSlipTextBlock(document.getElementById('wqExtendedCoverage').value);
    const dedLines = formatSlipTextBlock(document.getElementById('wqDeductible').value);
    const clauseLines = formatSlipTextBlock(document.getElementById('wqAdditionalClauses').value);
    const terrLimit = formatSlipTextBlock(document.getElementById('wqTerritorial').value);
    const exclPerils = formatSlipTextBlock(document.getElementById('wqExcludePerils').value);`;

const newLiveSlipWording = `    const tabWordValues = {
      territorial: document.getElementById('wqTerritorial')?.value || '',
      exclude_perils: document.getElementById('wqExcludePerils')?.value || '',
      extended_coverage: document.getElementById('wqExtendedCoverage')?.value || '',
      deductible: document.getElementById('wqDeductible')?.value || '',
      additional_clauses: document.getElementById('wqAdditionalClauses')?.value || '',
    };
    const resolvedTabWord = resolveSlipWording(tabWordValues, getDefaultQuotationWording());
    const extLines = formatSlipTextBlock(resolvedTabWord.extended_coverage);
    const dedLines = formatSlipTextBlock(resolvedTabWord.deductible);
    const clauseLines = formatSlipTextBlock(resolvedTabWord.additional_clauses);
    const terrLimit = formatSlipTextBlock(resolvedTabWord.territorial);
    const exclPerils = formatSlipTextBlock(resolvedTabWord.exclude_perils);`;

if (liveSlipBlock.includes(oldLiveSlipWording)) {
  liveSlipBlock = liveSlipBlock.replace(oldLiveSlipWording, newLiveSlipWording);
} else if (!liveSlipBlock.includes('const resolvedTabWord = resolveSlipWording(')) {
  console.error('ERROR: Could not locate wording block in buildQuotationSlipHtml.');
  process.exit(1);
}

content = content.slice(0, liveSlipStart) + liveSlipBlock + content.slice(liveSlipEnd);

// 4. Update loadQuotationRecordIntoForm wording loading so it uses resolveSlipWording
//    (preserves risk-specific Tab Word edits verbatim; falls back to Default Quotation only when completely empty)
const v200LoadWording = `    document.getElementById('wqTerritorial').value = wc.territorial || defaultWordingValues.territorial;
    document.getElementById('wqExcludePerils').value = wc.exclude_perils || defaultWordingValues.exclude_perils;
    document.getElementById('wqExtendedCoverage').value = wc.extended_coverage || defaultWordingValues.extended_coverage;
    document.getElementById('wqDeductible').value = wc.deductible || defaultWordingValues.deductible;
    document.getElementById('wqAdditionalClauses').value = wc.additional_clauses || defaultWordingValues.additional_clauses;`;

const legacyLoadWording = `    if (wc.territorial) document.getElementById('wqTerritorial').value = wc.territorial;
    if (wc.exclude_perils) document.getElementById('wqExcludePerils').value = wc.exclude_perils;
    if (wc.extended_coverage) document.getElementById('wqExtendedCoverage').value = wc.extended_coverage;
    if (wc.deductible) document.getElementById('wqDeductible').value = wc.deductible;
    if (wc.additional_clauses) document.getElementById('wqAdditionalClauses').value = wc.additional_clauses;`;

const v201LoadWording = `    const loadedWording = resolveSlipWording(wc, defaultWordingValues);
    document.getElementById('wqTerritorial').value = loadedWording.territorial;
    document.getElementById('wqExcludePerils').value = loadedWording.exclude_perils;
    document.getElementById('wqExtendedCoverage').value = loadedWording.extended_coverage;
    document.getElementById('wqDeductible').value = loadedWording.deductible;
    document.getElementById('wqAdditionalClauses').value = loadedWording.additional_clauses;`;

if (content.includes(v200LoadWording)) {
  content = content.replace(v200LoadWording, v201LoadWording);
} else if (content.includes(legacyLoadWording)) {
  content = content.replace(legacyLoadWording, v201LoadWording);
} else if (!content.includes('const loadedWording = resolveSlipWording(wc, defaultWordingValues);')) {
  console.error('ERROR: Could not locate loadQuotationRecordIntoForm wording block.');
  process.exit(1);
}

const finalContent = usesCrlf ? content.replace(/\n/g, '\r\n') : content;

const backupPath = `${appJsPath}.bak.v201`;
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

if (
  vFull.includes('rgba(255,255,255,0.92)') ||
  vFull.includes('#f1f5f9') ||
  vLive.includes('rgba(255,255,255,0.92)') ||
  vLive.includes('#f1f5f9') ||
  !verify.includes('function resolveSlipWording(') ||
  !verify.includes('const resolvedWc = resolveSlipWording(') ||
  !verify.includes('const resolvedTabWord = resolveSlipWording(')
) {
  console.error('ERROR: Verification failed after writing frontend/js/app.js');
  process.exit(1);
}

console.log(`SUCCESS: Applied Slip Transparent Letterhead & Tab Word/Default Wording Fix (v2.01) in frontend/js/app.js (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v201).`);
