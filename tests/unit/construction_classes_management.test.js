const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Construction Classes has a complete management form and CRUD routes', () => {
  const appSource = fs.readFileSync(path.join(__dirname, '../../frontend/js/app.js'), 'utf8');
  const routeSource = fs.readFileSync(path.join(__dirname, '../../backend/modules/master/master.routes.js'), 'utf8');
  const controllerSource = fs.readFileSync(path.join(__dirname, '../../backend/modules/master/master.controller.js'), 'utf8');
  const serviceSource = fs.readFileSync(path.join(__dirname, '../../backend/modules/master/master.service.js'), 'utf8');

  assert.ok(appSource.includes('id="constructionClassForm"'), 'Construction Class form must exist');
  assert.ok(appSource.includes('id="ccCode"'), 'Construction Class code field must exist');
  assert.ok(appSource.includes('id="ccName"'), 'Construction Class name field must exist');
  assert.ok(appSource.includes('id="ccDescription"'), 'Construction Class description field must exist');
  assert.ok(appSource.includes('btn-edit-cc'), 'Construction Class table must support Edit');
  assert.ok(appSource.includes('btn-del-cc'), 'Construction Class table must support soft delete');
  assert.ok(appSource.includes('btn-restore-cc'), 'Construction Class table must support restore');
  assert.ok(appSource.includes('<th class="py-3 px-4 w-16 text-center'), 'Construction Class table must include No.');

  assert.ok(routeSource.includes("router.get('/construction-classes'"), 'Construction Class list route must exist');
  assert.ok(routeSource.includes("router.post('/construction-classes'"), 'Construction Class create route must exist');
  assert.ok(routeSource.includes("router.put('/construction-classes/:id'"), 'Construction Class update route must exist');
  assert.ok(routeSource.includes("router.patch('/construction-classes/:id/soft-delete'"), 'Construction Class soft-delete route must exist');
  assert.ok(routeSource.includes("router.patch('/construction-classes/:id/restore'"), 'Construction Class restore route must exist');

  assert.ok(controllerSource.includes('getConstructionClasses'), 'Construction Class controller exports must be connected');
  assert.ok(serviceSource.includes('validateConstructionClassPayload'), 'Construction Class payload validation must exist');
  assert.ok(serviceSource.includes('createConstructionClass'), 'Construction Class create service must exist');
  assert.ok(serviceSource.includes('updateConstructionClass'), 'Construction Class update service must exist');
  assert.ok(serviceSource.includes('softDeleteConstructionClass'), 'Construction Class soft-delete service must exist');
  assert.ok(serviceSource.includes('restoreConstructionClass'), 'Construction Class restore service must exist');
});
