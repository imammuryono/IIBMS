const express = require('express');
const { authenticate } = require('../../middleware/auth');
const { requirePermission } = require('../../middleware/rbac');
const { uploadMiddleware } = require('../../config/upload');
const controller = require('./underwriting.controller');

const router = express.Router();
router.use(authenticate);

router.get('/dashboard', requirePermission('master.view'), controller.dashboard);
router.get('/risks', requirePermission('master.view'), controller.getRisks);
router.get('/risks/:id', requirePermission('master.view'), controller.getRiskById);
router.post('/risks/motor', requirePermission('uw.create'), controller.postMotorRisk);
router.post('/risks/property', requirePermission('uw.create'), controller.postPropertyRisk);

router.get('/quotations', requirePermission('master.view'), controller.getQuotations);
router.post('/quotations', requirePermission('uw.create'), controller.postQuotation);
router.post('/quotations/:id/approve', requirePermission('uw.approve'), controller.approveQuotation);

router.get('/placements', requirePermission('master.view'), controller.getPlacements);
router.post('/placements', requirePermission('uw.create'), controller.postPlacement);
router.post('/placements/:id/approve', requirePermission('uw.approve'), controller.approvePlacement);

router.get('/policies', requirePermission('master.view'), controller.getPolicies);
router.post('/policies', requirePermission('uw.create'), controller.postPolicy);
router.post('/policies/:id/endorsements', requirePermission('uw.create'), controller.postEndorsement);
router.post('/quotation-records/:id/endorsements', requirePermission('uw.create'), controller.postQuotationEndorsement);
router.put('/endorsements/:id', requirePermission('uw.create'), controller.putEndorsement);
router.post('/endorsements/:id/close', requirePermission('uw.create'), controller.postCloseEndorsement);

router.post('/documents/upload', requirePermission('uw.create'), uploadMiddleware.single('file'), controller.uploadDocument);
router.get('/documents/:id/download', requirePermission('master.view'), controller.downloadDocument);

module.exports = router;
