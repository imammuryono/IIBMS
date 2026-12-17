const pool = require('../../config/database');
const { AppError } = require('../../utils/response');
const { recordAudit } = require('../audit/audit.service');

function safeParseJson(val, fallback) {
  if (!val) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

function validateQuotationRecordPayload(payload) {
  const cobId = Number(payload.cob || payload.cob_id || 0);
  const subCobId = Number(payload.sub_cob || payload.sub_cob_id || 0);
  const clientId = Number(payload.client || payload.client_id || 0);
  const effectiveDate = String(payload.effective_date || '').trim();
  const rawClosingStatus = String(payload.closing_status || '').trim();
  const rawStatus = String(payload.status || 'Not Closed').trim();
  const policyNoVal = payload.policy_no ? String(payload.policy_no).trim() : '';

  let closingStatus = rawClosingStatus || (rawStatus === 'Closed' ? 'Closed' : 'Not Closed');
  let status = rawStatus || 'Not Closed';

  const isClosingProduction = closingStatus === 'Closed' && status !== 'Re Open';
  if (isClosingProduction || status === 'Closed') {
    if (!policyNoVal || policyNoVal === '-') {
      throw new AppError(422, 'ERR_POLICY_NO_REQUIRED', 'Policy No. must be filled before setting Closing Status to Closed.', [{ field: 'policy_no' }]);
    }
    closingStatus = 'Closed';
    status = 'Closed';
  }

  if (!cobId || cobId <= 0) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'COB wajib dipilih.', [{ field: 'cob' }]);
  }
  if (!subCobId || subCobId <= 0) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Sub COB wajib dipilih.', [{ field: 'sub_cob' }]);
  }
  if (!clientId || clientId <= 0) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Client wajib dipilih.', [{ field: 'client' }]);
  }
  if (!effectiveDate) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Effective Date wajib diisi.', [{ field: 'effective_date' }]);
  }

  const hasInsurersPayload = payload.insurers !== undefined && payload.insurers !== null && String(payload.insurers).trim() !== '';
  const insurersList = safeParseJson(payload.insurers, []);
  if (hasInsurersPayload && Array.isArray(insurersList) && insurersList.length > 0) {
    const totalShare = insurersList.reduce((acc, item) => acc + Number(item.share_pct ?? item.share_percentage ?? 0), 0);
    if (Math.abs(totalShare - 100) >= 0.01) {
      throw new AppError(422, 'ERR_INVALID_SHARE_TOTAL', `Total Share Insurance (${totalShare.toFixed(2)}%) harus sama dengan 100.00%.`, [{ field: 'insurers' }]);
    }
  }
  const installmentsList = safeParseJson(payload.installments, []);
  if (installmentsList.length > 12) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Maksimum jumlah installment adalah 12x.', [{ field: 'installments' }]);
  }

  return {
    reg_no: String(payload.reg_no || '').trim(),
    quotation_year: String(payload.quotation_year || new Date().getFullYear()).trim(),
    type_ins: String(payload.type_ins || 'GI').trim().toUpperCase(),
    cob_id: cobId,
    sub_cob_id: subCobId,
    endors: payload.endors ? String(payload.endors).trim() : null,
    client_id: clientId,
    client_qq: payload.client_qq ? String(payload.client_qq).trim() : null,
    address: payload.address ? String(payload.address).trim() : null,
    marketing_id: payload.marketing ? Number(payload.marketing) : null,
    agent_id: payload.agent ? Number(payload.agent) : null,
    payment_type: String(payload.payment_type || 'Direct').trim(),
    accept_flag: payload.accept ? String(payload.accept).trim() : null,
    inception_date: payload.periode || null,
    expiry_date: payload.conversion_to || null,
    currency_code: String(payload.currency || 'IDR').trim().toUpperCase(),
    rate_pct: Number(payload.rate || 0),
    policy_no: policyNoVal && policyNoVal !== '-' ? policyNoVal : null,
    effective_date: effectiveDate,
    wpc_client: payload.wpc_client || null,
    quotation_late: payload.quotation_late ? String(payload.quotation_late).trim() : null,
    closing_status: closingStatus,
    status,
    premium_amount: Number(payload.premium_num ?? 0),
    tsi_amount: Number(payload.tsi_num ?? 0),
    rate_type: String(payload.rate_type || 'Flat').trim(),
    endors_nota: payload.endors_nota ? String(payload.endors_nota).trim() : null,
    wpc_insurance: payload.wpc_insurance || null,
    risk_type: String(payload.risk_type || 'vehicle').trim(),
    vehicle_breakdown: safeParseJson(payload.vehicle_breakdown, []),
    coverage_breakdown: safeParseJson(payload.coverage_breakdown, []),
    installments: safeParseJson(payload.installments, []),
    co_insurance: String(payload.co_insurance || 'No').trim(),
    insurers: safeParseJson(payload.insurers, []),
    premium_details: safeParseJson(payload.premium_details, {}),
    wording_clauses: safeParseJson(payload.wording_clauses, {}),
    attachments: safeParseJson(payload.attachments, []),
  };
}

async function generateRegNo(conn, companyId, cobCode, subCobCode, effectiveDate) {
  const dt = effectiveDate ? new Date(effectiveDate) : new Date();
  const ym = `${dt.getFullYear()}${String(dt.getMonth() + 1).padStart(2, '0')}`;
  const prefix = `QUOT/${cobCode || 'GI'}/${subCobCode || 'MV'}/${ym}/`;
  const [maxRows] = await conn.query(
    `SELECT MAX(CAST(SUBSTRING_INDEX(reg_no, '/', -1) AS UNSIGNED)) AS max_seq
     FROM quotation_records WHERE company_id = ? AND reg_no LIKE ?`,
    [companyId, `${prefix}%`]
  );
  const seq = String(Number(maxRows[0]?.max_seq || 0) + 1).padStart(4, '0');
  return `${prefix}${seq}`;
}

async function listQuotationRecords(companyId, { page = 1, limit = 15, search = '', status_filter = '' }) {
  const safeLimit = Math.min(Math.max(Number(limit) || 15, 1), 100);
  const offset = (Math.max(Number(page) || 1, 1) - 1) * safeLimit;
  const params = [companyId];
  let where = 'WHERE qr.company_id = ?';

  if (status_filter === 'ALL_ACTIVE') {
    where += ' AND qr.is_active = 1';
  } else if (status_filter === 'OPEN_LIST') {
    where += " AND qr.is_active = 1 AND NOT (qr.closing_status = 'Closed' AND qr.status = 'Closed')";
  } else if (status_filter === 'CLOSED') {
    where += " AND qr.is_active = 1 AND qr.closing_status = 'Closed' AND qr.status = 'Closed'";
  } else if (status_filter === 'DELETED') {
    where += ' AND qr.is_active = 0';
  }
  if (search) {
    where += ' AND (qr.reg_no LIKE ? OR qr.policy_no LIKE ? OR c.name LIKE ? OR qr.client_qq LIKE ? OR l.name LIKE ? OR l.code LIKE ?)';
    const q = `%${search}%`;
    params.push(q, q, q, q, q, q);
  }

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM quotation_records qr
     LEFT JOIN customers c ON c.id = qr.client_id
     LEFT JOIN lines_of_business l ON l.id = qr.cob_id
     ${where}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT qr.*,
            c.name AS client_name,
            c.customer_code AS client_code,
            l.code AS cob_code,
            l.name AS cob_name,
            sl.code AS sub_cob_code,
            sl.name AS sub_cob_name,
            u1.full_name AS user_entry_name,
            u2.full_name AS user_update_name,
            u3.full_name AS user_close_name
     FROM quotation_records qr
     LEFT JOIN customers c ON c.id = qr.client_id
     LEFT JOIN lines_of_business l ON l.id = qr.cob_id
     LEFT JOIN sub_lines_of_business sl ON sl.id = qr.sub_cob_id
     LEFT JOIN users u1 ON u1.id = qr.created_by
     LEFT JOIN users u2 ON u2.id = qr.updated_by
     LEFT JOIN users u3 ON u3.id = qr.closed_by
     ${where}
     ORDER BY qr.id DESC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  const [[govStats]] = await pool.query(
    `SELECT COUNT(*) AS total_all,
            COALESCE(SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END), 0) AS total_active,
            COALESCE(SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END), 0) AS total_soft_deleted,
            COALESCE(SUM(version_no), 0) AS total_versions
     FROM quotation_records WHERE company_id = ?`,
    [companyId]
  );

  const [recentVersions] = await pool.query(
    `SELECT al.id, al.action, al.transaction_ref, al.created_at, u.full_name AS user_name
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.user_id
     WHERE al.company_id = ? AND al.entity_type = 'quotation_records'
     ORDER BY al.id DESC LIMIT 8`,
    [companyId]
  );

  let billingNotesByQuot = new Map();
  if (rows.length > 0) {
    try {
      const ids = rows.map((r) => r.id);
      const [bnRows] = await pool.query(
        'SELECT quotation_record_id, note_type, note_number, total_amount, version_no, status FROM quotation_billing_notes WHERE company_id = ? AND quotation_record_id IN (?)',
        [companyId, ids]
      );
      for (const bn of bnRows) {
        if (!billingNotesByQuot.has(bn.quotation_record_id)) {
          billingNotesByQuot.set(bn.quotation_record_id, {});
        }
        const entry = billingNotesByQuot.get(bn.quotation_record_id);
        if (bn.note_type === 'DEBIT_NOTE') entry.dn_number = bn.note_number;
        if (bn.note_type === 'CREDIT_NOTE') entry.cn_number = bn.note_number;
      }
    } catch {}
  }

  return {
    rows: rows.map((r) => ({
      ...r,
      dn_number: billingNotesByQuot.get(r.id)?.dn_number || null,
      cn_number: billingNotesByQuot.get(r.id)?.cn_number || null,
      quotation_late: formatQuotationLateFromDates(r.created_at, r.status, r.closed_at),
      vehicle_breakdown: safeParseJson(r.vehicle_breakdown_json, []),
      coverage_breakdown: safeParseJson(r.coverage_breakdown_json, []),
      installments: safeParseJson(r.installments_json, []),
      insurers: safeParseJson(r.insurers_json, []),
      premium_details: safeParseJson(r.premium_details_json, {}),
      wording_clauses: safeParseJson(r.wording_clauses_json, {}),
      attachments: safeParseJson(r.attachments_json, []),
    })),
    meta: {
      page: Number(page) || 1,
      limit: safeLimit,
      total,
      governance: govStats,
      recent_versions: recentVersions,
    },
  };
}

function formatQuotationLateFromDates(createdDateInput, statusStr, closedDateInput = null) {
  if (!createdDateInput) return '0 hari (Open)';
  const start = new Date(`${String(createdDateInput).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(start.getTime())) return '0 hari (Open)';
  const isClosed = String(statusStr || '').toLowerCase() === 'closed';
  let end;
  if (isClosed && closedDateInput) {
    const c = new Date(`${String(closedDateInput).slice(0, 10)}T00:00:00`);
    end = Number.isNaN(c.getTime()) ? new Date() : c;
  } else {
    const now = new Date();
    end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  const diffDays = Math.max(0, Math.floor((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
  return isClosed ? `${diffDays} hari (Closed)` : `${diffDays} hari (Open)`;
}

async function createQuotationRecord(companyId, userId, payload) {
  const clean = validateQuotationRecordPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[cobRow]] = await conn.query('SELECT code FROM lines_of_business WHERE id = ?', [clean.cob_id]);
    const [[subRow]] = await conn.query('SELECT code FROM sub_lines_of_business WHERE id = ?', [clean.sub_cob_id]);
    const regNo = clean.reg_no || await generateRegNo(conn, companyId, cobRow?.code, subRow?.code, clean.effective_date);
    const isClosed = clean.status === 'Closed' || clean.closing_status === 'Closed';

    const [res] = await conn.query(
      `INSERT INTO quotation_records
       (company_id, reg_no, quotation_year, type_ins, cob_id, sub_cob_id, endors, client_id, client_qq, address,
        marketing_id, agent_id, payment_type, accept_flag, inception_date, expiry_date, currency_code, rate_pct,
        policy_no, effective_date, wpc_client, quotation_late, closing_status, status, premium_amount, tsi_amount,
        rate_type, endors_nota, wpc_insurance, risk_type, vehicle_breakdown_json, coverage_breakdown_json,
        installments_json, co_insurance, insurers_json, premium_details_json, wording_clauses_json, attachments_json,
        version_no, is_active, created_by, closed_by, closed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?, ?)`,
      [
        companyId, regNo, clean.quotation_year, clean.type_ins, clean.cob_id, clean.sub_cob_id, clean.endors,
        clean.client_id, clean.client_qq, clean.address, clean.marketing_id, clean.agent_id, clean.payment_type,
        clean.accept_flag, clean.inception_date, clean.expiry_date, clean.currency_code, clean.rate_pct,
        clean.policy_no, clean.effective_date, clean.wpc_client, formatQuotationLateFromDates(new Date().toISOString().slice(0, 10), clean.status, isClosed ? new Date().toISOString().slice(0, 10) : null), clean.closing_status, clean.status,
        clean.premium_amount, clean.tsi_amount, clean.rate_type, clean.endors_nota, clean.wpc_insurance, clean.risk_type,
        JSON.stringify(clean.vehicle_breakdown), JSON.stringify(clean.coverage_breakdown),
        JSON.stringify(clean.installments), clean.co_insurance, JSON.stringify(clean.insurers),
        JSON.stringify(clean.premium_details), JSON.stringify(clean.wording_clauses), JSON.stringify(clean.attachments),
        userId, isClosed ? userId : null, isClosed ? new Date() : null,
      ]
    );

    let billingNotes = null;
    if (clean.closing_status === 'Closed' && clean.status === 'Closed') {
      billingNotes = await upsertQuotationBillingNotes(conn, companyId, userId, res.insertId, regNo, clean);
    }
    const created = { id: res.insertId, reg_no: regNo, version_no: 1, billing_notes: billingNotes, ...clean };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'underwriting',
      action: 'CREATE_QUOTATION_RECORD',
      entityType: 'quotation_records',
      entityId: res.insertId,
      transactionRef: regNo,
      afterData: { reg_no: regNo, client_id: clean.client_id, status: clean.status },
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

async function updateQuotationRecord(companyId, userId, id, payload) {
  const clean = validateQuotationRecordPayload(payload);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM quotation_records WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Data Quotation tidak ditemukan.');
    const existing = rows[0];
    const nextVersion = Number(existing.version_no || 1) + 1;
    const isClosed = clean.status === 'Closed' || clean.closing_status === 'Closed';

    await conn.query(
      `UPDATE quotation_records
       SET quotation_year = ?, type_ins = ?, cob_id = ?, sub_cob_id = ?, endors = ?, client_id = ?, client_qq = ?,
           address = ?, marketing_id = ?, agent_id = ?, payment_type = ?, accept_flag = ?, inception_date = ?,
           expiry_date = ?, currency_code = ?, rate_pct = ?, policy_no = ?, effective_date = ?, wpc_client = ?,
           quotation_late = ?, closing_status = ?, status = ?, premium_amount = ?, tsi_amount = ?, rate_type = ?,
           endors_nota = ?, wpc_insurance = ?, risk_type = ?, vehicle_breakdown_json = ?, coverage_breakdown_json = ?,
           installments_json = ?, co_insurance = ?, insurers_json = ?, premium_details_json = ?,
           wording_clauses_json = ?, attachments_json = ?, version_no = ?, updated_by = ?,
           closed_by = COALESCE(closed_by, ?), closed_at = COALESCE(closed_at, ?)
       WHERE company_id = ? AND id = ?`,
      [
        clean.quotation_year, clean.type_ins, clean.cob_id, clean.sub_cob_id, clean.endors, clean.client_id, clean.client_qq,
        clean.address, clean.marketing_id, clean.agent_id, clean.payment_type, clean.accept_flag, clean.inception_date,
        clean.expiry_date, clean.currency_code, clean.rate_pct, clean.policy_no, clean.effective_date, clean.wpc_client,
        formatQuotationLateFromDates(existing.created_at || new Date().toISOString().slice(0, 10), clean.status, existing.closed_at || (isClosed ? new Date().toISOString().slice(0, 10) : null)), clean.closing_status, clean.status, clean.premium_amount, clean.tsi_amount, clean.rate_type,
        clean.endors_nota, clean.wpc_insurance, clean.risk_type, JSON.stringify(clean.vehicle_breakdown),
        JSON.stringify(clean.coverage_breakdown), JSON.stringify(clean.installments), clean.co_insurance,
        JSON.stringify(clean.insurers), JSON.stringify(clean.premium_details), JSON.stringify(clean.wording_clauses),
        JSON.stringify(clean.attachments), nextVersion, userId, isClosed ? userId : null, isClosed ? new Date() : null,
        companyId, id,
      ]
    );

    let billingNotes = null;
    if (clean.closing_status === 'Closed' && clean.status === 'Closed') {
      billingNotes = await upsertQuotationBillingNotes(conn, companyId, userId, Number(id), existing.reg_no, clean);
    }
    const updated = { id: Number(id), reg_no: existing.reg_no, version_no: nextVersion, billing_notes: billingNotes, ...clean };
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'underwriting',
      action: 'UPDATE_QUOTATION_RECORD',
      entityType: 'quotation_records',
      entityId: Number(id),
      transactionRef: existing.reg_no,
      beforeData: { status: existing.status, version_no: existing.version_no },
      afterData: { status: clean.status, version_no: nextVersion },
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

async function softDeleteQuotationRecord(companyId, userId, id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM quotation_records WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Quotation tidak ditemukan.');
    const existing = rows[0];

    await conn.query(
      'UPDATE quotation_records SET is_active = 0, deleted_at = NOW(), deleted_by = ?, updated_by = ? WHERE company_id = ? AND id = ?',
      [userId, userId, companyId, id]
    );
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'underwriting',
      action: 'SOFT_DELETE_QUOTATION_RECORD',
      entityType: 'quotation_records',
      entityId: Number(id),
      transactionRef: existing.reg_no,
      beforeData: { is_active: 1 },
      afterData: { is_active: 0 },
    });
    await conn.commit();
    return { id: Number(id), reg_no: existing.reg_no, is_active: 0 };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function restoreQuotationRecord(companyId, userId, id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM quotation_records WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Quotation tidak ditemukan.');
    const existing = rows[0];

    await conn.query(
      'UPDATE quotation_records SET is_active = 1, deleted_at = NULL, deleted_by = NULL, updated_by = ? WHERE company_id = ? AND id = ?',
      [userId, companyId, id]
    );
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'underwriting',
      action: 'RESTORE_QUOTATION_RECORD',
      entityType: 'quotation_records',
      entityId: Number(id),
      transactionRef: existing.reg_no,
      beforeData: { is_active: 0 },
      afterData: { is_active: 1 },
    });
    await conn.commit();
    return { id: Number(id), reg_no: existing.reg_no, is_active: 1 };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}


async function generateBillingNoteNumber(conn, companyId, noteType, effectiveDate) {
  const dt = effectiveDate ? new Date(effectiveDate) : new Date();
  const ym = `${dt.getFullYear()}${String(dt.getMonth() + 1).padStart(2, '0')}`;
  const prefix = noteType === 'DEBIT_NOTE' ? `DN/${ym}/` : `CN/${ym}/`;
  const [maxRows] = await conn.query(
    `SELECT MAX(CAST(SUBSTRING_INDEX(note_number, '/', -1) AS UNSIGNED)) AS max_seq
     FROM quotation_billing_notes WHERE company_id = ? AND note_number LIKE ?`,
    [companyId, `${prefix}%`]
  );
  const seq = String(Number(maxRows[0]?.max_seq || 0) + 1).padStart(4, '0');
  return `${prefix}${seq}`;
}

async function upsertQuotationBillingNotes(conn, companyId, userId, quotationId, regNo, clean) {
  const pd = clean.premium_details || {};
  const gross = Number(pd.gross_premium ?? clean.premium_amount ?? 0);
  const discPct = Number(pd.discount_pct ?? 0);
  const discAmt = Number(((gross * discPct) / 100).toFixed(2));
  const afterDisc = gross - discAmt;
  const polFee = Number(pd.policy_fee ?? 0);
  const stamp = Number(pd.stamp_duty ?? 0);
  const dnTotal = Number((afterDisc + polFee + stamp).toFixed(2));

  const brokPct = Number(pd.brokerage_pct ?? 0);
  const brokAmt = Number(((afterDisc * brokPct) / 100).toFixed(2));
  const pphPct = Number(pd.pph_pct ?? 0);
  const ppnPct = Number(pd.ppn_pct ?? 0);
  const whtAmt = Number(((brokAmt * pphPct) / 100).toFixed(2));
  const vatAmt = Number(((brokAmt * ppnPct) / 100).toFixed(2));
  const cnTotal = Number(brokAmt.toFixed(2));

  const insurerName = Array.isArray(clean.insurers) && clean.insurers.length > 0
    ? clean.insurers.map((i) => i.insurer_name).filter(Boolean).join(', ').slice(0, 200)
    : 'Insurer';

  const resultNotes = {};
  for (const noteType of ['DEBIT_NOTE', 'CREDIT_NOTE']) {
    const totalAmt = noteType === 'DEBIT_NOTE' ? dnTotal : cnTotal;
    const [existingRows] = await conn.query(
      'SELECT id, note_number, version_no FROM quotation_billing_notes WHERE company_id = ? AND quotation_record_id = ? AND note_type = ? FOR UPDATE',
      [companyId, quotationId, noteType]
    );
    if (existingRows.length > 0) {
      const ex = existingRows[0];
      const nextVer = Number(ex.version_no || 1) + 1;
      await conn.query(
        `UPDATE quotation_billing_notes
         SET policy_no = ?, client_id = ?, insurer_name = ?, currency_code = ?,
             gross_premium = ?, discount_pct = ?, discount_amount = ?, policy_fee = ?, stamp_duty = ?,
             brokerage_pct = ?, brokerage_amount = ?, wht_amount = ?, vat_amount = ?, total_amount = ?,
             status = 'ISSUED', version_no = ?, print_count = 0, last_printed_at = NULL, last_printed_by = NULL,
             rolled_back_at = NULL, rolled_back_by = NULL, rollback_reason = NULL, issued_by = ?, issued_at = NOW()
         WHERE id = ?`,
        [
          clean.policy_no, clean.client_id, insurerName, clean.currency_code,
          gross, discPct, discAmt, polFee, stamp,
          brokPct, brokAmt, whtAmt, vatAmt, totalAmt,
          nextVer, userId, ex.id,
        ]
      );
      resultNotes[noteType] = {
        id: ex.id,
        note_type: noteType,
        note_number: ex.note_number,
        policy_no: clean.policy_no,
        currency_code: clean.currency_code,
        discount_pct: discPct,
        discount_amount: discAmt,
        total_amount: totalAmt,
        version_no: nextVer,
        print_count: 0,
        status: 'ISSUED',
      };
    } else {
      const noteNo = await generateBillingNoteNumber(conn, companyId, noteType, clean.effective_date);
      const [insRes] = await conn.query(
        `INSERT INTO quotation_billing_notes
         (company_id, quotation_record_id, note_type, note_number, reg_no, policy_no, client_id, insurer_name, currency_code,
          gross_premium, discount_pct, discount_amount, policy_fee, stamp_duty, brokerage_pct, brokerage_amount,
          wht_amount, vat_amount, total_amount, status, version_no, issued_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ISSUED', 1, ?)`,
        [
          companyId, quotationId, noteType, noteNo, regNo, clean.policy_no, clean.client_id, insurerName, clean.currency_code,
          gross, discPct, discAmt, polFee, stamp, brokPct, brokAmt,
          whtAmt, vatAmt, totalAmt, userId,
        ]
      );
      resultNotes[noteType] = {
        id: insRes.insertId,
        note_type: noteType,
        note_number: noteNo,
        policy_no: clean.policy_no,
        currency_code: clean.currency_code,
        discount_pct: discPct,
        discount_amount: discAmt,
        total_amount: totalAmt,
        version_no: 1,
        print_count: 0,
        status: 'ISSUED',
      };
    }
  }

  await recordAudit(conn, {
    companyId,
    userId,
    module: 'underwriting',
    action: 'ISSUE_DEBIT_CREDIT_NOTES',
    entityType: 'quotation_billing_notes',
    entityId: quotationId,
    transactionRef: regNo,
    afterData: resultNotes,
  });
  return resultNotes;
}

async function rollbackQuotationRecord(companyId, userId, id, reason = '') {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query(
      'SELECT * FROM quotation_records WHERE company_id = ? AND id = ? AND is_active = 1 FOR UPDATE',
      [companyId, id]
    );
    if (rows.length === 0) {
      throw new AppError(404, 'ERR_NOT_FOUND', 'Quotation record not found.');
    }
    const existing = rows[0];
    if (existing.closing_status !== 'Closed' || existing.status !== 'Closed') {
      throw new AppError(422, 'ERR_ROLLBACK_NOT_ALLOWED', 'Only quotations with Closing Status = Closed and Status = Closed can be rolled back.');
    }
    const nextVersion = Number(existing.version_no || 1) + 1;
    await conn.query(
      `UPDATE quotation_records
       SET closing_status = 'Closed', status = 'Re Open', version_no = ?, updated_by = ?
       WHERE company_id = ? AND id = ?`,
      [nextVersion, userId, companyId, id]
    );
    const cleanReason = String(reason || '').trim() || 'Correction requested';
    let rolledBackNotes = [];
    try {
      const [bnRows] = await conn.query(
        'SELECT id, note_type, note_number, status, version_no FROM quotation_billing_notes WHERE company_id = ? AND quotation_record_id = ? FOR UPDATE',
        [companyId, id]
      );
      if (bnRows.length > 0) {
        await conn.query(
          `UPDATE quotation_billing_notes
           SET status = 'ROLLED_BACK', rolled_back_at = NOW(), rolled_back_by = ?, rollback_reason = ?
           WHERE company_id = ? AND quotation_record_id = ?`,
          [userId, cleanReason, companyId, id]
        );
        rolledBackNotes = bnRows.map((b) => ({
          id: b.id,
          note_type: b.note_type,
          note_number: b.note_number,
          before_status: b.status,
          after_status: 'ROLLED_BACK',
        }));
        await recordAudit(conn, {
          companyId,
          userId,
          module: 'underwriting',
          action: 'ROLLBACK_DEBIT_CREDIT_NOTES',
          entityType: 'quotation_billing_notes',
          entityId: Number(id),
          transactionRef: existing.reg_no,
          beforeData: { notes: bnRows.map((b) => ({ note_number: b.note_number, status: b.status })) },
          afterData: { notes: rolledBackNotes, reason: cleanReason },
        });
      }
    } catch {}

    await recordAudit(conn, {
      companyId,
      userId,
      module: 'underwriting',
      action: 'ROLLBACK_QUOTATION_RECORD',
      entityType: 'quotation_records',
      entityId: Number(id),
      transactionRef: existing.reg_no,
      beforeData: { closing_status: existing.closing_status, status: existing.status, version_no: existing.version_no },
      afterData: { closing_status: 'Closed', status: 'Re Open', version_no: nextVersion, reason: cleanReason, rolled_back_notes: rolledBackNotes },
    });
    await conn.commit();
    return {
      id: Number(id),
      reg_no: existing.reg_no,
      closing_status: 'Closed',
      status: 'Re Open',
      version_no: nextVersion,
      rolled_back_notes: rolledBackNotes,
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function listQuotationBillingNotes(companyId, { page = 1, limit = 50, search = '', note_type = '' }) {
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
  const offset = (Math.max(Number(page) || 1, 1) - 1) * safeLimit;
  const params = [companyId];
  let where = 'WHERE qbn.company_id = ?';

  if (note_type === 'DEBIT_NOTE' || note_type === 'CREDIT_NOTE') {
    where += ' AND qbn.note_type = ?';
    params.push(note_type);
  }
  if (search) {
    where += ' AND (qbn.note_number LIKE ? OR qbn.reg_no LIKE ? OR qbn.policy_no LIKE ? OR c.name LIKE ? OR qbn.insurer_name LIKE ?)';
    const q = `%${search}%`;
    params.push(q, q, q, q, q);
  }

  try {
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM quotation_billing_notes qbn LEFT JOIN customers c ON c.id = qbn.client_id ${where}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT qbn.*, c.name AS client_name, qr.client_qq AS client_qq
       FROM quotation_billing_notes qbn
       LEFT JOIN customers c ON c.id = qbn.client_id
       LEFT JOIN quotation_records qr ON qr.id = qbn.quotation_record_id
       ${where}
       ORDER BY qbn.id DESC
       LIMIT ? OFFSET ?`,
      [...params, safeLimit, offset]
    );
    return { rows, meta: { page: Number(page) || 1, limit: safeLimit, total } };
  } catch {
    return { rows: [], meta: { page: 1, limit: safeLimit, total: 0 } };
  }
}


async function recordBillingNotePrint(companyId, userId, noteId) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query(
      `SELECT qbn.*, c.name AS client_name, c.address AS client_address, qr.client_qq AS client_qq
       FROM quotation_billing_notes qbn
       LEFT JOIN customers c ON c.id = qbn.client_id
       LEFT JOIN quotation_records qr ON qr.id = qbn.quotation_record_id
       WHERE qbn.company_id = ? AND qbn.id = ? FOR UPDATE`,
      [companyId, noteId]
    );
    if (rows.length === 0) {
      throw new AppError(404, 'ERR_NOT_FOUND', 'Debit/Credit Note not found.');
    }
    const note = rows[0];
    if (String(note.status || '').toUpperCase() === 'ROLLED_BACK') {
      throw new AppError(422, 'ERR_BILLING_NOTE_ROLLED_BACK', 'Cannot print a rolled-back Debit/Credit Note.');
    }
    const prevCount = Number(note.print_count || 0);
    const isReprint = prevCount >= 1;
    const nextCount = prevCount + 1;

    await conn.query(
      'UPDATE quotation_billing_notes SET print_count = ?, last_printed_at = NOW(), last_printed_by = ? WHERE id = ?',
      [nextCount, userId, note.id]
    );

    const actionName = note.note_type === 'DEBIT_NOTE'
      ? (isReprint ? 'REPRINT_DEBIT_NOTE' : 'PRINT_DEBIT_NOTE')
      : (isReprint ? 'REPRINT_CREDIT_NOTE' : 'PRINT_CREDIT_NOTE');

    await recordAudit(conn, {
      companyId,
      userId,
      module: 'underwriting',
      action: actionName,
      entityType: 'quotation_billing_notes',
      entityId: note.id,
      transactionRef: note.note_number,
      beforeData: { print_count: prevCount },
      afterData: { print_count: nextCount, is_reprint: isReprint, policy_no: note.policy_no, reg_no: note.reg_no },
    });

    await conn.commit();
    return {
      ...note,
      print_count: nextCount,
      is_reprint: isReprint,
      reprint_number: isReprint ? nextCount - 1 : 0,
      printed_at: new Date().toISOString(),
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = {
  validateQuotationRecordPayload,
  listQuotationRecords,
  createQuotationRecord,
  updateQuotationRecord,
  softDeleteQuotationRecord,
  restoreQuotationRecord,
  rollbackQuotationRecord,
  listQuotationBillingNotes,
  recordBillingNotePrint,
};
