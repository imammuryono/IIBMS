const { sendSuccess } = require('../../utils/response');
const uwService = require('./underwriting.service');

async function dashboard(req, res, next) {
  try {
    const data = await uwService.getDashboardSummary(req.user.company_id);
    return sendSuccess(res, { message: 'Underwriting dashboard summary', data });
  } catch (err) {
    return next(err);
  }
}

async function getRisks(req, res, next) {
  try {
    const { rows, meta } = await uwService.listRisks(req.user.company_id, req.query);
    return sendSuccess(res, { message: 'Daftar risiko', data: rows, meta });
  } catch (err) {
    return next(err);
  }
}

async function getRiskById(req, res, next) {
  try {
    const data = await uwService.getRiskDetail(req.user.company_id, req.params.id);
    return sendSuccess(res, { message: 'Detail risiko', data });
  } catch (err) {
    return next(err);
  }
}

async function postMotorRisk(req, res, next) {
  try {
    const data = await uwService.createMotorRisk(req.user.company_id, req.user.id, req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Risiko Motor Vehicle berhasil didaftarkan', data });
  } catch (err) {
    return next(err);
  }
}

async function postPropertyRisk(req, res, next) {
  try {
    const data = await uwService.createPropertyRisk(req.user.company_id, req.user.id, req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Risiko Property berhasil didaftarkan', data });
  } catch (err) {
    return next(err);
  }
}

async function getQuotations(req, res, next) {
  try {
    const rows = await uwService.listQuotations(req.user.company_id);
    return sendSuccess(res, { message: 'Daftar quotation', data: rows });
  } catch (err) {
    return next(err);
  }
}

async function postQuotation(req, res, next) {
  try {
    const data = await uwService.createQuotation(req.user.company_id, req.user.id, req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Quotation multi-insurer berhasil dibuat', data });
  } catch (err) {
    return next(err);
  }
}

async function approveQuotation(req, res, next) {
  try {
    const data = await uwService.approveQuotation(req.user.company_id, req.user.id, req.params.id, req.body?.notes);
    return sendSuccess(res, { message: 'Quotation berhasil disetujui', data });
  } catch (err) {
    return next(err);
  }
}

async function getPlacements(req, res, next) {
  try {
    const rows = await uwService.listPlacements(req.user.company_id);
    return sendSuccess(res, { message: 'Daftar placement', data: rows });
  } catch (err) {
    return next(err);
  }
}

async function postPlacement(req, res, next) {
  try {
    const data = await uwService.createPlacement(req.user.company_id, req.user.id, req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Placement berhasil diajukan', data });
  } catch (err) {
    return next(err);
  }
}

async function approvePlacement(req, res, next) {
  try {
    const data = await uwService.approvePlacement(req.user.company_id, req.user.id, req.params.id, req.body?.notes);
    return sendSuccess(res, { message: 'Placement berhasil disetujui', data });
  } catch (err) {
    return next(err);
  }
}

async function getPolicies(req, res, next) {
  try {
    const rows = await uwService.listPolicies(req.user.company_id);
    return sendSuccess(res, { message: 'Daftar polis', data: rows });
  } catch (err) {
    return next(err);
  }
}

async function postPolicy(req, res, next) {
  try {
    const data = await uwService.createPolicy(req.user.company_id, req.user.id, req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Polis berhasil dicatat', data });
  } catch (err) {
    return next(err);
  }
}

async function postEndorsement(req, res, next) {
  try {
    const data = await uwService.createEndorsement(req.user.company_id, req.user.id, req.params.id, req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Endorsement berhasil diterbitkan', data });
  } catch (err) {
    return next(err);
  }
}

async function postQuotationEndorsement(req, res, next) {
  try {
    const data = await uwService.createEndorsementFromQuotation(
      req.user.company_id,
      req.user.id,
      req.params.id,
      req.body
    );
    return sendSuccess(res, { statusCode: 201, message: 'Endorsement berhasil diterbitkan', data });
  } catch (err) {
    return next(err);
  }
}

async function putEndorsement(req, res, next) {
  try {
    const data = await uwService.updateEndorsement(req.user.company_id, req.user.id, req.params.id, req.body);
    return sendSuccess(res, { message: 'Endorsement berhasil diperbarui', data });
  } catch (err) {
    return next(err);
  }
}

async function postCloseEndorsement(req, res, next) {
  try {
    const data = await uwService.closeEndorsement(req.user.company_id, req.user.id, req.params.id);
    return sendSuccess(res, { message: 'Endorsement berhasil ditutup setelah diterima dari insurer', data });
  } catch (err) {
    return next(err);
  }
}

async function uploadDocument(req, res, next) {
  try {
    const data = await uwService.uploadDocument(req.user.company_id, req.user.id, {
      document_type_id: req.body.document_type_id,
      entity_type: req.body.entity_type,
      entity_id: req.body.entity_id,
      file: req.file,
    });
    return sendSuccess(res, { statusCode: 201, message: 'Dokumen underwriting berhasil diunggah', data });
  } catch (err) {
    return next(err);
  }
}

async function downloadDocument(req, res, next) {
  try {
    const { doc, fullPath } = await uwService.getDocumentForDownload(req.user.company_id, req.params.id);
    return res.download(fullPath, doc.file_name);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  dashboard,
  getRisks,
  getRiskById,
  postMotorRisk,
  postPropertyRisk,
  getQuotations,
  postQuotation,
  approveQuotation,
  getPlacements,
  postPlacement,
  approvePlacement,
  getPolicies,
  postPolicy,
  postEndorsement,
  postQuotationEndorsement,
  putEndorsement,
  postCloseEndorsement,
  uploadDocument,
  downloadDocument,
};
