const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const qsService = require('../../backend/modules/underwriting/quotation_slip.service');

test('Migration 027 adds print_count and rollback columns to quotation_billing_notes', () => {
  const migPath = path.join(__dirname, '../../database/migrations/027_extend_billing_notes_reprint_rollback.sql');
  const sql = fs.readFileSync(migPath, 'utf8');
  assert.ok(sql.includes('print_count'));
  assert.ok(sql.includes('rolled_back_at'));
  assert.ok(sql.includes('rollback_reason'));
});

test('quotation_slip.service exports recordBillingNotePrint and rolls back DN/CN on rollbackQuotationRecord', () => {
  assert.equal(typeof qsService.recordBillingNotePrint, 'function');
  const svcPath = path.join(__dirname, '../../backend/modules/underwriting/quotation_slip.service.js');
  const code = fs.readFileSync(svcPath, 'utf8');
  assert.ok(code.includes("SET status = 'ROLLED_BACK'"));
  assert.ok(code.includes('ROLLBACK_DEBIT_CREDIT_NOTES'));
  assert.ok(code.includes('REPRINT_DEBIT_NOTE'));
});

test('master.routes exposes POST /quotation-billing-notes/:id/print', () => {
  const routesPath = path.join(__dirname, '../../backend/modules/master/master.routes.js');
  const code = fs.readFileSync(routesPath, 'utf8');
  assert.ok(code.includes("router.post('/quotation-billing-notes/:id/print'"));
});

test('frontend app.js includes closing DN/CN print modal, REPRINT remark, and Queries slip history buttons', () => {
  const appPath = path.join(__dirname, '../../frontend/js/app.js');
  const code = fs.readFileSync(appPath, 'utf8');
  assert.ok(code.includes('function openClosingPrintModal'));
  assert.ok(code.includes('REMARK: REPRINT #'));
  assert.ok(code.includes('btn-hist-qslip'));
  assert.ok(code.includes('btn-hist-pslip'));
});
