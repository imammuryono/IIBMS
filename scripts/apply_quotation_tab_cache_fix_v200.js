/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.00:
 * 1. Keeps multi-tab form data intact across tab switches (1. Risk <-> 2. Insurance <->
 *    3. Installment <-> 4. Word Quot. <-> 5. Attachment <-> 6. Quot. Client) until Save/Reset.
 *    Prevents accidental implicit Enter-key form submissions inside #quotationForm.
 * 2. On first-time Save Quotation (Create / POST), resets/closes the draft cleanly and
 *    automatically displays Quotation Slip (To Insurer) with fresh saved data.
 * 3. Eliminates stale cache between Quotation form and Quotation Slip / Placing Slip:
 *    - Resets global draft arrays (quotObjectRows, quotInstallmentRows, quotCoinsRows,
 *      quotAttachments) and wording defaults on fresh entry, Reset, Save, and before Edit load.
 *    - Forces live state sync (commitActiveVehicleFormToState + recalcFromObjectsAndCoverages
 *      + recalcInsurance) immediately before building/previewing/printing Slip.
 *    - Fixes Single Insurer resolution so it never falls back to stale quotCoinsRows.
 * 4. Preserves all existing features (Rate Type v1.98, SQL insert fix v1.99, Reports v1.91-v1.97,
 *    Closing/Rollback/DN-CN, Master Data, RBAC) and all existing unit tests untouched.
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

function replaceOrVerify(target, replacement, markerIfAlreadyApplied, label) {
  if (content.includes(markerIfAlreadyApplied)) {
    return;
  }
  if (!content.includes(target)) {
    console.error(`ERROR: Could not locate anchor for [${label}] in frontend/js/app.js`);
    process.exit(1);
  }
  content = content.replace(target, replacement);
}

// 1. Add openSavedQuotationInsurerSlipModal helper right after openQuotationReadOnlyModal
const modalAnchor = `function openQuotationFormHistoryModal(rec) {`;
const savedSlipModalHelper = `function openSavedQuotationInsurerSlipModal(rec) {
  const modal = document.getElementById('modal-container');
  if (!modal || !rec) return;
  const stageMode = 'INSURER_QUOTATION';
  modal.innerHTML = \`
    <div class="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 overflow-y-auto">
      <div class="bg-white rounded-xl max-w-5xl w-full shadow-2xl my-6 overflow-hidden">
        <div class="px-6 py-4 bg-blue-900 text-white flex flex-wrap justify-between items-center gap-2">
          <div>
            <div class="text-[11px] uppercase tracking-wider text-sky-200 font-semibold">Saved Quotation — Quotation Slip (To Insurer)</div>
            <h3 class="text-base font-bold font-mono">\${escapeHtml(rec.reg_no || '-')}</h3>
          </div>
          <button type="button" id="btnCloseSavedInsSlipX" class="text-white/80 hover:text-white text-2xl font-bold leading-none">&times;</button>
        </div>
        <div class="p-4 bg-slate-200 max-h-[76vh] overflow-y-auto">
          <div id="savedInsurerSlipPreview" class="shadow-lg mx-auto">\${buildFullSlipDocumentHtml(rec, stageMode)}</div>
        </div>
        <div class="px-6 py-3.5 bg-slate-50 border-t flex flex-wrap justify-between items-center gap-2">
          <span class="text-[11px] text-slate-500"><i class="fas fa-check-circle text-emerald-600 mr-1"></i>Quotation saved. Default preview: Quotation Slip to Insurer.</span>
          <div class="flex flex-wrap gap-2">
            <button type="button" id="btnPrintSavedInsSlip" class="px-3.5 py-1.5 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg"><i class="fas fa-print mr-1"></i>Print Quotation Slip</button>
            <button type="button" id="btnCloseSavedInsSlip" class="px-3.5 py-1.5 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-100 rounded-lg">Close</button>
          </div>
        </div>
      </div>
    </div>
  \`;
  const closeModal = () => { modal.innerHTML = ''; };
  document.getElementById('btnCloseSavedInsSlip').onclick = closeModal;
  document.getElementById('btnCloseSavedInsSlipX').onclick = closeModal;
  document.getElementById('btnPrintSavedInsSlip').onclick = () => openHistoricalSlipWindow(rec, stageMode);
}

`;

replaceOrVerify(
  modalAnchor,
  `${savedSlipModalHelper}${modalAnchor}`,
  'function openSavedQuotationInsurerSlipModal(rec) {',
  'openSavedQuotationInsurerSlipModal'
);

// 2. Add createFreshQuotationObjectRow & resetAllQuotationDraftState right after let quotAttachments = [];
const stateAnchor = `let quotCoinsRows = [];
let quotAttachments = [];`;

const stateReplacement = `let quotCoinsRows = [];
let quotAttachments = [];

function createFreshQuotationObjectRow() {
  return {
    object_key: 'MOTOR_DTL_1',
    unit_desc: '',
    plate_number: '',
    chassis_number: '',
    engine_number: '',
    manufacture_year: '',
    brand_name: '',
    model_name: '',
    type_name: '',
    series_name: '',
    sub_series_name: '',
    color: '',
    usage_type: 'COMMERCIAL',
    region_code: 'REGION_2',
    inspection_notes: '',
    qty: 1,
    sum_insured: '',
    coverages: [],
  };
}

function resetAllQuotationDraftState() {
  quotObjectRows = [createFreshQuotationObjectRow()];
  quotInstallmentRows = [{ label: 'Installment 100% premium', due_date: '', amount: 0 }];
  quotCoinsRows = [];
  quotAttachments = [];
}`;

replaceOrVerify(
  stateAnchor,
  stateReplacement,
  'function resetAllQuotationDraftState()',
  'resetAllQuotationDraftState'
);

// 3. Reset draft state cleanly at the start of renderTxnRegistrationQuotationView (prevents stale cache across views)
const renderStartAnchor = `async function renderTxnRegistrationQuotationView(container) {
  const [{ data: rows, meta }, lookupsRes] = await Promise.all([`;

const renderStartReplacement = `async function renderTxnRegistrationQuotationView(container) {
  resetAllQuotationDraftState();
  const [{ data: rows, meta }, lookupsRes] = await Promise.all([`;

replaceOrVerify(
  renderStartAnchor,
  renderStartReplacement,
  'async function renderTxnRegistrationQuotationView(container) {\n  resetAllQuotationDraftState();',
  'resetAllQuotationDraftState on render start'
);

// 4. Capture default wording values & prevent implicit Enter-key submit inside #quotationForm
const initVarsAnchor = `  let activeVehicleIdx = 0;
  let expiryManual = false;
  let wpcClientManual = false;
  let wpcInsManual = false;
  let installmentManualEdited = false;`;

const initVarsReplacement = `  let activeVehicleIdx = 0;
  let expiryManual = false;
  let wpcClientManual = false;
  let wpcInsManual = false;
  let installmentManualEdited = false;

  const defaultWordingValues = {
    territorial: document.getElementById('wqTerritorial')?.value || '',
    exclude_perils: document.getElementById('wqExcludePerils')?.value || '',
    extended_coverage: document.getElementById('wqExtendedCoverage')?.value || '',
    deductible: document.getElementById('wqDeductible')?.value || '',
    additional_clauses: document.getElementById('wqAdditionalClauses')?.value || '',
  };

  // Prevent accidental implicit form submit when pressing Enter on inputs across tabs
  const quotFormEl = document.getElementById('quotationForm');
  if (quotFormEl) {
    quotFormEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target && e.target.tagName === 'INPUT') {
        e.preventDefault();
      }
    });
  }`;

replaceOrVerify(
  initVarsAnchor,
  initVarsReplacement,
  'const defaultWordingValues = {',
  'defaultWordingValues & Enter-key guard'
);

// 5. Fix activeInsurerFromTab in buildQuotationSlipHtml so Single Insurer NEVER falls back to stale quotCoinsRows
//    and force live recalculation right at the start of buildQuotationSlipHtml
const buildSlipStartAnchor = `  const buildQuotationSlipHtml = (overrideStage = null) => {
    commitActiveVehicleFormToState();`;

const buildSlipStartReplacement = `  const buildQuotationSlipHtml = (overrideStage = null) => {
    commitActiveVehicleFormToState();
    recalcFromObjectsAndCoverages();
    recalcInsurance();`;

replaceOrVerify(
  buildSlipStartAnchor,
  buildSlipStartReplacement,
  '  const buildQuotationSlipHtml = (overrideStage = null) => {\n    commitActiveVehicleFormToState();\n    recalcFromObjectsAndCoverages();',
  'live recalc in buildQuotationSlipHtml'
);

const oldActiveInsurerBlock = `    const activeInsurerFromTab = (() => {
      if (document.getElementById('coInsurance')?.value !== 'Yes') {
        const singleOpt = document.getElementById('insCompanySingle')?.selectedOptions?.[0];
        if (singleOpt?.value) {
          const singleName = String(singleOpt.textContent || '').trim();
          if (singleName && singleName !== '-- Select Company --') return singleName;
        }
      }
      if (typeof quotCoinsRows !== 'undefined' && Array.isArray(quotCoinsRows) && quotCoinsRows.length > 0) {
        const leader = quotCoinsRows[0] || {};
        const foundLeader = allInsurers.find((ins) => String(ins.id) === String(leader.insurer_id));
        const leaderName = String(foundLeader?.name || leader.insurer_name || '').trim();
        if (leaderName) return leaderName;
      }
      const insSelects = Array.from(document.querySelectorAll('#insuranceTableBody select, [data-insurer-select], #quotInsuranceBody select, select[name="insurer_id"], select[id^="insurer"]'));
      for (const sel of insSelects) {
        const opt = sel.selectedOptions && sel.selectedOptions[0];
        if (opt && opt.value) {
          const txt = String(opt.textContent || '').replace(/^[A-Z0-9-]+\\s+—\\s+/, '').trim();
          if (txt && txt !== '-- Select --') return txt;
        }
      }
      if (typeof quotInsurerRows !== 'undefined' && Array.isArray(quotInsurerRows) && quotInsurerRows.length > 0) {
        const r = quotInsurerRows[0] || {};
        const nm = String(r.insurance_name || r.insurer_name || r.name || '').trim();
        if (nm) return nm;
      }
      return '';
    })();`;

const newActiveInsurerBlock = `    const activeInsurerFromTab = (() => {
      const isCoIns = document.getElementById('coInsurance')?.value === 'Yes';
      if (!isCoIns) {
        const singleOpt = document.getElementById('insCompanySingle')?.selectedOptions?.[0];
        if (singleOpt?.value) {
          const singleName = String(singleOpt.textContent || '').trim();
          if (singleName && singleName !== '-- Select Company --') return singleName;
        }
        return '';
      }
      if (Array.isArray(quotCoinsRows) && quotCoinsRows.length > 0) {
        const leader = quotCoinsRows[0] || {};
        const foundLeader = allInsurers.find((ins) => String(ins.id) === String(leader.insurer_id));
        const leaderName = String(foundLeader?.name || leader.insurer_name || '').trim();
        if (leaderName) return leaderName;
      }
      return '';
    })();`;

replaceOrVerify(
  oldActiveInsurerBlock,
  newActiveInsurerBlock,
  "const isCoIns = document.getElementById('coInsurance')?.value === 'Yes';",
  'activeInsurerFromTab strict single vs coinsurance'
);

// 6. Strengthen activateTab so switching tabs commits state & preserves Risk tab display cleanly
const oldActivateTab = `  const activateTab = (tabId) => {
    document.querySelectorAll('.quot-tab-panel').forEach((p) => p.classList.add('hidden'));
    const target = document.getElementById(tabId);
    if (target) target.classList.remove('hidden');

    document.querySelectorAll('.tab-item').forEach((btn) => {
      if (btn.classList.contains('delete')) {
        btn.className = 'tab-item delete px-3.5 py-2 rounded-lg text-xs font-semibold bg-red-50 text-red-700 hover:bg-red-100';
      } else {
        btn.className = 'tab-item px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-blue-50';
      }
    });

    const activeBtn = document.querySelector(\`.tab-item[data-tab="\${tabId}"]\`);
    if (activeBtn) {
      activeBtn.className = 'tab-item active px-3.5 py-2 rounded-lg text-xs font-bold bg-blue-700 text-white';
    }
    if (tabId === 'tab-quotclient') {
      renderSlipPreviewFresh();
    }
  };`;

const newActivateTab = `  const activateTab = (tabId) => {
    commitActiveVehicleFormToState();
    document.querySelectorAll('.quot-tab-panel').forEach((p) => p.classList.add('hidden'));
    const target = document.getElementById(tabId);
    if (target) target.classList.remove('hidden');

    document.querySelectorAll('.tab-item').forEach((btn) => {
      if (btn.classList.contains('delete')) {
        btn.className = 'tab-item delete px-3.5 py-2 rounded-lg text-xs font-semibold bg-red-50 text-red-700 hover:bg-red-100';
      } else {
        btn.className = 'tab-item px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-blue-50';
      }
    });

    const activeBtn = document.querySelector(\`.tab-item[data-tab="\${tabId}"]\`);
    if (activeBtn) {
      activeBtn.className = 'tab-item active px-3.5 py-2 rounded-lg text-xs font-bold bg-blue-700 text-white';
    }
    if (tabId === 'tab-risk') {
      updateMotorVehicleDetailForm();
      bindMotorFieldListeners();
      renderInsuredObjects();
      renderCoverageBreakdown();
      recalcFromObjectsAndCoverages();
    } else if (tabId === 'tab-insurance') {
      recalcInsurance();
    } else if (tabId === 'tab-installment') {
      renderInstallmentRows();
    } else if (tabId === 'tab-attachment') {
      renderAttachmentsList();
    } else if (tabId === 'tab-quotclient') {
      renderSlipPreviewFresh();
    }
  };`;

replaceOrVerify(
  oldActivateTab,
  newActivateTab,
  "    if (tabId === 'tab-risk') {\n      updateMotorVehicleDetailForm();",
  'activateTab state preservation'
);

// 7. On Save Quotation (first-time Create / POST): reset draft cleanly and display Quotation Slip to Insurer
const oldSaveBlock = `    try {
      let closedRegNo = null;
      let closedBillingNotes = null;
      if (editId) {
        const res = await apiRequest(\`/master/quotation-records/\${editId}\`, { method: 'PUT', body: JSON.stringify(payload) });
        const bn = res.data?.billing_notes;
        if (bn?.DEBIT_NOTE && bn?.CREDIT_NOTE) {
          closedRegNo = res.data?.reg_no || payload.reg_no;
          closedBillingNotes = bn;
          showToast(\`Quotation closed as production. Issued DN: \${bn.DEBIT_NOTE.note_number} & CN: \${bn.CREDIT_NOTE.note_number}.\`);
        } else {
          showToast('Quotation updated successfully.');
        }
      } else {
        const res = await apiRequest('/master/quotation-records', { method: 'POST', body: JSON.stringify(payload) });
        const bn = res.data?.billing_notes;
        if (bn?.DEBIT_NOTE && bn?.CREDIT_NOTE) {
          closedRegNo = res.data?.reg_no || payload.reg_no;
          closedBillingNotes = bn;
          showToast(\`Quotation closed (\${res.data.reg_no}). Issued DN: \${bn.DEBIT_NOTE.note_number} & CN: \${bn.CREDIT_NOTE.note_number}.\`);
        } else {
          showToast(\`Quotation saved successfully (\${res.data.reg_no}).\`);
        }
      }
      await renderTxnRegistrationQuotationView(container);
      if (closedBillingNotes) {
        openClosingPrintModal(closedRegNo, closedBillingNotes);
      }
    } catch (err) {`;

const newSaveBlock = `    try {
      let closedRegNo = null;
      let closedBillingNotes = null;
      let createdRecordForInsurerSlip = null;
      const clientOptSaved = document.getElementById('client')?.selectedOptions?.[0];
      const clientNameSaved = clientOptSaved && clientOptSaved.value
        ? clientOptSaved.textContent.replace(/^CUS-\\d+\\s+—\\s+/, '')
        : '';
      const cobNameSaved = document.getElementById('cobName')?.value || '';
      const cobCodeSaved = document.getElementById('cob')?.selectedOptions?.[0]?.dataset?.code || '';

      if (editId) {
        const res = await apiRequest(\`/master/quotation-records/\${editId}\`, { method: 'PUT', body: JSON.stringify(payload) });
        const bn = res.data?.billing_notes;
        if (bn?.DEBIT_NOTE && bn?.CREDIT_NOTE) {
          closedRegNo = res.data?.reg_no || payload.reg_no;
          closedBillingNotes = bn;
          showToast(\`Quotation closed as production. Issued DN: \${bn.DEBIT_NOTE.note_number} & CN: \${bn.CREDIT_NOTE.note_number}.\`);
        } else {
          showToast('Quotation updated successfully.');
        }
      } else {
        const res = await apiRequest('/master/quotation-records', { method: 'POST', body: JSON.stringify(payload) });
        const bn = res.data?.billing_notes;
        if (bn?.DEBIT_NOTE && bn?.CREDIT_NOTE) {
          closedRegNo = res.data?.reg_no || payload.reg_no;
          closedBillingNotes = bn;
          showToast(\`Quotation closed (\${res.data.reg_no}). Issued DN: \${bn.DEBIT_NOTE.note_number} & CN: \${bn.CREDIT_NOTE.note_number}.\`);
        } else {
          showToast(\`Quotation saved successfully (\${res.data.reg_no}).\`);
          createdRecordForInsurerSlip = {
            ...(res.data || {}),
            reg_no: res.data?.reg_no || payload.reg_no,
            cob_code: res.data?.cob_code || cobCodeSaved,
            cob_name: res.data?.cob_name || cobNameSaved,
            client_name: res.data?.client_name || clientNameSaved,
            client_qq: payload.client_qq,
            address: payload.address,
            currency_code: payload.currency,
            inception_date: payload.periode,
            expiry_date: payload.conversion_to,
            effective_date: payload.effective_date,
            rate_pct: payload.rate,
            rate_type: payload.rate_type,
            tsi_amount: payload.tsi_num,
            premium_amount: payload.premium_num,
            risk_type: payload.risk_type,
            vehicle_breakdown: payload.vehicle_breakdown,
            coverage_breakdown: payload.coverage_breakdown,
            insurers: payload.insurers,
            premium_details: payload.premium_details,
            wording_clauses: payload.wording_clauses,
          };
        }
      }
      resetAllQuotationDraftState();
      await renderTxnRegistrationQuotationView(container);
      if (closedBillingNotes) {
        openClosingPrintModal(closedRegNo, closedBillingNotes);
      } else if (createdRecordForInsurerSlip) {
        openSavedQuotationInsurerSlipModal(createdRecordForInsurerSlip);
      }
    } catch (err) {`;

replaceOrVerify(
  oldSaveBlock,
  newSaveBlock,
  'let createdRecordForInsurerSlip = null;',
  'first-time save displays Quotation Slip to Insurer'
);

// 8. Reset stale state inside loadQuotationRecordIntoForm before loading record
const oldLoadObjects = `    const legacyCovs = Array.isArray(item.coverage_breakdown) ? item.coverage_breakdown : [];
    if (Array.isArray(item.vehicle_breakdown) && item.vehicle_breakdown.length > 0) {
      quotObjectRows = item.vehicle_breakdown.map((v, idx) => {
        const itemSpecificCovs = Array.isArray(v.coverages) && v.coverages.length > 0
          ? v.coverages
          : legacyCovs.filter((c) => Number(c.item_index ?? 0) === idx);
        return {
          ...v,
          qty: 1,
          sum_insured: Number(v.sum_insured || 0) > 0 ? Number(v.sum_insured) : '',
          coverages: itemSpecificCovs.length > 0 ? itemSpecificCovs : makeDefaultCoverageRowForCob(item.cob_id),
        };
      });
    }`;

const newLoadObjects = `    const legacyCovs = Array.isArray(item.coverage_breakdown) ? item.coverage_breakdown : [];
    if (Array.isArray(item.vehicle_breakdown) && item.vehicle_breakdown.length > 0) {
      quotObjectRows = item.vehicle_breakdown.map((v, idx) => {
        const itemSpecificCovs = Array.isArray(v.coverages) && v.coverages.length > 0
          ? v.coverages
          : legacyCovs.filter((c) => Number(c.item_index ?? 0) === idx);
        return {
          ...v,
          qty: 1,
          sum_insured: Number(v.sum_insured || 0) > 0 ? Number(v.sum_insured) : '',
          coverages: itemSpecificCovs.length > 0 ? itemSpecificCovs : makeDefaultCoverageRowForCob(item.cob_id),
        };
      });
    } else {
      const freshObj = createFreshQuotationObjectRow();
      freshObj.coverages = makeDefaultCoverageRowForCob(item.cob_id);
      quotObjectRows = [freshObj];
    }`;

replaceOrVerify(
  oldLoadObjects,
  newLoadObjects,
  'const freshObj = createFreshQuotationObjectRow();',
  'reset quotObjectRows when loading empty record'
);

const oldLoadInst = `    if (Array.isArray(item.installments) && item.installments.length > 0) {
      quotInstallmentRows = item.installments.map((r) => ({
        label: r.label || '',
        due_date: r.due_date || '',
        amount: parseFormattedNumber(r.amount),
      }));
      renderInstallmentRows();
    }`;

const newLoadInst = `    if (Array.isArray(item.installments) && item.installments.length > 0) {
      quotInstallmentRows = item.installments.map((r) => ({
        label: r.label || '',
        due_date: r.due_date || '',
        amount: parseFormattedNumber(r.amount),
      }));
    } else {
      quotInstallmentRows = [{ label: 'Installment 100% premium', due_date: '', amount: Number(item.premium_amount || 0) }];
    }
    renderInstallmentRows();
    quotAttachments = Array.isArray(item.attachments) ? item.attachments.map((a) => ({ ...a })) : [];
    renderAttachmentsList();`;

replaceOrVerify(
  oldLoadInst,
  newLoadInst,
  'quotAttachments = Array.isArray(item.attachments) ? item.attachments.map((a) => ({ ...a })) : [];',
  'reset installments & attachments on load'
);

const oldLoadSingleIns = `    } else {
      document.getElementById('multiInsuranceSection').classList.add('hidden');`;

const newLoadSingleIns = `    } else {
      quotCoinsRows = [];
      document.getElementById('multiInsuranceSection').classList.add('hidden');`;

replaceOrVerify(
  oldLoadSingleIns,
  newLoadSingleIns,
  "    } else {\n      quotCoinsRows = [];\n      document.getElementById('multiInsuranceSection').classList.add('hidden');",
  'clear quotCoinsRows for single insurer on load'
);

const oldLoadWording = `    if (wc.territorial) document.getElementById('wqTerritorial').value = wc.territorial;
    if (wc.exclude_perils) document.getElementById('wqExcludePerils').value = wc.exclude_perils;
    if (wc.extended_coverage) document.getElementById('wqExtendedCoverage').value = wc.extended_coverage;
    if (wc.deductible) document.getElementById('wqDeductible').value = wc.deductible;
    if (wc.additional_clauses) document.getElementById('wqAdditionalClauses').value = wc.additional_clauses;`;

const newLoadWording = `    document.getElementById('wqTerritorial').value = wc.territorial || defaultWordingValues.territorial;
    document.getElementById('wqExcludePerils').value = wc.exclude_perils || defaultWordingValues.exclude_perils;
    document.getElementById('wqExtendedCoverage').value = wc.extended_coverage || defaultWordingValues.extended_coverage;
    document.getElementById('wqDeductible').value = wc.deductible || defaultWordingValues.deductible;
    document.getElementById('wqAdditionalClauses').value = wc.additional_clauses || defaultWordingValues.additional_clauses;`;

replaceOrVerify(
  oldLoadWording,
  newLoadWording,
  "document.getElementById('wqTerritorial').value = wc.territorial || defaultWordingValues.territorial;",
  'overwrite wording fields with defaults on load'
);

// 9. Ensure resetQuotationStateAndView calls resetAllQuotationDraftState()
const oldResetFn = `  const resetQuotationStateAndView = () => {
    installmentManualEdited = false;
    quotInstallmentRows = [{ label: 'Installment 100% premium', due_date: '', amount: 0 }];
    quotObjectRows = [{
      object_key: '',
      unit_desc: '',
      qty: 1,
      sum_insured: '',
      plate_number: '',
      chassis_number: '',
      engine_number: '',
      manufacture_year: '',
      brand_name: '',
      model_name: '',
      type_name: '',
      series_name: '',
      sub_series_name: '',
      color: '',
      usage_type: 'COMMERCIAL',
      region_code: 'REGION_2',
      inspection_notes: '',
      coverages: [],
    }];
    renderTxnRegistrationQuotationView(container);
  };`;

const newResetFn = `  const resetQuotationStateAndView = () => {
    installmentManualEdited = false;
    resetAllQuotationDraftState();
    renderTxnRegistrationQuotationView(container);
  };`;

replaceOrVerify(
  oldResetFn,
  newResetFn,
  '  const resetQuotationStateAndView = () => {\n    installmentManualEdited = false;\n    resetAllQuotationDraftState();',
  'resetQuotationStateAndView uses resetAllQuotationDraftState'
);

const finalContent = usesCrlf ? content.replace(/\n/g, '\r\n') : content;

const backupPath = `${appJsPath}.bak.v200`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, original, 'utf8');
}

fs.writeFileSync(appJsPath, finalContent, 'utf8');

const verify = fs.readFileSync(appJsPath, 'utf8');
const requiredMarkers = [
  'function openSavedQuotationInsurerSlipModal(rec) {',
  'function resetAllQuotationDraftState()',
  'const defaultWordingValues = {',
  "const isCoIns = document.getElementById('coInsurance')?.value === 'Yes';",
  'let createdRecordForInsurerSlip = null;',
  "if (tabId === 'tab-risk') {",
];
for (const m of requiredMarkers) {
  if (!verify.includes(m)) {
    console.error('ERROR: Verification failed for marker:', m);
    process.exit(1);
  }
}

console.log(`SUCCESS: Applied Quotation Multi-Tab Persistence & Anti-Stale-Cache Slip Fix (v2.00) in frontend/js/app.js (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v200).`);
