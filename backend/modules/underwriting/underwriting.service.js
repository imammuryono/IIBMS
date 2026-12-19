const fs = require('fs');
const path = require('path');
const pool = require('../../config/database');
const { AppError } = require('../../utils/response');
const { round2, round4, validateCoInsuranceShares } = require('../../utils/money');
const { generateDocumentNumber } = require('../../utils/numbering');
const { enforceMakerChecker } = require('../../middleware/rbac');
const { recordAudit } = require('../audit/audit.service');

async function getDashboardSummary(companyId) {
  const [[companyProfile]] = await pool.query(
    'SELECT id, name FROM companies WHERE id = ? AND is_active = 1 LIMIT 1',
    [companyId]
  );
  const [[custStats]] = await pool.query(
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(CASE WHEN customer_type = 'CORPORATE' THEN 1 ELSE 0 END), 0) AS corporate_total
     FROM customers WHERE company_id = ? AND is_active = 1`,
    [companyId]
  );
  const [[riskCount]] = await pool.query('SELECT COUNT(*) AS total FROM risks WHERE company_id = ?', [companyId]);
  const [[quotClosed]] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM quotation_records
     WHERE company_id = ? AND is_active = 1
       AND LOWER(closing_status) = 'closed' AND LOWER(status) = 'closed'`,
    [companyId]
  );
  const [[quotActive]] = await pool.query(
    'SELECT COUNT(*) AS total FROM quotation_records WHERE company_id = ? AND is_active = 1',
    [companyId]
  );
  const [[quotPending]] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM quotation_records
     WHERE company_id = ? AND is_active = 1
       AND NOT (LOWER(closing_status) = 'closed' AND LOWER(status) = 'closed')`,
    [companyId]
  );
  const [[closedStats]] = await pool.query(
    `SELECT COUNT(*) AS total_closed,
            COALESCE(SUM(premium_amount), 0) AS total_gross_premium,
            COALESCE(SUM(tsi_amount), 0) AS total_sum_insured
     FROM quotation_records
     WHERE company_id = ? AND is_active = 1
       AND LOWER(closing_status) = 'closed' AND LOWER(status) = 'closed'`,
    [companyId]
  );
  const [[placePending]] = await pool.query("SELECT COUNT(*) AS total FROM placements WHERE company_id = ? AND status = 'SUBMITTED'", [companyId]);
  const [[polStats]] = await pool.query(
    `SELECT COUNT(*) AS total_policies,
            COALESCE(SUM(CASE WHEN status = 'ACTIVE' THEN 1 ELSE 0 END), 0) AS active_policies,
            COALESCE(SUM(CASE WHEN status = 'ACTIVE' THEN sum_insured ELSE 0 END), 0) AS total_sum_insured,
            COALESCE(SUM(CASE WHEN status = 'ACTIVE' THEN gross_premium ELSE 0 END), 0) AS total_gross_premium
     FROM policies WHERE company_id = ?`,
    [companyId]
  );
  const [[renewalDue]] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM quotation_records
     WHERE company_id = ? AND is_active = 1
       AND (
         LOWER(status) IN ('lapse', 'lapsed')
         OR (expiry_date IS NOT NULL AND expiry_date <= DATE_ADD(CURDATE(), INTERVAL 45 DAY))
       )`,
    [companyId]
  );
  const [byLob] = await pool.query(
    `SELECT lob.code, lob.name,
            COUNT(qr.id) AS quotation_count,
            COALESCE(SUM(qr.tsi_amount), 0) AS total_tsi
     FROM quotation_records qr
     JOIN lines_of_business lob ON lob.id = qr.cob_id
     WHERE qr.company_id = ? AND qr.is_active = 1
       AND LOWER(qr.closing_status) = 'closed' AND LOWER(qr.status) = 'closed'
     GROUP BY lob.id, lob.code, lob.name
     ORDER BY quotation_count DESC, lob.name ASC`,
    [companyId]
  );
  const [marketingDistribution] = await pool.query(
    `SELECT COALESCE(NULLIF(TRIM(c.name), ''), 'Unassigned') AS name,
            COUNT(qr.id) AS quotation_count
     FROM quotation_records qr
     LEFT JOIN customers c ON c.id = qr.marketing_id
     WHERE qr.company_id = ? AND qr.is_active = 1
       AND LOWER(qr.closing_status) = 'closed' AND LOWER(qr.status) = 'closed'
     GROUP BY COALESCE(NULLIF(TRIM(c.name), ''), 'Unassigned')
     ORDER BY quotation_count DESC, name ASC`,
    [companyId]
  );
  const [recentQuotations] = await pool.query(
    `SELECT qr.id,
            qr.reg_no AS quotation_number,
            qr.status,
            c.name AS customer_name,
            COALESCE(qr.premium_amount, 0) AS quoted_premium,
            qr.created_at
     FROM quotation_records qr
     LEFT JOIN customers c ON c.id = qr.client_id
     WHERE qr.company_id = ? AND qr.is_active = 1
              AND NOT (LOWER(qr.closing_status) = 'closed' AND LOWER(qr.status) = 'closed')
       AND qr.created_at >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
     ORDER BY qr.created_at DESC, qr.id DESC
     LIMIT 30`,
    [companyId]
  );
  const [upcomingRenewals] = await pool.query(
    `SELECT qr.id,
            qr.policy_no AS policy_number,
            qr.expiry_date,
            qr.status AS renewal_status,
            c.name AS customer_name,
            lob.code AS lob_code
     FROM quotation_records qr
     LEFT JOIN customers c ON c.id = qr.client_id
     LEFT JOIN lines_of_business lob ON lob.id = qr.cob_id
     WHERE qr.company_id = ? AND qr.is_active = 1
       AND qr.policy_no IS NOT NULL AND qr.policy_no <> ''
       AND qr.expiry_date IS NOT NULL
       AND (
         (LOWER(qr.closing_status) = 'closed' AND LOWER(qr.status) = 'closed'
           AND qr.expiry_date >= CURDATE()
           AND qr.expiry_date <= DATE_ADD(CURDATE(), INTERVAL 45 DAY))
         OR (LOWER(qr.status) IN ('lapse', 'lapsed')
           AND qr.expiry_date <= DATE_ADD(CURDATE(), INTERVAL 45 DAY))
       )
     ORDER BY qr.expiry_date ASC, qr.id ASC
     LIMIT 30`,
    [companyId]
  );
  const [monthlyProduction] = await pool.query(
    `SELECT DATE_FORMAT(inception_date, '%b') AS month_label,
            MONTH(inception_date) AS month_num,
            COALESCE(SUM(premium_amount), 0) AS total_premium
     FROM quotation_records
     WHERE company_id = ? AND is_active = 1
       AND LOWER(closing_status) = 'closed' AND LOWER(status) = 'closed'
       AND YEAR(inception_date) = YEAR(CURDATE())
     GROUP BY MONTH(inception_date), DATE_FORMAT(inception_date, '%b')
     ORDER BY month_num ASC`,
    [companyId]
  );

  const totalCustomers = Number(custStats.total || 0);
  const corporatePct = totalCustomers > 0 ? Math.round((Number(custStats.corporate_total || 0) / totalCustomers) * 100) : 0;
  const totalPolicies = Number(polStats.total_policies || 0);
  const activePolicies = Number(polStats.active_policies || 0);
  const activePolicyPct = totalPolicies > 0 ? Math.round((activePolicies / totalPolicies) * 100) : 0;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let recentStart = new Date(today);
  let recentWorkingDays = 0;
  while (recentWorkingDays < 10) {
    if (recentStart.getDay() !== 0 && recentStart.getDay() !== 6) recentWorkingDays += 1;
    if (recentWorkingDays >= 10) break;
    recentStart.setDate(recentStart.getDate() - 1);
  }
  const filteredRecentQuotations = recentQuotations.filter((row) => {
    const created = new Date(row.created_at);
    created.setHours(0, 0, 0, 0);
    return created >= recentStart && created <= today;
  }).slice(0, 5);
  const filteredUpcomingRenewals = upcomingRenewals.map((row) => {
    const expiry = new Date(row.expiry_date);
    expiry.setHours(0, 0, 0, 0);
    const msPerDay = 24 * 60 * 60 * 1000;
    return {
      ...row,
      days_left: Math.round((expiry.getTime() - today.getTime()) / msPerDay),
    };
  }).filter((row) => {
    const lapseStatus = String(row.renewal_status || '').trim().toLowerCase();
    return (lapseStatus === 'lapse' || lapseStatus === 'lapsed')
      ? row.days_left <= 45
      : row.days_left >= 0 && row.days_left <= 45;
  }).slice(0, 5);

  return {
    company_name: String(companyProfile?.name || 'IIBMS-HQ'),
    total_customers: totalCustomers,
    corporate_clients_pct: corporatePct,
    total_risks: Number(riskCount.total || 0),
    active_quotations: Number(quotActive.total || 0),
    pending_quotations: Number(quotPending.total || 0),
    pending_placements: Number(placePending.total || 0),
    total_policies: Number(quotClosed.total || 0),
    active_policies: activePolicies,
    active_policy_pct: activePolicyPct,
    renewals_due_45d: Number(renewalDue.total || 0),
    renewals_due_30d: Number(renewalDue.total || 0),
    total_sum_insured: round2(closedStats.total_sum_insured),
    total_gross_premium: round2(closedStats.total_gross_premium),
    by_lob: byLob,
    marketing_distribution: marketingDistribution,
    recent_quotations: filteredRecentQuotations,
    upcoming_renewals: filteredUpcomingRenewals,
    monthly_production: monthlyProduction,
  };
}

async function listRisks(companyId, { page = 1, limit = 20, lob = '', status = '', search = '' }) {
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
  const offset = (Math.max(Number(page) || 1, 1) - 1) * safeLimit;
  const params = [companyId];
  let where = 'WHERE r.company_id = ?';

  if (lob) {
    where += ' AND lob.code = ?';
    params.push(lob);
  }
  if (status) {
    where += ' AND r.status = ?';
    params.push(status);
  }
  if (search) {
    where += ' AND (r.risk_number LIKE ? OR c.name LIKE ?)';
    params.push(`%${search}%`, `%${search}%`);
  }

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM risks r
     JOIN customers c ON c.id = r.customer_id
     JOIN lines_of_business lob ON lob.id = r.lob_id
     ${where}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT r.*, c.name AS customer_name, c.customer_code, lob.code AS lob_code, lob.name AS lob_name,
            u.full_name AS maker_name
     FROM risks r
     JOIN customers c ON c.id = r.customer_id
     JOIN lines_of_business lob ON lob.id = r.lob_id
     JOIN users u ON u.id = r.created_by
     ${where}
     ORDER BY r.id DESC LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );
  return { rows, meta: { page: Number(page) || 1, limit: safeLimit, total } };
}

async function getRiskDetail(companyId, riskId) {
  const [risks] = await pool.query(
    `SELECT r.*, c.name AS customer_name, c.customer_code, c.npwp AS customer_npwp,
            lob.code AS lob_code, lob.name AS lob_name, u.full_name AS maker_name
     FROM risks r
     JOIN customers c ON c.id = r.customer_id
     JOIN lines_of_business lob ON lob.id = r.lob_id
     JOIN users u ON u.id = r.created_by
     WHERE r.company_id = ? AND r.id = ?`,
    [companyId, riskId]
  );
  if (risks.length === 0) {
    throw new AppError(404, 'ERR_NOT_FOUND', 'Data risiko tidak ditemukan.');
  }
  const risk = risks[0];

  if (risk.lob_code === 'MOTOR') {
    const [motor] = await pool.query(
      `SELECT m.*, vb.name AS brand_name, vt.name AS vehicle_type_name, cov.name AS coverage_name
       FROM risk_motor_details m
       JOIN vehicle_brands vb ON vb.id = m.brand_id
       JOIN vehicle_types vt ON vt.id = m.vehicle_type_id
       JOIN coverages cov ON cov.id = m.coverage_id
       WHERE m.risk_id = ?`,
      [riskId]
    );
    risk.motor_detail = motor[0] || null;
  } else if (risk.lob_code === 'PROPERTY') {
    const [prop] = await pool.query(
      `SELECT p.*, pt.name AS property_type_name, occ.name AS occupation_name, cc.name AS construction_class_name
       FROM risk_property_details p
       JOIN property_types pt ON pt.id = p.property_type_id
       JOIN occupations occ ON occ.id = p.occupation_id
       JOIN construction_classes cc ON cc.id = p.construction_class_id
       WHERE p.risk_id = ?`,
      [riskId]
    );
    risk.property_detail = prop[0] || null;
  }

  const [quotations] = await pool.query(
    `SELECT q.*, u.full_name AS maker_name, ap.full_name AS approver_name
     FROM quotations q
     JOIN users u ON u.id = q.created_by
     LEFT JOIN users ap ON ap.id = q.approved_by
     WHERE q.risk_id = ? ORDER BY q.id DESC`,
    [riskId]
  );
  for (const q of quotations) {
    const [ins] = await pool.query(
      `SELECT qi.*, ic.name AS insurer_name, ic.insurer_code
       FROM quotation_insurers qi
       JOIN insurance_companies ic ON ic.id = qi.insurer_id
       WHERE qi.quotation_id = ?`,
      [q.id]
    );
    q.insurers = ins;
  }

  const [documents] = await pool.query(
    `SELECT d.*, dt.name AS document_type_name, dt.code AS document_type_code, u.full_name AS uploader_name
     FROM underwriting_documents d
     JOIN document_types dt ON dt.id = d.document_type_id
     JOIN users u ON u.id = d.uploaded_by
     WHERE d.company_id = ? AND d.entity_type = 'RISK' AND d.entity_id = ?
     ORDER BY d.id DESC`,
    [companyId, riskId]
  );

  return { ...risk, quotations, documents };
}

function validateMotorPayload(payload) {
  const required = [
    'customer_id', 'plate_number', 'chassis_number', 'engine_number',
    'brand_id', 'model_name', 'manufacture_year', 'vehicle_type_id',
    'vehicle_value', 'sum_insured', 'coverage_id'
  ];
  for (const field of required) {
    if (payload[field] === undefined || payload[field] === null || String(payload[field]).trim() === '') {
      throw new AppError(422, 'ERR_VALIDATION_FAILED', `Field wajib Motor Vehicle '${field}' harus diisi.`, [{ field }]);
    }
  }
  if (round2(payload.vehicle_value) <= 0 || round2(payload.sum_insured) <= 0) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Nilai kendaraan dan Sum Insured harus lebih besar dari 0.');
  }
}

async function createMotorRisk(companyId, userId, payload) {
  validateMotorPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[lob]] = await conn.query("SELECT id FROM lines_of_business WHERE company_id = ? AND code = 'MOTOR'", [companyId]);
    if (!lob) throw new AppError(500, 'ERR_MASTER_MISSING', 'Master LoB MOTOR belum dikonfigurasi.');

    const riskNumber = await generateDocumentNumber(conn, companyId, 'RISK_MOTOR', 'RSK-MV');
    const sumInsured = round2(payload.sum_insured);

    const [riskRes] = await conn.query(
      `INSERT INTO risks (company_id, risk_number, customer_id, lob_id, currency_code, sum_insured, underwriting_recommendation, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'REGISTERED', ?)`,
      [companyId, riskNumber, payload.customer_id, lob.id, payload.currency_code || 'IDR', sumInsured, payload.underwriting_recommendation || null, userId]
    );
    const riskId = riskRes.insertId;

    await conn.query(
      `INSERT INTO risk_motor_details
       (risk_id, plate_number, chassis_number, engine_number, brand_id, model_name, manufacture_year, vehicle_type_id, usage_type, vehicle_value, coverage_id, deductible_amount, extensions_json, inspection_notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        riskId,
        String(payload.plate_number).toUpperCase().trim(),
        String(payload.chassis_number).toUpperCase().trim(),
        String(payload.engine_number).toUpperCase().trim(),
        payload.brand_id,
        payload.model_name.trim(),
        Number(payload.manufacture_year),
        payload.vehicle_type_id,
        payload.usage_type || 'PRIVATE',
        round2(payload.vehicle_value),
        payload.coverage_id,
        round2(payload.deductible_amount || 0),
        payload.extensions ? JSON.stringify(payload.extensions) : null,
        payload.inspection_notes || null,
      ]
    );

    const created = { id: riskId, risk_number: riskNumber, lob_code: 'MOTOR', sum_insured: sumInsured };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'underwriting',
      action: 'CREATE_RISK_MOTOR',
      entityType: 'risks',
      entityId: riskId,
      transactionRef: riskNumber,
      afterData: created,
    });
    await conn.commit();
    return created;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

function validatePropertyPayload(payload) {
  const required = [
    'customer_id', 'owner_name', 'risk_location', 'property_type_id',
    'occupation_id', 'construction_class_id'
  ];
  for (const field of required) {
    if (payload[field] === undefined || payload[field] === null || String(payload[field]).trim() === '') {
      throw new AppError(422, 'ERR_VALIDATION_FAILED', `Field wajib Property '${field}' harus diisi.`, [{ field }]);
    }
  }
  const bVal = round2(payload.building_value || 0);
  const mVal = round2(payload.machinery_value || 0);
  const cVal = round2(payload.contents_value || 0);
  const sVal = round2(payload.stock_value || 0);
  const totalComponent = round2(bVal + mVal + cVal + sVal);
  if (totalComponent <= 0) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Minimal salah satu nilai objek pertanggungan (Bangunan/Mesin/Isi/Stok) harus > 0.');
  }
  return totalComponent;
}

async function createPropertyRisk(companyId, userId, payload) {
  const totalSumInsured = validatePropertyPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[lob]] = await conn.query("SELECT id FROM lines_of_business WHERE company_id = ? AND code = 'PROPERTY'", [companyId]);
    if (!lob) throw new AppError(500, 'ERR_MASTER_MISSING', 'Master LoB PROPERTY belum dikonfigurasi.');

    const riskNumber = await generateDocumentNumber(conn, companyId, 'RISK_PROP', 'RSK-PR');

    const [riskRes] = await conn.query(
      `INSERT INTO risks (company_id, risk_number, customer_id, lob_id, currency_code, sum_insured, underwriting_recommendation, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'REGISTERED', ?)`,
      [companyId, riskNumber, payload.customer_id, lob.id, payload.currency_code || 'IDR', totalSumInsured, payload.underwriting_recommendation || null, userId]
    );
    const riskId = riskRes.insertId;

    await conn.query(
      `INSERT INTO risk_property_details
       (risk_id, owner_name, risk_location, property_type_id, occupation_id, construction_class_id, floor_count, building_area_sqm, building_value, machinery_value, contents_value, stock_value, fire_protection_notes, survey_notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        riskId,
        payload.owner_name.trim(),
        payload.risk_location.trim(),
        payload.property_type_id,
        payload.occupation_id,
        payload.construction_class_id,
        Number(payload.floor_count || 1),
        round2(payload.building_area_sqm || 0),
        round2(payload.building_value || 0),
        round2(payload.machinery_value || 0),
        round2(payload.contents_value || 0),
        round2(payload.stock_value || 0),
        payload.fire_protection_notes || null,
        payload.survey_notes || null,
      ]
    );

    const created = { id: riskId, risk_number: riskNumber, lob_code: 'PROPERTY', sum_insured: totalSumInsured };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'underwriting',
      action: 'CREATE_RISK_PROPERTY',
      entityType: 'risks',
      entityId: riskId,
      transactionRef: riskNumber,
      afterData: created,
    });
    await conn.commit();
    return created;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function listQuotations(companyId) {
  const [rows] = await pool.query(
    `SELECT q.*, r.risk_number, r.sum_insured, c.name AS customer_name, lob.code AS lob_code,
            u.full_name AS maker_name, ap.full_name AS approver_name
     FROM quotations q
     JOIN risks r ON r.id = q.risk_id
     JOIN customers c ON c.id = r.customer_id
     JOIN lines_of_business lob ON lob.id = r.lob_id
     JOIN users u ON u.id = q.created_by
     LEFT JOIN users ap ON ap.id = q.approved_by
     WHERE q.company_id = ?
     ORDER BY q.id DESC`,
    [companyId]
  );
  for (const q of rows) {
    const [ins] = await pool.query(
      `SELECT qi.*, ic.name AS insurer_name, ic.insurer_code
       FROM quotation_insurers qi
       JOIN insurance_companies ic ON ic.id = qi.insurer_id
       WHERE qi.quotation_id = ?`,
      [q.id]
    );
    q.insurers = ins;
  }
  return rows;
}

async function createQuotation(companyId, userId, payload) {
  const { risk_id, valid_until, insurers } = payload;
  if (!risk_id || !valid_until) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'risk_id dan valid_until wajib diisi.');
  }
  if (!Array.isArray(insurers) || insurers.length === 0) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Minimal harus ada 1 penawaran insurer pada quotation.');
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const quotNumber = await generateDocumentNumber(conn, companyId, 'QUOTATION', 'QUO');
    const [qRes] = await conn.query(
      `INSERT INTO quotations (company_id, quotation_number, risk_id, revision_no, valid_until, status, created_by)
       VALUES (?, ?, ?, 1, ?, 'SUBMITTED', ?)`,
      [companyId, quotNumber, risk_id, valid_until, userId]
    );
    const quotationId = qRes.insertId;

    for (const item of insurers) {
      if (!item.insurer_id || round2(item.gross_premium) <= 0) {
        throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Setiap baris quotation insurer wajib memiliki insurer_id dan gross_premium > 0.');
      }
      await conn.query(
        `INSERT INTO quotation_insurers (quotation_id, insurer_id, gross_premium, commission_rate, deductible_terms, exclusions, is_selected)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          quotationId,
          item.insurer_id,
          round2(item.gross_premium),
          round4(item.commission_rate || 0),
          item.deductible_terms || null,
          item.exclusions || null,
          item.is_selected ? 1 : 0,
        ]
      );
    }

    await conn.query("UPDATE risks SET status = 'QUOTED', updated_by = ? WHERE id = ?", [userId, risk_id]);

    const created = { id: quotationId, quotation_number: quotNumber, risk_id, status: 'SUBMITTED' };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'underwriting',
      action: 'CREATE_QUOTATION',
      entityType: 'quotations',
      entityId: quotationId,
      transactionRef: quotNumber,
      afterData: created,
    });
    await conn.commit();
    return created;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function approveQuotation(companyId, approverId, quotationId, notes = '') {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM quotations WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, quotationId]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Quotation tidak ditemukan.');
    const quot = rows[0];

    if (quot.status === 'APPROVED') {
      throw new AppError(409, 'ERR_DUPLICATE_DOCUMENT', 'Quotation ini sudah disetujui sebelumnya.');
    }

    // Enforce Maker-Checker (No Self-Approval)
    enforceMakerChecker(quot.created_by, approverId);

    await conn.query(
      "UPDATE quotations SET status = 'APPROVED', approved_by = ?, approved_at = NOW(), updated_by = ? WHERE id = ?",
      [approverId, approverId, quotationId]
    );

    await conn.query(
      `INSERT INTO approval_logs (company_id, module, entity_type, entity_id, maker_id, approver_id, decision, notes)
       VALUES (?, 'underwriting', 'quotations', ?, ?, ?, 'APPROVED', ?)`,
      [companyId, quotationId, quot.created_by, approverId, notes || null]
    );

    await recordAudit(conn, {
      companyId,
      userId: approverId,
      module: 'underwriting',
      action: 'APPROVE_QUOTATION',
      entityType: 'quotations',
      entityId: quotationId,
      transactionRef: quot.quotation_number,
      beforeData: { status: quot.status },
      afterData: { status: 'APPROVED', approved_by: approverId },
    });

    await conn.commit();
    return { id: quotationId, quotation_number: quot.quotation_number, status: 'APPROVED' };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function listPlacements(companyId) {
  const [rows] = await pool.query(
    `SELECT p.*, q.quotation_number, r.risk_number, r.sum_insured, c.name AS customer_name,
            u.full_name AS maker_name, ap.full_name AS approver_name
     FROM placements p
     JOIN quotations q ON q.id = p.quotation_id
     JOIN risks r ON r.id = p.risk_id
     JOIN customers c ON c.id = r.customer_id
     JOIN users u ON u.id = p.created_by
     LEFT JOIN users ap ON ap.id = p.approved_by
     WHERE p.company_id = ?
     ORDER BY p.id DESC`,
    [companyId]
  );
  for (const p of rows) {
    const [shares] = await pool.query(
      `SELECT ps.*, ic.name AS insurer_name, ic.insurer_code
       FROM placement_shares ps
       JOIN insurance_companies ic ON ic.id = ps.insurer_id
       WHERE ps.placement_id = ?`,
      [p.id]
    );
    p.shares = shares;
  }
  return rows;
}

async function createPlacement(companyId, userId, payload) {
  const { quotation_id, shares } = payload;
  if (!quotation_id) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'quotation_id wajib diisi.');
  }
  const totalShare = validateCoInsuranceShares(shares);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [quots] = await conn.query('SELECT * FROM quotations WHERE company_id = ? AND id = ?', [companyId, quotation_id]);
    if (quots.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Quotation tidak ditemukan.');
    const quot = quots[0];
    if (quot.status !== 'APPROVED') {
      throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Placement hanya dapat dibuat dari Quotation yang sudah APPROVED.');
    }

    const placeNumber = await generateDocumentNumber(conn, companyId, 'PLACEMENT', 'PLC');
    const [pRes] = await conn.query(
      `INSERT INTO placements (company_id, placement_number, quotation_id, risk_id, total_share_pct, status, created_by)
       VALUES (?, ?, ?, ?, ?, 'SUBMITTED', ?)`,
      [companyId, placeNumber, quotation_id, quot.risk_id, totalShare, userId]
    );
    const placementId = pRes.insertId;

    for (const s of shares) {
      await conn.query(
        `INSERT INTO placement_shares (placement_id, insurer_id, is_leader, share_percentage, commission_rate)
         VALUES (?, ?, ?, ?, ?)`,
        [placementId, s.insurer_id, s.is_leader ? 1 : 0, round4(s.share_percentage), round4(s.commission_rate || 0)]
      );
    }

    const created = { id: placementId, placement_number: placeNumber, quotation_id, total_share_pct: totalShare, status: 'SUBMITTED' };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'underwriting',
      action: 'CREATE_PLACEMENT',
      entityType: 'placements',
      entityId: placementId,
      transactionRef: placeNumber,
      afterData: created,
    });
    await conn.commit();
    return created;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function approvePlacement(companyId, approverId, placementId, notes = '') {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM placements WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, placementId]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Placement tidak ditemukan.');
    const plc = rows[0];

    if (plc.status === 'APPROVED') {
      throw new AppError(409, 'ERR_DUPLICATE_DOCUMENT', 'Placement ini sudah disetujui sebelumnya.');
    }

    // Enforce Maker-Checker (No Self-Approval)
    enforceMakerChecker(plc.created_by, approverId);

    await conn.query(
      "UPDATE placements SET status = 'APPROVED', approved_by = ?, approved_at = NOW(), updated_by = ? WHERE id = ?",
      [approverId, approverId, placementId]
    );
    await conn.query("UPDATE risks SET status = 'PLACED', updated_by = ? WHERE id = ?", [approverId, plc.risk_id]);

    await conn.query(
      `INSERT INTO approval_logs (company_id, module, entity_type, entity_id, maker_id, approver_id, decision, notes)
       VALUES (?, 'underwriting', 'placements', ?, ?, ?, 'APPROVED', ?)`,
      [companyId, placementId, plc.created_by, approverId, notes || null]
    );

    await recordAudit(conn, {
      companyId,
      userId: approverId,
      module: 'underwriting',
      action: 'APPROVE_PLACEMENT',
      entityType: 'placements',
      entityId: placementId,
      transactionRef: plc.placement_number,
      beforeData: { status: plc.status },
      afterData: { status: 'APPROVED', approved_by: approverId },
    });

    await conn.commit();
    return { id: placementId, placement_number: plc.placement_number, status: 'APPROVED' };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function listPolicies(companyId) {
  const [rows] = await pool.query(
    `SELECT pol.*, c.name AS customer_name, lob.code AS lob_code, lob.name AS lob_name, plc.placement_number
     FROM policies pol
     JOIN customers c ON c.id = pol.customer_id
     JOIN lines_of_business lob ON lob.id = pol.lob_id
     JOIN placements plc ON plc.id = pol.placement_id
     WHERE pol.company_id = ?
     ORDER BY pol.id DESC`,
    [companyId]
  );
  return rows;
}

async function createPolicy(companyId, userId, payload) {
  const { placement_id, policy_number, inception_date, expiry_date, gross_premium } = payload;
  if (!policy_number || !inception_date || !expiry_date) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'policy_number, inception_date, dan expiry_date wajib diisi.');
  }
  if (new Date(expiry_date) <= new Date(inception_date)) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'expiry_date harus lebih besar dari inception_date.');
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [dup] = await conn.query('SELECT id FROM policies WHERE company_id = ? AND policy_number = ?', [companyId, policy_number.trim()]);
    if (dup.length > 0) {
      throw new AppError(409, 'ERR_DUPLICATE_DOCUMENT', `Nomor polis '${policy_number}' sudah terdaftar.`);
    }

    if (payload.source_quotation_id) {
      const [quotationRows] = await conn.query(
        `SELECT id, client_id, cob_id, currency_code, tsi_amount, premium_amount, premium_details_json
         FROM quotation_records
         WHERE company_id = ? AND id = ? AND is_active = 1`,
        [companyId, payload.source_quotation_id]
      );
      if (quotationRows.length === 0) {
        throw new AppError(404, 'ERR_NOT_FOUND', 'Closed quotation tidak ditemukan.');
      }
      const quotation = quotationRows[0];
      let premiumDetails = {};
      try { premiumDetails = JSON.parse(quotation.premium_details_json || '{}'); } catch {}
      const tsiAmount = round2(quotation.tsi_amount ?? premiumDetails.sum_insured ?? 0);
      const grossPremium = round2(gross_premium || quotation.premium_amount || premiumDetails.gross_premium || 0);

      const [res] = await conn.query(
        `INSERT INTO policies (company_id, policy_number, placement_id, customer_id, lob_id, currency_code, inception_date, expiry_date, sum_insured, gross_premium, status, created_by)
         VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, 'CLOSED', ?)`,
        [
          companyId,
          policy_number.trim(),
          quotation.client_id,
          quotation.cob_id,
          quotation.currency_code || 'IDR',
          inception_date,
          expiry_date,
          tsiAmount,
          grossPremium,
          userId,
        ]
      );

      const created = { id: res.insertId, policy_number: policy_number.trim(), placement_id: null, status: 'CLOSED' };
      await recordAudit(conn, {
        companyId,
        userId,
        module: 'underwriting',
        action: 'CREATE_OFFICIAL_POLICY_FROM_CLOSED_QUOTATION',
        entityType: 'policies',
        entityId: res.insertId,
        beforeData: null,
        afterData: created,
      });
      await conn.commit();
      return created;
    }

    const [plcs] = await conn.query(
      `SELECT p.*, r.customer_id, r.lob_id, r.currency_code, r.sum_insured
       FROM placements p JOIN risks r ON r.id = p.risk_id
       WHERE p.company_id = ? AND p.id = ?`,
      [companyId, placement_id]
    );
    if (plcs.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Placement tidak ditemukan.');
    const plc = plcs[0];
    if (plc.status !== 'APPROVED') {
      throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Polis hanya dapat diterbitkan dari Placement berstatus APPROVED.');
    }

    const [res] = await conn.query(
      `INSERT INTO policies (company_id, policy_number, placement_id, customer_id, lob_id, currency_code, inception_date, expiry_date, sum_insured, gross_premium, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`,
      [
        companyId,
        policy_number.trim(),
        placement_id,
        plc.customer_id,
        plc.lob_id,
        plc.currency_code,
        round2(plc.sum_insured),
        round2(gross_premium),
        userId,
      ]
    );

    const created = { id: res.insertId, policy_number: policy_number.trim(), placement_id, status: 'ACTIVE' };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'underwriting',
      action: 'CREATE_POLICY',
      entityType: 'policies',
      entityId: res.insertId,
      transactionRef: policy_number.trim(),
      afterData: created,
    });
    await conn.commit();
    return created;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function createEndorsement(companyId, userId, policyId, payload) {
  const { effective_date, description, premium_delta, endorsement_type, financial_type } = payload;
  if (!effective_date || !description) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'effective_date dan description endorsement wajib diisi.');
  }
  const normalizedType = String(endorsement_type || 'NON_FINANCIAL').trim().toUpperCase();
  if (!['NON_FINANCIAL', 'FINANCIAL'].includes(normalizedType)) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Jenis endorsement tidak valid.');
  }
  const normalizedFinancialType = normalizedType === 'FINANCIAL'
    ? String(financial_type || '').trim().toUpperCase()
    : null;
  if (normalizedType === 'FINANCIAL' && !['CANCELLATION', 'PREMIUM_ADJUSTMENT'].includes(normalizedFinancialType)) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Jenis financial endorsement tidak valid.');
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [pols] = await conn.query('SELECT * FROM policies WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, policyId]);
    if (pols.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Polis tidak ditemukan.');

    const endNumber = await generateDocumentNumber(conn, companyId, 'ENDORSEMENT', 'END');
    const delta = normalizedType === 'NON_FINANCIAL'
      ? 0
      : round2(premium_delta || 0);
    if (normalizedType === 'FINANCIAL' && delta === 0) {
      throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Nilai penyesuaian atau refund premi harus diisi.');
    }
    const newGross = round2(Number(pols[0].gross_premium) + delta);
    if (!Number.isFinite(newGross) || newGross < 0) {
      throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Refund or premium reduction cannot exceed gross premium.');
    }
    const [res] = await conn.query(
      `INSERT INTO policy_endorsements (company_id, policy_id, endorsement_number, effective_date, description, premium_delta, endorsement_type, financial_type, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'APPROVED', ?)`,
      [companyId, policyId, endNumber, effective_date, description.trim(), delta, normalizedType, normalizedFinancialType, userId]
    );

    if (normalizedFinancialType === 'CANCELLATION') {
      await conn.query(
        'UPDATE policies SET gross_premium = ?, status = ?, updated_by = ? WHERE id = ?',
        [newGross, 'CANCELLED', userId, policyId]
      );
    } else {
      await conn.query('UPDATE policies SET gross_premium = ?, updated_by = ? WHERE id = ?', [newGross, userId, policyId]);
    }

    const created = { id: res.insertId, endorsement_number: endNumber, policy_id: policyId, premium_delta: delta, updated_gross_premium: newGross };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'underwriting',
      action: 'CREATE_ENDORSEMENT',
      entityType: 'policy_endorsements',
      entityId: res.insertId,
      transactionRef: endNumber,
      afterData: created,
    });
    await conn.commit();
    return created;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function uploadDocument(companyId, userId, { document_type_id, entity_type, entity_id, file }) {
  if (!file) {
    throw new AppError(400, 'ERR_VALIDATION_FAILED', 'File dokumen wajib diunggah.');
  }
  if (!document_type_id || !entity_type || !entity_id) {
    if (file.path && fs.existsSync(file.path)) fs.unlinkSync(file.path);
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'document_type_id, entity_type, dan entity_id wajib diisi.');
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[verRow]] = await conn.query(
      `SELECT COALESCE(MAX(version_no), 0) AS max_ver
       FROM underwriting_documents
       WHERE company_id = ? AND entity_type = ? AND entity_id = ? AND document_type_id = ?`,
      [companyId, entity_type.toUpperCase(), entity_id, document_type_id]
    );
    const nextVersion = Number(verRow.max_ver) + 1;

    const [res] = await conn.query(
      `INSERT INTO underwriting_documents
       (company_id, document_type_id, entity_type, entity_id, version_no, file_name, stored_path, mime_type, file_size_bytes, status, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`,
      [
        companyId,
        document_type_id,
        entity_type.toUpperCase(),
        entity_id,
        nextVersion,
        file.originalname,
        file.filename,
        file.mimetype,
        file.size,
        userId,
      ]
    );

    const created = {
      id: res.insertId,
      entity_type: entity_type.toUpperCase(),
      entity_id: Number(entity_id),
      version_no: nextVersion,
      file_name: file.originalname,
    };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'underwriting',
      action: 'UPLOAD_DOCUMENT',
      entityType: 'underwriting_documents',
      entityId: res.insertId,
      afterData: created,
    });
    await conn.commit();
    return created;
  } catch (err) {
    await conn.rollback();
    if (file.path && fs.existsSync(file.path)) fs.unlinkSync(file.path);
    throw err;
  } finally {
    conn.release();
  }
}

async function getDocumentForDownload(companyId, docId) {
  const [rows] = await pool.query(
    'SELECT * FROM underwriting_documents WHERE company_id = ? AND id = ?',
    [companyId, docId]
  );
  if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Dokumen tidak ditemukan.');
  const doc = rows[0];
  const fullPath = path.resolve(process.env.UPLOAD_DIR || 'storage/uploads', doc.stored_path);
  if (!fs.existsSync(fullPath)) {
    throw new AppError(404, 'ERR_NOT_FOUND', 'Berkas fisik dokumen tidak ditemukan di storage.');
  }
  return { doc, fullPath };
}

module.exports = {
  getDashboardSummary,
  listRisks,
  getRiskDetail,
  validateMotorPayload,
  createMotorRisk,
  validatePropertyPayload,
  createPropertyRisk,
  listQuotations,
  createQuotation,
  approveQuotation,
  listPlacements,
  createPlacement,
  approvePlacement,
  listPolicies,
  createPolicy,
  createEndorsement,
  uploadDocument,
  getDocumentForDownload,
};
