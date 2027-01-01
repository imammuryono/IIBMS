const { buildDocumentSignatureBundle, verifyDocumentSignature } = require('../../utils/document_security');
const quotationSlipService = require('../underwriting/quotation_slip.service');
const express = require('express');
const { authenticate } = require('../../middleware/auth');
const { requirePermission } = require('../../middleware/rbac');
const controller = require('./master.controller');

const router = express.Router();
router.use(authenticate);

router.get('/lookups', requirePermission('master.view'), controller.lookups);

// Company Profile (Company Management)
router.get('/companies', requirePermission('master.view'), controller.getCompanies);
router.post('/companies', requirePermission('master.manage'), controller.postCompany);
router.put('/companies/:id', requirePermission('master.manage'), controller.putCompany);
router.patch('/companies/:id/soft-delete', requirePermission('master.manage'), controller.deleteCompany);
router.patch('/companies/:id/restore', requirePermission('master.manage'), controller.restoreCompany);

// Partners and Customers
router.get('/customers', requirePermission('master.view'), controller.getCustomers);
router.post('/customers', requirePermission('master.manage'), controller.postCustomer);
router.put('/customers/:id', requirePermission('master.manage'), controller.putCustomer);
router.patch('/customers/:id/soft-delete', requirePermission('master.manage'), controller.deleteCustomer);
router.patch('/customers/:id/restore', requirePermission('master.manage'), controller.restoreCustomer);

// Insurance Companies
router.get('/insurers', requirePermission('master.view'), controller.getInsurers);
router.post('/insurers', requirePermission('master.manage'), controller.postInsurer);
router.put('/insurers/:id', requirePermission('master.manage'), controller.putInsurer);


// Line of Business (lines_of_business)
router.get('/lines-of-business', requirePermission('master.view'), controller.getLinesOfBusiness);
router.post('/lines-of-business', requirePermission('master.manage'), controller.postLineOfBusiness);
router.put('/lines-of-business/:id', requirePermission('master.manage'), controller.putLineOfBusiness);
router.patch('/lines-of-business/:id/soft-delete', requirePermission('master.manage'), controller.deleteLineOfBusiness);
router.patch('/lines-of-business/:id/restore', requirePermission('master.manage'), controller.restoreLineOfBusiness);


// Class of Business (Locked Parent COB) & Sub COB Management
router.get('/sub-cobs', requirePermission('master.view'), controller.getSubCobs);
router.get('/sub-cobs/next-code/:lobId', requirePermission('master.view'), controller.getNextSubCobCodePreview);
router.post('/sub-cobs', requirePermission('master.manage'), controller.postSubCob);
router.put('/sub-cobs/:id', requirePermission('master.manage'), controller.putSubCob);
router.patch('/sub-cobs/:id/soft-delete', requirePermission('master.manage'), controller.deleteSubCob);
router.patch('/sub-cobs/:id/restore', requirePermission('master.manage'), controller.restoreSubCob);


// Vehicle Brands, Models & Types (Model Risk Management)
router.get('/vehicle-models', requirePermission('master.view'), controller.getVehicleModels);
router.post('/vehicle-models', requirePermission('master.manage'), controller.postVehicleModel);
router.put('/vehicle-models/:id', requirePermission('master.manage'), controller.putVehicleModel);
router.patch('/vehicle-models/:id/soft-delete', requirePermission('master.manage'), controller.deleteVehicleModel);
router.patch('/vehicle-models/:id/restore', requirePermission('master.manage'), controller.restoreVehicleModel);


// Currency Management
router.get('/currencies', requirePermission('master.view'), controller.getCurrencies);
router.post('/currencies', requirePermission('master.manage'), controller.postCurrency);
router.put('/currencies/:code', requirePermission('master.manage'), controller.putCurrency);
router.patch('/currencies/:code/soft-delete', requirePermission('master.manage'), controller.deleteCurrency);
router.patch('/currencies/:code/restore', requirePermission('master.manage'), controller.restoreCurrency);






// Production Target Management
router.get('/production-targets', requirePermission('master.view'), controller.getProductionTargets);
router.post('/production-targets', requirePermission('master.manage'), controller.postProductionTarget);
router.put('/production-targets/:id', requirePermission('master.manage'), controller.putProductionTarget);
router.patch('/production-targets/:id/soft-delete', requirePermission('master.manage'), controller.deleteProductionTarget);
router.patch('/production-targets/:id/restore', requirePermission('master.manage'), controller.restoreProductionTarget);

// Commission Management
router.get('/commissions', requirePermission('master.view'), controller.getCommissions);
router.post('/commissions', requirePermission('master.manage'), controller.postCommission);
router.put('/commissions/:id', requirePermission('master.manage'), controller.putCommission);
router.patch('/commissions/:id/soft-delete', requirePermission('master.manage'), controller.deleteCommission);
router.patch('/commissions/:id/restore', requirePermission('master.manage'), controller.restoreCommission);

// Object Group Management
router.get('/object-groups', requirePermission('master.view'), controller.getObjectGroups);
router.post('/object-groups', requirePermission('master.manage'), controller.postObjectGroup);
router.put('/object-groups/:id', requirePermission('master.manage'), controller.putObjectGroup);
router.patch('/object-groups/:id/soft-delete', requirePermission('master.manage'), controller.deleteObjectGroup);
router.patch('/object-groups/:id/restore', requirePermission('master.manage'), controller.restoreObjectGroup);

// Coverage Management
router.get('/coverages', requirePermission('master.view'), controller.getCoverages);
router.post('/coverages', requirePermission('master.manage'), controller.postCoverage);
router.put('/coverages/:id', requirePermission('master.manage'), controller.putCoverage);
router.patch('/coverages/:id/soft-delete', requirePermission('master.manage'), controller.deleteCoverage);
router.patch('/coverages/:id/restore', requirePermission('master.manage'), controller.restoreCoverage);

// Occupation Tariff Management
router.get('/occupations', requirePermission('master.view'), controller.getOccupations);
router.post('/occupations', requirePermission('master.manage'), controller.postOccupation);
router.put('/occupations/:id', requirePermission('master.manage'), controller.putOccupation);
router.patch('/occupations/:id/soft-delete', requirePermission('master.manage'), controller.deleteOccupation);
router.patch('/occupations/:id/restore', requirePermission('master.manage'), controller.restoreOccupation);

// Construction Class Management
router.get('/construction-classes', requirePermission('master.view'), controller.getConstructionClasses);
router.post('/construction-classes', requirePermission('master.manage'), controller.postConstructionClass);
router.put('/construction-classes/:id', requirePermission('master.manage'), controller.putConstructionClass);
router.patch('/construction-classes/:id/soft-delete', requirePermission('master.manage'), controller.deleteConstructionClass);
router.patch('/construction-classes/:id/restore', requirePermission('master.manage'), controller.restoreConstructionClass);

// Admin Overview
router.get('/admin-overview', requirePermission('master.view'), controller.getAdminOverview);
router.post('/admin/users', requirePermission('master.manage'), controller.postAdminUser);
router.put('/admin/users/:id', requirePermission('master.manage'), controller.putAdminUser);
router.patch('/admin/users/:id/status', requirePermission('master.manage'), controller.patchAdminUserStatus);
router.put('/admin/users/:id/access', requirePermission('master.manage'), controller.putAdminUserAccess);


// GIBSYSNET 8-Tab Quotation Records & Motor Quotation Slip API
router.get('/quotation-records', requirePermission('master.view'), async (req, res, next) => {
  try {
    const { rows, meta } = await quotationSlipService.listQuotationRecords(req.user.company_id, req.query);
    return res.json({ success: true, message: 'Daftar Quotation Records', data: rows, meta });
  } catch (err) { return next(err); }
});
router.post('/quotation-records', requirePermission('uw.create'), async (req, res, next) => {
  try {
    const data = await quotationSlipService.createQuotationRecord(req.user.company_id, req.user.id, req.body);
    return res.status(201).json({ success: true, message: 'Quotation berhasil disimpan', data });
  } catch (err) { return next(err); }
});
router.put('/quotation-records/:id', requirePermission('uw.create'), async (req, res, next) => {
  try {
    const data = await quotationSlipService.updateQuotationRecord(req.user.company_id, req.user.id, req.params.id, req.body);
    return res.json({ success: true, message: 'Quotation berhasil diperbarui', data });
  } catch (err) { return next(err); }
});
router.post('/quotation-records/initiate-renewal', requirePermission('uw.create'), async (req, res, next) => {
  try {
    const data = await quotationSlipService.initiateRenewalDraft(req.user.company_id, req.user.id, req.body || {});
    return res.status(data.already_exists ? 200 : 201).json({
      success: true,
      message: data.already_exists ? 'Existing renewal draft loaded.' : 'Renewal draft quotation created.',
      data,
    });
  } catch (err) { return next(err); }
});
router.patch('/quotation-records/:id/soft-delete', requirePermission('uw.create'), async (req, res, next) => {
  try {
    const data = await quotationSlipService.softDeleteQuotationRecord(req.user.company_id, req.user.id, req.params.id, req.body?.reason);
    return res.json({ success: true, message: 'Quotation berhasil dinonaktifkan (soft delete)', data });
  } catch (err) { return next(err); }
});
router.patch('/quotation-records/:id/restore', requirePermission('uw.create'), async (req, res, next) => {
  try {
    const data = await quotationSlipService.restoreQuotationRecord(req.user.company_id, req.user.id, req.params.id);
    return res.json({ success: true, message: 'Quotation restored successfully', data });
  } catch (err) { return next(err); }
});
router.patch('/quotation-records/:id/rollback', requirePermission('uw.create'), async (req, res, next) => {
  try {
    const data = await quotationSlipService.rollbackQuotationRecord(req.user.company_id, req.user.id, req.params.id, req.body?.reason || '');
    return res.json({ success: true, message: 'Quotation rolled back to Re Open', data });
  } catch (err) { return next(err); }
});
router.get('/quotation-billing-notes', requirePermission('master.view'), async (req, res, next) => {
  try {
    const { rows, meta } = await quotationSlipService.listQuotationBillingNotes(req.user.company_id, req.query);
    return res.json({ success: true, message: 'Quotation Debit & Credit Notes', data: rows, meta });
  } catch (err) { return next(err); }
});
router.post('/quotation-billing-notes/:id/print', requirePermission('master.view'), async (req, res, next) => {
  try {
    const data = await quotationSlipService.recordBillingNotePrint(req.user.company_id, req.user.id, req.params.id);
    return res.json({ success: true, message: data.is_reprint ? 'Billing note reprinted' : 'Billing note printed', data });
  } catch (err) { return next(err); }
});


// ==================== DOCUMENT AUTHORIZED SIGNATURE QR & VERIFICATION (v2.16) ====================
router.post('/document-signature', requirePermission('master.view'), async (req, res, next) => {
  try {
    const bundle = buildDocumentSignatureBundle(req.body || {});
    res.json({
      success: true,
      data: {
        doc_type: bundle.doc_type,
        security_code: bundle.security_code,
        qr_data_url: bundle.qr_data_url,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/verify-document-signature', requirePermission('master.view'), async (req, res, next) => {
  try {
    const result = verifyDocumentSignature(req.query || {}, req.query?.code || '');
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

const { registerDefaultQuotationRoutes } = require('./default_quotation.routes');
registerDefaultQuotationRoutes(router);

module.exports = router;
