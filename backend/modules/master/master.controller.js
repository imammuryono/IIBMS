const { sendSuccess } = require('../../utils/response');
const masterService = require('./master.service');

async function lookups(req, res, next) {
  try {
    const data = await masterService.getAllLookups(req.user.company_id);
    return sendSuccess(res, { message: 'Master data lookups', data });
  } catch (err) {
    return next(err);
  }
}

async function getCustomers(req, res, next) {
  try {
    const { rows, meta } = await masterService.listCustomers(req.user.company_id, req.query);
    return sendSuccess(res, { message: 'Daftar partners and customers', data: rows, meta });
  } catch (err) {
    return next(err);
  }
}

async function postCustomer(req, res, next) {
  try {
    const data = await masterService.createCustomer(req.user.company_id, req.user.id, req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Partner / Customer berhasil disimpan', data });
  } catch (err) {
    return next(err);
  }
}

async function putCustomer(req, res, next) {
  try {
    const data = await masterService.updateCustomer(req.user.company_id, req.user.id, req.params.id, req.body);
    return sendSuccess(res, { message: 'Partner / Customer berhasil diperbarui', data });
  } catch (err) {
    return next(err);
  }
}

async function deleteCustomer(req, res, next) {
  try {
    const data = await masterService.softDeleteCustomer(req.user.company_id, req.user.id, req.params.id);
    return sendSuccess(res, { message: 'Partner / Customer berhasil dinonaktifkan (soft delete)', data });
  } catch (err) {
    return next(err);
  }
}

async function restoreCustomer(req, res, next) {
  try {
    const data = await masterService.restoreCustomer(req.user.company_id, req.user.id, req.params.id);
    return sendSuccess(res, { message: 'Partner / Customer berhasil dipulihkan (restored)', data });
  } catch (err) {
    return next(err);
  }
}

async function getInsurers(req, res, next) {
  try {
    const rows = await masterService.listInsurers(req.user.company_id);
    return sendSuccess(res, { message: 'Daftar perusahaan asuransi', data: rows });
  } catch (err) {
    return next(err);
  }
}

async function postInsurer(req, res, next) {
  try {
    const data = await masterService.createInsurer(req.user.company_id, req.user.id, req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Perusahaan asuransi berhasil ditambahkan', data });
  } catch (err) {
    return next(err);
  }
}


async function putInsurer(req, res, next) {
  try {
    const data = await masterService.updateInsurer(req.user.company_id, req.user.id, req.params.id, req.body);
    return sendSuccess(res, { message: 'Perusahaan asuransi berhasil diperbarui', data });
  } catch (err) {
    return next(err);
  }
}

async function getAdminOverview(req, res, next) {
  try {
    const data = await masterService.listUsersAndSettings(req.user.company_id);
    return sendSuccess(res, { message: 'Data administrasi & pengaturan sistem', data });
  } catch (err) {
    return next(err);
  }
}

async function postAdminUser(req, res, next) {
  try {
    const data = await masterService.createAdminUser(req.user.company_id, req.user.id, req.body);
    return sendSuccess(res, { statusCode: 201, message: 'User berhasil dibuat', data });
  } catch (err) {
    return next(err);
  }
}

async function putAdminUser(req, res, next) {
  try {
    const data = await masterService.updateAdminUser(req.user.company_id, req.user.id, req.params.id, req.body);
    return sendSuccess(res, { message: 'User berhasil diperbarui', data });
  } catch (err) {
    return next(err);
  }
}

async function patchAdminUserStatus(req, res, next) {
  try {
    const data = await masterService.updateAdminUserStatus(req.user.company_id, req.user.id, req.params.id, req.body);
    return sendSuccess(res, { message: 'Status user berhasil diperbarui', data });
  } catch (err) {
    return next(err);
  }
}

async function putAdminUserAccess(req, res, next) {
  try {
    const data = await masterService.updateAdminUserAccess(req.user.company_id, req.user.id, req.params.id, req.body);
    return sendSuccess(res, { message: 'Hak akses modul dan menu berhasil diperbarui', data });
  } catch (err) {
    return next(err);
  }
}


async function getCompanies(req, res, next) {
  try {
    const { rows, meta } = await masterService.listCompanies();
    return sendSuccess(res, { message: 'Daftar Company Profile', data: rows, meta });
  } catch (err) {
    return next(err);
  }
}

async function postCompany(req, res, next) {
  try {
    const data = await masterService.createCompany(req.user.id, req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Company Profile berhasil disimpan', data });
  } catch (err) {
    return next(err);
  }
}

async function putCompany(req, res, next) {
  try {
    const data = await masterService.updateCompany(req.user.id, req.params.id, req.body);
    return sendSuccess(res, { message: 'Company Profile berhasil diperbarui', data });
  } catch (err) {
    return next(err);
  }
}

async function deleteCompany(req, res, next) {
  try {
    const data = await masterService.softDeleteCompany(req.user.id, req.params.id);
    return sendSuccess(res, { message: 'Company Profile berhasil dinonaktifkan (soft delete)', data });
  } catch (err) {
    return next(err);
  }
}

async function restoreCompany(req, res, next) {
  try {
    const data = await masterService.restoreCompany(req.user.id, req.params.id);
    return sendSuccess(res, { message: 'Company Profile berhasil dipulihkan', data });
  } catch (err) {
    return next(err);
  }
}


async function getLinesOfBusiness(req, res, next) {
  try {
    const { rows, meta } = await masterService.listLinesOfBusiness(req.user.company_id, req.query);
    return sendSuccess(res, { message: 'Daftar Line of Business', data: rows, meta });
  } catch (err) {
    return next(err);
  }
}

async function postLineOfBusiness(req, res, next) {
  try {
    const data = await masterService.createLineOfBusiness(req.user.company_id, req.user.id, req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Line of Business berhasil disimpan', data });
  } catch (err) {
    return next(err);
  }
}

async function putLineOfBusiness(req, res, next) {
  try {
    const data = await masterService.updateLineOfBusiness(req.user.company_id, req.user.id, req.params.id, req.body);
    return sendSuccess(res, { message: 'Line of Business berhasil diperbarui', data });
  } catch (err) {
    return next(err);
  }
}

async function deleteLineOfBusiness(req, res, next) {
  try {
    const data = await masterService.softDeleteLineOfBusiness(req.user.company_id, req.user.id, req.params.id);
    return sendSuccess(res, { message: 'Line of Business berhasil dinonaktifkan (soft delete)', data });
  } catch (err) {
    return next(err);
  }
}

async function restoreLineOfBusiness(req, res, next) {
  try {
    const data = await masterService.restoreLineOfBusiness(req.user.company_id, req.user.id, req.params.id);
    return sendSuccess(res, { message: 'Line of Business berhasil dipulihkan', data });
  } catch (err) {
    return next(err);
  }
}


async function getSubCobs(req, res, next) {
  try {
    const { rows, meta } = await masterService.listSubCobs(req.user.company_id, req.query);
    return sendSuccess(res, { message: 'Daftar Class of Business & Sub COB', data: rows, meta });
  } catch (err) {
    return next(err);
  }
}

async function getNextSubCobCodePreview(req, res, next) {
  try {
    const data = await masterService.previewNextSubCobCode(req.user.company_id, req.params.lobId);
    return sendSuccess(res, { message: 'Preview kode COB & Sub COB berikutnya', data });
  } catch (err) {
    return next(err);
  }
}

async function postSubCob(req, res, next) {
  try {
    const data = await masterService.createSubCob(req.user.company_id, req.user.id, req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Sub COB berhasil ditambahkan', data });
  } catch (err) {
    return next(err);
  }
}

async function putSubCob(req, res, next) {
  try {
    const data = await masterService.updateSubCob(req.user.company_id, req.user.id, req.params.id, req.body);
    return sendSuccess(res, { message: 'Sub COB berhasil diperbarui', data });
  } catch (err) {
    return next(err);
  }
}

async function deleteSubCob(req, res, next) {
  try {
    const data = await masterService.softDeleteSubCob(req.user.company_id, req.user.id, req.params.id);
    return sendSuccess(res, { message: 'Sub COB berhasil dinonaktifkan (soft delete)', data });
  } catch (err) {
    return next(err);
  }
}

async function restoreSubCob(req, res, next) {
  try {
    const data = await masterService.restoreSubCob(req.user.company_id, req.user.id, req.params.id);
    return sendSuccess(res, { message: 'Sub COB berhasil dipulihkan', data });
  } catch (err) {
    return next(err);
  }
}


async function getVehicleModels(req, res, next) {
  try {
    const { rows, meta } = await masterService.listVehicleModels(req.user.company_id, req.query);
    return sendSuccess(res, { message: 'Daftar Vehicle Brands, Models & Types', data: rows, meta });
  } catch (err) {
    return next(err);
  }
}

async function postVehicleModel(req, res, next) {
  try {
    const data = await masterService.createVehicleModel(req.user.company_id, req.user.id, req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Data Model Risk kendaraan berhasil ditambahkan', data });
  } catch (err) {
    return next(err);
  }
}

async function putVehicleModel(req, res, next) {
  try {
    const data = await masterService.updateVehicleModel(req.user.company_id, req.user.id, req.params.id, req.body);
    return sendSuccess(res, { message: 'Data Model Risk kendaraan berhasil diperbarui', data });
  } catch (err) {
    return next(err);
  }
}

async function deleteVehicleModel(req, res, next) {
  try {
    const data = await masterService.softDeleteVehicleModel(req.user.company_id, req.user.id, req.params.id);
    return sendSuccess(res, { message: 'Data Model Risk berhasil dinonaktifkan (soft delete)', data });
  } catch (err) {
    return next(err);
  }
}

async function restoreVehicleModel(req, res, next) {
  try {
    const data = await masterService.restoreVehicleModel(req.user.company_id, req.user.id, req.params.id);
    return sendSuccess(res, { message: 'Data Model Risk berhasil dipulihkan', data });
  } catch (err) {
    return next(err);
  }
}


async function getCurrencies(req, res, next) {
  try {
    const { rows, meta } = await masterService.listCurrencies(req.query);
    return sendSuccess(res, { message: 'Daftar Currency', data: rows, meta });
  } catch (err) {
    return next(err);
  }
}

async function postCurrency(req, res, next) {
  try {
    const data = await masterService.createCurrency(req.user.id, req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Currency berhasil disimpan', data });
  } catch (err) {
    return next(err);
  }
}

async function putCurrency(req, res, next) {
  try {
    const data = await masterService.updateCurrency(req.user.id, req.params.code, req.body);
    return sendSuccess(res, { message: 'Currency berhasil diperbarui', data });
  } catch (err) {
    return next(err);
  }
}

async function deleteCurrency(req, res, next) {
  try {
    const data = await masterService.softDeleteCurrency(req.user.id, req.params.code);
    return sendSuccess(res, { message: 'Currency berhasil dinonaktifkan (soft delete)', data });
  } catch (err) {
    return next(err);
  }
}

async function restoreCurrency(req, res, next) {
  try {
    const data = await masterService.restoreCurrency(req.user.id, req.params.code);
    return sendSuccess(res, { message: 'Currency berhasil dipulihkan', data });
  } catch (err) {
    return next(err);
  }
}


async function getOccupations(req, res, next) {
  try {
    const { rows, meta } = await masterService.listOccupations(req.user.company_id, req.query);
    return sendSuccess(res, { message: 'Daftar Occupation Tariff', data: rows, meta });
  } catch (err) {
    return next(err);
  }
}

async function postOccupation(req, res, next) {
  try {
    const data = await masterService.createOccupation(req.user.company_id, req.user.id, req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Occupation Tariff berhasil disimpan', data });
  } catch (err) {
    return next(err);
  }
}

async function putOccupation(req, res, next) {
  try {
    const data = await masterService.updateOccupation(req.user.company_id, req.user.id, req.params.id, req.body);
    return sendSuccess(res, { message: 'Occupation Tariff berhasil diperbarui', data });
  } catch (err) {
    return next(err);
  }
}

async function deleteOccupation(req, res, next) {
  try {
    const data = await masterService.softDeleteOccupation(req.user.company_id, req.user.id, req.params.id);
    return sendSuccess(res, { message: 'Occupation Tariff berhasil dinonaktifkan (soft delete)', data });
  } catch (err) {
    return next(err);
  }
}

async function restoreOccupation(req, res, next) {
  try {
    const data = await masterService.restoreOccupation(req.user.company_id, req.user.id, req.params.id);
    return sendSuccess(res, { message: 'Occupation Tariff berhasil dipulihkan', data });
  } catch (err) {
    return next(err);
  }
}

async function getConstructionClasses(req, res, next) {
  try {
    const { rows, meta } = await masterService.listConstructionClasses(req.user.company_id, req.query);
    return sendSuccess(res, { message: 'Daftar Construction Classes', data: rows, meta });
  } catch (err) {
    return next(err);
  }
}

async function postConstructionClass(req, res, next) {
  try {
    const data = await masterService.createConstructionClass(req.user.company_id, req.user.id, req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Construction Class berhasil disimpan', data });
  } catch (err) {
    return next(err);
  }
}

async function putConstructionClass(req, res, next) {
  try {
    const data = await masterService.updateConstructionClass(req.user.company_id, req.user.id, req.params.id, req.body);
    return sendSuccess(res, { message: 'Construction Class berhasil diperbarui', data });
  } catch (err) {
    return next(err);
  }
}

async function deleteConstructionClass(req, res, next) {
  try {
    const data = await masterService.softDeleteConstructionClass(req.user.company_id, req.user.id, req.params.id);
    return sendSuccess(res, { message: 'Construction Class berhasil dinonaktifkan (soft delete)', data });
  } catch (err) {
    return next(err);
  }
}

async function restoreConstructionClass(req, res, next) {
  try {
    const data = await masterService.restoreConstructionClass(req.user.company_id, req.user.id, req.params.id);
    return sendSuccess(res, { message: 'Construction Class berhasil dipulihkan', data });
  } catch (err) {
    return next(err);
  }
}


async function getCoverages(req, res, next) {
  try {
    const { rows, meta } = await masterService.listCoverages(req.user.company_id, req.query);
    return sendSuccess(res, { message: 'Daftar Coverage', data: rows, meta });
  } catch (err) {
    return next(err);
  }
}

async function postCoverage(req, res, next) {
  try {
    const data = await masterService.createCoverage(req.user.company_id, req.user.id, req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Coverage berhasil disimpan', data });
  } catch (err) {
    return next(err);
  }
}

async function putCoverage(req, res, next) {
  try {
    const data = await masterService.updateCoverage(req.user.company_id, req.user.id, req.params.id, req.body);
    return sendSuccess(res, { message: 'Coverage berhasil diperbarui', data });
  } catch (err) {
    return next(err);
  }
}

async function deleteCoverage(req, res, next) {
  try {
    const data = await masterService.softDeleteCoverage(req.user.company_id, req.user.id, req.params.id);
    return sendSuccess(res, { message: 'Coverage berhasil dinonaktifkan (soft delete)', data });
  } catch (err) {
    return next(err);
  }
}

async function restoreCoverage(req, res, next) {
  try {
    const data = await masterService.restoreCoverage(req.user.company_id, req.user.id, req.params.id);
    return sendSuccess(res, { message: 'Coverage berhasil dipulihkan', data });
  } catch (err) {
    return next(err);
  }
}


async function getObjectGroups(req, res, next) {
  try {
    const { rows, meta } = await masterService.listObjectGroups(req.user.company_id, req.query);
    return sendSuccess(res, { message: 'Daftar Object Group', data: rows, meta });
  } catch (err) {
    return next(err);
  }
}

async function postObjectGroup(req, res, next) {
  try {
    const data = await masterService.createObjectGroup(req.user.company_id, req.user.id, req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Object Group berhasil disimpan', data });
  } catch (err) {
    return next(err);
  }
}

async function putObjectGroup(req, res, next) {
  try {
    const data = await masterService.updateObjectGroup(req.user.company_id, req.user.id, req.params.id, req.body);
    return sendSuccess(res, { message: 'Object Group berhasil diperbarui', data });
  } catch (err) {
    return next(err);
  }
}

async function deleteObjectGroup(req, res, next) {
  try {
    const data = await masterService.softDeleteObjectGroup(req.user.company_id, req.user.id, req.params.id);
    return sendSuccess(res, { message: 'Object Group berhasil dinonaktifkan (soft delete)', data });
  } catch (err) {
    return next(err);
  }
}

async function restoreObjectGroup(req, res, next) {
  try {
    const data = await masterService.restoreObjectGroup(req.user.company_id, req.user.id, req.params.id);
    return sendSuccess(res, { message: 'Object Group berhasil dipulihkan', data });
  } catch (err) {
    return next(err);
  }
}


async function getCommissions(req, res, next) {
  try {
    const { rows, meta } = await masterService.listCommissions(req.user.company_id, req.query);
    return sendSuccess(res, { message: 'Daftar Commission', data: rows, meta });
  } catch (err) {
    return next(err);
  }
}

async function postCommission(req, res, next) {
  try {
    const data = await masterService.createCommission(req.user.company_id, req.user.id, req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Commission berhasil disimpan', data });
  } catch (err) {
    return next(err);
  }
}

async function putCommission(req, res, next) {
  try {
    const data = await masterService.updateCommission(req.user.company_id, req.user.id, req.params.id, req.body);
    return sendSuccess(res, { message: 'Commission berhasil diperbarui', data });
  } catch (err) {
    return next(err);
  }
}

async function deleteCommission(req, res, next) {
  try {
    const data = await masterService.softDeleteCommission(req.user.company_id, req.user.id, req.params.id);
    return sendSuccess(res, { message: 'Commission berhasil dinonaktifkan (soft delete)', data });
  } catch (err) {
    return next(err);
  }
}

async function restoreCommission(req, res, next) {
  try {
    const data = await masterService.restoreCommission(req.user.company_id, req.user.id, req.params.id);
    return sendSuccess(res, { message: 'Commission berhasil dipulihkan', data });
  } catch (err) {
    return next(err);
  }
}


async function getProductionTargets(req, res, next) {
  try {
    const { rows, meta } = await masterService.listProductionTargets(req.user.company_id, req.query);
    return sendSuccess(res, { message: 'Daftar Production Target', data: rows, meta });
  } catch (err) {
    return next(err);
  }
}

async function postProductionTarget(req, res, next) {
  try {
    const data = await masterService.createProductionTarget(req.user.company_id, req.user.id, req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Production Target berhasil disimpan', data });
  } catch (err) {
    return next(err);
  }
}

async function putProductionTarget(req, res, next) {
  try {
    const data = await masterService.updateProductionTarget(req.user.company_id, req.user.id, req.params.id, req.body);
    return sendSuccess(res, { message: 'Production Target berhasil diperbarui', data });
  } catch (err) {
    return next(err);
  }
}

async function deleteProductionTarget(req, res, next) {
  try {
    const data = await masterService.softDeleteProductionTarget(req.user.company_id, req.user.id, req.params.id);
    return sendSuccess(res, { message: 'Production Target berhasil dinonaktifkan (soft delete)', data });
  } catch (err) {
    return next(err);
  }
}

async function restoreProductionTarget(req, res, next) {
  try {
    const data = await masterService.restoreProductionTarget(req.user.company_id, req.user.id, req.params.id);
    return sendSuccess(res, { message: 'Production Target berhasil dipulihkan', data });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getProductionTargets,
  postProductionTarget,
  putProductionTarget,
  deleteProductionTarget,
  restoreProductionTarget,
  getCommissions,
  postCommission,
  putCommission,
  deleteCommission,
  restoreCommission,
  getObjectGroups,
  postObjectGroup,
  putObjectGroup,
  deleteObjectGroup,
  restoreObjectGroup,
  getCoverages,
  postCoverage,
  putCoverage,
  deleteCoverage,
  restoreCoverage,
  getOccupations,
  postOccupation,
  putOccupation,
  deleteOccupation,
  restoreOccupation,
  getConstructionClasses,
  postConstructionClass,
  putConstructionClass,
  deleteConstructionClass,
  restoreConstructionClass,
  getCurrencies,
  postCurrency,
  putCurrency,
  deleteCurrency,
  restoreCurrency,
  getVehicleModels,
  postVehicleModel,
  putVehicleModel,
  deleteVehicleModel,
  restoreVehicleModel,
  getSubCobs,
  getNextSubCobCodePreview,
  postSubCob,
  putSubCob,
  deleteSubCob,
  restoreSubCob,
  getLinesOfBusiness,
  postLineOfBusiness,
  putLineOfBusiness,
  deleteLineOfBusiness,
  restoreLineOfBusiness,
  getCompanies,
  postCompany,
  putCompany,
  deleteCompany,
  restoreCompany,
  lookups,
  getCustomers,
  postCustomer,
  putCustomer,
  deleteCustomer,
  restoreCustomer,
  getInsurers,
  postInsurer,
  putInsurer,
  getAdminOverview,
  postAdminUser,
  putAdminUser,
  patchAdminUserStatus,
  putAdminUserAccess,
};
