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
       AND transaction_type = 'QUOTATION'
       AND LOWER(closing_status) = 'closed' AND LOWER(status) = 'closed'`,
    [companyId]
  );
  const [[quotActive]] = await pool.query(
    "SELECT COUNT(*) AS total FROM quotation_records WHERE company_id = ? AND is_active = 1 AND transaction_type = 'QUOTATION'",
    [companyId]
  );
  const [[quotPending]] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM quotation_records
     WHERE company_id = ? AND is_active = 1
       AND transaction_type = 'QUOTATION'
       AND NOT (LOWER(closing_status) = 'closed' AND LOWER(status) = 'closed')`,
    [companyId]
  );
  const [[closedStats]] = await pool.query(
    `SELECT COUNT(*) AS total_closed,
            COALESCE(SUM(premium_amount), 0) AS total_gross_premium,
            COALESCE(SUM(tsi_amount), 0) AS total_sum_insured
     FROM quotation_records
     WHERE company_id = ? AND is_active = 1
       AND transaction_type = 'QUOTATION'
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
       AND transaction_type = 'QUOTATION'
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
       AND qr.transaction_type = 'QUOTATION'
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
       AND qr.transaction_type = 'QUOTATION'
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
       AND qr.transaction_type = 'QUOTATION'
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
       AND qr.transaction_type = 'QUOTATION'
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
    `SELECT DATE_FORMAT(
              CASE WHEN transaction_type = 'ENDORSEMENT' THEN effective_date ELSE inception_date END,
              '%b'
            ) AS month_label,
            MONTH(CASE WHEN transaction_type = 'ENDORSEMENT' THEN effective_date ELSE inception_date END) AS month_num,
            COALESCE(SUM(
              CASE WHEN transaction_type = 'ENDORSEMENT' THEN
                COALESCE(CAST(JSON_UNQUOTE(JSON_EXTRACT(premium_details_json, '$.calculation.gross_delta')) AS DECIMAL(18,2)), 0)
              ELSE premium_amount END
            ), 0) AS total_premium
     FROM quotation_records
     WHERE company_id = ? AND is_active = 1
       AND transaction_type IN ('QUOTATION', 'ENDORSEMENT')
       AND LOWER(closing_status) = 'closed' AND LOWER(status) = 'closed'
       AND YEAR(CASE WHEN transaction_type = 'ENDORSEMENT' THEN effective_date ELSE inception_date END) = YEAR(CURDATE())
     GROUP BY MONTH(CASE WHEN transaction_type = 'ENDORSEMENT' THEN effective_date ELSE inception_date END),
              DATE_FORMAT(
                CASE WHEN transaction_type = 'ENDORSEMENT' THEN effective_date ELSE inception_date END,
                '%b'
              )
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
    `SELECT pol.*, c.name AS customer_name, lob.code AS lob_code, lob.name AS lob_name, plc.placement_number,
            DATE_FORMAT(pol.inception_date, '%Y-%m-%d') AS inception_date_iso,
            DATE_FORMAT(pol.expiry_date, '%Y-%m-%d') AS expiry_date_iso
     FROM policies pol
     JOIN customers c ON c.id = pol.customer_id
     JOIN lines_of_business lob ON lob.id = pol.lob_id
    LEFT JOIN placements plc ON plc.id = pol.placement_id
     WHERE pol.company_id = ?
     ORDER BY pol.id DESC`,
    [companyId]
  );
  return rows;
}

async function insertPolicyFromClosedQuotation(conn, companyId, userId, quotation, policyPayload) {
  const policyNumber = String(policyPayload.policy_number || '').trim();
  if (!policyNumber || !quotation.client_id || !quotation.cob_id) {
    throw new AppError(422, 'ERR_INVALID_SOURCE_DATA', 'Closed Quotation belum memiliki nomor polis, insured, atau COB yang valid.');
  }
  let premiumDetails = {};
  try { premiumDetails = JSON.parse(quotation.premium_details_json || '{}'); } catch {}
  const tsiAmount = round2(quotation.tsi_amount ?? premiumDetails.sum_insured ?? 0);
  const grossPremium = round2(policyPayload.gross_premium || quotation.premium_amount || premiumDetails.gross_premium || 0);

  const [res] = await conn.query(
    `INSERT INTO policies (company_id, policy_number, placement_id, customer_id, lob_id, currency_code, inception_date, expiry_date, sum_insured, gross_premium, status, created_by)
     VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, 'CLOSED', ?)`,
    [
      companyId,
      policyNumber,
      quotation.client_id,
      quotation.cob_id,
      quotation.currency_code || 'IDR',
      policyPayload.inception_date,
      policyPayload.expiry_date,
      tsiAmount,
      grossPremium,
      userId,
    ]
  );

  const created = { id: res.insertId, policy_number: policyNumber, placement_id: null, status: 'CLOSED' };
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
  return created;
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
         WHERE company_id = ? AND id = ? AND is_active = 1 AND transaction_type = 'QUOTATION'`,
        [companyId, payload.source_quotation_id]
      );
      if (quotationRows.length === 0) {
        throw new AppError(404, 'ERR_NOT_FOUND', 'Closed quotation tidak ditemukan.');
      }
      const quotation = quotationRows[0];
      const created = await insertPolicyFromClosedQuotation(conn, companyId, userId, quotation, {
        policy_number,
        inception_date,
        expiry_date,
        gross_premium,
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

function parseEndorsementPercent(value, fieldName) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', `${fieldName} harus antara 0 dan 100.`);
  }
  return parsed;
}

function parseEndorsementAmount(value, fieldName) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', `${fieldName} harus berupa angka nol atau lebih.`);
  }
  return parsed;
}

function parseEndorsementDate(value, fieldName) {
  const text = String(value || '').trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) throw new AppError(422, 'ERR_VALIDATION_FAILED', `${fieldName} tidak valid.`);
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (date.toISOString().slice(0, 10) !== text) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', `${fieldName} tidak valid.`);
  }
  return text;
}

function endorsementDaysBetween(startDate, endDate) {
  const start = Date.parse(`${startDate}T00:00:00Z`);
  const end = Date.parse(`${endDate}T00:00:00Z`);
  return Math.round((end - start) / 86400000);
}

function calculateEndorsementPremium(params) {
  const details = params.details;
  if (params.endorsementType === 'NON_FINANCIAL') {
    return { grossDelta: 0, discountDelta: 0, netDelta: 0, policyFee: 0, stampDuty: 0 };
  }

  const discountPct = parseEndorsementPercent(details.discount_pct ?? 0, 'Discount');
  if (params.financialType === 'PREMIUM_ADJUSTMENT') {
    const newSumInsured = parseEndorsementAmount(details.new_sum_insured, 'Amended Sum Insured');
    const annualRatePct = parseEndorsementPercent(details.rate_pct, 'Rate');
    const prorataDays = Number(details.prorata_days);
    if (!Number.isInteger(prorataDays) || prorataDays < 0 || prorataDays > 365) {
      throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Pro-Rata Days harus antara 0 dan 365.');
    }
    const grossDelta = round2((newSumInsured - Number(params.policy.sum_insured)) * annualRatePct / 100 * prorataDays / 365);
    const discountDelta = round2(grossDelta * discountPct / 100);
    const policyFee = parseEndorsementAmount(details.policy_fee ?? 0, 'Policy Fee');
    const stampDuty = parseEndorsementAmount(details.stamp_duty ?? 0, 'Stamp Duty');
    return {
      grossDelta,
      discountDelta,
      netDelta: round2(grossDelta - discountDelta + policyFee + stampDuty),
      policyFee,
      stampDuty,
      newSumInsured,
      prorataDays,
      ratePct: annualRatePct,
      discountPct,
    };
  }

  const daysOnRisk = endorsementDaysBetween(params.policy.inception_date, params.effectiveDate);
  const basis = String(details.refund_basis || 'PRO_RATA').trim().toUpperCase();
  if (!['PRO_RATA', 'SHORT_PERIOD'].includes(basis)) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Basis refund cancellation tidak valid.');
  }
  let earnedFraction;
  if (basis === 'SHORT_PERIOD') {
    const months = Math.max(1, Math.ceil(daysOnRisk / 30));
    earnedFraction = months > 9 ? 1 : Math.min(1, (months + 1) / 12);
  } else {
    earnedFraction = Math.min(1, Math.max(0, daysOnRisk) / 365);
  }
  const grossDelta = round2(-Number(params.policy.gross_premium) * (1 - earnedFraction));
  const discountDelta = round2(-Math.abs(grossDelta) * discountPct / 100);
  return {
    grossDelta,
    discountDelta,
    netDelta: round2(grossDelta - discountDelta),
    policyFee: 0,
    stampDuty: 0,
    daysOnRisk,
    refundBasis: basis,
    discountPct,
    earnedFraction,
  };
}

function parseEndorsementJson(value, fallback, fieldName) {
  if (!value) return fallback;
  try {
    const parsed = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object') throw new Error('Invalid JSON shape');
    return parsed;
  } catch {
    throw new AppError(500, 'ERR_INVALID_SOURCE_DATA', `${fieldName} pada sumber quotation tidak valid.`);
  }
}

function resolveEndorsementInsurers(placementShares, quotationRecord, defaultCommissionPct = 0) {
  if (placementShares.length) {
    return placementShares.map((share) => ({
      insurer_id: Number(share.insurer_id),
      insurer_name: share.insurer_name,
      share_pct: Number(share.share_percentage),
      commission_pct: Number(share.commission_rate),
    }));
  }
  const quotationInsurers = parseEndorsementJson(quotationRecord?.insurers_json, [], 'Data insurer');
  if (!Array.isArray(quotationInsurers)) {
    throw new AppError(500, 'ERR_INVALID_SOURCE_DATA', 'Data insurer pada sumber quotation harus berupa daftar.');
  }
  return quotationInsurers.map((insurer) => ({
    insurer_id: Number(insurer.insurer_id),
    insurer_name: insurer.insurer_name || insurer.name || '',
    share_pct: Number(insurer.share_pct ?? insurer.share_percentage ?? 0),
    commission_pct: Number(insurer.brokerage_pct ?? insurer.commission_rate ?? insurer.commission_pct ?? defaultCommissionPct),
  })).filter((insurer) => insurer.insurer_id > 0 && insurer.share_pct > 0);
}

function calculateEndorsementAccounting(params) {
  const premiumBasis = round2(params.grossDelta - params.discountDelta);
  const commissionAmount = round2(params.insurers.reduce((sum, insurer) => (
    sum + premiumBasis * insurer.commission_pct / 100 * insurer.share_pct / 100
  ), 0));
  const pphPct = parseEndorsementPercent(params.pphPct, 'PPh');
  const ppnPct = parseEndorsementPercent(params.ppnPct, 'PPN');
  return {
    premiumBasis,
    commissionAmount,
    taxAmount: round2(commissionAmount * (pphPct + ppnPct) / 100),
    totalReceivable: round2(premiumBasis + params.policyFee + params.stampDuty),
    netPayableInsurer: round2(premiumBasis - commissionAmount),
  };
}

async function createEndorsement(companyId, userId, policyId, payload, sourceQuotationId = null) {
  const details = payload.details && typeof payload.details === 'object' ? payload.details : {};
  const endorsementType = String(payload.endorsement_type || '').trim().toUpperCase();
  const financialType = endorsementType === 'CANCELLATION'
    ? 'CANCELLATION'
    : String(payload.financial_type || '').trim().toUpperCase();
  const normalizedType = endorsementType === 'CANCELLATION' ? 'FINANCIAL' : endorsementType;
  if (!['NON_FINANCIAL', 'FINANCIAL'].includes(normalizedType)) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Jenis endorsement tidak valid.');
  }
  if (normalizedType === 'FINANCIAL' && !['CANCELLATION', 'PREMIUM_ADJUSTMENT'].includes(financialType)) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Jenis financial endorsement tidak valid.');
  }
  const effectiveDate = parseEndorsementDate(payload.effective_date, 'Effective Date');
  const description = String(payload.description || '').trim();
  if (!description) throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Description endorsement wajib diisi.');
  if (normalizedType === 'NON_FINANCIAL'
    || (normalizedType === 'FINANCIAL' && financialType === 'PREMIUM_ADJUSTMENT')) {
    if (!String(details.change_description || '').trim()
      || !String(details.previous_wording || '').trim()
      || !String(details.amended_wording || '').trim()) {
      throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Description of Change, As Previously Stated, dan Amended to Read wajib diisi.');
    }
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    let resolvedPolicyId = policyId ? Number(policyId) : null;
    let sourceQuotation = null;
    let policy = null;
    if (sourceQuotationId !== null && sourceQuotationId !== undefined) {
      const quotationId = Number(sourceQuotationId);
      if (!Number.isSafeInteger(quotationId) || quotationId <= 0) {
        throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Closed Quotation tidak valid.');
      }
      const [sourceRows] = await conn.query(
        `SELECT qr.*,
                DATE_FORMAT(qr.inception_date, '%Y-%m-%d') AS source_inception_date,
                DATE_FORMAT(qr.expiry_date, '%Y-%m-%d') AS source_expiry_date
         FROM quotation_records qr
         WHERE qr.company_id = ? AND qr.id = ? AND qr.is_active = 1
           AND qr.transaction_type = 'QUOTATION'
           AND LOWER(qr.status) = 'closed' AND LOWER(qr.closing_status) = 'closed'
         FOR UPDATE`,
        [companyId, quotationId]
      );
      if (sourceRows.length === 0) {
        throw new AppError(404, 'ERR_NOT_FOUND', 'Closed Quotation tidak ditemukan atau belum berstatus Closed.');
      }
      sourceQuotation = sourceRows[0];
      const sourcePolicyNumber = String(sourceQuotation.policy_no || '').trim();
      const inceptionDate = String(sourceQuotation.source_inception_date || sourceQuotation.inception_date || '').slice(0, 10);
      const expiryDate = String(sourceQuotation.source_expiry_date || sourceQuotation.expiry_date || sourceQuotation.conversion_to || '').slice(0, 10);
      if (!sourcePolicyNumber || !sourceQuotation.client_id || !sourceQuotation.cob_id) {
        throw new AppError(422, 'ERR_INVALID_SOURCE_DATA', 'Closed Quotation belum memiliki nomor polis, insured, atau COB yang valid.');
      }
      parseEndorsementDate(inceptionDate, 'Inception Date');
      parseEndorsementDate(expiryDate, 'Expiry Date');
      if (expiryDate <= inceptionDate) {
        throw new AppError(422, 'ERR_INVALID_SOURCE_DATA', 'Masa berlaku Closed Quotation tidak valid.');
      }
      const sourcePremium = parseEndorsementJson(sourceQuotation.premium_details_json, {}, 'Premium details');
      policy = {
        id: null,
        policy_number: sourcePolicyNumber,
        placement_id: null,
        customer_id: sourceQuotation.client_id,
        lob_id: sourceQuotation.cob_id,
        currency_code: sourceQuotation.currency_code || 'IDR',
        inception_date: inceptionDate,
        expiry_date: expiryDate,
        sum_insured: round2(sourceQuotation.tsi_amount ?? sourcePremium.sum_insured ?? 0),
        gross_premium: round2(sourcePremium.gross_premium || sourceQuotation.premium_amount || 0),
        status: 'CLOSED',
      };
      resolvedPolicyId = null;
    } else {
      if (!Number.isSafeInteger(resolvedPolicyId) || resolvedPolicyId <= 0) {
        throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Polis resmi atau Closed Quotation yang valid diperlukan untuk endorsement.');
      }
      const [pols] = await conn.query(
        `SELECT pol.*, c.name AS customer_name, lob.name AS lob_name,
                DATE_FORMAT(pol.inception_date, '%Y-%m-%d') AS endorsement_inception_date,
                DATE_FORMAT(pol.expiry_date, '%Y-%m-%d') AS endorsement_expiry_date
         FROM policies pol
         JOIN customers c ON c.id = pol.customer_id
         JOIN lines_of_business lob ON lob.id = pol.lob_id
         WHERE pol.company_id = ? AND pol.id = ? FOR UPDATE`,
        [companyId, resolvedPolicyId]
      );
      if (pols.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Polis tidak ditemukan.');
      policy = pols[0];
      policy.inception_date = policy.endorsement_inception_date;
      policy.expiry_date = policy.endorsement_expiry_date;
    }
    if (policy.status === 'CANCELLED') throw new AppError(409, 'ERR_INVALID_STATE', 'Polis yang sudah dibatalkan tidak dapat di-endorse kembali.');
    if (effectiveDate < String(policy.inception_date).slice(0, 10) || effectiveDate > String(policy.expiry_date).slice(0, 10)) {
      throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Effective Date harus berada dalam periode polis.');
    }
    const policyEndorsementPrefix = `${policy.policy_number}-END-`;
    const [pendingEndorsements] = await conn.query(
      `SELECT id FROM policy_endorsements
       WHERE company_id = ? AND LEFT(endorsement_number, CHAR_LENGTH(?)) = ?
         AND status = 'PENDING_INSURER'
       LIMIT 1 FOR UPDATE`,
      [companyId, policyEndorsementPrefix, policyEndorsementPrefix]
    );
    if (pendingEndorsements.length > 0) {
      throw new AppError(409, 'ERR_ENDORSEMENT_PENDING', 'Polis ini masih memiliki endorsement yang menunggu pengembalian dari insurer.');
    }
    const [[issueDateRow]] = await conn.query("SELECT DATE_FORMAT(CURRENT_DATE, '%Y-%m-%d') AS issue_date");

    let quotation = sourceQuotation;
    if (!quotation) {
      const [quotationRows] = await conn.query(
        `SELECT qr.*, lob.name AS cob_name
         FROM quotation_records qr
         LEFT JOIN lines_of_business lob ON lob.id = qr.cob_id
         WHERE qr.company_id = ? AND qr.policy_no = ? AND qr.is_active = 1
           AND qr.transaction_type = 'QUOTATION'
         ORDER BY qr.id DESC LIMIT 1`,
        [companyId, policy.policy_number]
      );
      quotation = quotationRows[0] || null;
    }
    const quotationPremium = parseEndorsementJson(quotation?.premium_details_json, {}, 'Premium details');
    let insurers = [];
    if (normalizedType === 'FINANCIAL') {
      const [placementShares] = policy.placement_id
        ? await conn.query(
          `SELECT ps.insurer_id, ps.share_percentage, ps.commission_rate, ic.name AS insurer_name
           FROM placement_shares ps
           JOIN insurance_companies ic ON ic.id = ps.insurer_id
           WHERE ps.placement_id = ? ORDER BY ps.is_leader DESC, ps.id ASC`,
          [policy.placement_id]
        )
        : [[]];
      insurers = resolveEndorsementInsurers(placementShares, quotation, Number(quotationPremium.brokerage_pct ?? 0));
    }
    const calculation = calculateEndorsementPremium({
      policy,
      details,
      endorsementType: normalizedType,
      financialType,
      effectiveDate,
    });
    const grossDelta = calculation.grossDelta;
    const newGross = round2(Number(policy.gross_premium) + grossDelta);
    if (!Number.isFinite(newGross) || newGross < 0) {
      throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Refund atau pengurangan premi melebihi gross premium polis.');
    }
    const newSumInsured = calculation.newSumInsured ?? Number(policy.sum_insured);
    const accounting = normalizedType === 'FINANCIAL'
      ? calculateEndorsementAccounting({
        grossDelta,
        discountDelta: calculation.discountDelta,
        policyFee: calculation.policyFee,
        stampDuty: calculation.stampDuty,
        insurers,
        pphPct: quotationPremium.pph_pct ?? 0,
        ppnPct: quotationPremium.ppn_pct ?? 0,
      })
      : { premiumBasis: 0, commissionAmount: 0, taxAmount: 0, totalReceivable: 0, netPayableInsurer: 0 };
    const { commissionAmount, taxAmount, totalReceivable, netPayableInsurer } = accounting;
    const dueDate = (input, days) => {
      const sourceDate = input ? parseEndorsementDate(input, 'Due Date') : effectiveDate;
      const date = new Date(`${sourceDate}T00:00:00Z`);
      if (!input) date.setUTCDate(date.getUTCDate() + days);
      return date.toISOString().slice(0, 10);
    };
    const clientDueDate = dueDate(details.client_due_date, 15);
    const insurerDueDate = dueDate(details.insurer_due_date, 30);
    if (clientDueDate < effectiveDate || insurerDueDate < effectiveDate) {
      throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Due Date tidak boleh lebih awal dari Effective Date.');
    }

    if (normalizedType === 'FINANCIAL' && netPayableInsurer !== 0 && !insurers.length) {
      throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Data insurer/co-insurance pada quotation atau placement diperlukan untuk membuat ledger payable.');
    }
    if (insurers.some((insurer) => !Number.isFinite(insurer.share_pct) || insurer.share_pct <= 0 || insurer.share_pct > 100)) {
      throw new AppError(422, 'ERR_INVALID_SOURCE_DATA', 'Persentase share insurer pada sumber quotation tidak valid.');
    }
    if (insurers.some((insurer) => !Number.isFinite(insurer.commission_pct) || insurer.commission_pct < 0 || insurer.commission_pct > 100)) {
      throw new AppError(422, 'ERR_INVALID_SOURCE_DATA', 'Persentase commission insurer pada sumber quotation tidak valid.');
    }
    if (insurers.length && Math.abs(insurers.reduce((sum, insurer) => sum + insurer.share_pct, 0) - 100) >= 0.001) {
      throw new AppError(422, 'ERR_INVALID_SOURCE_DATA', 'Total share insurer pada sumber quotation harus 100%.');
    }

    const endorsementPrefix = policyEndorsementPrefix;
    const [existingEndorsements] = await conn.query(
      `SELECT endorsement_number FROM policy_endorsements
       WHERE company_id = ? AND LEFT(endorsement_number, CHAR_LENGTH(?)) = ? FOR UPDATE`,
      [companyId, endorsementPrefix, endorsementPrefix]
    );
    const lastEndorsementSequence = existingEndorsements.reduce((max, row) => {
      const suffix = String(row.endorsement_number || '').startsWith(endorsementPrefix)
        ? Number(String(row.endorsement_number).slice(endorsementPrefix.length))
        : 0;
      return Number.isInteger(suffix) ? Math.max(max, suffix) : max;
    }, 0);
    const endNumber = `${endorsementPrefix}${String(lastEndorsementSequence + 1).padStart(2, '0')}`;
    const detailsToSave = {
      ...details,
      issue_date: issueDateRow.issue_date,
      client_due_date: clientDueDate,
      insurer_due_date: insurerDueDate,
      policy_snapshot: {
        sum_insured: Number(policy.sum_insured),
        gross_premium: Number(policy.gross_premium),
      },
      endorsement_insurers: insurers,
      pph_pct: Number(quotationPremium.pph_pct ?? 0),
      ppn_pct: Number(quotationPremium.ppn_pct ?? 0),
      calculation: {
        gross_delta: grossDelta,
        discount_delta: calculation.discountDelta,
        policy_fee: calculation.policyFee,
        stamp_duty: calculation.stampDuty,
        net_delta: calculation.netDelta,
        premium_basis: accounting.premiumBasis,
        commission_amount: commissionAmount,
        tax_amount: taxAmount,
        total_receivable: totalReceivable,
        net_payable_insurer: netPayableInsurer,
        new_sum_insured: newSumInsured,
        prorata_days: calculation.prorataDays ?? null,
        rate_pct: calculation.ratePct ?? null,
        discount_pct: calculation.discountPct ?? null,
        refund_basis: calculation.refundBasis ?? null,
        days_on_risk: calculation.daysOnRisk ?? null,
        earned_fraction: calculation.earnedFraction ?? null,
      },
    };
    const [res] = await conn.query(
      `INSERT INTO policy_endorsements
       (company_id, policy_id, source_quotation_id, endorsement_number, effective_date, description, premium_delta, endorsement_type, financial_type, endorsement_details_json, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_INSURER', ?)`,
      [companyId, resolvedPolicyId, sourceQuotation?.id || null, endNumber, effectiveDate, description, grossDelta, normalizedType, normalizedType === 'FINANCIAL' ? financialType : null, JSON.stringify(detailsToSave), userId]
    );
    const registrationNo = `END/${res.insertId}`;
    const registrationPremiumDetails = {
      ...quotationPremium,
      sum_insured: newSumInsured,
      gross_premium: newGross,
      endorsement_type: normalizedType === 'FINANCIAL' ? financialType : normalizedType,
      calculation: detailsToSave.calculation,
    };
    const [registrationResult] = await conn.query(
      `INSERT INTO quotation_records
       (company_id, reg_no, quotation_year, type_ins, cob_id, sub_cob_id, endors, client_id,
        client_qq, address, marketing_id, agent_id, payment_type, inception_date, expiry_date,
        currency_code, rate_pct, policy_no, effective_date, closing_status, status, premium_amount,
        tsi_amount, rate_type, endors_nota, co_insurance, insurers_json, premium_details_json,
        wording_clauses_json, transaction_type, endorsement_id, created_by)
       VALUES (?, ?, ?, ?, ?, ?, 'ENDORSEMENT', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
        'Not Closed', 'Not Closed', ?, ?, ?, ?, ?, ?, ?, ?, 'ENDORSEMENT', ?, ?)`,
      [
        companyId,
        registrationNo,
        String(issueDateRow.issue_date).slice(0, 4),
        quotation?.type_ins || 'GI',
        quotation?.cob_id || policy.lob_id,
        quotation?.sub_cob_id || null,
        policy.customer_id,
        details.client_qq || quotation?.client_qq || null,
        details.correspondence_address || quotation?.address || null,
        quotation?.marketing_id || null,
        quotation?.agent_id || null,
        quotation?.payment_type || 'Direct',
        policy.inception_date,
        policy.expiry_date,
        policy.currency_code || 'IDR',
        calculation.ratePct ?? quotation?.rate_pct ?? 0,
        policy.policy_number,
        effectiveDate,
        calculation.netDelta,
        newSumInsured,
        quotation?.rate_type || 'Flat',
        endNumber,
        quotation?.co_insurance || 'No',
        quotation?.insurers_json || JSON.stringify(insurers),
        JSON.stringify(registrationPremiumDetails),
        JSON.stringify({
          endorsement_type: normalizedType,
          previous_wording: details.previous_wording || '',
          amended_wording: details.amended_wording || '',
        }),
        res.insertId,
        userId,
      ]
    );

    const created = {
      id: res.insertId,
      endorsement_number: endNumber,
      issue_date: issueDateRow.issue_date,
      registration_id: registrationResult.insertId,
      registration_no: registrationNo,
      policy_id: resolvedPolicyId,
      endorsement_type: normalizedType,
      financial_type: normalizedType === 'FINANCIAL' ? financialType : null,
      status: 'PENDING_INSURER',
      premium_delta: grossDelta,
      net_premium_delta: calculation.netDelta,
      updated_gross_premium: newGross,
      updated_sum_insured: newSumInsured,
      billing_note: null,
      calculation: detailsToSave.calculation,
    };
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

async function createEndorsementFromQuotation(companyId, userId, quotationId, payload) {
  return createEndorsement(companyId, userId, null, payload, quotationId);
}

async function updateEndorsement(companyId, userId, endorsementId, payload) {
  const inputDetails = payload.details && typeof payload.details === 'object' && !Array.isArray(payload.details)
    ? payload.details
    : {};
  const effectiveDate = parseEndorsementDate(payload.effective_date, 'Effective Date');
  const description = String(payload.description || '').trim();
  if (!description) throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Description endorsement wajib diisi.');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query(
      `SELECT pe.id, pe.policy_id, pe.endorsement_number, pe.effective_date,
              pe.description, pe.premium_delta, pe.endorsement_type, pe.financial_type,
              pe.endorsement_details_json, pe.status,
              pol.sum_insured AS current_sum_insured, pol.gross_premium AS current_gross_premium,
              pol.status AS policy_status,
              COALESCE(DATE_FORMAT(pol.inception_date, '%Y-%m-%d'), DATE_FORMAT(source_qr.inception_date, '%Y-%m-%d')) AS inception_date,
              COALESCE(
                DATE_FORMAT(pol.expiry_date, '%Y-%m-%d'),
                DATE_FORMAT(source_qr.expiry_date, '%Y-%m-%d'),
                DATE_FORMAT(source_qr.conversion_to, '%Y-%m-%d')
              ) AS expiry_date,
              qr.id AS registration_id, qr.status AS registration_status,
              qr.closing_status AS registration_closing_status, qr.premium_details_json,
              qr.wording_clauses_json, qr.rate_pct AS registration_rate_pct
       FROM policy_endorsements pe
       LEFT JOIN policies pol ON pol.id = pe.policy_id AND pol.company_id = pe.company_id
       LEFT JOIN quotation_records source_qr
         ON source_qr.id = pe.source_quotation_id AND source_qr.company_id = pe.company_id
       JOIN quotation_records qr ON qr.endorsement_id = pe.id AND qr.company_id = pe.company_id
       WHERE pe.company_id = ? AND pe.id = ? AND qr.is_active = 1
       FOR UPDATE`,
      [companyId, endorsementId]
    );
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Pendaftaran endorsement tidak ditemukan.');
    const endorsement = rows[0];
    if (endorsement.status !== 'PENDING_INSURER'
      || endorsement.registration_status === 'Closed'
      || (endorsement.registration_closing_status === 'Closed' && endorsement.registration_status !== 'Re Open')) {
      throw new AppError(409, 'ERR_INVALID_STATE', 'Endorsement yang sudah diproses tidak dapat diubah.');
    }
    if (endorsement.policy_status === 'CANCELLED') {
      throw new AppError(409, 'ERR_INVALID_STATE', 'Polis yang sudah dibatalkan tidak dapat di-endorse kembali.');
    }

    const endorsementType = String(endorsement.endorsement_type || '').toUpperCase();
    const financialType = String(endorsement.financial_type || '').toUpperCase();
    const requestedType = String(payload.endorsement_type || '').trim().toUpperCase();
    const requestedFinancialType = String(payload.financial_type || financialType).trim().toUpperCase();
    const requestedNormalizedType = requestedType === 'CANCELLATION' ? 'FINANCIAL' : requestedType;
    if (requestedNormalizedType !== endorsementType
      || (endorsementType === 'FINANCIAL' && requestedFinancialType !== financialType)) {
      throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Jenis endorsement tidak dapat diubah.');
    }

    if (endorsementType === 'NON_FINANCIAL'
      || (endorsementType === 'FINANCIAL' && financialType === 'PREMIUM_ADJUSTMENT')) {
      if (!String(inputDetails.change_description || '').trim()
        || !String(inputDetails.previous_wording || '').trim()
        || !String(inputDetails.amended_wording || '').trim()) {
        throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Description of Change, As Previously Stated, dan Amended to Read wajib diisi.');
      }
    }
    if (effectiveDate < endorsement.inception_date || effectiveDate > endorsement.expiry_date) {
      throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Effective Date harus berada dalam periode polis.');
    }

    const savedDetails = parseEndorsementJson(endorsement.endorsement_details_json, null, 'Endorsement details');
    const snapshot = savedDetails?.policy_snapshot;
    const snapshotSumInsured = Number(snapshot?.sum_insured);
    const snapshotGrossPremium = Number(snapshot?.gross_premium);
    const reopenedPolicyValues = savedDetails?.reopened_policy_values || snapshot;
    const reopenedSumInsured = Number(reopenedPolicyValues?.sum_insured);
    const reopenedGrossPremium = Number(reopenedPolicyValues?.gross_premium);
    if (!Number.isFinite(snapshotSumInsured) || !Number.isFinite(snapshotGrossPremium)
      || !Number.isFinite(reopenedSumInsured) || !Number.isFinite(reopenedGrossPremium)
      || (endorsement.policy_id
        && (round2(Number(endorsement.current_sum_insured)) !== round2(reopenedSumInsured)
          || round2(Number(endorsement.current_gross_premium)) !== round2(reopenedGrossPremium)))) {
      throw new AppError(409, 'ERR_POLICY_CHANGED', 'Nilai polis berubah setelah endorsement dibuat. Periksa kembali endorsement sebelum mengubahnya.');
    }

    const details = { ...savedDetails };
    for (const key of [
      'insured_name', 'client_qq', 'correspondence_address', 'cob_name', 'sub_cob_name',
      'approval_stage', 'insurer_name', 'change_description', 'previous_wording',
      'amended_wording', 'discount_pct', 'client_due_date', 'insurer_due_date',
      'new_sum_insured', 'rate_pct', 'prorata_days', 'policy_fee', 'stamp_duty',
      'refund_basis',
    ]) {
      if (inputDetails[key] !== undefined) details[key] = inputDetails[key];
    }

    const calculation = calculateEndorsementPremium({
      policy: {
        sum_insured: snapshotSumInsured,
        gross_premium: snapshotGrossPremium,
        inception_date: endorsement.inception_date,
      },
      details,
      endorsementType,
      financialType,
      effectiveDate,
    });
    const grossDelta = calculation.grossDelta;
    const newGross = round2(snapshotGrossPremium + grossDelta);
    if (!Number.isFinite(newGross) || newGross < 0) {
      throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Refund atau pengurangan premi melebihi gross premium polis.');
    }
    const newSumInsured = calculation.newSumInsured ?? snapshotSumInsured;
    const insurers = Array.isArray(savedDetails.endorsement_insurers) ? savedDetails.endorsement_insurers : [];
    const accounting = endorsementType === 'FINANCIAL'
      ? calculateEndorsementAccounting({
        grossDelta,
        discountDelta: calculation.discountDelta,
        policyFee: calculation.policyFee,
        stampDuty: calculation.stampDuty,
        insurers,
        pphPct: savedDetails.pph_pct ?? 0,
        ppnPct: savedDetails.ppn_pct ?? 0,
      })
      : { premiumBasis: 0, commissionAmount: 0, taxAmount: 0, totalReceivable: 0, netPayableInsurer: 0 };
    const { commissionAmount, taxAmount, totalReceivable, netPayableInsurer } = accounting;
    if (endorsementType === 'FINANCIAL' && netPayableInsurer !== 0 && !insurers.length) {
      throw new AppError(422, 'ERR_INVALID_SOURCE_DATA', 'Data insurer/co-insurance pada endorsement tidak tersedia untuk ledger payable.');
    }
    if (insurers.some((insurer) => !Number.isFinite(Number(insurer.share_pct))
      || Number(insurer.share_pct) <= 0 || Number(insurer.share_pct) > 100)) {
      throw new AppError(422, 'ERR_INVALID_SOURCE_DATA', 'Persentase share insurer pada endorsement tidak valid.');
    }
    if (insurers.some((insurer) => !Number.isFinite(Number(insurer.commission_pct))
      || Number(insurer.commission_pct) < 0 || Number(insurer.commission_pct) > 100)) {
      throw new AppError(422, 'ERR_INVALID_SOURCE_DATA', 'Persentase commission insurer pada endorsement tidak valid.');
    }
    if (insurers.length && Math.abs(insurers.reduce((sum, insurer) => sum + Number(insurer.share_pct), 0) - 100) >= 0.001) {
      throw new AppError(422, 'ERR_INVALID_SOURCE_DATA', 'Total share insurer pada endorsement harus 100%.');
    }

    const dueDate = (input, days) => {
      const sourceDate = input ? parseEndorsementDate(input, 'Due Date') : effectiveDate;
      const date = new Date(`${sourceDate}T00:00:00Z`);
      if (!input) date.setUTCDate(date.getUTCDate() + days);
      return date.toISOString().slice(0, 10);
    };
    const clientDueDate = dueDate(details.client_due_date, 15);
    const insurerDueDate = dueDate(details.insurer_due_date, 30);
    if (clientDueDate < effectiveDate || insurerDueDate < effectiveDate) {
      throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Due Date tidak boleh lebih awal dari Effective Date.');
    }

    const calculationDetails = {
      gross_delta: grossDelta,
      discount_delta: calculation.discountDelta,
      policy_fee: calculation.policyFee,
      stamp_duty: calculation.stampDuty,
      net_delta: calculation.netDelta,
      premium_basis: accounting.premiumBasis,
      commission_amount: commissionAmount,
      tax_amount: taxAmount,
      total_receivable: totalReceivable,
      net_payable_insurer: netPayableInsurer,
      new_sum_insured: newSumInsured,
      prorata_days: calculation.prorataDays ?? null,
      rate_pct: calculation.ratePct ?? null,
      discount_pct: calculation.discountPct ?? null,
      refund_basis: calculation.refundBasis ?? null,
      days_on_risk: calculation.daysOnRisk ?? null,
      earned_fraction: calculation.earnedFraction ?? null,
    };
    const detailsToSave = {
      ...details,
      client_due_date: clientDueDate,
      insurer_due_date: insurerDueDate,
      calculation: calculationDetails,
    };
    const registrationPremium = parseEndorsementJson(endorsement.premium_details_json, {}, 'Premium details');
    const wordingClauses = parseEndorsementJson(endorsement.wording_clauses_json, {}, 'Wording clauses');
    const registrationPremiumDetails = {
      ...registrationPremium,
      sum_insured: newSumInsured,
      gross_premium: newGross,
      endorsement_type: endorsementType === 'FINANCIAL' ? financialType : endorsementType,
      calculation: calculationDetails,
    };
    const registrationWording = {
      ...wordingClauses,
      endorsement_type: endorsementType,
      previous_wording: details.previous_wording || '',
      amended_wording: details.amended_wording || '',
    };

    await conn.query(
      `UPDATE policy_endorsements
       SET effective_date = ?, description = ?, premium_delta = ?, endorsement_details_json = ?
       WHERE company_id = ? AND id = ?`,
      [effectiveDate, description, grossDelta, JSON.stringify(detailsToSave), companyId, endorsementId]
    );
    await conn.query(
      `UPDATE quotation_records
       SET effective_date = ?, client_qq = ?, address = ?, rate_pct = ?, premium_amount = ?, tsi_amount = ?,
           premium_details_json = ?, wording_clauses_json = ?, updated_by = ?, version_no = version_no + 1
       WHERE company_id = ? AND id = ?`,
      [
        effectiveDate,
        details.client_qq || null,
        details.correspondence_address || null,
        calculation.ratePct ?? endorsement.registration_rate_pct,
        calculation.netDelta,
        newSumInsured,
        JSON.stringify(registrationPremiumDetails),
        JSON.stringify(registrationWording),
        userId,
        companyId,
        endorsement.registration_id,
      ]
    );
    const updated = {
      id: Number(endorsement.id),
      endorsement_number: endorsement.endorsement_number,
      issue_date: details.issue_date,
      registration_id: Number(endorsement.registration_id),
      status: endorsement.status,
      calculation: calculationDetails,
    };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'underwriting',
      action: 'UPDATE_ENDORSEMENT',
      entityType: 'policy_endorsements',
      entityId: endorsement.id,
      transactionRef: endorsement.endorsement_number,
      beforeData: {
        effective_date: endorsement.effective_date,
        description: endorsement.description,
        premium_delta: endorsement.premium_delta,
        endorsement_details: savedDetails,
      },
      afterData: updated,
    });
    await conn.commit();
    return updated;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function closeEndorsement(companyId, userId, endorsementId) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query(
      `SELECT pe.id, pe.policy_id, pe.source_quotation_id, pe.endorsement_number, pe.effective_date,
              pe.endorsement_type, pe.financial_type, pe.endorsement_details_json, pe.status,
              COALESCE(pol.customer_id, source_qr.client_id) AS customer_id,
              pol.status AS policy_status, pol.sum_insured AS current_sum_insured,
              pol.gross_premium AS current_gross_premium,
              COALESCE(pol.currency_code, source_qr.currency_code, 'IDR') AS currency_code,
              COALESCE(DATE_FORMAT(pol.inception_date, '%Y-%m-%d'), DATE_FORMAT(source_qr.inception_date, '%Y-%m-%d')) AS inception_date,
              qr.id AS registration_id, qr.reg_no AS registration_no,
              qr.status AS registration_status, qr.closing_status AS registration_closing_status
       FROM policy_endorsements pe
       LEFT JOIN policies pol ON pol.id = pe.policy_id AND pol.company_id = pe.company_id
       LEFT JOIN quotation_records source_qr
         ON source_qr.id = pe.source_quotation_id AND source_qr.company_id = pe.company_id
       JOIN quotation_records qr ON qr.endorsement_id = pe.id AND qr.company_id = pe.company_id
       WHERE pe.company_id = ? AND pe.id = ? AND qr.is_active = 1
       FOR UPDATE`,
      [companyId, endorsementId]
    );
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Pendaftaran endorsement tidak ditemukan.');
    const endorsement = rows[0];
    if (endorsement.status !== 'PENDING_INSURER'
      || endorsement.registration_status === 'Closed'
      || (endorsement.registration_closing_status === 'Closed' && endorsement.registration_status !== 'Re Open')) {
      throw new AppError(409, 'ERR_INVALID_STATE', 'Endorsement ini tidak lagi menunggu pengembalian dari insurer.');
    }
    if (endorsement.policy_status === 'CANCELLED') {
      throw new AppError(409, 'ERR_INVALID_STATE', 'Polis sudah dibatalkan sebelum endorsement dapat ditutup.');
    }

    const details = parseEndorsementJson(endorsement.endorsement_details_json, null, 'Endorsement details');
    const snapshot = details?.policy_snapshot;
    if (!snapshot || !details.calculation) {
      throw new AppError(500, 'ERR_INVALID_SOURCE_DATA', 'Data dasar perhitungan endorsement tidak lengkap.');
    }
    const snapshotSumInsured = Number(snapshot.sum_insured);
    const snapshotGrossPremium = Number(snapshot.gross_premium);
    const reopenedPolicyValues = details.reopened_policy_values || snapshot;
    const reopenedSumInsured = Number(reopenedPolicyValues.sum_insured);
    const reopenedGrossPremium = Number(reopenedPolicyValues.gross_premium);
    if (!Number.isFinite(snapshotSumInsured) || !Number.isFinite(snapshotGrossPremium)
      || !Number.isFinite(reopenedSumInsured) || !Number.isFinite(reopenedGrossPremium)
      || (endorsement.policy_id
        && (round2(Number(endorsement.current_sum_insured)) !== round2(reopenedSumInsured)
          || round2(Number(endorsement.current_gross_premium)) !== round2(reopenedGrossPremium)))) {
      throw new AppError(409, 'ERR_POLICY_CHANGED', 'Nilai polis berubah setelah endorsement dibuat. Periksa kembali endorsement sebelum closing.');
    }

    const endorsementType = String(endorsement.endorsement_type || '').toUpperCase();
    const financialType = String(endorsement.financial_type || '').toUpperCase();
    const effectiveDate = String(endorsement.effective_date).slice(0, 10);
    const calculation = calculateEndorsementPremium({
      policy: {
        sum_insured: snapshotSumInsured,
        gross_premium: snapshotGrossPremium,
        inception_date: endorsement.inception_date,
      },
      details,
      endorsementType,
      financialType,
      effectiveDate,
    });
    const grossDelta = calculation.grossDelta;
    const newGross = round2(snapshotGrossPremium + grossDelta);
    if (!Number.isFinite(newGross) || newGross < 0) {
      throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Refund atau pengurangan premi melebihi gross premium polis.');
    }
    const newSumInsured = calculation.newSumInsured ?? snapshotSumInsured;
    const insurers = Array.isArray(details.endorsement_insurers) ? details.endorsement_insurers : [];
    const accounting = endorsementType === 'FINANCIAL'
      ? calculateEndorsementAccounting({
        grossDelta,
        discountDelta: calculation.discountDelta,
        policyFee: calculation.policyFee,
        stampDuty: calculation.stampDuty,
        insurers,
        pphPct: details.pph_pct,
        ppnPct: details.ppn_pct,
      })
      : { premiumBasis: 0, commissionAmount: 0, taxAmount: 0, totalReceivable: 0, netPayableInsurer: 0 };
    const { commissionAmount, taxAmount, totalReceivable, netPayableInsurer } = accounting;
    const dueDate = (input, days) => {
      const sourceDate = input ? parseEndorsementDate(input, 'Due Date') : effectiveDate;
      const date = new Date(`${sourceDate}T00:00:00Z`);
      if (!input) date.setUTCDate(date.getUTCDate() + days);
      return date.toISOString().slice(0, 10);
    };
    const clientDueDate = dueDate(details.client_due_date, 15);
    const insurerDueDate = dueDate(details.insurer_due_date, 30);
    const [[issueDateRow]] = await conn.query("SELECT DATE_FORMAT(CURRENT_DATE, '%Y-%m-%d') AS issue_date");

    if (endorsementType === 'FINANCIAL') {
      if (netPayableInsurer !== 0 && insurers.length === 0) {
        throw new AppError(422, 'ERR_INVALID_SOURCE_DATA', 'Data insurer/co-insurance pada endorsement tidak tersedia untuk ledger payable.');
      }
      if (insurers.some((insurer) => !Number.isFinite(Number(insurer.share_pct))
        || Number(insurer.share_pct) <= 0 || Number(insurer.share_pct) > 100)) {
        throw new AppError(422, 'ERR_INVALID_SOURCE_DATA', 'Persentase share insurer pada endorsement tidak valid.');
      }
      if (insurers.length && Math.abs(insurers.reduce((sum, insurer) => sum + Number(insurer.share_pct), 0) - 100) >= 0.001) {
        throw new AppError(422, 'ERR_INVALID_SOURCE_DATA', 'Total share insurer pada endorsement harus 100%.');
      }
      if (insurers.some((insurer) => !Number.isFinite(Number(insurer.commission_pct))
        || Number(insurer.commission_pct) < 0 || Number(insurer.commission_pct) > 100)) {
        throw new AppError(422, 'ERR_INVALID_SOURCE_DATA', 'Persentase commission insurer pada endorsement tidak valid.');
      }
    }

    let billingNote = null;
    if (endorsementType === 'FINANCIAL' && (totalReceivable !== 0 || netPayableInsurer !== 0)) {
      const directionAmount = totalReceivable !== 0 ? totalReceivable : netPayableInsurer;
      const noteType = directionAmount > 0 ? 'DN' : 'CN';
      const noteNumber = await generateDocumentNumber(
        conn,
        companyId,
        noteType === 'DN' ? 'DEBIT_NOTE' : 'CREDIT_NOTE',
        noteType
      );
      const [noteResult] = await conn.query(
        `INSERT INTO debit_credit_notes
         (company_id, note_number, note_type, policy_id, endorsement_id, currency_code, issue_date, due_date, gross_premium, admin_policy_fee, commission_amount, tax_amount, total_receivable, net_payable_insurer, status, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ISSUED', ?)`,
        [
          companyId, noteNumber, noteType, endorsement.policy_id, endorsement.id, endorsement.currency_code,
          issueDateRow.issue_date, clientDueDate, grossDelta, calculation.policyFee + calculation.stampDuty,
          commissionAmount, taxAmount, totalReceivable, netPayableInsurer, userId,
        ]
      );
      billingNote = { id: noteResult.insertId, note_number: noteNumber, note_type: noteType };
      if (totalReceivable !== 0) {
        await conn.query(
          `INSERT INTO premium_receivables
           (company_id, dn_cn_id, customer_id, due_date, billed_amount, paid_amount, outstanding_amount, status)
           VALUES (?, ?, ?, ?, ?, 0, ?, 'OPEN')`,
          [companyId, noteResult.insertId, endorsement.customer_id, clientDueDate, totalReceivable, totalReceivable]
        );
      }
      if (netPayableInsurer !== 0) {
        let allocated = 0;
        for (let index = 0; index < insurers.length; index += 1) {
          const insurer = insurers[index];
          const amount = index === insurers.length - 1
            ? round2(netPayableInsurer - allocated)
            : round2(netPayableInsurer * Number(insurer.share_pct) / 100);
          allocated = round2(allocated + amount);
          await conn.query(
            `INSERT INTO premium_payables
             (company_id, dn_cn_id, insurer_id, share_percentage, due_date, payable_amount, remitted_amount, outstanding_amount, status)
             VALUES (?, ?, ?, ?, ?, ?, 0, ?, 'OPEN')`,
            [companyId, noteResult.insertId, insurer.insurer_id, insurer.share_pct, insurerDueDate, amount, amount]
          );
        }
      }
    }

    await conn.query(
      `UPDATE policy_endorsements SET status = 'APPROVED' WHERE company_id = ? AND id = ?`,
      [companyId, endorsement.id]
    );
    await conn.query(
      `UPDATE quotation_records
       SET closing_status = 'Closed', status = 'Closed', closed_by = ?, closed_at = NOW(),
           updated_by = ?, version_no = version_no + 1
       WHERE company_id = ? AND id = ?`,
      [userId, userId, companyId, endorsement.registration_id]
    );
    const closed = {
      id: Number(endorsement.id),
      endorsement_number: endorsement.endorsement_number,
      registration_id: Number(endorsement.registration_id),
      registration_no: endorsement.registration_no,
      status: 'APPROVED',
      closing_status: 'Closed',
      updated_gross_premium: newGross,
      updated_sum_insured: newSumInsured,
      billing_note: billingNote,
    };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'underwriting',
      action: 'CLOSE_ENDORSEMENT',
      entityType: 'policy_endorsements',
      entityId: endorsement.id,
      transactionRef: endorsement.endorsement_number,
      beforeData: { status: endorsement.status },
      afterData: closed,
    });
    await conn.commit();
    return closed;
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
  createEndorsementFromQuotation,
  updateEndorsement,
  closeEndorsement,
  calculateEndorsementPremium,
  calculateEndorsementAccounting,
  uploadDocument,
  getDocumentForDownload,
};
