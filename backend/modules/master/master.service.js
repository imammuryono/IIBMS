const pool = require('../../config/database');
const { AppError } = require('../../utils/response');
const { generateDocumentNumber } = require('../../utils/numbering');
const { recordAudit } = require('../audit/audit.service');
const bcrypt = require('bcryptjs');

const ALLOWED_TYPES = ['individu', 'corporate', 'government', 'others', 'INDIVIDUAL', 'CORPORATE', 'GOVERNMENT', 'OTHERS'];
const ALLOWED_CATEGORIES = ['client', 'agent', 'marketing', 'partners'];
const ALLOWED_IDENTITY_TYPES = ['KTP', 'NPWP', 'NIB'];

function normalizePartnerType(rawType) {
  const val = String(rawType || '').trim().toUpperCase();
  if (val === 'INDIVIDU') return 'INDIVIDUAL';
  return val || 'CORPORATE';
}

function validatePartnerPayload(payload) {
  const name = String(payload.name || '').trim();
  const identityType = String(payload.identity_type || '').trim().toUpperCase();
  const identityNo = String(payload.identity_no || '').trim();
  const rawType = String(payload.type || payload.customer_type || '').trim();
  const category = String(payload.category || 'client').trim().toLowerCase();

  if (name.length < 2) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Nama Partner / Customer wajib diisi (minimal 2 karakter).', [{ field: 'name' }]);
  }
  if (!ALLOWED_IDENTITY_TYPES.includes(identityType)) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Identity Type wajib dipilih (KTP, NPWP, atau NIB).', [{ field: 'identity_type' }]);
  }
  if (!identityNo) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Identity Number wajib diisi.', [{ field: 'identity_no' }]);
  }
  if (!rawType || !ALLOWED_TYPES.includes(rawType)) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Type wajib dipilih (Individu, Corporate, Government, atau Others).', [{ field: 'type' }]);
  }
  if (!ALLOWED_CATEGORIES.includes(category)) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Category wajib dipilih (Client, Agent, Marketing, atau Partners).', [{ field: 'category' }]);
  }

  return {
    name,
    identity_type: identityType,
    identity_no: identityNo,
    customer_type: normalizePartnerType(rawType),
    category,
    npwp: identityType === 'NPWP' ? identityNo : (payload.npwp ? String(payload.npwp).trim() : null),
    id_number: identityType !== 'NPWP' ? identityNo : (payload.id_number ? String(payload.id_number).trim() : null),
    address: payload.address ? String(payload.address).trim() : null,
    city: payload.city ? String(payload.city).trim() : null,
    province: payload.province ? String(payload.province).trim() : null,
    postal_code: payload.postal_code ? String(payload.postal_code).trim() : null,
    phone: payload.phone ? String(payload.phone).trim() : null,
    email: payload.email ? String(payload.email).trim() : null,
    pic: payload.pic ? String(payload.pic).trim() : null,
    bank_name: payload.bank ? String(payload.bank).trim() : (payload.bank_name ? String(payload.bank_name).trim() : null),
    bank_account: String(payload.bank_account_idr || payload.bank_account || '').trim() || null,
    bank_account_idr: String(payload.bank_account_idr || payload.bank_account || '').trim() || null,
    bank_account_usd: String(payload.bank_account_usd || '').trim() || null,
    bank_opex_name: String(payload.bank_opex_name || '').trim() || null,
    bank_opex_account_idr: String(payload.bank_opex_account_idr || '').trim() || null,
    bank_opex_account_usd: String(payload.bank_opex_account_usd || '').trim() || null,
    anniversary: payload.anniversary || null,
    note: payload.note ? String(payload.note).trim() : null,
  };
}

async function getAllLookups(companyId) {
  const [
    [lobs],
    [subLobs],
    [coverages],
    [currencies],
    [vehicleBrands],
    [vehicleTypes],
    [vehicleModels],
    [propertyTypes],
    [constructionClasses],
    [occupations],
    [documentTypes],
    [insurers],
    [customers],
  ] = await Promise.all([
    pool.query('SELECT id, insurance_type, code, name, description, is_pilot, is_active FROM lines_of_business WHERE company_id = ? AND is_active = 1 ORDER BY id', [companyId]),
    pool.query('SELECT id, lob_id, code, name, description, is_active FROM sub_lines_of_business WHERE company_id = ? AND is_active = 1 ORDER BY code', [companyId]),
    pool.query('SELECT id, lob_id, sub_lob_id, code, name, is_extension, version_no, is_active FROM coverages WHERE company_id = ? AND is_active = 1 ORDER BY lob_id, is_extension, id', [companyId]),
    pool.query('SELECT code, iso_alpha_3, country_name, currency_code, name, symbol, note, is_active FROM currencies WHERE is_active = 1 ORDER BY code'),
    pool.query('SELECT id, name, is_active FROM vehicle_brands WHERE company_id = ? AND is_active = 1 ORDER BY name', [companyId]),
    pool.query('SELECT id, code, name, is_active FROM vehicle_types WHERE company_id = ? AND is_active = 1 ORDER BY id', [companyId]),
    pool.query('SELECT id, model_code, brand_id, brand_name, model_name, vehicle_type_id, type_name, series_name, sub_series_name, is_active FROM vehicle_models WHERE company_id = ? AND is_active = 1 ORDER BY brand_name, model_name', [companyId]),
    pool.query('SELECT id, code, name, is_active FROM property_types WHERE company_id = ? AND is_active = 1 ORDER BY id', [companyId]),
    pool.query('SELECT id, code, name, description, is_active FROM construction_classes WHERE company_id = ? AND is_active = 1 ORDER BY id', [companyId]),
    pool.query('SELECT id, code, occ_code_2, occ_code_3, occ_code_46, name, class1_low, class1_high, class2_low, class2_high, class3_low, class3_high, version_no, is_active FROM occupations WHERE company_id = ? AND is_active = 1 ORDER BY code', [companyId]),
    pool.query('SELECT id, code, name, module, is_active FROM document_types WHERE company_id = ? AND is_active = 1 ORDER BY id', [companyId]),
    pool.query('SELECT id, insurer_code, name, branch_name, ojk_code, email, marketing_email, phone, address, is_active FROM insurance_companies WHERE company_id = ? AND is_active = 1 ORDER BY name', [companyId]),
    pool.query('SELECT id, customer_code, customer_type, category, name, identity_type, identity_no, npwp, address, city, province, postal_code, kyc_status FROM customers WHERE company_id = ? AND is_active = 1 ORDER BY name', [companyId]),
  ]);
  const [[companyProfile]] = await pool.query(
    'SELECT id, name FROM companies WHERE id = ? AND is_active = 1 LIMIT 1',
    [companyId]
  );

  let motorRiskItems = [];
  try {
    const [mRows] = await pool.query(
      `SELECT rmd.*, r.risk_number, r.customer_id, cu.name AS customer_name,
              vb.name AS brand_name, vt.name AS vehicle_type_name,
              COALESCE(rmd.vehicle_value, r.sum_insured, 0) AS sum_insured
       FROM risk_motor_details rmd
       JOIN risks r ON r.id = rmd.risk_id
       LEFT JOIN customers cu ON cu.id = r.customer_id
       LEFT JOIN vehicle_brands vb ON vb.id = rmd.brand_id
       LEFT JOIN vehicle_types vt ON vt.id = rmd.vehicle_type_id
       WHERE r.company_id = ?
       ORDER BY rmd.id DESC`,
      [companyId]
    );
    motorRiskItems = mRows;
  } catch (err) {
    console.warn('motor_risk_items lookup fallback:', err.message);
  }

  let propertyRiskItems = [];
  try {
    const [pRows] = await pool.query(
      `SELECT rpd.*, r.risk_number, r.customer_id, cu.name AS customer_name,
              pt.name AS property_type_name, occ.code AS occupation_code, occ.name AS occupation_name,
              cc.name AS construction_class_name,
              (COALESCE(rpd.building_value, 0) + COALESCE(rpd.machinery_value, 0) + COALESCE(rpd.contents_value, 0) + COALESCE(rpd.stock_value, 0)) AS total_property_value,
              COALESCE(r.sum_insured, (COALESCE(rpd.building_value, 0) + COALESCE(rpd.machinery_value, 0) + COALESCE(rpd.contents_value, 0) + COALESCE(rpd.stock_value, 0))) AS sum_insured
       FROM risk_property_details rpd
       JOIN risks r ON r.id = rpd.risk_id
       LEFT JOIN customers cu ON cu.id = r.customer_id
       LEFT JOIN property_types pt ON pt.id = rpd.property_type_id
       LEFT JOIN occupations occ ON occ.id = rpd.occupation_id
       LEFT JOIN construction_classes cc ON cc.id = rpd.construction_class_id
       WHERE r.company_id = ?
       ORDER BY rpd.id DESC`,
      [companyId]
    );
    propertyRiskItems = pRows;
  } catch (err) {
    console.warn('property_risk_items lookup fallback:', err.message);
  }

  return {
    company_name: String(companyProfile?.name || 'IIBMS-HQ'),
    lobs,
    sub_lobs: subLobs,
    coverages,
    currencies,
    vehicle_brands: vehicleBrands,
    vehicle_types: vehicleTypes,
    vehicle_models: vehicleModels,
    property_types: propertyTypes,
    construction_classes: constructionClasses,
    occupations,
    document_types: documentTypes,
    insurers,
    customers,
    motor_risk_items: motorRiskItems,
    property_risk_items: propertyRiskItems,
  };
}

async function listCustomers(companyId, { page = 1, limit = 10, search = '', status = '', category = '', include_deleted = '1' }) {
  const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 100);
  const offset = (Math.max(Number(page) || 1, 1) - 1) * safeLimit;
  const params = [companyId];
  let where = 'WHERE c.company_id = ?';

  if (include_deleted !== '1') {
    where += ' AND c.is_active = 1';
  }
  if (search) {
    where += ' AND (c.customer_code LIKE ? OR c.name LIKE ? OR c.identity_no LIKE ? OR c.npwp LIKE ? OR c.city LIKE ? OR c.email LIKE ?)';
    const q = `%${search}%`;
    params.push(q, q, q, q, q, q);
  }
  if (status === 'ACTIVE') {
    where += ' AND c.is_active = 1';
  } else if (status === 'INACTIVE') {
    where += ' AND c.is_active = 0';
  }
  if (category) {
    where += ' AND c.category = ?';
    params.push(category);
  }

  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM customers c ${where}`, params);
  const [rows] = await pool.query(
    `SELECT c.*,
            (SELECT COUNT(*) FROM risks r WHERE r.customer_id = c.id) AS risk_count,
            (SELECT COUNT(*) FROM policies p WHERE p.customer_id = c.id) AS policy_count,
            (SELECT COUNT(*) FROM claims cl WHERE cl.customer_id = c.id) AS claim_count
     FROM customers c
     ${where}
     ORDER BY c.id DESC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  // Governance summary metrics for Partner Management header cards
  const [[govStats]] = await pool.query(
    `SELECT COUNT(*) AS total_all,
            COALESCE(SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END), 0) AS total_active,
            COALESCE(SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END), 0) AS total_soft_deleted,
            COALESCE(SUM(version_no), 0) AS total_versions
     FROM customers WHERE company_id = ?`,
    [companyId]
  );
  const [versionLogs] = await pool.query(
    `SELECT al.id, al.action, al.transaction_ref, al.after_data, al.created_at, u.full_name AS user_name
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.user_id
     WHERE al.company_id = ? AND al.entity_type = 'customers'
     ORDER BY al.id DESC LIMIT 8`,
    [companyId]
  );

  return {
    rows,
    meta: {
      page: Number(page) || 1,
      limit: safeLimit,
      total,
      governance: govStats,
      recent_versions: versionLogs,
    },
  };
}

async function createCustomer(companyId, userId, payload) {
  const clean = validatePartnerPayload(payload);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [dup] = await conn.query(
      'SELECT id FROM customers WHERE company_id = ? AND identity_type = ? AND identity_no = ?',
      [companyId, clean.identity_type, clean.identity_no]
    );
    if (dup.length > 0) {
      throw new AppError(409, 'ERR_DUPLICATE_DOCUMENT', `${clean.identity_type} '${clean.identity_no}' sudah terdaftar pada partner/customer lain.`);
    }

    const customerCode = await generateDocumentNumber(conn, companyId, 'CUSTOMER', 'CUS');
    const [res] = await conn.query(
      `INSERT INTO customers
       (company_id, customer_code, customer_type, category, name, identity_type, identity_no, id_number, npwp,
        address, city, province, postal_code, phone, email, pic, bank_name, bank_account, anniversary, note,
        kyc_status, version_no, is_active, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'VERIFIED', 1, 1, ?)`,
      [
        companyId,
        customerCode,
        clean.customer_type,
        clean.category,
        clean.name,
        clean.identity_type,
        clean.identity_no,
        clean.id_number,
        clean.npwp,
        clean.address,
        clean.city,
        clean.province,
        clean.postal_code,
        clean.phone,
        clean.email,
        clean.pic,
        clean.bank_name,
        clean.bank_account,
        clean.anniversary,
        clean.note,
        userId,
      ]
    );

    const created = { id: res.insertId, customer_code: customerCode, version_no: 1, ...clean };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'CREATE_PARTNER',
      entityType: 'customers',
      entityId: res.insertId,
      transactionRef: customerCode,
      afterData: created,
    });
    await conn.commit();
    return created;
  } catch (err) {
    await conn.rollback();
    if (err && err.code === 'ER_DUP_ENTRY') {
      throw new AppError(409, 'ERR_DUPLICATE_DOCUMENT', 'Data Partner / Customer duplikat terdeteksi pada nomor kode atau nomor identitas.');
    }
    throw err;
  } finally {
    conn.release();
  }
}

async function updateCustomer(companyId, userId, id, payload) {
  const clean = validatePartnerPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM customers WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) {
      throw new AppError(404, 'ERR_NOT_FOUND', 'Data Partner / Customer tidak ditemukan.');
    }
    const existing = rows[0];

    const [dup] = await conn.query(
      'SELECT id FROM customers WHERE company_id = ? AND identity_type = ? AND identity_no = ? AND id <> ?',
      [companyId, clean.identity_type, clean.identity_no, id]
    );
    if (dup.length > 0) {
      throw new AppError(409, 'ERR_DUPLICATE_DOCUMENT', `${clean.identity_type} '${clean.identity_no}' sudah digunakan oleh partner lain.`);
    }

    const nextVersion = Number(existing.version_no || 1) + 1;
    await conn.query(
      `UPDATE customers
       SET customer_type = ?, category = ?, name = ?, identity_type = ?, identity_no = ?, id_number = ?, npwp = ?,
           address = ?, city = ?, province = ?, postal_code = ?, phone = ?, email = ?, pic = ?,
           bank_name = ?, bank_account = ?, anniversary = ?, note = ?, version_no = ?, updated_by = ?
       WHERE id = ?`,
      [
        clean.customer_type,
        clean.category,
        clean.name,
        clean.identity_type,
        clean.identity_no,
        clean.id_number,
        clean.npwp,
        clean.address,
        clean.city,
        clean.province,
        clean.postal_code,
        clean.phone,
        clean.email,
        clean.pic,
        clean.bank_name,
        clean.bank_account,
        clean.anniversary,
        clean.note,
        nextVersion,
        userId,
        id,
      ]
    );

    const updated = { id: Number(id), customer_code: existing.customer_code, version_no: nextVersion, ...clean };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'UPDATE_PARTNER',
      entityType: 'customers',
      entityId: Number(id),
      transactionRef: existing.customer_code,
      beforeData: { name: existing.name, identity_no: existing.identity_no, version_no: existing.version_no },
      afterData: updated,
    });
    await conn.commit();
    return updated;
  } catch (err) {
    await conn.rollback();
    if (err && err.code === 'ER_DUP_ENTRY') {
      throw new AppError(409, 'ERR_DUPLICATE_DOCUMENT', 'Data Partner / Customer duplikat terdeteksi pada nomor kode atau nomor identitas.');
    }
    throw err;
  } finally {
    conn.release();
  }
}

async function softDeleteCustomer(companyId, userId, id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM customers WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Partner tidak ditemukan.');
    const existing = rows[0];

    // Smart Dependency Control: check active risks/policies/claims before soft delete
    const [[depRisk]] = await conn.query("SELECT COUNT(*) AS cnt FROM risks WHERE customer_id = ? AND status NOT IN ('CANCELLED')", [id]);
    const [[depPol]] = await conn.query("SELECT COUNT(*) AS cnt FROM policies WHERE customer_id = ? AND status = 'ACTIVE'", [id]);
    if (Number(depPol.cnt) > 0 || Number(depRisk.cnt) > 0) {
      throw new AppError(
        422,
        'ERR_DEPENDENCY_BLOCKED',
        `Tidak dapat menonaktifkan partner karena masih terikat pada ${depRisk.cnt} risiko dan ${depPol.cnt} polis aktif.`
      );
    }

    await conn.query(
      'UPDATE customers SET is_active = 0, deleted_at = NOW(), deleted_by = ?, updated_by = ? WHERE id = ?',
      [userId, userId, id]
    );

    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'SOFT_DELETE_PARTNER',
      entityType: 'customers',
      entityId: Number(id),
      transactionRef: existing.customer_code,
      beforeData: { is_active: 1 },
      afterData: { is_active: 0 },
    });
    await conn.commit();
    return { id: Number(id), customer_code: existing.customer_code, is_active: 0 };
  } catch (err) {
    await conn.rollback();
    if (err && err.code === 'ER_DUP_ENTRY') {
      throw new AppError(409, 'ERR_DUPLICATE_DOCUMENT', 'Data Partner / Customer duplikat terdeteksi pada nomor kode atau nomor identitas.');
    }
    throw err;
  } finally {
    conn.release();
  }
}

async function restoreCustomer(companyId, userId, id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM customers WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Partner tidak ditemukan.');
    const existing = rows[0];

    await conn.query(
      'UPDATE customers SET is_active = 1, deleted_at = NULL, deleted_by = NULL, updated_by = ? WHERE id = ?',
      [userId, id]
    );

    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'RESTORE_PARTNER',
      entityType: 'customers',
      entityId: Number(id),
      transactionRef: existing.customer_code,
      beforeData: { is_active: 0 },
      afterData: { is_active: 1 },
    });
    await conn.commit();
    return { id: Number(id), customer_code: existing.customer_code, is_active: 1 };
  } catch (err) {
    await conn.rollback();
    if (err && err.code === 'ER_DUP_ENTRY') {
      throw new AppError(409, 'ERR_DUPLICATE_DOCUMENT', 'Data Partner / Customer duplikat terdeteksi pada nomor kode atau nomor identitas.');
    }
    throw err;
  } finally {
    conn.release();
  }
}

async function listInsurers(companyId) {
  const [rows] = await pool.query(
    'SELECT * FROM insurance_companies WHERE company_id = ? ORDER BY name',
    [companyId]
  );
  return rows;
}

function validateInsurerPayload(payload) {
  const name = String(payload.name || '').trim();
  const branchName = payload.branch_name ? String(payload.branch_name).trim() : null;
  const ojkCode = payload.ojk_code ? String(payload.ojk_code).trim() : null;
  const npwp = payload.npwp ? String(payload.npwp).trim() : null;
  const email = payload.email ? String(payload.email).trim() : null;
  const marketingEmail = payload.marketing_email ? String(payload.marketing_email).trim() : null;
  const phone = payload.phone ? String(payload.phone).trim() : null;
  const address = payload.address ? String(payload.address).trim() : null;

  if (name.length < 2) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Nama Perusahaan Asuransi (Insurer) wajib diisi.', [{ field: 'name' }]);
  }
  if (!address) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Alamat lengkap perusahaan asuransi wajib diisi.', [{ field: 'address' }]);
  }

  return {
    name,
    branch_name: branchName,
    ojk_code: ojkCode,
    npwp,
    email,
    marketing_email: marketingEmail,
    phone,
    address,
  };
}

async function createInsurer(companyId, userId, payload) {
  const clean = validateInsurerPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const insurerCode = await generateDocumentNumber(conn, companyId, 'INSURER', 'INS');
    const [res] = await conn.query(
      `INSERT INTO insurance_companies (company_id, insurer_code, name, branch_name, ojk_code, npwp, email, marketing_email, phone, address, is_active, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      [
        companyId,
        insurerCode,
        clean.name,
        clean.branch_name,
        clean.ojk_code,
        clean.npwp,
        clean.email,
        clean.marketing_email,
        clean.phone,
        clean.address,
        userId,
      ]
    );
    const created = { id: res.insertId, insurer_code: insurerCode, ...clean };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'CREATE_INSURER',
      entityType: 'insurance_companies',
      entityId: res.insertId,
      transactionRef: insurerCode,
      afterData: created,
    });
    await conn.commit();
    return created;
  } catch (err) {
    await conn.rollback();
    if (err && err.code === 'ER_DUP_ENTRY') {
      throw new AppError(409, 'ERR_DUPLICATE_DOCUMENT', 'Kode perusahaan asuransi duplikat terdeteksi.');
    }
    throw err;
  } finally {
    conn.release();
  }
}

async function updateInsurer(companyId, userId, id, payload) {
  const clean = validateInsurerPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM insurance_companies WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) {
      throw new AppError(404, 'ERR_NOT_FOUND', 'Perusahaan asuransi tidak ditemukan.');
    }
    const existing = rows[0];

    await conn.query(
      `UPDATE insurance_companies
       SET name = ?, branch_name = ?, ojk_code = ?, npwp = ?, email = ?, marketing_email = ?, phone = ?, address = ?, updated_by = ?
       WHERE id = ?`,
      [
        clean.name,
        clean.branch_name,
        clean.ojk_code,
        clean.npwp,
        clean.email,
        clean.marketing_email,
        clean.phone,
        clean.address,
        userId,
        id,
      ]
    );

    const updated = { id: Number(id), insurer_code: existing.insurer_code, ...clean };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'UPDATE_INSURER',
      entityType: 'insurance_companies',
      entityId: Number(id),
      transactionRef: existing.insurer_code,
      beforeData: { name: existing.name, branch_name: existing.branch_name, email: existing.email, marketing_email: existing.marketing_email },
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

async function listUsersAndSettings(companyId) {
  const [users] = await pool.query(
    `SELECT u.id, u.username, u.email, u.full_name, u.is_active, u.last_login_at,
            GROUP_CONCAT(r.code ORDER BY r.id SEPARATOR ', ') AS roles
     FROM users u
     LEFT JOIN user_roles ur ON ur.user_id = u.id
     LEFT JOIN roles r ON r.id = ur.role_id
     WHERE u.company_id = ?
     GROUP BY u.id, u.username, u.email, u.full_name, u.is_active, u.last_login_at
     ORDER BY u.id`,
    [companyId]
  );
  const [roles] = await pool.query(
    'SELECT id, code, name, description, is_active FROM roles WHERE company_id = ? AND is_active = 1 ORDER BY name',
    [companyId]
  );
  const [moduleAccess] = await pool.query(
    'SELECT user_id, module_code, is_active FROM user_module_access WHERE user_id IN (SELECT id FROM users WHERE company_id = ?) AND is_active = 1',
    [companyId]
  );
  const [menuAccess] = await pool.query(
    'SELECT user_id, module_code, menu_code, is_active FROM user_menu_access WHERE user_id IN (SELECT id FROM users WHERE company_id = ?) AND is_active = 1',
    [companyId]
  );
  return { users, roles, module_access: moduleAccess, menu_access: menuAccess };
}

function validateAdminUserPayload(payload, { requirePassword = false } = {}) {
  const username = String(payload.username || '').trim();
  const email = String(payload.email || '').trim();
  const fullName = String(payload.full_name || '').trim();
  const password = String(payload.password || '');
  if (!/^[a-zA-Z0-9._-]{3,60}$/.test(username)) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Username wajib 3-60 karakter dan hanya boleh huruf, angka, titik, garis bawah, atau strip.', [{ field: 'username' }]);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Format email tidak valid.', [{ field: 'email' }]);
  }
  if (fullName.length < 2) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Nama lengkap wajib diisi.', [{ field: 'full_name' }]);
  }
  if (requirePassword && password.length < 8) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Password minimal 8 karakter.', [{ field: 'password' }]);
  }
  if (!requirePassword && password && password.length < 8) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Password baru minimal 8 karakter.', [{ field: 'password' }]);
  }
  return { username, email, fullName, password, isActive: payload.is_active === false || payload.is_active === 0 || payload.is_active === '0' ? 0 : 1, roleIds: Array.isArray(payload.role_ids) ? payload.role_ids.map(Number).filter((id) => Number.isInteger(id) && id > 0) : [] };
}

async function validateRoleIds(companyId, roleIds, conn) {
  if (!roleIds.length) return;
  const [rows] = await conn.query(
    `SELECT id FROM roles WHERE company_id = ? AND is_active = 1 AND id IN (${roleIds.map(() => '?').join(',')})`,
    [companyId, ...roleIds]
  );
  if (rows.length !== new Set(roleIds).size) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Satu atau lebih role tidak valid.');
  }
}

async function createAdminUser(companyId, actorId, payload) {
  const user = validateAdminUserPayload(payload, { requirePassword: true });
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await validateRoleIds(companyId, user.roleIds, conn);
    const passwordHash = await bcrypt.hash(user.password, 12);
    const [result] = await conn.query(
      `INSERT INTO users (company_id, username, email, full_name, password_hash, is_active, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [companyId, user.username, user.email, user.fullName, passwordHash, user.isActive, actorId]
    );
    if (user.roleIds.length) {
      await conn.query(
        `INSERT INTO user_roles (user_id, role_id) VALUES ${user.roleIds.map(() => '(?, ?)').join(',')}`,
        user.roleIds.flatMap((roleId) => [result.insertId, roleId])
      );
    }
    await recordAudit(conn, {
      companyId, userId: actorId, module: 'administrations', action: 'CREATE',
      entityType: 'users', entityId: result.insertId,
      afterData: { username: user.username, email: user.email, full_name: user.fullName, role_ids: user.roleIds, is_active: user.isActive }
    });
    await conn.commit();
    return { id: result.insertId, username: user.username, email: user.email, full_name: user.fullName, is_active: user.isActive };
  } catch (err) {
    await conn.rollback();
    if (err && err.code === 'ER_DUP_ENTRY') throw new AppError(409, 'ERR_DUPLICATE', 'Username atau email sudah digunakan.');
    throw err;
  } finally {
    conn.release();
  }
}

async function updateAdminUser(companyId, actorId, userId, payload) {
  const user = validateAdminUserPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[existing]] = await conn.query('SELECT id, username, email, full_name, is_active FROM users WHERE id = ? AND company_id = ? LIMIT 1', [userId, companyId]);
    if (!existing) throw new AppError(404, 'ERR_NOT_FOUND', 'User tidak ditemukan.');
    await validateRoleIds(companyId, user.roleIds, conn);
    const params = [user.username, user.email, user.fullName, actorId];
    let sql = 'UPDATE users SET username = ?, email = ?, full_name = ?, updated_by = ?';
    if (user.password) {
      const passwordHash = await bcrypt.hash(user.password, 12);
      sql += ', password_hash = ?, failed_login_attempts = 0, locked_until = NULL';
      params.push(passwordHash);
    }
    sql += ', updated_at = NOW() WHERE id = ? AND company_id = ?';
    params.push(userId, companyId);
    await conn.query(sql, params);
    await conn.query('DELETE FROM user_roles WHERE user_id = ?', [userId]);
    if (user.roleIds.length) {
      await conn.query(
        `INSERT INTO user_roles (user_id, role_id) VALUES ${user.roleIds.map(() => '(?, ?)').join(',')}`,
        user.roleIds.flatMap((roleId) => [userId, roleId])
      );
    }
    await recordAudit(conn, {
      companyId, userId: actorId, module: 'administrations', action: 'UPDATE',
      entityType: 'users', entityId: userId,
      beforeData: existing,
      afterData: { username: user.username, email: user.email, full_name: user.fullName, role_ids: user.roleIds, is_active: existing.is_active }
    });
    await conn.commit();
    return { id: Number(userId), username: existing.username, email: user.email, full_name: user.fullName, is_active: existing.is_active };
  } catch (err) {
    await conn.rollback();
    if (err && err.code === 'ER_DUP_ENTRY') throw new AppError(409, 'ERR_DUPLICATE', 'Username atau email sudah digunakan.');
    throw err;
  } finally {
    conn.release();
  }
}

async function updateAdminUserStatus(companyId, actorId, userId, payload) {
  if (payload.is_active !== 0 && payload.is_active !== 1 && payload.is_active !== '0' && payload.is_active !== '1') {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Status is_active harus 0 atau 1.', [{ field: 'is_active' }]);
  }
  const isActive = Number(payload.is_active);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[existing]] = await conn.query('SELECT id, is_active FROM users WHERE id = ? AND company_id = ? LIMIT 1', [userId, companyId]);
    if (!existing) throw new AppError(404, 'ERR_NOT_FOUND', 'User tidak ditemukan.');
    await conn.query('UPDATE users SET is_active = ?, updated_by = ?, updated_at = NOW() WHERE id = ? AND company_id = ?', [isActive, actorId, userId, companyId]);
    if (!isActive) await conn.query('UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL', [userId]);
    await recordAudit(conn, {
      companyId, userId: actorId, module: 'administrations', action: 'STATUS',
      entityType: 'users', entityId: userId,
      beforeData: { is_active: existing.is_active }, afterData: { is_active: isActive }
    });
    await conn.commit();
    return { id: Number(userId), is_active: isActive };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

const ADMIN_MODULES = {
  underwriting: [
    'risks', 'risk_motor_form', 'risk_property_form',
    'quotations', 'quotations_comparison',
    'placements', 'placement_co_ins',
    'policies', 'policies_endorsement',
    'txn_closed_quotation', 'txn_deleted_quotation', 'txn_rollback', 'txn_invoice',
  ],
  finance: ['debit_credit_notes', 'premium_receivable', 'insurer_remittance', 'bank_reconciliation'],
  accounting: ['chart_of_accounts', 'journals', 'general_ledger', 'trial_balance', 'profit_loss', 'balance_sheet', 'period_lock'],
  claims: ['claim_registration', 'survey', 'loss_assessment', 'insurer_submission', 'settlement'],
  master: ['company_profile', 'customers', 'insurers', 'master_cob', 'master_vehicle_models', 'master_currency', 'master_occupations', 'master_construction', 'master_coverage', 'master_default_quotation', 'master_object_group', 'master_commissions', 'master_production_target'],
  report: ['report_production', 'report_ytd_production', 'report_source_business', 'report_renewals', 'report_renewal_notice'],
  compliance: ['compliance_ereporting', 'compliance_sipo', 'compliance_sprint', 'compliance_apolo', 'compliance_sipesat', 'compliance_sigap', 'compliance_siap_apari', 'compliance_sipelaku', 'compliance_goaml', 'compliance_kumham'],
  administrations: ['admin_users', 'admin_change_password'],
  utilities: ['util_log_local', 'util_upload_local'],
  help: ['help_usage', 'help_docs', 'help_support'],
};

async function updateAdminUserAccess(companyId, actorId, userId, payload) {
  const moduleCodes = Array.isArray(payload.module_codes) ? [...new Set(payload.module_codes.map(String))].filter((code) => Object.prototype.hasOwnProperty.call(ADMIN_MODULES, code)) : [];
  const menuCodes = Array.isArray(payload.menu_codes) ? payload.menu_codes : [];
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[existing]] = await conn.query('SELECT id FROM users WHERE id = ? AND company_id = ? LIMIT 1', [userId, companyId]);
    if (!existing) throw new AppError(404, 'ERR_NOT_FOUND', 'User tidak ditemukan.');
    const normalizedMenus = [];
    for (const raw of menuCodes) {
      const parts = String(raw).split(':');
      if (parts.length !== 2) continue;
      const [moduleCode, menuCode] = parts;
      if (moduleCodes.includes(moduleCode) && ADMIN_MODULES[moduleCode].includes(menuCode)) normalizedMenus.push([moduleCode, menuCode]);
    }
    await conn.query('DELETE FROM user_module_access WHERE user_id = ?', [userId]);
    await conn.query('DELETE FROM user_menu_access WHERE user_id = ?', [userId]);
    if (moduleCodes.length) {
      await conn.query(
        `INSERT INTO user_module_access (user_id, module_code, is_active) VALUES ${moduleCodes.map(() => '(?, ?, 1)').join(',')}`,
        moduleCodes.flatMap((moduleCode) => [userId, moduleCode])
      );
    }
    if (normalizedMenus.length) {
      await conn.query(
        `INSERT INTO user_menu_access (user_id, module_code, menu_code, is_active) VALUES ${normalizedMenus.map(() => '(?, ?, ?, 1)').join(',')}`,
        normalizedMenus.flatMap(([moduleCode, menuCode]) => [userId, moduleCode, menuCode])
      );
    }
    await recordAudit(conn, {
      companyId, userId: actorId, module: 'administrations', action: 'ACCESS_UPDATE',
      entityType: 'users', entityId: userId,
      afterData: { module_codes: moduleCodes, menu_codes: normalizedMenus }
    });
    await conn.commit();
    return { id: Number(userId), module_codes: moduleCodes, menu_codes: normalizedMenus };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}


// ==================== COMPANY PROFILE / COMPANY MANAGEMENT ====================
function validateCompanyPayload(payload) {
  const name = String(payload.name || '').trim();
  const nib = String(payload.nib || '').trim();
  const npwp = String(payload.npwp || '').trim();
  const address = String(payload.address || '').trim();
  const city = String(payload.city || '').trim();
  const province = String(payload.province || '').trim();
  const postalCode = String(payload.postal_code || '').trim();
  const phone = String(payload.phone || '').trim();

  if (name.length < 2) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Nama Perusahaan (Name) wajib diisi.', [{ field: 'name' }]);
  }
  if (!nib) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Nomor Induk Berusaha (NIB) wajib diisi.', [{ field: 'nib' }]);
  }
  if (!npwp) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'NPWP Perusahaan wajib diisi.', [{ field: 'npwp' }]);
  }
  if (!address) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Alamat Perusahaan (Address) wajib diisi.', [{ field: 'address' }]);
  }
  if (!city) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Kota (City) wajib diisi.', [{ field: 'city' }]);
  }
  if (!province) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Provinsi (Province) wajib diisi.', [{ field: 'province' }]);
  }
  if (!postalCode) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Kode Pos (Postal Code) wajib diisi.', [{ field: 'postal_code' }]);
  }
  if (!phone) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Nomor Telepon (Phone) wajib diisi.', [{ field: 'phone' }]);
  }

  return {
    name,
    legal_name: String(payload.legal_name || name).trim(),
    nib,
    npwp,
    ojk_license_no: payload.ojk_license_no ? String(payload.ojk_license_no).trim() : null,
    address,
    city,
    province,
    postal_code: postalCode,
    phone,
    email: payload.email ? String(payload.email).trim() : null,
    pic: payload.pic ? String(payload.pic).trim() : null,
    bank_name: payload.bank ? String(payload.bank).trim() : (payload.bank_name ? String(payload.bank_name).trim() : null),
    bank_account: String(payload.bank_account_idr || payload.bank_account || '').trim() || null,
    bank_account_idr: String(payload.bank_account_idr || payload.bank_account || '').trim() || null,
    bank_account_usd: String(payload.bank_account_usd || '').trim() || null,
    bank_opex_name: String(payload.bank_opex_name || '').trim() || null,
    bank_opex_account_idr: String(payload.bank_opex_account_idr || '').trim() || null,
    bank_opex_account_usd: String(payload.bank_opex_account_usd || '').trim() || null,
  };
}

async function listCompanies() {
  const [rows] = await pool.query(
    `SELECT c.*,
            (SELECT COUNT(*) FROM users u WHERE u.company_id = c.id) AS user_count,
            (SELECT COUNT(*) FROM customers cu WHERE cu.company_id = c.id) AS customer_count,
            (SELECT COUNT(*) FROM policies p WHERE p.company_id = c.id) AS policy_count
     FROM companies c
     ORDER BY c.id ASC`
  );

  const [[govStats]] = await pool.query(
    `SELECT COUNT(*) AS total_all,
            COALESCE(SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END), 0) AS total_active,
            COALESCE(SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END), 0) AS total_soft_deleted,
            COALESCE(SUM(version_no), 0) AS total_versions
     FROM companies`
  );

  const [recentVersions] = await pool.query(
    `SELECT al.id, al.action, al.transaction_ref, al.created_at, u.full_name AS user_name
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.user_id
     WHERE al.entity_type = 'companies'
     ORDER BY al.id DESC LIMIT 8`
  );

  return {
    rows,
    meta: {
      governance: govStats,
      recent_versions: recentVersions,
    },
  };
}


// ==================== COMPANY BANK COLUMNS HELPER (v2.15) ====================
async function getCompanyBankColumnsSet(executor) {
  const [cols] = await executor.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'companies'`
  );
  return new Set((cols || []).map((r) => String(r.COLUMN_NAME || '').toLowerCase()));
}

async function syncCompanyBankColumns(conn, companyId, clean) {
  if (!companyId) return;
  const colSet = await getCompanyBankColumnsSet(conn);
  const bankIdrVal = String(clean.bank_account_idr || clean.bank_account || '').trim() || null;
  const fieldMap = [
    ['bank_name', String(clean.bank_name || '').trim() || null],
    ['bank_account', bankIdrVal],
    ['bank_account_idr', bankIdrVal],
    ['bank_account_usd', String(clean.bank_account_usd || '').trim() || null],
    ['bank_opex_name', String(clean.bank_opex_name || '').trim() || null],
    ['bank_opex_account_idr', String(clean.bank_opex_account_idr || '').trim() || null],
    ['bank_opex_account_usd', String(clean.bank_opex_account_usd || '').trim() || null],
  ];
  const sets = [];
  const params = [];
  for (const [col, val] of fieldMap) {
    if (colSet.has(col)) {
      sets.push(`${col} = ?`);
      params.push(val);
    }
  }
  if (sets.length > 0) {
    params.push(companyId);
    await conn.query(`UPDATE companies SET ${sets.join(', ')} WHERE id = ?`, params);
  }
}

async function enrichCompaniesWithBankColumns(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return rows;
  try {
    const colSet = await getCompanyBankColumnsSet(pool);
    const wanted = ['bank_name', 'bank_account', 'bank_account_idr', 'bank_account_usd', 'bank_opex_name', 'bank_opex_account_idr', 'bank_opex_account_usd']
      .filter((c) => colSet.has(c));
    if (wanted.length === 0) return rows;
    const ids = rows.map((r) => r.id).filter((v) => v !== undefined && v !== null);
    if (ids.length === 0) return rows;
    const [bankRows] = await pool.query(
      `SELECT id, ${wanted.join(', ')} FROM companies WHERE id IN (${ids.map(() => '?').join(',')})`,
      ids
    );
    const byId = new Map((bankRows || []).map((b) => [String(b.id), b]));
    return rows.map((r) => {
      const b = byId.get(String(r.id));
      return b ? { ...r, ...b } : r;
    });
  } catch {
    return rows;
  }
}

async function createCompany(userId, payload) {
  const clean = validateCompanyPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const companyCode = await generateDocumentNumber(conn, 1, 'COMPANY', 'CMP');
    const [res] = await conn.query(
      `INSERT INTO companies
       (code, name, legal_name, nib, npwp, ojk_license_no, address, city, province, postal_code, phone, email, pic, bank_name, bank_account, version_no, is_active, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)`,
      [
        companyCode,
        clean.name,
        clean.legal_name,
        clean.nib,
        clean.npwp,
        clean.ojk_license_no,
        clean.address,
        clean.city,
        clean.province,
        clean.postal_code,
        clean.phone,
        clean.email,
        clean.pic,
        clean.bank_name,
        clean.bank_account,
        userId,
      ]
    );
    try {
      await conn.query(
        'UPDATE companies SET bank_account_idr = ?, bank_account_usd = ?, bank_opex_name = ?, bank_opex_account_idr = ?, bank_opex_account_usd = ? WHERE id = ?',
        [clean.bank_account_idr || clean.bank_account || '7032278285', clean.bank_account_usd || '7034944827', clean.bank_opex_name || null, clean.bank_opex_account_idr || null, clean.bank_opex_account_usd || null, res.insertId]
      );
    } catch (colErr) {
      if (!colErr || colErr.code !== 'ER_BAD_FIELD_ERROR') throw colErr;
    }
    const created = { id: res.insertId, code: companyCode, version_no: 1, ...clean };
    await recordAudit(conn, {
      companyId: res.insertId,
      userId,
      module: 'master',
      action: 'CREATE_COMPANY',
      entityType: 'companies',
      entityId: res.insertId,
      transactionRef: companyCode,
      afterData: created,
    });
    await syncCompanyBankColumns(conn, res.insertId, clean);
    await conn.commit();
    return created;
  } catch (err) {
    await conn.rollback();
    if (err && err.code === 'ER_DUP_ENTRY') {
      throw new AppError(409, 'ERR_DUPLICATE_DOCUMENT', 'Data Partner / Customer duplikat terdeteksi pada nomor kode atau nomor identitas.');
    }
    throw err;
  } finally {
    conn.release();
  }
}

async function updateCompany(userId, id, payload) {
  const clean = validateCompanyPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM companies WHERE id = ? FOR UPDATE', [id]);
    if (rows.length === 0) {
      throw new AppError(404, 'ERR_NOT_FOUND', 'Data Company Profile tidak ditemukan.');
    }
    const existing = rows[0];
    const nextVersion = Number(existing.version_no || 1) + 1;

    await conn.query(
      `UPDATE companies
       SET name = ?, legal_name = ?, nib = ?, npwp = ?, ojk_license_no = ?,
           address = ?, city = ?, province = ?, postal_code = ?, phone = ?, email = ?,
           pic = ?, bank_name = ?, bank_account = ?, version_no = ?, updated_by = ?
       WHERE id = ?`,
      [
        clean.name,
        clean.legal_name,
        clean.nib,
        clean.npwp,
        clean.ojk_license_no,
        clean.address,
        clean.city,
        clean.province,
        clean.postal_code,
        clean.phone,
        clean.email,
        clean.pic,
        clean.bank_name,
        clean.bank_account,
        nextVersion,
        userId,
        id,
      ]
    );
    try {
      await conn.query(
        'UPDATE companies SET bank_account_idr = ?, bank_account_usd = ?, bank_opex_name = ?, bank_opex_account_idr = ?, bank_opex_account_usd = ? WHERE id = ?',
        [clean.bank_account_idr || clean.bank_account || '7032278285', clean.bank_account_usd || '7034944827', clean.bank_opex_name || null, clean.bank_opex_account_idr || null, clean.bank_opex_account_usd || null, id]
      );
    } catch (colErr) {
      if (!colErr || colErr.code !== 'ER_BAD_FIELD_ERROR') throw colErr;
    }

    const updated = { id: Number(id), code: existing.code, version_no: nextVersion, ...clean };
    await recordAudit(conn, {
      companyId: Number(id),
      userId,
      module: 'master',
      action: 'UPDATE_COMPANY',
      entityType: 'companies',
      entityId: Number(id),
      transactionRef: existing.code,
      beforeData: { name: existing.name, nib: existing.nib, npwp: existing.npwp, version_no: existing.version_no },
      afterData: updated,
    });
    await syncCompanyBankColumns(conn, id, clean);
    await conn.commit();
    return updated;
  } catch (err) {
    await conn.rollback();
    if (err && err.code === 'ER_DUP_ENTRY') {
      throw new AppError(409, 'ERR_DUPLICATE_DOCUMENT', 'Data Partner / Customer duplikat terdeteksi pada nomor kode atau nomor identitas.');
    }
    throw err;
  } finally {
    conn.release();
  }
}

async function softDeleteCompany(userId, id) {
  if (Number(id) === 1) {
    throw new AppError(422, 'ERR_DEPENDENCY_BLOCKED', 'Entitas induk utama (ID: 1) tidak dapat di-soft-delete karena menjadi referensi aktif sistem.');
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM companies WHERE id = ? FOR UPDATE', [id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Company tidak ditemukan.');
    const existing = rows[0];

    const [[depUsers]] = await conn.query('SELECT COUNT(*) AS cnt FROM users WHERE company_id = ? AND is_active = 1', [id]);
    const [[depPol]] = await conn.query("SELECT COUNT(*) AS cnt FROM policies WHERE company_id = ? AND status = 'ACTIVE'", [id]);
    if (Number(depUsers.cnt) > 0 || Number(depPol.cnt) > 0) {
      throw new AppError(
        422,
        'ERR_DEPENDENCY_BLOCKED',
        `Tidak dapat menonaktifkan perusahaan karena masih terikat pada ${depUsers.cnt} user aktif dan ${depPol.cnt} polis aktif.`
      );
    }

    await conn.query(
      'UPDATE companies SET is_active = 0, deleted_at = NOW(), deleted_by = ?, updated_by = ? WHERE id = ?',
      [userId, userId, id]
    );

    await recordAudit(conn, {
      companyId: Number(id),
      userId,
      module: 'master',
      action: 'SOFT_DELETE_COMPANY',
      entityType: 'companies',
      entityId: Number(id),
      transactionRef: existing.code,
      beforeData: { is_active: 1 },
      afterData: { is_active: 0 },
    });
    await conn.commit();
    return { id: Number(id), code: existing.code, is_active: 0 };
  } catch (err) {
    await conn.rollback();
    if (err && err.code === 'ER_DUP_ENTRY') {
      throw new AppError(409, 'ERR_DUPLICATE_DOCUMENT', 'Data Partner / Customer duplikat terdeteksi pada nomor kode atau nomor identitas.');
    }
    throw err;
  } finally {
    conn.release();
  }
}

async function restoreCompany(userId, id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM companies WHERE id = ? FOR UPDATE', [id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Company tidak ditemukan.');
    const existing = rows[0];

    await conn.query(
      'UPDATE companies SET is_active = 1, deleted_at = NULL, deleted_by = NULL, updated_by = ? WHERE id = ?',
      [userId, id]
    );

    await recordAudit(conn, {
      companyId: Number(id),
      userId,
      module: 'master',
      action: 'RESTORE_COMPANY',
      entityType: 'companies',
      entityId: Number(id),
      transactionRef: existing.code,
      beforeData: { is_active: 0 },
      afterData: { is_active: 1 },
    });
    await conn.commit();
    return { id: Number(id), code: existing.code, is_active: 1 };
  } catch (err) {
    await conn.rollback();
    if (err && err.code === 'ER_DUP_ENTRY') {
      throw new AppError(409, 'ERR_DUPLICATE_DOCUMENT', 'Data Partner / Customer duplikat terdeteksi pada nomor kode atau nomor identitas.');
    }
    throw err;
  } finally {
    conn.release();
  }
}


// ==================== LINE OF BUSINESS (LINES_OF_BUSINESS / COB) ====================
function validateLobPayload(payload) {
  const insType = String(payload.type || payload.insurance_type || '').trim().toUpperCase();
  const name = String(payload.cob || payload.name || '').trim();
  const customCode = payload.cob_code || payload.code ? String(payload.cob_code || payload.code).trim().toUpperCase() : '';
  const typeLabel = insType === 'LI' ? 'Life Insurance' : 'General Insurance';
  const description = payload.description && String(payload.description).trim()
    ? String(payload.description).trim()
    : `${typeLabel} - ${name}`;

  if (!['GI', 'LI'].includes(insType)) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Type wajib dipilih (Life Insurance [LI] atau General Insurance [GI]).', [{ field: 'type' }]);
  }
  if (name.length < 2) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'COB / Line of Business Name wajib diisi (minimal 2 karakter).', [{ field: 'cob' }]);
  }

  return {
    insurance_type: insType,
    name,
    custom_code: customCode,
    description,
    is_pilot: payload.is_pilot ? 1 : 0,
  };
}

async function listLinesOfBusiness(companyId, { page = 1, limit = 10, search = '' }) {
  const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 100);
  const offset = (Math.max(Number(page) || 1, 1) - 1) * safeLimit;
  const params = [companyId];
  let where = 'WHERE l.company_id = ?';

  if (search) {
    where += ' AND (l.code LIKE ? OR l.name LIKE ? OR l.description LIKE ?)';
    const q = `%${search}%`;
    params.push(q, q, q);
  }

  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM lines_of_business l ${where}`, params);
  const [rows] = await pool.query(
    `SELECT l.*,
            (SELECT COUNT(*) FROM risks r WHERE r.lob_id = l.id) AS risk_count,
            (SELECT COUNT(*) FROM policies p WHERE p.lob_id = l.id) AS policy_count,
            (SELECT COUNT(*) FROM coverages cov WHERE cov.lob_id = l.id) AS coverage_count
     FROM lines_of_business l
     ${where}
     ORDER BY l.id ASC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  const [[govStats]] = await pool.query(
    `SELECT COUNT(*) AS total_all,
            COALESCE(SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END), 0) AS total_active,
            COALESCE(SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END), 0) AS total_soft_deleted,
            COALESCE(SUM(version_no), 0) AS total_versions
     FROM lines_of_business WHERE company_id = ?`,
    [companyId]
  );

  const [recentVersions] = await pool.query(
    `SELECT al.id, al.action, al.transaction_ref, al.created_at, u.full_name AS user_name
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.user_id
     WHERE al.company_id = ? AND al.entity_type = 'lines_of_business'
     ORDER BY al.id DESC LIMIT 8`,
    [companyId]
  );

  return {
    rows,
    meta: {
      page: Number(page) || 1,
      limit: safeLimit,
      total,
      governance: govStats,
      recent_versions: recentVersions,
    },
  };
}

async function createLineOfBusiness(companyId, userId, payload) {
  const clean = validateLobPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    let code = clean.custom_code;
    if (!code) {
      const [[cntRow]] = await conn.query('SELECT COUNT(*) AS cnt FROM lines_of_business WHERE company_id = ?', [companyId]);
      const seq = String(Number(cntRow.cnt || 0) + 1).padStart(3, '0');
      code = `${clean.insurance_type}-${seq}`;
    }

    const [dup] = await conn.query('SELECT id FROM lines_of_business WHERE company_id = ? AND code = ?', [companyId, code]);
    if (dup.length > 0) {
      throw new AppError(409, 'ERR_DUPLICATE_DOCUMENT', `Kode Line of Business '${code}' sudah terdaftar.`);
    }

    const [res] = await conn.query(
      `INSERT INTO lines_of_business (company_id, insurance_type, code, name, description, is_pilot, version_no, is_active, created_by)
       VALUES (?, ?, ?, ?, ?, ?, 1, 1, ?)`,
      [companyId, clean.insurance_type, code, clean.name, clean.description, clean.is_pilot, userId]
    );

    const created = { id: res.insertId, code, version_no: 1, ...clean };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'CREATE_LOB',
      entityType: 'lines_of_business',
      entityId: res.insertId,
      transactionRef: code,
      afterData: created,
    });
    await conn.commit();
    return created;
  } catch (err) {
    await conn.rollback();
    if (err && err.code === 'ER_DUP_ENTRY') {
      throw new AppError(409, 'ERR_DUPLICATE_DOCUMENT', 'Kode Line of Business duplikat terdeteksi.');
    }
    throw err;
  } finally {
    conn.release();
  }
}

async function updateLineOfBusiness(companyId, userId, id, payload) {
  const clean = validateLobPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM lines_of_business WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) {
      throw new AppError(404, 'ERR_NOT_FOUND', 'Data Line of Business tidak ditemukan.');
    }
    const existing = rows[0];
    const nextVersion = Number(existing.version_no || 1) + 1;

    await conn.query(
      `UPDATE lines_of_business
       SET insurance_type = ?, name = ?, description = ?, version_no = ?, updated_by = ?
       WHERE id = ?`,
      [clean.insurance_type, clean.name, clean.description, nextVersion, userId, id]
    );

    const updated = { id: Number(id), code: existing.code, version_no: nextVersion, ...clean };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'UPDATE_LOB',
      entityType: 'lines_of_business',
      entityId: Number(id),
      transactionRef: existing.code,
      beforeData: { insurance_type: existing.insurance_type, name: existing.name, version_no: existing.version_no },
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

async function softDeleteLineOfBusiness(companyId, userId, id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM lines_of_business WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Line of Business tidak ditemukan.');
    const existing = rows[0];

    const [[depRisks]] = await conn.query('SELECT COUNT(*) AS cnt FROM risks WHERE lob_id = ?', [id]);
    const [[depPols]] = await conn.query('SELECT COUNT(*) AS cnt FROM policies WHERE lob_id = ?', [id]);
    if (Number(depRisks.cnt) > 0 || Number(depPols.cnt) > 0) {
      throw new AppError(
        422,
        'ERR_DEPENDENCY_BLOCKED',
        `Tidak dapat menonaktifkan Line of Business '${existing.name}' karena masih digunakan oleh ${depRisks.cnt} risiko dan ${depPols.cnt} polis.`
      );
    }

    await conn.query(
      'UPDATE lines_of_business SET is_active = 0, deleted_at = NOW(), deleted_by = ?, updated_by = ? WHERE id = ?',
      [userId, userId, id]
    );

    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'SOFT_DELETE_LOB',
      entityType: 'lines_of_business',
      entityId: Number(id),
      transactionRef: existing.code,
      beforeData: { is_active: 1 },
      afterData: { is_active: 0 },
    });
    await conn.commit();
    return { id: Number(id), code: existing.code, is_active: 0 };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function restoreLineOfBusiness(companyId, userId, id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM lines_of_business WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Line of Business tidak ditemukan.');
    const existing = rows[0];

    await conn.query(
      'UPDATE lines_of_business SET is_active = 1, deleted_at = NULL, deleted_by = NULL, updated_by = ? WHERE id = ?',
      [userId, id]
    );

    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'RESTORE_LOB',
      entityType: 'lines_of_business',
      entityId: Number(id),
      transactionRef: existing.code,
      beforeData: { is_active: 0 },
      afterData: { is_active: 1 },
    });
    await conn.commit();
    return { id: Number(id), code: existing.code, is_active: 1 };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}


// ==================== CLASS OF BUSINESS (LOCKED PARENT) & SUB COB MANAGEMENT ====================
function validateSubCobPayload(payload) {
  const lobId = Number(payload.lob_id || payload.parent_cob_id || 0);
  const subCobName = String(payload.sub_cob || payload.name || '').trim();
  const description = payload.description ? String(payload.description).trim() : '';

  if (!lobId || lobId <= 0) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Parent COB Name wajib dipilih dari daftar yang tersedia.', [{ field: 'lob_id' }]);
  }
  if (subCobName.length < 2) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Sub COB Name wajib diisi (minimal 2 karakter).', [{ field: 'sub_cob' }]);
  }

  return {
    lob_id: lobId,
    name: subCobName,
    description: description || `${subCobName} coverage.`,
  };
}

async function listSubCobs(companyId, { page = 1, limit = 15, search = '', insurance_type = '', lob_id = '' }) {
  const safeLimit = Math.min(Math.max(Number(limit) || 15, 1), 100);
  const offset = (Math.max(Number(page) || 1, 1) - 1) * safeLimit;
  const params = [companyId];
  let where = 'WHERE s.company_id = ?';

  if (insurance_type === 'LI' || insurance_type === 'GI') {
    where += ' AND l.insurance_type = ?';
    params.push(insurance_type);
  }
  if (lob_id) {
    where += ' AND s.lob_id = ?';
    params.push(Number(lob_id));
  }
  if (search) {
    where += ' AND (s.code LIKE ? OR s.name LIKE ? OR s.description LIKE ? OR l.code LIKE ? OR l.name LIKE ?)';
    const q = `%${search}%`;
    params.push(q, q, q, q, q);
  }

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM sub_lines_of_business s
     JOIN lines_of_business l ON l.id = s.lob_id
     ${where}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT s.*,
            l.insurance_type,
            l.code AS cob_code,
            l.name AS parent_cob_name,
            (SELECT COUNT(*) FROM risks r WHERE r.sub_lob_id = s.id) AS risk_count
     FROM sub_lines_of_business s
     JOIN lines_of_business l ON l.id = s.lob_id
     ${where}
     ORDER BY l.insurance_type DESC, l.code ASC, s.code ASC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  const [parentCobs] = await pool.query(
    `SELECT id, insurance_type, code, name, description, is_pilot, is_active
     FROM lines_of_business
     WHERE company_id = ? AND is_active = 1
     ORDER BY insurance_type DESC, code ASC`,
    [companyId]
  );

  const [[govStats]] = await pool.query(
    `SELECT COUNT(*) AS total_all,
            COALESCE(SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END), 0) AS total_active,
            COALESCE(SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END), 0) AS total_soft_deleted,
            COALESCE(SUM(version_no), 0) AS total_versions
     FROM sub_lines_of_business WHERE company_id = ?`,
    [companyId]
  );

  const [recentVersions] = await pool.query(
    `SELECT al.id, al.action, al.transaction_ref, al.created_at, u.full_name AS user_name
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.user_id
     WHERE al.company_id = ? AND al.entity_type = 'sub_lines_of_business'
     ORDER BY al.id DESC LIMIT 8`,
    [companyId]
  );

  return {
    rows,
    meta: {
      page: Number(page) || 1,
      limit: safeLimit,
      total,
      parent_cobs: parentCobs,
      governance: govStats,
      recent_versions: recentVersions,
    },
  };
}

async function getNextSubCobCode(conn, companyId, lobId) {
  const [parents] = await conn.query(
    'SELECT id, code, name, insurance_type FROM lines_of_business WHERE company_id = ? AND id = ?',
    [companyId, lobId]
  );
  if (parents.length === 0) {
    throw new AppError(404, 'ERR_NOT_FOUND', 'Parent COB tidak ditemukan.');
  }
  const parent = parents[0];
  const pattern = `${parent.code}-%`;
  const [maxRows] = await conn.query(
    `SELECT MAX(CAST(SUBSTRING_INDEX(code, '-', -1) AS UNSIGNED)) AS max_seq
     FROM sub_lines_of_business
     WHERE company_id = ? AND lob_id = ? AND code LIKE ?`,
    [companyId, lobId, pattern]
  );
  const nextSeq = Number(maxRows[0]?.max_seq || 0) + 1;
  return {
    cob_code: parent.code,
    sub_cob_code: `${parent.code}-${String(nextSeq).padStart(2, '0')}`,
    parent_cob_name: parent.name,
    insurance_type: parent.insurance_type,
  };
}

async function previewNextSubCobCode(companyId, lobId) {
  const conn = await pool.getConnection();
  try {
    return await getNextSubCobCode(conn, companyId, Number(lobId));
  } finally {
    conn.release();
  }
}

async function createSubCob(companyId, userId, payload) {
  const clean = validateSubCobPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [dupName] = await conn.query(
      'SELECT id FROM sub_lines_of_business WHERE company_id = ? AND lob_id = ? AND LOWER(name) = LOWER(?)',
      [companyId, clean.lob_id, clean.name]
    );
    if (dupName.length > 0) {
      throw new AppError(409, 'ERR_DUPLICATE_DOCUMENT', `Sub COB '${clean.name}' sudah terdaftar pada Parent COB tersebut.`);
    }

    const gen = await getNextSubCobCode(conn, companyId, clean.lob_id);
    const [res] = await conn.query(
      `INSERT INTO sub_lines_of_business (company_id, lob_id, code, name, description, version_no, is_active, created_by)
       VALUES (?, ?, ?, ?, ?, 1, 1, ?)`,
      [companyId, clean.lob_id, gen.sub_cob_code, clean.name, clean.description, userId]
    );

    const created = {
      id: res.insertId,
      lob_id: clean.lob_id,
      cob_code: gen.cob_code,
      code: gen.sub_cob_code,
      name: clean.name,
      description: clean.description,
      version_no: 1,
    };

    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'CREATE_SUB_COB',
      entityType: 'sub_lines_of_business',
      entityId: res.insertId,
      transactionRef: gen.sub_cob_code,
      afterData: created,
    });
    await conn.commit();
    return created;
  } catch (err) {
    await conn.rollback();
    if (err && err.code === 'ER_DUP_ENTRY') {
      throw new AppError(409, 'ERR_DUPLICATE_DOCUMENT', 'Kode atau nama Sub COB duplikat terdeteksi.');
    }
    throw err;
  } finally {
    conn.release();
  }
}

async function updateSubCob(companyId, userId, id, payload) {
  const clean = validateSubCobPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query(
      'SELECT * FROM sub_lines_of_business WHERE company_id = ? AND id = ? FOR UPDATE',
      [companyId, id]
    );
    if (rows.length === 0) {
      throw new AppError(404, 'ERR_NOT_FOUND', 'Data Sub COB tidak ditemukan.');
    }
    const existing = rows[0];

    const [dupName] = await conn.query(
      'SELECT id FROM sub_lines_of_business WHERE company_id = ? AND lob_id = ? AND LOWER(name) = LOWER(?) AND id <> ?',
      [companyId, existing.lob_id, clean.name, id]
    );
    if (dupName.length > 0) {
      throw new AppError(409, 'ERR_DUPLICATE_DOCUMENT', `Sub COB '${clean.name}' sudah digunakan pada Parent COB ini.`);
    }

    const nextVersion = Number(existing.version_no || 1) + 1;
    await conn.query(
      `UPDATE sub_lines_of_business
       SET name = ?, description = ?, version_no = ?, updated_by = ?
       WHERE id = ?`,
      [clean.name, clean.description, nextVersion, userId, id]
    );

    const updated = {
      id: Number(id),
      lob_id: existing.lob_id,
      code: existing.code,
      name: clean.name,
      description: clean.description,
      version_no: nextVersion,
    };

    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'UPDATE_SUB_COB',
      entityType: 'sub_lines_of_business',
      entityId: Number(id),
      transactionRef: existing.code,
      beforeData: { name: existing.name, description: existing.description, version_no: existing.version_no },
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

async function softDeleteSubCob(companyId, userId, id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query(
      'SELECT * FROM sub_lines_of_business WHERE company_id = ? AND id = ? FOR UPDATE',
      [companyId, id]
    );
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Sub COB tidak ditemukan.');
    const existing = rows[0];

    const [[depRisks]] = await conn.query('SELECT COUNT(*) AS cnt FROM risks WHERE sub_lob_id = ?', [id]);
    if (Number(depRisks.cnt) > 0) {
      throw new AppError(
        422,
        'ERR_DEPENDENCY_BLOCKED',
        `Tidak dapat menonaktifkan Sub COB '${existing.name}' karena masih digunakan pada ${depRisks.cnt} transaksi risiko.`
      );
    }

    await conn.query(
      'UPDATE sub_lines_of_business SET is_active = 0, deleted_at = NOW(), deleted_by = ?, updated_by = ? WHERE id = ?',
      [userId, userId, id]
    );

    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'SOFT_DELETE_SUB_COB',
      entityType: 'sub_lines_of_business',
      entityId: Number(id),
      transactionRef: existing.code,
      beforeData: { is_active: 1 },
      afterData: { is_active: 0 },
    });
    await conn.commit();
    return { id: Number(id), code: existing.code, is_active: 0 };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function restoreSubCob(companyId, userId, id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query(
      'SELECT * FROM sub_lines_of_business WHERE company_id = ? AND id = ? FOR UPDATE',
      [companyId, id]
    );
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Sub COB tidak ditemukan.');
    const existing = rows[0];

    await conn.query(
      'UPDATE sub_lines_of_business SET is_active = 1, deleted_at = NULL, deleted_by = NULL, updated_by = ? WHERE id = ?',
      [userId, id]
    );

    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'RESTORE_SUB_COB',
      entityType: 'sub_lines_of_business',
      entityId: Number(id),
      transactionRef: existing.code,
      beforeData: { is_active: 0 },
      afterData: { is_active: 1 },
    });
    await conn.commit();
    return { id: Number(id), code: existing.code, is_active: 1 };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}


// ==================== VEHICLE BRANDS, MODELS & TYPES (MODEL RISK MANAGEMENT) ====================
function validateVehicleModelPayload(payload) {
  const brandName = String(payload.brand || payload.brand_name || '').trim();
  const modelName = String(payload.model || payload.model_name || '').trim();
  const typeName = String(payload.type || payload.type_name || '').trim();
  const seriesName = payload.series || payload.series_name ? String(payload.series || payload.series_name).trim() : null;
  const subSeriesName = payload.sub_series || payload.sub_series_name ? String(payload.sub_series || payload.sub_series_name).trim() : null;

  if (brandName.length < 2) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Brand wajib diisi (minimal 2 karakter).', [{ field: 'brand' }]);
  }
  if (modelName.length < 1) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Model wajib diisi.', [{ field: 'model' }]);
  }
  if (typeName.length < 2) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Type wajib diisi.', [{ field: 'type' }]);
  }

  return {
    brand_name: brandName,
    model_name: modelName,
    type_name: typeName,
    series_name: seriesName,
    sub_series_name: subSeriesName,
  };
}

async function ensureBrandAndType(conn, companyId, brandName, typeName) {
  let [brands] = await conn.query(
    'SELECT id FROM vehicle_brands WHERE company_id = ? AND LOWER(name) = LOWER(?) LIMIT 1',
    [companyId, brandName]
  );
  let brandId = brands[0]?.id || null;
  if (!brandId) {
    const [bRes] = await conn.query(
      'INSERT INTO vehicle_brands (company_id, name, is_active) VALUES (?, ?, 1)',
      [companyId, brandName]
    );
    brandId = bRes.insertId;
  }

  let [types] = await conn.query(
    'SELECT id FROM vehicle_types WHERE company_id = ? AND LOWER(name) = LOWER(?) LIMIT 1',
    [companyId, typeName]
  );
  let typeId = types[0]?.id || null;
  if (!typeId) {
    const typeCode = typeName.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 28) || 'TYPE_CUSTOM';
    const [tRes] = await conn.query(
      'INSERT INTO vehicle_types (company_id, code, name, is_active) VALUES (?, ?, ?, 1) ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id), is_active = 1',
      [companyId, typeCode, typeName]
    );
    typeId = tRes.insertId;
  }

  return { brandId, typeId };
}

async function listVehicleModels(companyId, { page = 1, limit = 10, search = '' }) {
  const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 100);
  const offset = (Math.max(Number(page) || 1, 1) - 1) * safeLimit;
  const params = [companyId];
  let where = 'WHERE vm.company_id = ?';

  if (search) {
    where += ' AND (vm.model_code LIKE ? OR vm.brand_name LIKE ? OR vm.model_name LIKE ? OR vm.type_name LIKE ? OR vm.series_name LIKE ? OR vm.sub_series_name LIKE ?)';
    const q = `%${search}%`;
    params.push(q, q, q, q, q, q);
  }

  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM vehicle_models vm ${where}`, params);
  const [rows] = await pool.query(
    `SELECT vm.*,
            (SELECT COUNT(*) FROM risk_motor_details mrd
             JOIN risks r ON r.id = mrd.risk_id
             WHERE r.company_id = vm.company_id
               AND mrd.brand_id = vm.brand_id
               AND LOWER(mrd.model_name) LIKE CONCAT('%', LOWER(vm.model_name), '%')) AS risk_count
     FROM vehicle_models vm
     ${where}
     ORDER BY CASE WHEN CAST(SUBSTRING_INDEX(vm.model_code, '.', -1) AS UNSIGNED) > 2411 THEN 0 ELSE 1 END ASC, CAST(SUBSTRING_INDEX(vm.model_code, '.', -1) AS UNSIGNED) ASC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  const [[govStats]] = await pool.query(
    `SELECT COUNT(*) AS total_all,
            COALESCE(SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END), 0) AS total_active,
            COALESCE(SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END), 0) AS total_soft_deleted,
            COALESCE(SUM(version_no), 0) AS total_versions
     FROM vehicle_models WHERE company_id = ?`,
    [companyId]
  );

  const [recentVersions] = await pool.query(
    `SELECT al.id, al.action, al.transaction_ref, al.created_at, u.full_name AS user_name
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.user_id
     WHERE al.company_id = ? AND al.entity_type = 'vehicle_models'
     ORDER BY al.id DESC LIMIT 8`,
    [companyId]
  );

  return {
    rows,
    meta: {
      page: Number(page) || 1,
      limit: safeLimit,
      total,
      governance: govStats,
      recent_versions: recentVersions,
    },
  };
}

async function createVehicleModel(companyId, userId, payload) {
  const clean = validateVehicleModelPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [dup] = await conn.query(
      `SELECT id FROM vehicle_models
       WHERE company_id = ?
         AND LOWER(brand_name) = LOWER(?)
         AND LOWER(model_name) = LOWER(?)
         AND LOWER(type_name) = LOWER(?)
         AND COALESCE(LOWER(series_name), '') = COALESCE(LOWER(?), '')
         AND COALESCE(LOWER(sub_series_name), '') = COALESCE(LOWER(?), '')`,
      [companyId, clean.brand_name, clean.model_name, clean.type_name, clean.series_name, clean.sub_series_name]
    );
    if (dup.length > 0) {
      throw new AppError(409, 'ERR_DUPLICATE_DOCUMENT', 'Kombinasi Brand, Model, Type, Series, dan Sub Series sudah terdaftar.');
    }

    const { brandId, typeId } = await ensureBrandAndType(conn, companyId, clean.brand_name, clean.type_name);
    const [maxRows] = await conn.query(
      "SELECT MAX(CAST(SUBSTRING_INDEX(model_code, '.', -1) AS UNSIGNED)) AS max_seq FROM vehicle_models WHERE company_id = ? AND model_code LIKE 'MDL.%'",
      [companyId]
    );
    const nextSeq = Number(maxRows[0]?.max_seq || 0) + 1;
    const modelCode = `MDL.${String(nextSeq).padStart(3, '0')}`;

    const [res] = await conn.query(
      `INSERT INTO vehicle_models
       (company_id, model_code, brand_id, brand_name, model_name, vehicle_type_id, type_name, series_name, sub_series_name, version_no, is_active, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)`,
      [companyId, modelCode, brandId, clean.brand_name, clean.model_name, typeId, clean.type_name, clean.series_name, clean.sub_series_name, userId]
    );

    const created = { id: res.insertId, model_code: modelCode, brand_id: brandId, vehicle_type_id: typeId, version_no: 1, ...clean };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'CREATE_VEHICLE_MODEL',
      entityType: 'vehicle_models',
      entityId: res.insertId,
      transactionRef: modelCode,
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

async function updateVehicleModel(companyId, userId, id, payload) {
  const clean = validateVehicleModelPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM vehicle_models WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) {
      throw new AppError(404, 'ERR_NOT_FOUND', 'Data Model Risk / Kendaraan tidak ditemukan.');
    }
    const existing = rows[0];
    const { brandId, typeId } = await ensureBrandAndType(conn, companyId, clean.brand_name, clean.type_name);
    const nextVersion = Number(existing.version_no || 1) + 1;

    await conn.query(
      `UPDATE vehicle_models
       SET brand_id = ?, brand_name = ?, model_name = ?, vehicle_type_id = ?, type_name = ?,
           series_name = ?, sub_series_name = ?, version_no = ?, updated_by = ?
       WHERE id = ?`,
      [brandId, clean.brand_name, clean.model_name, typeId, clean.type_name, clean.series_name, clean.sub_series_name, nextVersion, userId, id]
    );

    const updated = { id: Number(id), model_code: existing.model_code, version_no: nextVersion, ...clean };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'UPDATE_VEHICLE_MODEL',
      entityType: 'vehicle_models',
      entityId: Number(id),
      transactionRef: existing.model_code,
      beforeData: { brand_name: existing.brand_name, model_name: existing.model_name, version_no: existing.version_no },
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

async function softDeleteVehicleModel(companyId, userId, id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM vehicle_models WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Data Model Risk tidak ditemukan.');
    const existing = rows[0];

    await conn.query(
      'UPDATE vehicle_models SET is_active = 0, deleted_at = NOW(), deleted_by = ?, updated_by = ? WHERE id = ?',
      [userId, userId, id]
    );

    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'SOFT_DELETE_VEHICLE_MODEL',
      entityType: 'vehicle_models',
      entityId: Number(id),
      transactionRef: existing.model_code,
      beforeData: { is_active: 1 },
      afterData: { is_active: 0 },
    });
    await conn.commit();
    return { id: Number(id), model_code: existing.model_code, is_active: 0 };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function restoreVehicleModel(companyId, userId, id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM vehicle_models WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Data Model Risk tidak ditemukan.');
    const existing = rows[0];

    await conn.query(
      'UPDATE vehicle_models SET is_active = 1, deleted_at = NULL, deleted_by = NULL, updated_by = ? WHERE id = ?',
      [userId, id]
    );

    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'RESTORE_VEHICLE_MODEL',
      entityType: 'vehicle_models',
      entityId: Number(id),
      transactionRef: existing.model_code,
      beforeData: { is_active: 0 },
      afterData: { is_active: 1 },
    });
    await conn.commit();
    return { id: Number(id), model_code: existing.model_code, is_active: 1 };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}


// ==================== MASTER CURRENCY MANAGEMENT ====================
function validateCurrencyPayload(payload) {
  const name = String(payload.currency_name || payload.name || '').trim();
  const isoAlpha3 = String(payload.iso_alpha_3 || payload.currency_code || payload.code || '').trim().toUpperCase();
  const countryName = payload.country || payload.country_name ? String(payload.country || payload.country_name).trim() : null;
  const currencyCode = payload.currency_code ? String(payload.currency_code).trim().toUpperCase() : isoAlpha3;
  const symbol = String(payload.currency_symbol || payload.symbol || isoAlpha3 || '').trim();
  const note = payload.note ? String(payload.note).trim() : null;

  if (name.length < 2) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Currency Name wajib diisi (minimal 2 karakter).', [{ field: 'currency_name' }]);
  }
  const code = (currencyCode || isoAlpha3).replace(/[^A-Z0-9]/g, '').slice(0, 10);
  if (!code || code.length < 2) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Kode mata uang (ISO Alpha-3 / Currency Code) wajib diisi.', [{ field: 'iso_alpha_3' }]);
  }

  return {
    code,
    iso_alpha_3: isoAlpha3 ? isoAlpha3.slice(0, 10) : code,
    country_name: countryName,
    currency_code: code,
    name,
    symbol: symbol || code,
    note,
  };
}

async function listCurrencies({ page = 1, limit = 10, search = '' }) {
  const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 100);
  const offset = (Math.max(Number(page) || 1, 1) - 1) * safeLimit;
  const params = [];
  let where = 'WHERE 1=1';

  if (search) {
    where += ' AND (code LIKE ? OR iso_alpha_3 LIKE ? OR country_name LIKE ? OR currency_code LIKE ? OR name LIKE ? OR symbol LIKE ?)';
    const q = `%${search}%`;
    params.push(q, q, q, q, q, q);
  }

  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM currencies ${where}`, params);
  const [rows] = await pool.query(
    `SELECT * FROM currencies ${where} ORDER BY code ASC LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  const [[govStats]] = await pool.query(
    `SELECT COUNT(*) AS total_all,
            COALESCE(SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END), 0) AS total_active,
            COALESCE(SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END), 0) AS total_soft_deleted,
            COALESCE(SUM(version_no), 0) AS total_versions
     FROM currencies`
  );

  const [recentVersions] = await pool.query(
    `SELECT al.id, al.action, al.transaction_ref, al.created_at, u.full_name AS user_name
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.user_id
     WHERE al.entity_type = 'currencies'
     ORDER BY al.id DESC LIMIT 8`
  );

  return {
    rows,
    meta: {
      page: Number(page) || 1,
      limit: safeLimit,
      total,
      governance: govStats,
      recent_versions: recentVersions,
    },
  };
}

async function getCurrencyColumnSet(conn) {
  const [cols] = await conn.query('SHOW COLUMNS FROM currencies');
  return new Set(cols.map((c) => String(c.Field).toLowerCase()));
}

async function createCurrency(userId, payload) {
  const clean = validateCurrencyPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [dup] = await conn.query('SELECT code FROM currencies WHERE code = ?', [clean.code]);
    if (dup.length > 0) {
      throw new AppError(409, 'ERR_DUPLICATE_DOCUMENT', `Currency code '${clean.code}' sudah terdaftar.`);
    }

    const colSet = await getCurrencyColumnSet(conn);
    const fields = ['code', 'name', 'symbol', 'is_active'];
    const placeholders = ['?', '?', '?', '1'];
    const values = [clean.code, clean.name, clean.symbol];

    if (colSet.has('iso_alpha_3')) { fields.push('iso_alpha_3'); placeholders.push('?'); values.push(clean.iso_alpha_3); }
    if (colSet.has('country_name')) { fields.push('country_name'); placeholders.push('?'); values.push(clean.country_name); }
    if (colSet.has('currency_code')) { fields.push('currency_code'); placeholders.push('?'); values.push(clean.currency_code); }
    if (colSet.has('note')) { fields.push('note'); placeholders.push('?'); values.push(clean.note); }
    if (colSet.has('version_no')) { fields.push('version_no'); placeholders.push('1'); }
    if (colSet.has('created_by')) { fields.push('created_by'); placeholders.push('?'); values.push(userId); }

    await conn.query(
      `INSERT INTO currencies (${fields.join(', ')}) VALUES (${placeholders.join(', ')})`,
      values
    );

    const created = { ...clean, version_no: 1, is_active: 1 };
    await recordAudit(conn, {
      companyId: 1,
      userId,
      module: 'master',
      action: 'CREATE_CURRENCY',
      entityType: 'currencies',
      entityId: 0,
      transactionRef: clean.code,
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

async function updateCurrency(userId, codeParam, payload) {
  const clean = validateCurrencyPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM currencies WHERE code = ? FOR UPDATE', [codeParam]);
    if (rows.length === 0) {
      throw new AppError(404, 'ERR_NOT_FOUND', 'Data Currency tidak ditemukan.');
    }
    const existing = rows[0];
    const nextVersion = Number(existing.version_no || 1) + 1;
    const colSet = await getCurrencyColumnSet(conn);

    const setClauses = ['name = ?', 'symbol = ?'];
    const values = [clean.name, clean.symbol];

    if (colSet.has('iso_alpha_3')) { setClauses.push('iso_alpha_3 = ?'); values.push(clean.iso_alpha_3); }
    if (colSet.has('country_name')) { setClauses.push('country_name = ?'); values.push(clean.country_name); }
    if (colSet.has('currency_code')) { setClauses.push('currency_code = ?'); values.push(clean.currency_code); }
    if (colSet.has('note')) { setClauses.push('note = ?'); values.push(clean.note); }
    if (colSet.has('version_no')) { setClauses.push('version_no = ?'); values.push(nextVersion); }
    if (colSet.has('updated_by')) { setClauses.push('updated_by = ?'); values.push(userId); }

    values.push(codeParam);
    await conn.query(
      `UPDATE currencies SET ${setClauses.join(', ')} WHERE code = ?`,
      values
    );

    const updated = { code: existing.code, ...clean, version_no: nextVersion };
    await recordAudit(conn, {
      companyId: 1,
      userId,
      module: 'master',
      action: 'UPDATE_CURRENCY',
      entityType: 'currencies',
      entityId: 0,
      transactionRef: existing.code,
      beforeData: { name: existing.name, symbol: existing.symbol, version_no: existing.version_no },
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

async function softDeleteCurrency(userId, codeParam) {
  if (String(codeParam).toUpperCase() === 'IDR') {
    throw new AppError(422, 'ERR_DEPENDENCY_BLOCKED', 'Mata uang dasar IDR tidak dapat dinonaktifkan.');
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM currencies WHERE code = ? FOR UPDATE', [codeParam]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Currency tidak ditemukan.');

    await conn.query(
      'UPDATE currencies SET is_active = 0, deleted_at = NOW(), deleted_by = ?, updated_by = ? WHERE code = ?',
      [userId, userId, codeParam]
    );

    await recordAudit(conn, {
      companyId: 1,
      userId,
      module: 'master',
      action: 'SOFT_DELETE_CURRENCY',
      entityType: 'currencies',
      entityId: 0,
      transactionRef: codeParam,
      beforeData: { is_active: 1 },
      afterData: { is_active: 0 },
    });
    await conn.commit();
    return { code: codeParam, is_active: 0 };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function restoreCurrency(userId, codeParam) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM currencies WHERE code = ? FOR UPDATE', [codeParam]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Currency tidak ditemukan.');

    await conn.query(
      'UPDATE currencies SET is_active = 1, deleted_at = NULL, deleted_by = NULL, updated_by = ? WHERE code = ?',
      [userId, codeParam]
    );

    await recordAudit(conn, {
      companyId: 1,
      userId,
      module: 'master',
      action: 'RESTORE_CURRENCY',
      entityType: 'currencies',
      entityId: 0,
      transactionRef: codeParam,
      beforeData: { is_active: 0 },
      afterData: { is_active: 1 },
    });
    await conn.commit();
    return { code: codeParam, is_active: 1 };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}


// ==================== OCCUPATION TARIFF MANAGEMENT (OJK LAMPIRAN I) ====================
function validateOccupationPayload(payload) {
  const name = String(payload.description || payload.name || '').trim();
  const occ2 = String(payload.occ_code_2 || payload.occCode2 || '').trim();
  const occ3 = String(payload.occ_code_3 || payload.occCode3 || '').trim();
  const occ46 = String(payload.occ_code_46 || payload.occCode46 || '').trim();
  const rawCode = String(payload.code || occ46 || occ3 || occ2 || '').trim();

  if (name.length < 2) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Description okupasi wajib diisi (minimal 2 karakter).', [{ field: 'description' }]);
  }
  if (!rawCode) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Kode okupasi wajib diisi atau dipilih.', [{ field: 'code' }]);
  }

  const toRate = (v) => {
    const n = Number(v ?? 0);
    return Number.isFinite(n) && n >= 0 ? Number(n.toFixed(3)) : 0;
  };

  return {
    code: rawCode.slice(0, 30),
    occ_code_2: (occ2 || rawCode.slice(0, 2)).slice(0, 10),
    occ_code_3: (occ3 || rawCode.slice(0, 3)).slice(0, 10),
    occ_code_46: (occ46 || rawCode).slice(0, 20),
    name: name.slice(0, 255),
    class1_low: toRate(payload.class1_low ?? payload.class1Low),
    class1_high: toRate(payload.class1_high ?? payload.class1High),
    class2_low: toRate(payload.class2_low ?? payload.class2Low),
    class2_high: toRate(payload.class2_high ?? payload.class2High),
    class3_low: toRate(payload.class3_low ?? payload.class3Low),
    class3_high: toRate(payload.class3_high ?? payload.class3High),
  };
}

async function getOccupationColumnSet(conn) {
  const [cols] = await conn.query('SHOW COLUMNS FROM occupations');
  return new Set(cols.map((c) => String(c.Field).toLowerCase()));
}

async function listOccupations(companyId, { page = 1, limit = 15, search = '' }) {
  const safeLimit = Math.min(Math.max(Number(limit) || 15, 1), 100);
  const offset = (Math.max(Number(page) || 1, 1) - 1) * safeLimit;
  const params = [companyId];
  let where = 'WHERE company_id = ?';

  if (search) {
    where += ' AND (code LIKE ? OR occ_code_2 LIKE ? OR occ_code_3 LIKE ? OR occ_code_46 LIKE ? OR name LIKE ?)';
    const q = `%${search}%`;
    params.push(q, q, q, q, q);
  }

  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM occupations ${where}`, params);
  const [rows] = await pool.query(
    `SELECT * FROM occupations ${where} ORDER BY code ASC LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  const [[govStats]] = await pool.query(
    `SELECT COUNT(*) AS total_all,
            COALESCE(SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END), 0) AS total_active,
            COALESCE(SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END), 0) AS total_soft_deleted,
            COALESCE(SUM(version_no), 0) AS total_versions
     FROM occupations WHERE company_id = ?`,
    [companyId]
  );

  const [recentVersions] = await pool.query(
    `SELECT al.id, al.action, al.transaction_ref, al.created_at, u.full_name AS user_name
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.user_id
     WHERE al.company_id = ? AND al.entity_type = 'occupations'
     ORDER BY al.id DESC LIMIT 8`,
    [companyId]
  );

  return {
    rows,
    meta: {
      page: Number(page) || 1,
      limit: safeLimit,
      total,
      governance: govStats,
      recent_versions: recentVersions,
    },
  };
}

async function createOccupation(companyId, userId, payload) {
  const clean = validateOccupationPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const colSet = await getOccupationColumnSet(conn);
    const fields = ['company_id', 'code', 'name', 'is_active'];
    const placeholders = ['?', '?', '?', '1'];
    const values = [companyId, clean.code, clean.name];

    for (const col of ['occ_code_2', 'occ_code_3', 'occ_code_46', 'class1_low', 'class1_high', 'class2_low', 'class2_high', 'class3_low', 'class3_high']) {
      if (colSet.has(col)) {
        fields.push(col);
        placeholders.push('?');
        values.push(clean[col]);
      }
    }
    if (colSet.has('version_no')) { fields.push('version_no'); placeholders.push('1'); }
    if (colSet.has('created_by')) { fields.push('created_by'); placeholders.push('?'); values.push(userId); }

    const [res] = await conn.query(
      `INSERT INTO occupations (${fields.join(', ')}) VALUES (${placeholders.join(', ')})`,
      values
    );

    const created = { id: res.insertId, version_no: 1, is_active: 1, ...clean };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'CREATE_OCCUPATION',
      entityType: 'occupations',
      entityId: res.insertId,
      transactionRef: clean.code,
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

async function updateOccupation(companyId, userId, id, payload) {
  const clean = validateOccupationPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM occupations WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Data Occupation tidak ditemukan.');
    const existing = rows[0];
    const nextVersion = Number(existing.version_no || 1) + 1;
    const colSet = await getOccupationColumnSet(conn);

    const setClauses = ['code = ?', 'name = ?'];
    const values = [clean.code, clean.name];
    for (const col of ['occ_code_2', 'occ_code_3', 'occ_code_46', 'class1_low', 'class1_high', 'class2_low', 'class2_high', 'class3_low', 'class3_high']) {
      if (colSet.has(col)) {
        setClauses.push(`${col} = ?`);
        values.push(clean[col]);
      }
    }
    if (colSet.has('version_no')) { setClauses.push('version_no = ?'); values.push(nextVersion); }
    if (colSet.has('updated_by')) { setClauses.push('updated_by = ?'); values.push(userId); }

    values.push(companyId, id);
    await conn.query(`UPDATE occupations SET ${setClauses.join(', ')} WHERE company_id = ? AND id = ?`, values);

    const updated = { id: Number(id), version_no: nextVersion, ...clean };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'UPDATE_OCCUPATION',
      entityType: 'occupations',
      entityId: Number(id),
      transactionRef: clean.code,
      beforeData: { code: existing.code, name: existing.name, version_no: existing.version_no },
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

async function softDeleteOccupation(companyId, userId, id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM occupations WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Occupation tidak ditemukan.');
    const existing = rows[0];

    await conn.query('UPDATE occupations SET is_active = 0, deleted_at = NOW(), deleted_by = ? WHERE company_id = ? AND id = ?', [userId, companyId, id]);
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'SOFT_DELETE_OCCUPATION',
      entityType: 'occupations',
      entityId: Number(id),
      transactionRef: existing.code,
      beforeData: { is_active: 1 },
      afterData: { is_active: 0 },
    });
    await conn.commit();
    return { id: Number(id), code: existing.code, is_active: 0 };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function restoreOccupation(companyId, userId, id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM occupations WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Occupation tidak ditemukan.');
    const existing = rows[0];

    await conn.query('UPDATE occupations SET is_active = 1, deleted_at = NULL, deleted_by = NULL WHERE company_id = ? AND id = ?', [companyId, id]);
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'RESTORE_OCCUPATION',
      entityType: 'occupations',
      entityId: Number(id),
      transactionRef: existing.code,
      beforeData: { is_active: 0 },
      afterData: { is_active: 1 },
    });
    await conn.commit();
    return { id: Number(id), code: existing.code, is_active: 1 };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

function validateConstructionClassPayload(payload) {
  const code = String(payload.code || '').trim().toUpperCase();
  const name = String(payload.name || '').trim();
  const description = String(payload.description || '').trim();

  if (!code) throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Construction Class Code is required.', [{ field: 'code' }]);
  if (code.length > 20) throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Construction Class Code must not exceed 20 characters.', [{ field: 'code' }]);
  if (name.length < 2) throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Construction Class Name must be at least 2 characters.', [{ field: 'name' }]);
  if (description.length < 3) throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Construction Class Description is required.', [{ field: 'description' }]);

  return { code: code.slice(0, 20), name: name.slice(0, 100), description: description.slice(0, 255) };
}

async function listConstructionClasses(companyId, { page = 1, limit = 15, search = '' }) {
  const safeLimit = Math.min(Math.max(Number(limit) || 15, 1), 100);
  const offset = (Math.max(Number(page) || 1, 1) - 1) * safeLimit;
  const params = [companyId];
  let where = 'WHERE company_id = ?';

  if (search) {
    where += ' AND (code LIKE ? OR name LIKE ? OR description LIKE ?)';
    const q = `%${search}%`;
    params.push(q, q, q);
  }

  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM construction_classes ${where}`, params);
  const [rows] = await pool.query(
    `SELECT id, company_id, code, name, description, is_active
     FROM construction_classes ${where}
     ORDER BY id ASC LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );
  const [[govStats]] = await pool.query(
    `SELECT COUNT(*) AS total_all,
            COALESCE(SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END), 0) AS total_active,
            COALESCE(SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END), 0) AS total_soft_deleted
     FROM construction_classes WHERE company_id = ?`,
    [companyId]
  );
  return {
    rows,
    meta: { page: Number(page) || 1, limit: safeLimit, total, governance: govStats, recent_versions: [] },
  };
}

async function createConstructionClass(companyId, userId, payload) {
  const clean = validateConstructionClassPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [res] = await conn.query(
      'INSERT INTO construction_classes (company_id, code, name, description, is_active) VALUES (?, ?, ?, ?, 1)',
      [companyId, clean.code, clean.name, clean.description]
    );
    const created = { id: res.insertId, is_active: 1, ...clean };
    await recordAudit(conn, {
      companyId, userId, module: 'master', action: 'CREATE_CONSTRUCTION_CLASS',
      entityType: 'construction_classes', entityId: res.insertId, transactionRef: clean.code, afterData: created,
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

async function updateConstructionClass(companyId, userId, id, payload) {
  const clean = validateConstructionClassPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM construction_classes WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Construction Class not found.');
    const existing = rows[0];
    await conn.query(
      'UPDATE construction_classes SET code = ?, name = ?, description = ? WHERE company_id = ? AND id = ?',
      [clean.code, clean.name, clean.description, companyId, id]
    );
    const updated = { id: Number(id), is_active: existing.is_active, ...clean };
    await recordAudit(conn, {
      companyId, userId, module: 'master', action: 'UPDATE_CONSTRUCTION_CLASS',
      entityType: 'construction_classes', entityId: Number(id), transactionRef: clean.code,
      beforeData: { code: existing.code, name: existing.name, description: existing.description }, afterData: updated,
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

async function softDeleteConstructionClass(companyId, userId, id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM construction_classes WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Construction Class not found.');
    const existing = rows[0];
    await conn.query('UPDATE construction_classes SET is_active = 0 WHERE company_id = ? AND id = ?', [companyId, id]);
    await recordAudit(conn, {
      companyId, userId, module: 'master', action: 'SOFT_DELETE_CONSTRUCTION_CLASS',
      entityType: 'construction_classes', entityId: Number(id), transactionRef: existing.code,
      beforeData: { is_active: 1 }, afterData: { is_active: 0 },
    });
    await conn.commit();
    return { id: Number(id), code: existing.code, is_active: 0 };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function restoreConstructionClass(companyId, userId, id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM construction_classes WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Construction Class not found.');
    const existing = rows[0];
    await conn.query('UPDATE construction_classes SET is_active = 1 WHERE company_id = ? AND id = ?', [companyId, id]);
    await recordAudit(conn, {
      companyId, userId, module: 'master', action: 'RESTORE_CONSTRUCTION_CLASS',
      entityType: 'construction_classes', entityId: Number(id), transactionRef: existing.code,
      beforeData: { is_active: 0 }, afterData: { is_active: 1 },
    });
    await conn.commit();
    return { id: Number(id), code: existing.code, is_active: 1 };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}


// ==================== COVERAGE MANAGEMENT (TYPE -> COB -> SUB COB -> COVERAGE) ====================
function validateCoveragePayload(payload) {
  const cobId = Number(payload.cob_id || payload.lob_id || 0);
  const subCobId = payload.sub_cob_id || payload.sub_cob ? Number(payload.sub_cob_id || payload.sub_cob) : null;
  const coverageText = String(payload.coverage || payload.name || '').trim();
  const customCode = payload.coverage_code || payload.code ? String(payload.coverage_code || payload.code).trim().toUpperCase() : '';
  const isExtension = payload.is_extension ? 1 : 0;

  if (!cobId || cobId <= 0) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'COB wajib dipilih.', [{ field: 'cob_id' }]);
  }
  if (coverageText.length < 2) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Coverage wajib diisi (minimal 2 karakter).', [{ field: 'coverage' }]);
  }

  return {
    lob_id: cobId,
    sub_lob_id: subCobId && subCobId > 0 ? subCobId : null,
    code: customCode,
    name: coverageText.slice(0, 255),
    is_extension: isExtension,
  };
}

async function getCoverageColumnSet(conn) {
  const [cols] = await conn.query('SHOW COLUMNS FROM coverages');
  return new Set(cols.map((c) => String(c.Field).toLowerCase()));
}

async function listCoverages(companyId, { page = 1, limit = 15, search = '' }) {
  const safeLimit = Math.min(Math.max(Number(limit) || 15, 1), 100);
  const offset = (Math.max(Number(page) || 1, 1) - 1) * safeLimit;
  const params = [companyId];
  let where = 'WHERE cov.company_id = ?';

  if (search) {
    where += ' AND (cov.code LIKE ? OR cov.name LIKE ? OR l.name LIKE ? OR l.code LIKE ? OR sl.name LIKE ? OR sl.code LIKE ?)';
    const q = `%${search}%`;
    params.push(q, q, q, q, q, q);
  }

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM coverages cov
     LEFT JOIN lines_of_business l ON l.id = cov.lob_id
     LEFT JOIN sub_lines_of_business sl ON sl.id = cov.sub_lob_id
     ${where}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT cov.*,
            l.insurance_type,
            l.code AS cob_code,
            l.name AS cob_name,
            sl.code AS sub_cob_code,
            sl.name AS sub_cob_name
     FROM coverages cov
     LEFT JOIN lines_of_business l ON l.id = cov.lob_id
     LEFT JOIN sub_lines_of_business sl ON sl.id = cov.sub_lob_id
     ${where}
     ORDER BY cov.id DESC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  const [[govStats]] = await pool.query(
    `SELECT COUNT(*) AS total_all,
            COALESCE(SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END), 0) AS total_active,
            COALESCE(SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END), 0) AS total_soft_deleted,
            COALESCE(SUM(COALESCE(version_no, 1)), 0) AS total_versions
     FROM coverages WHERE company_id = ?`,
    [companyId]
  );

  const [recentVersions] = await pool.query(
    `SELECT al.id, al.action, al.transaction_ref, al.created_at, u.full_name AS user_name
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.user_id
     WHERE al.company_id = ? AND al.entity_type = 'coverages'
     ORDER BY al.id DESC LIMIT 8`,
    [companyId]
  );

  return {
    rows,
    meta: {
      page: Number(page) || 1,
      limit: safeLimit,
      total,
      governance: govStats,
      recent_versions: recentVersions,
    },
  };
}

async function createCoverage(companyId, userId, payload) {
  const clean = validateCoveragePayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [lobs] = await conn.query('SELECT id, code FROM lines_of_business WHERE company_id = ? AND id = ?', [companyId, clean.lob_id]);
    if (lobs.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'COB tidak ditemukan.');

    let code = clean.code;
    if (!code) {
      const [[cntRow]] = await conn.query('SELECT COUNT(*) AS cnt FROM coverages WHERE company_id = ?', [companyId]);
      const seq = String(Number(cntRow.cnt || 0) + 1).padStart(3, '0');
      code = `COV-${lobs[0].code}-${seq}`;
    }

    const colSet = await getCoverageColumnSet(conn);
    const fields = ['company_id', 'lob_id', 'code', 'name', 'is_extension', 'is_active'];
    const placeholders = ['?', '?', '?', '?', '?', '1'];
    const values = [companyId, clean.lob_id, code, clean.name, clean.is_extension];

    if (colSet.has('sub_lob_id')) { fields.push('sub_lob_id'); placeholders.push('?'); values.push(clean.sub_lob_id); }
    if (colSet.has('version_no')) { fields.push('version_no'); placeholders.push('1'); }
    if (colSet.has('created_by')) { fields.push('created_by'); placeholders.push('?'); values.push(userId); }

    const [res] = await conn.query(
      `INSERT INTO coverages (${fields.join(', ')}) VALUES (${placeholders.join(', ')})`,
      values
    );

    const created = { id: res.insertId, code, version_no: 1, is_active: 1, ...clean };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'CREATE_COVERAGE',
      entityType: 'coverages',
      entityId: res.insertId,
      transactionRef: code,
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

async function updateCoverage(companyId, userId, id, payload) {
  const clean = validateCoveragePayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM coverages WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Data Coverage tidak ditemukan.');
    const existing = rows[0];
    const nextVersion = Number(existing.version_no || 1) + 1;
    const code = clean.code || existing.code;
    const colSet = await getCoverageColumnSet(conn);

    const setClauses = ['lob_id = ?', 'code = ?', 'name = ?', 'is_extension = ?'];
    const values = [clean.lob_id, code, clean.name, clean.is_extension];
    if (colSet.has('sub_lob_id')) { setClauses.push('sub_lob_id = ?'); values.push(clean.sub_lob_id); }
    if (colSet.has('version_no')) { setClauses.push('version_no = ?'); values.push(nextVersion); }
    if (colSet.has('updated_by')) { setClauses.push('updated_by = ?'); values.push(userId); }

    values.push(companyId, id);
    await conn.query(`UPDATE coverages SET ${setClauses.join(', ')} WHERE company_id = ? AND id = ?`, values);

    const updated = { id: Number(id), code, version_no: nextVersion, ...clean };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'UPDATE_COVERAGE',
      entityType: 'coverages',
      entityId: Number(id),
      transactionRef: code,
      beforeData: { code: existing.code, name: existing.name, version_no: existing.version_no },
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

async function softDeleteCoverage(companyId, userId, id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM coverages WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Coverage tidak ditemukan.');
    const existing = rows[0];

    await conn.query('UPDATE coverages SET is_active = 0, deleted_at = NOW(), deleted_by = ? WHERE company_id = ? AND id = ?', [userId, companyId, id]);
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'SOFT_DELETE_COVERAGE',
      entityType: 'coverages',
      entityId: Number(id),
      transactionRef: existing.code,
      beforeData: { is_active: 1 },
      afterData: { is_active: 0 },
    });
    await conn.commit();
    return { id: Number(id), code: existing.code, is_active: 0 };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function restoreCoverage(companyId, userId, id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM coverages WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Coverage tidak ditemukan.');
    const existing = rows[0];

    await conn.query('UPDATE coverages SET is_active = 1, deleted_at = NULL, deleted_by = NULL WHERE company_id = ? AND id = ?', [companyId, id]);
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'RESTORE_COVERAGE',
      entityType: 'coverages',
      entityId: Number(id),
      transactionRef: existing.code,
      beforeData: { is_active: 0 },
      afterData: { is_active: 1 },
    });
    await conn.commit();
    return { id: Number(id), code: existing.code, is_active: 1 };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}


// ==================== OBJECT GROUP MANAGEMENT ====================
function validateObjectGroupPayload(payload) {
  const insType = String(payload.type || payload.insurance_type || 'GI').trim().toUpperCase();
  const cobId = Number(payload.cob || payload.cob_id || payload.lob_id || 0);
  const subCobId = payload.subCob || payload.sub_cob || payload.sub_lob_id ? Number(payload.subCob || payload.sub_cob || payload.sub_lob_id) : null;
  const name = String(payload.objectGroupName || payload.object_group_name || payload.name || '').trim();
  const nameEn = payload.objectGroupNameEng || payload.object_group_name_en || payload.name_en
    ? String(payload.objectGroupNameEng || payload.object_group_name_en || payload.name_en).trim()
    : null;
  const note = payload.note ? String(payload.note).trim() : null;

  if (!['GI', 'LI'].includes(insType)) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Type wajib dipilih (LI atau GI).', [{ field: 'type' }]);
  }
  if (!cobId || cobId <= 0) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'COB wajib dipilih.', [{ field: 'cob' }]);
  }
  if (name.length < 2) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Object Group Name wajib diisi (minimal 2 karakter).', [{ field: 'objectGroupName' }]);
  }

  return {
    insurance_type: insType,
    lob_id: cobId,
    sub_lob_id: subCobId && subCobId > 0 ? subCobId : null,
    name: name.slice(0, 200),
    name_en: nameEn ? nameEn.slice(0, 200) : null,
    note,
  };
}

async function listObjectGroups(companyId, { page = 1, limit = 15, search = '' }) {
  const safeLimit = Math.min(Math.max(Number(limit) || 15, 1), 100);
  const offset = (Math.max(Number(page) || 1, 1) - 1) * safeLimit;
  const params = [companyId];
  let where = 'WHERE og.company_id = ?';

  if (search) {
    where += ' AND (og.object_group_code LIKE ? OR og.name LIKE ? OR og.name_en LIKE ? OR og.note LIKE ? OR l.name LIKE ? OR sl.name LIKE ?)';
    const q = `%${search}%`;
    params.push(q, q, q, q, q, q);
  }

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM object_groups og
     LEFT JOIN lines_of_business l ON l.id = og.lob_id
     LEFT JOIN sub_lines_of_business sl ON sl.id = og.sub_lob_id
     ${where}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT og.*,
            l.code AS cob_code,
            l.name AS cob_name,
            sl.code AS sub_cob_code,
            sl.name AS sub_cob_name
     FROM object_groups og
     LEFT JOIN lines_of_business l ON l.id = og.lob_id
     LEFT JOIN sub_lines_of_business sl ON sl.id = og.sub_lob_id
     ${where}
     ORDER BY og.id DESC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  const [[govStats]] = await pool.query(
    `SELECT COUNT(*) AS total_all,
            COALESCE(SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END), 0) AS total_active,
            COALESCE(SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END), 0) AS total_soft_deleted,
            COALESCE(SUM(version_no), 0) AS total_versions
     FROM object_groups WHERE company_id = ?`,
    [companyId]
  );

  const [recentVersions] = await pool.query(
    `SELECT al.id, al.action, al.transaction_ref, al.created_at, u.full_name AS user_name
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.user_id
     WHERE al.company_id = ? AND al.entity_type = 'object_groups'
     ORDER BY al.id DESC LIMIT 8`,
    [companyId]
  );

  return {
    rows,
    meta: {
      page: Number(page) || 1,
      limit: safeLimit,
      total,
      governance: govStats,
      recent_versions: recentVersions,
    },
  };
}

async function createObjectGroup(companyId, userId, payload) {
  const clean = validateObjectGroupPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[cntRow]] = await conn.query('SELECT COUNT(*) AS cnt FROM object_groups WHERE company_id = ?', [companyId]);
    const seq = String(Number(cntRow.cnt || 0) + 1).padStart(3, '0');
    const code = `OBJ-${seq}`;

    const [res] = await conn.query(
      `INSERT INTO object_groups
       (company_id, object_group_code, insurance_type, lob_id, sub_lob_id, name, name_en, note, version_no, is_active, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)`,
      [companyId, code, clean.insurance_type, clean.lob_id, clean.sub_lob_id, clean.name, clean.name_en, clean.note, userId]
    );

    const created = { id: res.insertId, object_group_code: code, version_no: 1, is_active: 1, ...clean };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'CREATE_OBJECT_GROUP',
      entityType: 'object_groups',
      entityId: res.insertId,
      transactionRef: code,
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

async function updateObjectGroup(companyId, userId, id, payload) {
  const clean = validateObjectGroupPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM object_groups WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Data Object Group tidak ditemukan.');
    const existing = rows[0];
    const nextVersion = Number(existing.version_no || 1) + 1;

    await conn.query(
      `UPDATE object_groups
       SET insurance_type = ?, lob_id = ?, sub_lob_id = ?, name = ?, name_en = ?, note = ?, version_no = ?, updated_by = ?
       WHERE company_id = ? AND id = ?`,
      [clean.insurance_type, clean.lob_id, clean.sub_lob_id, clean.name, clean.name_en, clean.note, nextVersion, userId, companyId, id]
    );

    const updated = { id: Number(id), object_group_code: existing.object_group_code, version_no: nextVersion, ...clean };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'UPDATE_OBJECT_GROUP',
      entityType: 'object_groups',
      entityId: Number(id),
      transactionRef: existing.object_group_code,
      beforeData: { name: existing.name, version_no: existing.version_no },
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

async function softDeleteObjectGroup(companyId, userId, id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM object_groups WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Object Group tidak ditemukan.');
    const existing = rows[0];

    await conn.query('UPDATE object_groups SET is_active = 0, deleted_at = NOW(), deleted_by = ? WHERE company_id = ? AND id = ?', [userId, companyId, id]);
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'SOFT_DELETE_OBJECT_GROUP',
      entityType: 'object_groups',
      entityId: Number(id),
      transactionRef: existing.object_group_code,
      beforeData: { is_active: 1 },
      afterData: { is_active: 0 },
    });
    await conn.commit();
    return { id: Number(id), object_group_code: existing.object_group_code, is_active: 0 };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function restoreObjectGroup(companyId, userId, id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM object_groups WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Object Group tidak ditemukan.');
    const existing = rows[0];

    await conn.query('UPDATE object_groups SET is_active = 1, deleted_at = NULL, deleted_by = NULL WHERE company_id = ? AND id = ?', [companyId, id]);
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'RESTORE_OBJECT_GROUP',
      entityType: 'object_groups',
      entityId: Number(id),
      transactionRef: existing.object_group_code,
      beforeData: { is_active: 0 },
      afterData: { is_active: 1 },
    });
    await conn.commit();
    return { id: Number(id), object_group_code: existing.object_group_code, is_active: 1 };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}


// ==================== COMMISSION MANAGEMENT ====================
function parseDecimalFlexible(raw) {
  if (raw === null || raw === undefined) return 0;
  let s = String(raw).replace(/%/g, '').trim();
  if (!s) return 0;
  // Handle comma/dot separators cleanly: if both exist, treat last separator as decimal
  if (s.includes(',') && s.includes('.')) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (s.includes(',')) {
    const parts = s.split(',');
    if (parts.length === 2 && parts[1].length <= 3) {
      s = parts[0].replace(/\./g, '') + '.' + parts[1];
    } else {
      s = s.replace(/,/g, '');
    }
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function validateCommissionPayload(payload) {
  const marketingName = String(payload.marketing_name || payload.marketingName || '').trim();
  const commCode = String(payload.comm_code || payload.commCode || '').trim().toUpperCase();
  const lowerRange = parseDecimalFlexible(payload.lower_range ?? payload.lowerRange ?? 0);
  const upperRange = parseDecimalFlexible(payload.upper_range ?? payload.upperRange ?? 0);
  const year1 = parseDecimalFlexible(payload.year_1 ?? payload.yearI ?? 0);
  const year2 = parseDecimalFlexible(payload.year_2 ?? payload.yearII ?? 0);
  const year3 = parseDecimalFlexible(payload.year_3 ?? payload.yearIII ?? 0);

  if (marketingName.length < 2) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Marketing Name wajib diisi (minimal 2 karakter).', [{ field: 'marketing_name' }]);
  }
  if (!commCode) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Comm. Code wajib diisi.', [{ field: 'comm_code' }]);
  }

  return {
    marketing_name: marketingName.slice(0, 150),
    comm_code: commCode.slice(0, 30),
    lower_range: Number(lowerRange.toFixed(2)),
    upper_range: Number(upperRange.toFixed(2)),
    year_1: Number(year1.toFixed(2)),
    year_2: Number(year2.toFixed(2)),
    year_3: Number(year3.toFixed(2)),
  };
}

async function listCommissions(companyId, { page = 1, limit = 15, search = '' }) {
  const safeLimit = Math.min(Math.max(Number(limit) || 15, 1), 100);
  const offset = (Math.max(Number(page) || 1, 1) - 1) * safeLimit;
  const params = [companyId];
  let where = 'WHERE company_id = ?';

  if (search) {
    where += ' AND (comm_code LIKE ? OR marketing_name LIKE ?)';
    const q = `%${search}%`;
    params.push(q, q);
  }

  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM master_commissions ${where}`, params);
  const [rows] = await pool.query(
    `SELECT * FROM master_commissions ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  const [[govStats]] = await pool.query(
    `SELECT COUNT(*) AS total_all,
            COALESCE(SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END), 0) AS total_active,
            COALESCE(SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END), 0) AS total_soft_deleted,
            COALESCE(SUM(version_no), 0) AS total_versions
     FROM master_commissions WHERE company_id = ?`,
    [companyId]
  );

  const [recentVersions] = await pool.query(
    `SELECT al.id, al.action, al.transaction_ref, al.created_at, u.full_name AS user_name
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.user_id
     WHERE al.company_id = ? AND al.entity_type = 'master_commissions'
     ORDER BY al.id DESC LIMIT 8`,
    [companyId]
  );

  return {
    rows,
    meta: {
      page: Number(page) || 1,
      limit: safeLimit,
      total,
      governance: govStats,
      recent_versions: recentVersions,
    },
  };
}

async function createCommission(companyId, userId, payload) {
  const clean = validateCommissionPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [dup] = await conn.query('SELECT id FROM master_commissions WHERE company_id = ? AND comm_code = ?', [companyId, clean.comm_code]);
    if (dup.length > 0) {
      throw new AppError(409, 'ERR_DUPLICATE_DOCUMENT', `Comm. Code '${clean.comm_code}' sudah terdaftar.`);
    }

    const [res] = await conn.query(
      `INSERT INTO master_commissions
       (company_id, comm_code, marketing_name, lower_range, upper_range, year_1, year_2, year_3, version_no, is_active, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)`,
      [companyId, clean.comm_code, clean.marketing_name, clean.lower_range, clean.upper_range, clean.year_1, clean.year_2, clean.year_3, userId]
    );

    const created = { id: res.insertId, version_no: 1, is_active: 1, ...clean };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'CREATE_COMMISSION',
      entityType: 'master_commissions',
      entityId: res.insertId,
      transactionRef: clean.comm_code,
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

async function updateCommission(companyId, userId, id, payload) {
  const clean = validateCommissionPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM master_commissions WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Data Commission tidak ditemukan.');
    const existing = rows[0];
    const nextVersion = Number(existing.version_no || 1) + 1;

    await conn.query(
      `UPDATE master_commissions
       SET comm_code = ?, marketing_name = ?, lower_range = ?, upper_range = ?, year_1 = ?, year_2 = ?, year_3 = ?, version_no = ?, updated_by = ?
       WHERE company_id = ? AND id = ?`,
      [clean.comm_code, clean.marketing_name, clean.lower_range, clean.upper_range, clean.year_1, clean.year_2, clean.year_3, nextVersion, userId, companyId, id]
    );

    const updated = { id: Number(id), version_no: nextVersion, ...clean };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'UPDATE_COMMISSION',
      entityType: 'master_commissions',
      entityId: Number(id),
      transactionRef: clean.comm_code,
      beforeData: { comm_code: existing.comm_code, marketing_name: existing.marketing_name, version_no: existing.version_no },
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

async function softDeleteCommission(companyId, userId, id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM master_commissions WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Commission tidak ditemukan.');
    const existing = rows[0];

    await conn.query('UPDATE master_commissions SET is_active = 0, deleted_at = NOW(), deleted_by = ? WHERE company_id = ? AND id = ?', [userId, companyId, id]);
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'SOFT_DELETE_COMMISSION',
      entityType: 'master_commissions',
      entityId: Number(id),
      transactionRef: existing.comm_code,
      beforeData: { is_active: 1 },
      afterData: { is_active: 0 },
    });
    await conn.commit();
    return { id: Number(id), comm_code: existing.comm_code, is_active: 0 };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function restoreCommission(companyId, userId, id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM master_commissions WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Commission tidak ditemukan.');
    const existing = rows[0];

    await conn.query('UPDATE master_commissions SET is_active = 1, deleted_at = NULL, deleted_by = NULL WHERE company_id = ? AND id = ?', [companyId, id]);
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'RESTORE_COMMISSION',
      entityType: 'master_commissions',
      entityId: Number(id),
      transactionRef: existing.comm_code,
      beforeData: { is_active: 0 },
      afterData: { is_active: 1 },
    });
    await conn.commit();
    return { id: Number(id), comm_code: existing.comm_code, is_active: 1 };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}


// ==================== PRODUCTION TARGET MANAGEMENT ====================
function validateProductionTargetPayload(payload) {
  const lobId = Number(payload.cob_id || payload.cob || payload.lob_id || 0);
  const premiumRaw = Number(payload.premium ?? 0);
  const brokerageRaw = Number(payload.brokerage ?? 0);

  if (!lobId || lobId <= 0) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'COB wajib dipilih.', [{ field: 'cob' }]);
  }
  if (!Number.isFinite(premiumRaw) || premiumRaw < 0) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Premium wajib diisi dengan angka valid (>= 0).', [{ field: 'premium' }]);
  }
  if (!Number.isFinite(brokerageRaw) || brokerageRaw < 0) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Brokerage wajib diisi dengan angka valid (>= 0).', [{ field: 'brokerage' }]);
  }

  return {
    lob_id: lobId,
    premium: Number(premiumRaw.toFixed(2)),
    brokerage: Number(brokerageRaw.toFixed(2)),
  };
}

async function listProductionTargets(companyId, { page = 1, limit = 15, search = '' }) {
  const safeLimit = Math.min(Math.max(Number(limit) || 15, 1), 100);
  const offset = (Math.max(Number(page) || 1, 1) - 1) * safeLimit;
  const params = [companyId];
  let where = 'WHERE pt.company_id = ?';

  if (search) {
    where += ' AND (pt.target_code LIKE ? OR l.name LIKE ? OR l.code LIKE ?)';
    const q = `%${search}%`;
    params.push(q, q, q);
  }

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM production_targets pt
     LEFT JOIN lines_of_business l ON l.id = pt.lob_id
     ${where}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT pt.*,
            l.code AS cob_code,
            l.name AS cob_name,
            l.insurance_type
     FROM production_targets pt
     LEFT JOIN lines_of_business l ON l.id = pt.lob_id
     ${where}
     ORDER BY pt.id DESC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  const [[govStats]] = await pool.query(
    `SELECT COUNT(*) AS total_all,
            COALESCE(SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END), 0) AS total_active,
            COALESCE(SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END), 0) AS total_soft_deleted,
            COALESCE(SUM(version_no), 0) AS total_versions
     FROM production_targets WHERE company_id = ?`,
    [companyId]
  );

  const [recentVersions] = await pool.query(
    `SELECT al.id, al.action, al.transaction_ref, al.created_at, u.full_name AS user_name
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.user_id
     WHERE al.company_id = ? AND al.entity_type = 'production_targets'
     ORDER BY al.id DESC LIMIT 8`,
    [companyId]
  );

  return {
    rows,
    meta: {
      page: Number(page) || 1,
      limit: safeLimit,
      total,
      governance: govStats,
      recent_versions: recentVersions,
    },
  };
}

async function createProductionTarget(companyId, userId, payload) {
  const clean = validateProductionTargetPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [lobs] = await conn.query('SELECT id, code FROM lines_of_business WHERE company_id = ? AND id = ?', [companyId, clean.lob_id]);
    if (lobs.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'COB tidak ditemukan.');

    const [[cntRow]] = await conn.query('SELECT COUNT(*) AS cnt FROM production_targets WHERE company_id = ?', [companyId]);
    const seq = String(Number(cntRow.cnt || 0) + 1).padStart(3, '0');
    const code = `TGT-${seq}`;

    const [res] = await conn.query(
      `INSERT INTO production_targets
       (company_id, target_code, lob_id, premium, brokerage, version_no, is_active, created_by)
       VALUES (?, ?, ?, ?, ?, 1, 1, ?)`,
      [companyId, code, clean.lob_id, clean.premium, clean.brokerage, userId]
    );

    const created = { id: res.insertId, target_code: code, version_no: 1, is_active: 1, ...clean };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'CREATE_PRODUCTION_TARGET',
      entityType: 'production_targets',
      entityId: res.insertId,
      transactionRef: code,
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

async function updateProductionTarget(companyId, userId, id, payload) {
  const clean = validateProductionTargetPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM production_targets WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Data Production Target tidak ditemukan.');
    const existing = rows[0];
    const nextVersion = Number(existing.version_no || 1) + 1;

    await conn.query(
      `UPDATE production_targets
       SET lob_id = ?, premium = ?, brokerage = ?, version_no = ?, updated_by = ?
       WHERE company_id = ? AND id = ?`,
      [clean.lob_id, clean.premium, clean.brokerage, nextVersion, userId, companyId, id]
    );

    const updated = { id: Number(id), target_code: existing.target_code, version_no: nextVersion, ...clean };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'UPDATE_PRODUCTION_TARGET',
      entityType: 'production_targets',
      entityId: Number(id),
      transactionRef: existing.target_code,
      beforeData: { lob_id: existing.lob_id, premium: existing.premium, brokerage: existing.brokerage, version_no: existing.version_no },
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

async function softDeleteProductionTarget(companyId, userId, id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM production_targets WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Production Target tidak ditemukan.');
    const existing = rows[0];

    await conn.query('UPDATE production_targets SET is_active = 0, deleted_at = NOW(), deleted_by = ? WHERE company_id = ? AND id = ?', [userId, companyId, id]);
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'SOFT_DELETE_PRODUCTION_TARGET',
      entityType: 'production_targets',
      entityId: Number(id),
      transactionRef: existing.target_code,
      beforeData: { is_active: 1 },
      afterData: { is_active: 0 },
    });
    await conn.commit();
    return { id: Number(id), target_code: existing.target_code, is_active: 0 };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function restoreProductionTarget(companyId, userId, id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM production_targets WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Production Target tidak ditemukan.');
    const existing = rows[0];

    await conn.query('UPDATE production_targets SET is_active = 1, deleted_at = NULL, deleted_by = NULL WHERE company_id = ? AND id = ?', [companyId, id]);
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'master',
      action: 'RESTORE_PRODUCTION_TARGET',
      entityType: 'production_targets',
      entityId: Number(id),
      transactionRef: existing.target_code,
      beforeData: { is_active: 0 },
      afterData: { is_active: 1 },
    });
    await conn.commit();
    return { id: Number(id), target_code: existing.target_code, is_active: 1 };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = {
  validateProductionTargetPayload,
  listProductionTargets,
  createProductionTarget,
  updateProductionTarget,
  softDeleteProductionTarget,
  restoreProductionTarget,
  validateCommissionPayload,
  listCommissions,
  createCommission,
  updateCommission,
  softDeleteCommission,
  restoreCommission,
  validateObjectGroupPayload,
  listObjectGroups,
  createObjectGroup,
  updateObjectGroup,
  softDeleteObjectGroup,
  restoreObjectGroup,
  validateCoveragePayload,
  listCoverages,
  createCoverage,
  updateCoverage,
  softDeleteCoverage,
  restoreCoverage,
  validateOccupationPayload,
  listOccupations,
  createOccupation,
  updateOccupation,
  softDeleteOccupation,
  restoreOccupation,
  validateConstructionClassPayload,
  listConstructionClasses,
  createConstructionClass,
  updateConstructionClass,
  softDeleteConstructionClass,
  restoreConstructionClass,
  validateCurrencyPayload,
  listCurrencies,
  createCurrency,
  updateCurrency,
  softDeleteCurrency,
  restoreCurrency,
  validateVehicleModelPayload,
  listVehicleModels,
  createVehicleModel,
  updateVehicleModel,
  softDeleteVehicleModel,
  restoreVehicleModel,
  validateSubCobPayload,
  listSubCobs,
  previewNextSubCobCode,
  createSubCob,
  updateSubCob,
  softDeleteSubCob,
  restoreSubCob,
  validateLobPayload,
  listLinesOfBusiness,
  createLineOfBusiness,
  updateLineOfBusiness,
  softDeleteLineOfBusiness,
  restoreLineOfBusiness,
  validateCompanyPayload,
  listCompanies,
  createCompany,
  updateCompany,
  softDeleteCompany,
  restoreCompany,
  validatePartnerPayload,
  getAllLookups,
  listCustomers,
  createCustomer,
  updateCustomer,
  softDeleteCustomer,
  restoreCustomer,
  validateInsurerPayload,
  listInsurers,
  createInsurer,
  updateInsurer,
  listUsersAndSettings,
  createAdminUser,
  updateAdminUser,
  updateAdminUserStatus,
  updateAdminUserAccess,
};
