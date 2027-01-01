const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('Endorsement screen filters closed policies and exposes per-policy endorsement workflows', () => {
  const appPath = path.join(__dirname, '../../frontend/js/app.js');
  const servicePath = path.join(__dirname, '../../backend/modules/underwriting/underwriting.service.js');
  const controllerPath = path.join(__dirname, '../../backend/modules/underwriting/underwriting.controller.js');
  const routePath = path.join(__dirname, '../../backend/modules/underwriting/underwriting.routes.js');
  const appSource = fs.readFileSync(appPath, 'utf8');
  const serviceSource = fs.readFileSync(servicePath, 'utf8');
  const controllerSource = fs.readFileSync(controllerPath, 'utf8');
  const routeSource = fs.readFileSync(routePath, 'utf8');

  const fnStart = appSource.indexOf('async function renderPolicies(container)');
  const fnEnd = appSource.indexOf('async function renderAudit(container)', fnStart);
  const policySlice = appSource.slice(fnStart, fnEnd);

  assert.ok(policySlice.includes("fetchAllQuotationRecords('CLOSED')"), 'All closed quotation pages must be included');
  assert.ok(policySlice.includes("searchId: 'endorsementPolicySearch'"), 'Endorsement table must have policy search');
  assert.ok(policySlice.includes("yearId: 'endorsementPolicyYear'"), 'Endorsement table must filter by year');
  assert.ok(policySlice.includes("marketingId: 'endorsementPolicyMarketing'"), 'Endorsement table must filter by marketing');
  assert.ok(policySlice.includes("agentId: 'endorsementPolicyAgent'"), 'Endorsement table must filter by agent');
  assert.ok(policySlice.includes("typeId: 'endorsementPolicyType'"), 'Endorsement table must filter by type');
  assert.ok(policySlice.includes('No closed policies are available for endorsement.'), 'Endorsement table must only show closed policies');
  assert.ok(policySlice.includes('value="NON_FINANCIAL">Non Financial'), 'Non-Financial endorsement action must exist');
  assert.ok(policySlice.includes('value="FINANCIAL">Financial'), 'Financial endorsement action must exist');
  assert.ok(policySlice.includes('value="CANCELLATION">Cancellation'), 'Cancellation/refund action must exist');
  assert.ok(policySlice.includes('openEndorsementModalV2250(policy, mode'), 'Each policy action must open its matching workflow');
  assert.ok(!policySlice.includes('openRecordOfficialPolicyModalV2260'), 'Quotation-only rows must not show a different policy-recording modal');
  assert.ok(policySlice.includes('!policy.id && !policy.source_quotation_id'), 'Rows without a policy must require a linked closed quotation source');
  assert.ok(appSource.includes('`/underwriting/quotation-records/${policy.source_quotation_id}/endorsements`'), 'Quotation-only rows must save through the atomic source-quotation endpoint');
  assert.ok(routeSource.includes("router.post('/quotation-records/:id/endorsements'"), 'The source quotation endorsement endpoint must be registered');
  assert.ok(controllerSource.includes('createEndorsementFromQuotation('), 'The endpoint must call the source-quotation endorsement service');
  assert.ok(serviceSource.includes('async function createEndorsementFromQuotation('), 'The service must support atomic endorsement creation from a closed quotation');
  assert.ok(appSource.includes('function calcEndorsementPremiumV2250('), 'Financial workflow must calculate premium delta');
  assert.ok(appSource.includes('previous_wording'), 'Non-Financial workflow must capture previous wording');
  assert.ok(appSource.includes('amended_wording'), 'Non-Financial workflow must capture amended wording');
  assert.ok(appSource.includes('name="refund_basis"'), 'Cancellation workflow must capture the refund basis');
  assert.ok(serviceSource.includes('Refund atau pengurangan premi melebihi gross premium polis.'), 'Refund/reduction must not create negative gross premium');
  assert.ok(serviceSource.includes('Jenis endorsement tidak valid'), 'Backend must validate endorsement type');
  assert.ok(serviceSource.includes("'CANCELLED'"), 'Cancellation must update policy status');
});

test('Closed-quotation endorsement creates a separate register without creating or changing the parent policy', async () => {
  const serviceSource = fs.readFileSync(path.join(__dirname, '../../backend/modules/underwriting/underwriting.service.js'), 'utf8');
  const helperStart = serviceSource.indexOf('async function insertPolicyFromClosedQuotation(');
  const helperEnd = serviceSource.indexOf('\nasync function createPolicy(', helperStart);
  assert.ok(helperStart !== -1 && helperEnd !== -1, 'Policy creation from a closed quotation must be reusable in a caller transaction');

  const auditEntries = [];
  let insertParams;
  const helper = vm.runInNewContext(
    `${serviceSource.slice(helperStart, helperEnd)}\ninsertPolicyFromClosedQuotation`,
    {
      AppError: class AppError extends Error {},
      round2: (value) => Number(Number(value || 0).toFixed(2)),
      recordAudit: async (_conn, entry) => auditEntries.push(entry),
    }
  );
  const created = await helper(
    {
      query: async (sql, params) => {
        assert.match(sql, /INSERT INTO policies/);
        insertParams = params;
        return [{ insertId: 77 }];
      },
    },
    1,
    2,
    {
      client_id: 3,
      cob_id: 4,
      currency_code: 'IDR',
      tsi_amount: 5000,
      premium_amount: 900,
      premium_details_json: '{"gross_premium":1000}',
    },
    {
      policy_number: 'POL-77',
      inception_date: '2026-01-01',
      expiry_date: '2026-12-31',
      gross_premium: 950,
    }
  );

  assert.equal(created.id, 77);
  assert.equal(created.policy_number, 'POL-77');
  assert.deepEqual(Array.from(insertParams), [1, 'POL-77', 3, 4, 'IDR', '2026-01-01', '2026-12-31', 5000, 950, 2]);
  assert.equal(auditEntries[0].action, 'CREATE_OFFICIAL_POLICY_FROM_CLOSED_QUOTATION');

  const coreStart = serviceSource.indexOf('async function createEndorsement(companyId, userId, policyId, payload, sourceQuotationId = null)');
  const coreEnd = serviceSource.indexOf('\nasync function createEndorsementFromQuotation(', coreStart);
  const core = serviceSource.slice(coreStart, coreEnd);
  assert.ok(core.includes("LOWER(qr.status) = 'closed' AND LOWER(qr.closing_status) = 'closed'"));
  assert.ok(core.includes('await conn.beginTransaction()') && core.includes('await conn.commit()') && core.includes('await conn.rollback()'));
  assert.ok(!core.includes('insertPolicyFromClosedQuotation('), 'Endorsement creation must not create a policy row from a quotation');
  assert.ok(!core.includes('INSERT INTO policies'), 'Endorsement creation must not create a policy transaction');
  assert.ok(!core.includes('UPDATE quotation_records'), 'The original closed quotation must remain unchanged');
  assert.ok(core.includes('source_quotation_id'), 'The endorsement must retain its closed quotation as the source');
  assert.ok(core.includes('INSERT INTO policy_endorsements'));
  assert.ok(core.includes('INSERT INTO quotation_records'));

  const closeStart = serviceSource.indexOf('async function closeEndorsement(');
  const closeEnd = serviceSource.indexOf('\nasync function uploadDocument(', closeStart);
  const close = serviceSource.slice(closeStart, closeEnd);
  assert.ok(!close.includes('UPDATE policies'), 'Closing an endorsement must leave the parent policy unchanged');
  assert.ok(close.includes('LEFT JOIN policies'), 'Closing must support endorsements without an official policy row');

  const migration = fs.readFileSync(
    path.join(__dirname, '../../database/migrations/036_separate_endorsement_registers.sql'),
    'utf8'
  );
  assert.match(migration, /policy_endorsements MODIFY policy_id BIGINT UNSIGNED NULL/);
  assert.match(migration, /debit_credit_notes MODIFY policy_id BIGINT UNSIGNED NULL/);
});

test('Endorsements remain pending in Quotation Registration until insurer-return closing', () => {
  const appPath = path.join(__dirname, '../../frontend/js/app.js');
  const servicePath = path.join(__dirname, '../../backend/modules/underwriting/underwriting.service.js');
  const quotationServicePath = path.join(__dirname, '../../backend/modules/underwriting/quotation_slip.service.js');
  const migrationPath = path.join(__dirname, '../../database/migrations/035_add_endorsement_registration_lifecycle.sql');
  const appSource = fs.readFileSync(appPath, 'utf8');
  const serviceSource = fs.readFileSync(servicePath, 'utf8');
  const quotationServiceSource = fs.readFileSync(quotationServicePath, 'utf8');
  const migrationSource = fs.readFileSync(migrationPath, 'utf8');

  const createStart = serviceSource.indexOf('async function createEndorsement(');
  const closeStart = serviceSource.indexOf('async function closeEndorsement(', createStart);
  const createEnd = serviceSource.slice(createStart, closeStart);
  const closeEnd = serviceSource.slice(closeStart, serviceSource.indexOf('async function uploadDocument(', closeStart));
  assert.ok(createEnd.includes("'PENDING_INSURER'"), 'Creating an endorsement must leave it pending insurer return');
  assert.ok(createEnd.includes('transaction_type, endorsement_id, created_by')
    && createEnd.includes("'ENDORSEMENT', ?, ?"), 'Creating an endorsement must link its Quotation Registration record');
  assert.ok(!createEnd.includes('UPDATE policies'), 'Creating an endorsement must not change the policy before closing');
  assert.ok(!closeEnd.includes('UPDATE policies'), 'Closing the returned endorsement must leave the parent policy unchanged');
  assert.ok(closeEnd.includes("SET closing_status = 'Closed', status = 'Closed'"), 'Closing must close its registration row');
  assert.ok(appSource.includes('btn-close-endorsement'), 'Quotation Registration must expose the insurer-return close action');
  assert.ok(appSource.includes('isAct && isReOpenQuotationStatus(q)'), 'Re Open endorsements must be protected from deletion until re-closed');
  assert.ok(appSource.includes('printRegisteredEndorsementV2250'), 'Endorsements must remain printable from registration');
  assert.ok(appSource.includes("doc_type: 'ENDORSEMENT'"), 'Endorsement output must use its own signed QR document type');
  assert.ok(migrationSource.includes('transaction_type') && migrationSource.includes('endorsement_id'), 'Migration must distinguish and link endorsement registrations');
  assert.ok(quotationServiceSource.includes("bt === 'ENDORSEMENT'")
    && quotationServiceSource.includes("qr.transaction_type = 'ENDORSEMENT'"), 'Quotation Registration type filter must include endorsements');

  for (const method of ['updateQuotationRecord', 'softDeleteQuotationRecord', 'restoreQuotationRecord']) {
    const start = quotationServiceSource.indexOf(`async function ${method}(`);
    const next = quotationServiceSource.indexOf('\nasync function ', start + 1);
    assert.ok(start !== -1 && next !== -1, `${method} must exist`);
    assert.ok(
      quotationServiceSource.slice(start, next).includes('ERR_ENDORSEMENT_REGISTRATION_LOCKED'),
      `${method} must reject ordinary quotation operations on endorsement registrations`
    );
  }
  const rollbackStart = quotationServiceSource.indexOf('async function rollbackQuotationRecord(');
  const rollbackEnd = quotationServiceSource.indexOf('\nasync function listQuotationBillingNotes(', rollbackStart);
  const rollback = quotationServiceSource.slice(rollbackStart, rollbackEnd);
  const endorsementRollbackStart = quotationServiceSource.indexOf('async function rollbackEndorsementRegistration(');
  const endorsementRollbackEnd = quotationServiceSource.indexOf('\nasync function rollbackQuotationRecord(', endorsementRollbackStart);
  const endorsementRollback = quotationServiceSource.slice(endorsementRollbackStart, endorsementRollbackEnd);
  assert.ok(rollback.includes("existing.transaction_type === 'ENDORSEMENT'") && rollback.includes('rollbackEndorsementRegistration'));
  assert.ok(endorsementRollback.includes("SET status = 'PENDING_INSURER'"));
  assert.ok(!endorsementRollback.includes('INSERT INTO policy_endorsements'), 'Re-open must reuse the existing endorsement register and number');
  assert.ok(endorsementRollback.includes("status = 'Re Open'"));
  assert.ok(endorsementRollback.includes("SET status = 'ROLLED_BACK', outstanding_amount = 0"));
  assert.ok(endorsementRollback.includes('ERR_ENDORSEMENT_SETTLED'));
  assert.ok(!endorsementRollback.includes('UPDATE policies'), 'Rollback must leave the main policy unchanged');
  assert.ok(serviceSource.includes('reopened_policy_values'), 'Re-closing must replace the prior endorsement effect, not stack it');
});

test('Pending endorsement edits use a dedicated update endpoint without closing the endorsement', () => {
  const appSource = fs.readFileSync(path.join(__dirname, '../../frontend/js/app.js'), 'utf8');
  const routeSource = fs.readFileSync(path.join(__dirname, '../../backend/modules/underwriting/underwriting.routes.js'), 'utf8');
  const controllerSource = fs.readFileSync(path.join(__dirname, '../../backend/modules/underwriting/underwriting.controller.js'), 'utf8');
  const serviceSource = fs.readFileSync(path.join(__dirname, '../../backend/modules/underwriting/underwriting.service.js'), 'utf8');
  const updateStart = serviceSource.indexOf('async function updateEndorsement(');
  const updateEnd = serviceSource.indexOf('\nasync function closeEndorsement(', updateStart);
  const updateService = serviceSource.slice(updateStart, updateEnd);
  const editRequest = appSource.match(/if \(isEditMode && editRegistration\?\.endorsement_id\) \{([\s\S]*?)\n      \} else \{/);

  assert.ok(routeSource.includes("router.put('/endorsements/:id', requirePermission('uw.create'), controller.putEndorsement)"));
  assert.ok(controllerSource.includes('uwService.updateEndorsement(req.user.company_id, req.user.id, req.params.id, req.body)'));
  assert.ok(editRequest, 'Edit form must have a separate request path');
  assert.ok(editRequest[1].includes('`/underwriting/endorsements/${editRegistration.endorsement_id}`'));
  assert.ok(!editRequest[1].includes('/master/quotation-records/'), 'Endorsements must not use generic quotation updates');
  assert.ok(updateService.includes("endorsement.status !== 'PENDING_INSURER'"));
  assert.ok(updateService.includes('UPDATE policy_endorsements'));
  assert.ok(updateService.includes('UPDATE quotation_records'));
  assert.ok(!updateService.includes('UPDATE policies'), 'Editing must not apply the endorsement to the policy before closing');
});

test('Endorsement production uses signed premium and sum-insured adjustments rather than parent totals', () => {
  const appSource = fs.readFileSync(path.join(__dirname, '../../frontend/js/app.js'), 'utf8');
  const helperStart = appSource.indexOf('function getProductionPremiumAmount(');
  const helperEnd = appSource.indexOf('\nfunction getProductionSumInsuredAmount(', helperStart);
  const helper = appSource.slice(helperStart, helperEnd);
  const resolveProductionPremium = vm.runInNewContext(`${helper}\ngetProductionPremiumAmount`, {});
  const tsiStart = helperEnd + 1;
  const tsiEnd = appSource.indexOf('\nfunction buildClosedQuotationChartStats(', tsiStart);
  const tsiHelper = appSource.slice(tsiStart, tsiEnd);
  const resolveProductionTsi = vm.runInNewContext(`${tsiHelper}\ngetProductionSumInsuredAmount`, {});

  assert.equal(resolveProductionPremium({
    transaction_type: 'ENDORSEMENT',
    premium_amount: 1200,
    premium_details: { gross_premium: 10000, calculation: { gross_delta: -250 } },
  }), -250);
  assert.equal(resolveProductionPremium({
    transaction_type: 'QUOTATION',
    premium_amount: 850,
    premium_details: { gross_premium: 900 },
  }), 900);
  assert.equal(resolveProductionTsi({
    transaction_type: 'ENDORSEMENT',
    endorsement_details: { policy_snapshot: { sum_insured: 5000 } },
    premium_details: { calculation: { new_sum_insured: 6400 } },
  }), 1400);
});

test('Endorsement print output follows the supplied wording and shared document frame', () => {
  const appSource = fs.readFileSync(path.join(__dirname, '../../frontend/js/app.js'), 'utf8');
  const fnStart = appSource.indexOf('function buildEndorsementPrintHtmlV2250(');
  const fnEnd = appSource.indexOf('\nfunction buildEndorsementRecordFromRegistrationV2250(', fnStart);
  const printFunction = appSource.slice(fnStart, fnEnd);
  const context = {
    window: { location: { origin: 'https://iibms.test' } },
    buildPrintHeaderHtml: () => '<header>Shared header</header>',
    buildPrintFooterHtml: () => '<footer>Shared footer</footer>',
    buildPrintLetterheadPageCss: () => '.print-page-frame{width:100%}',
    buildAuthorizedSignatureQrHtml: (bundle) => `<img alt="signature" src="${bundle?.qr_data_url || ''}">`,
    formatEnglishDecimal: (value) => Number(value || 0).toFixed(2),
    escapeHtml: (value) => String(value || '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[char])),
  };
  const render = vm.runInNewContext(`${printFunction}\nbuildEndorsementPrintHtmlV2250`, context);
  const common = {
    endorsement_no: 'POL-01-END-01',
    policy_number: 'POL-01',
    inception_date: '2025-01-01',
    expiry_date: '2025-12-31',
    effective_date: '2025-04-01',
    issue_date: '2025-04-02',
    description: 'Policy update',
    currency_code: 'IDR',
    details: {
      insured_name: 'Example Insured',
      client_qq: 'Example QQ',
      cob_name: 'Property',
      sub_cob_name: 'Fire',
    },
  };
  const signature = { qr_data_url: 'data:image/svg+xml;base64,signature' };
  const nonFinancial = render({
    ...common,
    type: 'NON_FINANCIAL',
    details: {
      ...common.details,
      change_description: 'correct the address',
      previous_wording: '<script>old</script>',
      amended_wording: 'New address',
    },
  }, signature);
  assert.ok(nonFinancial.includes('Attaching to and forming part of Policy no. POL-01 end no: POL-01-END-01'));
  assert.ok(nonFinancial.includes('Class of Business</th><td class="endorsement-print-colon">:</td><td>Property: Fire</td>'));
  assert.ok(nonFinancial.includes('with effective from 1 Apr 2025, correct the address'));
  assert.ok(nonFinancial.includes('&lt;script&gt;old&lt;/script&gt;'));
  assert.ok(nonFinancial.includes('Shared header') && nonFinancial.includes('Shared footer'));
  assert.ok(nonFinancial.includes('print-letterhead-page-bg') && nonFinancial.includes('signature'));
  assert.ok(!nonFinancial.includes('—'));

  const financial = render({
    ...common,
    type: 'FINANCIAL',
    calculation: { gross_delta: 100, discount_delta: 10, policy_fee: 5, stamp_duty: 2, net_delta: 97 },
    details: {
      ...common.details,
      change_description: 'change the insured limit',
      previous_wording: 'Old limit',
      amended_wording: 'New limit',
      discount_pct: 10,
    },
  }, signature);
  assert.ok(financial.includes('Financial Endorsement (Additional / Return Premium)'));
  assert.ok(financial.includes('Policy Cost') && financial.includes('Stamp Duty'));
  assert.ok(financial.includes('Total Premium Due / (Refundable)'));
  assert.ok(financial.includes('IDR</td><td>97.00</td>'));
  assert.ok(!financial.includes('—'));

  const cancellation = render({
    ...common,
    type: 'CANCELLATION',
    gross_premium: 1200,
    calculation: { gross_delta: -900, discount_delta: -90, net_delta: -810, days_on_risk: 90 },
    details: { ...common.details, refund_basis: 'PRO_RATA', discount_pct: 10 },
  }, signature);
  assert.ok(cancellation.includes('Cancellation Endorsement (Return Premium)'));
  assert.ok(cancellation.includes('Cancellation Effective Date'));
  assert.ok(cancellation.includes('Pro-Rata basis (90 / 365 days)'));
  assert.ok(cancellation.includes('Total Return Premium'));
  assert.ok(cancellation.includes('Jakarta, 2 Apr 2025'));
  assert.ok(!cancellation.includes('—'));
});
