/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v1.98 (Rate Type: Flat & Prorate):
 * 1. Replaces Rate Type dropdown options ("Flat", "Progressive") with ("Flat", "Prorate").
 * 2. Adds calculateProrateDetails / calculateProrateFactor (default 365 days, inclusive of
 *    both Inception Date and Expiry Date: (expiry - inception) + 1 days / 365).
 * 3. Updates live premium calculation (recalcFromObjectsAndCoverages) and triggers
 *    recalculation when Rate Type, Inception Date, or Expiry Date changes.
 * 4. Updates Quotation/Placing Slip & Form History coverage premium calculations so
 *    prorated coverage premiums match Gross Premium.
 * 5. Safely maps legacy "Progressive" records to "Flat" when loading into the form.
 * 6. Preserves all existing features and unit tests untouched.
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

// 1. Insert calculateProrateDetails & calculateProrateFactor right after addOneYearToIsoDate
const prorateHelperBlock = `function calculateProrateDetails(inceptionDateStr, expiryDateStr, rateType = 'Flat', yearDays = 365) {
  const normalizedType = String(rateType || 'Flat').trim().toLowerCase();
  const divisor = Number(yearDays) > 0 ? Number(yearDays) : 365;
  if (normalizedType !== 'prorate') {
    return { rateType: 'Flat', days: divisor, yearDays: divisor, factor: 1 };
  }
  const incMatch = String(inceptionDateStr || '').slice(0, 10).match(/^(\\d{4})-(\\d{2})-(\\d{2})$/);
  const expMatch = String(expiryDateStr || '').slice(0, 10).match(/^(\\d{4})-(\\d{2})-(\\d{2})$/);
  if (!incMatch || !expMatch) {
    return { rateType: 'Prorate', days: divisor, yearDays: divisor, factor: 1 };
  }
  const incUtc = Date.UTC(Number(incMatch[1]), Number(incMatch[2]) - 1, Number(incMatch[3]));
  const expUtc = Date.UTC(Number(expMatch[1]), Number(expMatch[2]) - 1, Number(expMatch[3]));
  if (expUtc < incUtc) {
    return { rateType: 'Prorate', days: 0, yearDays: divisor, factor: 0 };
  }
  const inclusiveDays = Math.round((expUtc - incUtc) / 86400000) + 1;
  return {
    rateType: 'Prorate',
    days: inclusiveDays,
    yearDays: divisor,
    factor: inclusiveDays / divisor,
  };
}

function calculateProrateFactor(inceptionDateStr, expiryDateStr, rateType = 'Flat', yearDays = 365) {
  return calculateProrateDetails(inceptionDateStr, expiryDateStr, rateType, yearDays).factor;
}`;

if (!content.includes('function calculateProrateDetails(')) {
  const helperAnchor = `function detectMainCoverType(labelOrCode) {`;
  if (!content.includes(helperAnchor)) {
    console.error('ERROR: Could not locate detectMainCoverType anchor in frontend/js/app.js');
    process.exit(1);
  }
  content = content.replace(helperAnchor, `${prorateHelperBlock}\n\n${helperAnchor}`);
}

// 2. Replace Rate Type dropdown options: Progressive -> Prorate
const oldDropdown = `<select id="rateType" name="rate_type" class="form-input">
                      <option value="Flat">Flat</option>
                      <option value="Progressive">Progressive</option>
                    </select>`;
const newDropdown = `<select id="rateType" name="rate_type" class="form-input">
                      <option value="Flat">Flat</option>
                      <option value="Prorate">Prorate</option>
                    </select>`;

if (content.includes(oldDropdown)) {
  content = content.replace(oldDropdown, newDropdown);
} else if (!content.includes('<option value="Prorate">Prorate</option>')) {
  console.error('ERROR: Could not locate #rateType dropdown in frontend/js/app.js');
  process.exit(1);
}

// 3. Trigger recalculation when Inception Date, Expiry Date, or Rate Type changes
const oldPeriodeListeners = `  expiryEl.onchange = () => { expiryManual = true; };
  wpcClientEl.onchange = () => { wpcClientManual = true; };
  wpcInsEl.onchange = () => { wpcInsManual = true; };

  periodeEl.onchange = (e) => {
    const incVal = e.target.value;
    if (!incVal) return;
    if (!expiryManual) expiryEl.value = addOneYearToIsoDate(incVal);
    if (!wpcClientManual) wpcClientEl.value = addDaysToIsoDate(incVal, 15);
    if (!wpcInsManual) wpcInsEl.value = addDaysToIsoDate(incVal, 30);
  };`;

const newPeriodeListeners = `  expiryEl.onchange = () => {
    expiryManual = true;
    recalcFromObjectsAndCoverages();
  };
  wpcClientEl.onchange = () => { wpcClientManual = true; };
  wpcInsEl.onchange = () => { wpcInsManual = true; };

  periodeEl.onchange = (e) => {
    const incVal = e.target.value;
    if (!incVal) return;
    if (!expiryManual) expiryEl.value = addOneYearToIsoDate(incVal);
    if (!wpcClientManual) wpcClientEl.value = addDaysToIsoDate(incVal, 15);
    if (!wpcInsManual) wpcInsEl.value = addDaysToIsoDate(incVal, 30);
    recalcFromObjectsAndCoverages();
  };

  const rateTypeEl = document.getElementById('rateType');
  if (rateTypeEl) {
    rateTypeEl.onchange = () => {
      recalcFromObjectsAndCoverages();
    };
  }`;

if (content.includes(oldPeriodeListeners)) {
  content = content.replace(oldPeriodeListeners, newPeriodeListeners);
} else if (!content.includes("const rateTypeEl = document.getElementById('rateType');")) {
  console.error('ERROR: Could not locate periode/expiry listener block in frontend/js/app.js');
  process.exit(1);
}

// 4. Update recalcFromObjectsAndCoverages to apply Flat / Prorate factor
const oldRecalc = `  const recalcFromObjectsAndCoverages = () => {
    const cobId = getCurrentCobId();
    let totalTsi = 0;
    let totalPremiumAllItems = 0;
    let sumRatesAllItems = 0;
    let countRatesAllItems = 0;

    quotObjectRows.forEach((item) => {
      const itemTsi = parseFormattedNumber(item.sum_insured);
      const itemCovs = ensureItemCoverages(item, cobId);
      const itemRateSum = itemCovs.reduce((acc, c) => acc + parseFormattedNumber(c.rate), 0);
      totalTsi += itemTsi;
      totalPremiumAllItems += (itemTsi * itemRateSum) / 100;
      itemCovs.forEach((c) => {
        sumRatesAllItems += parseFormattedNumber(c.rate);
        countRatesAllItems += 1;
      });
    });

    const actObj = quotObjectRows[activeVehicleIdx] || quotObjectRows[0] || {};
    const actTsi = parseFormattedNumber(actObj.sum_insured || 0);
    const actCovs = ensureItemCoverages(actObj, cobId);
    const actRateSum = actCovs.reduce((acc, c) => acc + parseFormattedNumber(c.rate), 0);
    const actPrem = (actTsi * actRateSum) / 100;`;

const newRecalc = `  const recalcFromObjectsAndCoverages = () => {
    const cobId = getCurrentCobId();
    const activeRateType = document.getElementById('rateType')?.value || 'Flat';
    const prorateFactor = calculateProrateFactor(
      document.getElementById('periode')?.value,
      document.getElementById('conversionTo')?.value,
      activeRateType,
      365
    );
    let totalTsi = 0;
    let totalPremiumAllItems = 0;
    let sumRatesAllItems = 0;
    let countRatesAllItems = 0;

    quotObjectRows.forEach((item) => {
      const itemTsi = parseFormattedNumber(item.sum_insured);
      const itemCovs = ensureItemCoverages(item, cobId);
      const itemRateSum = itemCovs.reduce((acc, c) => acc + parseFormattedNumber(c.rate), 0);
      totalTsi += itemTsi;
      totalPremiumAllItems += ((itemTsi * itemRateSum) / 100) * prorateFactor;
      itemCovs.forEach((c) => {
        sumRatesAllItems += parseFormattedNumber(c.rate);
        countRatesAllItems += 1;
      });
    });

    const actObj = quotObjectRows[activeVehicleIdx] || quotObjectRows[0] || {};
    const actTsi = parseFormattedNumber(actObj.sum_insured || 0);
    const actCovs = ensureItemCoverages(actObj, cobId);
    const actRateSum = actCovs.reduce((acc, c) => acc + parseFormattedNumber(c.rate), 0);
    const actPrem = ((actTsi * actRateSum) / 100) * prorateFactor;`;

if (content.includes(oldRecalc)) {
  content = content.replace(oldRecalc, newRecalc);
} else if (!content.includes('const prorateFactor = calculateProrateFactor(')) {
  console.error('ERROR: Could not locate recalcFromObjectsAndCoverages in frontend/js/app.js');
  process.exit(1);
}

// 5. Update Slip live preview (buildQuotationSlipHtml) coverage premium calculation
const oldSlipCov = `    const coverageDetailBlocksHtml = quotObjectRows.map((v, idx) => {
      const itemNo = idx + 1;
      const itemTsi = parseFormattedNumber(v.sum_insured);
      const itemCovs = ensureItemCoverages(v, cobId).filter((c) => c.coverage_opt);
      const rowsHtml = itemCovs.length > 0
        ? itemCovs.map((c) => {
            const covPrem = (itemTsi * parseFormattedNumber(c.rate)) / 100;`;

const newSlipCov = `    const slipRateType = document.getElementById('rateType')?.value || 'Flat';
    const slipProrateFactor = calculateProrateFactor(incDate, expDate, slipRateType, 365);
    const coverageDetailBlocksHtml = quotObjectRows.map((v, idx) => {
      const itemNo = idx + 1;
      const itemTsi = parseFormattedNumber(v.sum_insured);
      const itemCovs = ensureItemCoverages(v, cobId).filter((c) => c.coverage_opt);
      const rowsHtml = itemCovs.length > 0
        ? itemCovs.map((c) => {
            const covPrem = ((itemTsi * parseFormattedNumber(c.rate)) / 100) * slipProrateFactor;`;

if (content.includes(oldSlipCov)) {
  content = content.replace(oldSlipCov, newSlipCov);
} else if (!content.includes('const slipProrateFactor = calculateProrateFactor(')) {
  console.error('ERROR: Could not locate buildQuotationSlipHtml coverage block in frontend/js/app.js');
  process.exit(1);
}

// 6. Update buildFullSlipDocumentHtml coverage premium calculation (for historical / Queries slip)
const oldFullSlipCov = `              const covPrem = c.premium !== undefined && c.premium !== null && String(c.premium).trim() !== ''
                ? parseFormattedNumber(c.premium)
                : (itemTsi * parseFormattedNumber(c.rate)) / 100;`;

const newFullSlipCov = `              const histProrateFactor = calculateProrateFactor(rec.inception_date, rec.expiry_date || rec.conversion_to, rec.rate_type, 365);
              const covPrem = c.premium !== undefined && c.premium !== null && String(c.premium).trim() !== ''
                ? parseFormattedNumber(c.premium)
                : ((itemTsi * parseFormattedNumber(c.rate)) / 100) * histProrateFactor;`;

if (content.includes(oldFullSlipCov)) {
  content = content.replace(oldFullSlipCov, newFullSlipCov);
}

// 7. Update openQuotationFormHistoryModal coverage premium calculation
const oldModalHistCov = `                              const cPrem = c.premium !== undefined && c.premium !== null && String(c.premium).trim() !== ''
                                ? parseFormattedNumber(c.premium)
                                : (parseFormattedNumber(v.sum_insured) * parseFormattedNumber(c.rate)) / 100;`;

const newModalHistCov = `                              const modalProrateFactor = calculateProrateFactor(rec.inception_date, rec.expiry_date || rec.conversion_to, rec.rate_type, 365);
                              const cPrem = c.premium !== undefined && c.premium !== null && String(c.premium).trim() !== ''
                                ? parseFormattedNumber(c.premium)
                                : ((parseFormattedNumber(v.sum_insured) * parseFormattedNumber(c.rate)) / 100) * modalProrateFactor;`;

if (content.includes(oldModalHistCov)) {
  content = content.replace(oldModalHistCov, newModalHistCov);
}

// 8. Normalize legacy rate_type ('Progressive') to 'Flat' on loadQuotationRecordIntoForm
const oldLoadRateType = `    document.getElementById('rateType').value = item.rate_type || 'Flat';`;
const newLoadRateType = `    document.getElementById('rateType').value = String(item.rate_type || '').toLowerCase() === 'prorate' ? 'Prorate' : 'Flat';`;

if (content.includes(oldLoadRateType)) {
  content = content.replace(oldLoadRateType, newLoadRateType);
}

const finalContent = usesCrlf ? content.replace(/\n/g, '\r\n') : content;

const backupPath = `${appJsPath}.bak.v198`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}

fs.writeFileSync(appJsPath, finalContent, 'utf8');

// Immediate verification
const verify = fs.readFileSync(appJsPath, 'utf8');
if (
  !verify.includes('<option value="Prorate">Prorate</option>') ||
  verify.includes('<option value="Progressive">Progressive</option>') ||
  !verify.includes('function calculateProrateDetails(') ||
  !verify.includes('const prorateFactor = calculateProrateFactor(')
) {
  console.error('ERROR: Verification failed after writing frontend/js/app.js');
  process.exit(1);
}

console.log(`SUCCESS: Updated Rate Type (Flat & Prorate, 365 days inclusive) in frontend/js/app.js for v1.98 (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v198).`);
