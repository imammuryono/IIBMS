const test = require('node:test');
const assert = require('node:assert/strict');
const { enforceMakerChecker, requirePermission } = require('../../backend/middleware/rbac');

test('Maker-Checker blocks self-approval with ERR_SELF_APPROVAL_FORBIDDEN', () => {
  assert.throws(
    () => enforceMakerChecker(10, 10),
    (err) => err.statusCode === 403 && err.code === 'ERR_SELF_APPROVAL_FORBIDDEN'
  );
});

test('Maker-Checker allows approval by different user', () => {
  assert.doesNotThrow(() => enforceMakerChecker(10, 25));
});

test('RBAC middleware blocks missing permission with 403', () => {
  const mw = requirePermission('finance.approve');
  const req = { user: { id: 1, permissions: ['uw.create'] } };
  let capturedErr = null;
  mw(req, {}, (err) => { capturedErr = err; });
  assert.equal(capturedErr.statusCode, 403);
  assert.equal(capturedErr.code, 'ERR_FORBIDDEN');
});
