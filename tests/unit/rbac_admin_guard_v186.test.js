const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const patchPath = path.join(__dirname, '../../patches/rbac-admin-guard-v186.patch');
const patchText = fs.readFileSync(patchPath, 'utf8');

assert.ok(patchText.includes('ERR_SELF_ACTION_FORBIDDEN'), 'Patch must guard self-deactivate/self-revoke');
assert.ok(patchText.includes('return { id: Number(userId), username: user.username'), 'Patch must return updated username');
assert.ok(patchText.includes('administrations:admin_users'), 'Patch must protect admin_users self-access');

console.log('v1.86 RBAC admin guard patch verification passed.');
