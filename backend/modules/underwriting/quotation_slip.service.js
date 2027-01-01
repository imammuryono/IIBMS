const { buildDocumentSignatureBundle } = require('../../utils/document_security');
const pool = require('../../config/database');
const { AppError } = require('../../utils/response');
const { round2 } = require('../../utils/money');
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

function calculateCreditNoteDueToUs(brokerageAmount, whtAmount) {
  return round2(Number(brokerageAmount || 0) - Number(whtAmount || 0));
}

function resolveDebitNoteDiscountAmount(insurerDiscountTotal, premiumDetails, isCoInsurance) {
  if (isCoInsurance && Number(premiumDetails?.discount_amount_override || 0) === 1) {
    return round2(Number(premiumDetails.discount_amount));
  }
  return round2(Number(insurerDiscountTotal || 0));
}

function splitCreditNoteByCoInsurance(note, insurersList, isCoInsurance = false) {
  const insurers = [];
  for (const insurer of (Array.isArray(insurersList) ? insurersList : [])) {
    if (!insurer) continue;
    const sharePct = Number(insurer.share_pct ?? insurer.share_percentage ?? 0);
    const hasInsurer = Boolean(insurer.insurer_id || insurer.insurer_name || insurer.name);
    if (!hasInsurer && sharePct === 0) continue;
    if (!hasInsurer || !Number.isFinite(sharePct) || sharePct <= 0 || sharePct > 100) {
      throw new AppError(422, 'ERR_INVALID_INSURER_SHARE', 'Setiap share co-insurance harus memiliki insurer dan share antara 0.01% hingga 100%.');
    }
    insurers.push(insurer);
  }

  if (!isCoInsurance && insurers.length <= 1) {
    const insurer = insurers[0] || {};
    return [{
      ...note,
      insurer_id: insurer.insurer_id || null,
      insurer_name: insurer.insurer_name || insurer.name || note.insurer_name,
      total_amount: note.brokerage_amount !== undefined && note.wht_amount !== undefined
        ? calculateCreditNoteDueToUs(note.brokerage_amount, note.wht_amount)
        : note.total_amount,
      share_percentage: null,
    }];
  }
  if (insurers.some((insurer) => !String(insurer.insurer_name || insurer.name || '').trim())) {
    throw new AppError(422, 'ERR_INVALID_INSURER_SHARE', 'Setiap share co-insurance harus memiliki nama perusahaan asuransi.');
  }
  const totalSharePct = insurers.reduce((sum, insurer) => sum + Number(insurer.share_pct ?? insurer.share_percentage ?? 0), 0);
  if (Math.abs(totalSharePct - 100) >= 0.001) {
    throw new AppError(422, 'ERR_INVALID_INSURER_SHARE', 'Total share co-insurance harus 100%.');
  }

  const defaultDiscountPct = Number(note.discount_pct || 0);
  const defaultBrokeragePct = Number(note.brokerage_pct || 0);
  const grossTotal = Number(note.gross_premium || 0);
  const pphPct = Number(note.pph_pct || 0);
  const ppnPct = Number(note.ppn_pct || 0);
  const money = (amount) => round2(Number(amount || 0));
  const rateFor = (insurer, field, fallback) => {
    const raw = insurer[field];
    const rate = raw === undefined || raw === null || raw === '' ? fallback : Number(raw);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      throw new AppError(422, 'ERR_INVALID_INSURER_RATE', `${field} insurer harus berada antara 0% hingga 100%.`);
    }
    return rate;
  };
  let allocatedGross = 0;

  return insurers.map((insurer, index) => {
    const sharePct = Number(insurer.share_pct ?? insurer.share_percentage ?? 0);
    const isLast = index === insurers.length - 1;
    const grossShare = money(isLast ? grossTotal - allocatedGross : grossTotal * sharePct / 100);
    allocatedGross = money(allocatedGross + grossShare);
    const discountPct = rateFor(insurer, 'discount_pct', defaultDiscountPct);
    const brokeragePct = rateFor(insurer, 'brokerage_pct', defaultBrokeragePct);
    const discountAmount = money(grossShare * discountPct / 100);
    const brokerageAmount = money((grossShare - discountAmount) * brokeragePct / 100);
    const whtAmount = money(brokerageAmount * pphPct / 100);
    const vatAmount = money(brokerageAmount * ppnPct / 100);
    return {
      ...note,
      gross_premium: grossShare,
      discount_pct: discountPct,
      discount_amount: discountAmount,
      brokerage_pct: brokeragePct,
      brokerage_amount: brokerageAmount,
      wht_amount: whtAmount,
      vat_amount: vatAmount,
      total_amount: calculateCreditNoteDueToUs(brokerageAmount, whtAmount),
      insurer_id: insurer.insurer_id || null,
      insurer_name: insurer.insurer_name || insurer.name,
      share_percentage: sharePct,
    };
  });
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
  const premiumDetails = safeParseJson(payload.premium_details, {});
  const manualDiscountAmountOverride = payload.co_insurance === 'Yes'
    && Number(premiumDetails.discount_amount_override || 0) === 1;
  const manualDiscountAmount = Number(premiumDetails.discount_amount);
  const grossPremium = Number(premiumDetails.gross_premium ?? payload.premium_num ?? 0);
  if (manualDiscountAmountOverride
    && (!Number.isFinite(manualDiscountAmount) || !Number.isFinite(grossPremium)
      || grossPremium < 0 || manualDiscountAmount < 0 || manualDiscountAmount > grossPremium)) {
    throw new AppError(422, 'ERR_INVALID_DISCOUNT_AMOUNT', 'Discount Amount manual harus berada antara 0 dan Gross Premium.', [{ field: 'premium_details.discount_amount' }]);
  }
  const agentCommissionPct = Number(premiumDetails.agent_commission_pct ?? premiumDetails.acquisition_cost_pct ?? 0);
  const agentCommissionAmount = Number(premiumDetails.agent_commission_amount ?? premiumDetails.acquisition_cost_amount ?? premiumDetails.agent_commission ?? 0);
  const agentCommissionOverride = Number(premiumDetails.acquisition_cost_is_override || ((agentCommissionPct > 0 || agentCommissionAmount > 0) ? 1 : 0));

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
    premium_details: {
      ...premiumDetails,
      discount_amount_override: manualDiscountAmountOverride ? 1 : 0,
      agent_commission_pct: agentCommissionPct,
      agent_commission_amount: agentCommissionAmount,
      agent_commission: agentCommissionAmount,
      acquisition_cost_pct: agentCommissionPct,
      acquisition_cost_amount: agentCommissionAmount,
      acquisition_cost_is_override: agentCommissionOverride,
      manual_acquisition_cost_pct: agentCommissionPct,
      manual_acquisition_cost_amount: agentCommissionAmount,
    },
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

async function listQuotationRecords(companyId, { page = 1, limit = 10, search = '', status_filter = '', year = '', marketing = '', agent = '', business_type = '' }) {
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
  if (year && /^\d{4}$/.test(String(year).trim())) {
    where += ` AND YEAR(CASE WHEN qr.transaction_type = 'ENDORSEMENT'
      THEN COALESCE(qr.effective_date, qr.inception_date, qr.created_at)
      ELSE COALESCE(qr.inception_date, qr.effective_date, qr.created_at) END) = ?`;
    params.push(Number(year));
  }
  if (marketing && String(marketing).trim()) {
    where += ' AND m.name = ?';
    params.push(String(marketing).trim());
  }
  if (agent && String(agent).trim()) {
    where += ' AND a.name = ?';
    params.push(String(agent).trim());
  }
  if (business_type && String(business_type).trim()) {
    const bt = String(business_type).trim().toUpperCase();
    if (bt === 'ENDORSEMENT') {
      where += " AND qr.transaction_type = 'ENDORSEMENT'";
    } else if (bt === 'RENEWAL') {
      where += " AND qr.transaction_type = 'QUOTATION' AND (UPPER(COALESCE(qr.endors, '')) = 'RENEWAL' OR qr.renewal_source_id IS NOT NULL)";
    } else if (bt === 'NEW BUSINESS') {
      where += " AND qr.transaction_type = 'QUOTATION' AND (UPPER(COALESCE(qr.endors, '')) <> 'RENEWAL' AND qr.renewal_source_id IS NULL)";
    }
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
     LEFT JOIN customers m ON m.id = qr.marketing_id
     LEFT JOIN customers a ON a.id = qr.agent_id
     ${where}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT qr.*,
            DATE_FORMAT(qr.inception_date, '%Y-%m-%d') AS inception_date_iso,
            DATE_FORMAT(qr.expiry_date, '%Y-%m-%d') AS expiry_date_iso,
            pe.endorsement_number,
            pe.endorsement_type,
            pe.financial_type AS endorsement_financial_type,
            pe.effective_date AS endorsement_effective_date,
            pe.description AS endorsement_description,
            pe.endorsement_details_json,
            c.name AS client_name,
            c.customer_code AS client_code,
            l.code AS cob_code,
            l.name AS cob_name,
            sl.code AS sub_cob_code,
            sl.name AS sub_cob_name,
            u1.full_name AS user_entry_name,
            u2.full_name AS user_update_name,
            u3.full_name AS user_close_name,
            u4.full_name AS user_delete_name,
            c.customer_type AS client_type,
            m.name AS marketing_name,
            a.name AS agent_name,
            EXISTS(
              SELECT 1 FROM quotation_records qr_ren
              WHERE qr_ren.company_id = qr.company_id
                AND qr_ren.is_active = 1
                AND (qr_ren.renewal_source_id = qr.id OR (qr.reg_no IS NOT NULL AND qr_ren.renewal_source_reg_no = qr.reg_no))
            ) AS has_renewal_draft
     FROM quotation_records qr
     LEFT JOIN policy_endorsements pe ON pe.id = qr.endorsement_id AND pe.company_id = qr.company_id
     LEFT JOIN customers c ON c.id = qr.client_id
     LEFT JOIN lines_of_business l ON l.id = qr.cob_id
     LEFT JOIN sub_lines_of_business sl ON sl.id = qr.sub_cob_id
     LEFT JOIN users u1 ON u1.id = qr.created_by
     LEFT JOIN users u2 ON u2.id = qr.updated_by
     LEFT JOIN users u3 ON u3.id = qr.closed_by
     LEFT JOIN users u4 ON u4.id = qr.deleted_by
     LEFT JOIN customers m ON m.id = qr.marketing_id
     LEFT JOIN customers a ON a.id = qr.agent_id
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
        if (bn.note_type === 'CREDIT_NOTE') {
          entry.cn_numbers = entry.cn_numbers || [];
          entry.cn_numbers.push(bn.note_number);
          entry.cn_number = entry.cn_numbers.join(', ');
        }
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
      endorsement_details: r.endorsement_details_json
        ? safeParseJson(r.endorsement_details_json, {})
        : null,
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
         commission_scheme_id, acquisition_cost_pct, acquisition_cost_amount, acquisition_cost_is_override,
         version_no, is_active, created_by, closed_by, closed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?, ?)`,
      [
        companyId, regNo, clean.quotation_year, clean.type_ins, clean.cob_id, clean.sub_cob_id, clean.endors,
        clean.client_id, clean.client_qq, clean.address, clean.marketing_id, clean.agent_id, clean.payment_type,
        clean.accept_flag, clean.inception_date, clean.expiry_date, clean.currency_code, clean.rate_pct,
        clean.policy_no, clean.effective_date, clean.wpc_client, formatQuotationLateFromDates(new Date().toISOString().slice(0, 10), clean.status, isClosed ? new Date().toISOString().slice(0, 10) : null), clean.closing_status, clean.status,
        clean.premium_amount, clean.tsi_amount, clean.rate_type, clean.endors_nota, clean.wpc_insurance, clean.risk_type,
        JSON.stringify(clean.vehicle_breakdown), JSON.stringify(clean.coverage_breakdown),
        JSON.stringify(clean.installments), clean.co_insurance, JSON.stringify(clean.insurers),
        JSON.stringify(clean.premium_details), JSON.stringify(clean.wording_clauses), JSON.stringify(clean.attachments),
        clean.premium_details.commission_scheme_id ?? null,
        clean.premium_details.acquisition_cost_pct ?? 0,
        clean.premium_details.acquisition_cost_amount ?? 0,
        clean.premium_details.acquisition_cost_is_override ?? 0,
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
    if (existing.transaction_type === 'ENDORSEMENT') {
      throw new AppError(422, 'ERR_ENDORSEMENT_REGISTRATION_LOCKED', 'Endorsement registration hanya dapat ditutup setelah dokumen diterima dari insurer.');
    }
    if (existing.status === 'Closed' || (existing.closing_status === 'Closed' && existing.status !== 'Re Open')) {
      throw new AppError(422, 'ERR_QUOTATION_CLOSED_LOCKED', 'Quotation berstatus Closed bersifat read-only. Lakukan Rollback terlebih dahulu untuk mengubah data.');
    }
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
           wording_clauses_json = ?, attachments_json = ?, commission_scheme_id = ?, acquisition_cost_pct = ?,
           acquisition_cost_amount = ?, acquisition_cost_is_override = ?, version_no = ?, updated_by = ?,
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
        JSON.stringify(clean.attachments),
        clean.premium_details.commission_scheme_id ?? null,
        clean.premium_details.acquisition_cost_pct ?? 0,
        clean.premium_details.acquisition_cost_amount ?? 0,
        clean.premium_details.acquisition_cost_is_override ?? 0,
        nextVersion, userId, isClosed ? userId : null, isClosed ? new Date() : null,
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

async function softDeleteQuotationRecord(companyId, userId, id, reason = '') {
  const cleanReason = String(reason || '').trim();
  if (!cleanReason) {
    throw new AppError(422, 'ERR_DELETE_REASON_REQUIRED', 'Alasan penghapusan (Delete Reason) wajib diisi.');
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM quotation_records WHERE company_id = ? AND id = ? FOR UPDATE', [companyId, id]);
    if (rows.length === 0) throw new AppError(404, 'ERR_NOT_FOUND', 'Data Quotation tidak ditemukan.');
    const existing = rows[0];
    if (existing.transaction_type === 'ENDORSEMENT') {
      throw new AppError(422, 'ERR_ENDORSEMENT_REGISTRATION_LOCKED', 'Endorsement registration tidak dapat dihapus melalui Quotation Registration.');
    }
    if (String(existing.status || '').trim() === 'Re Open') {
      throw new AppError(422, 'ERR_REOPEN_DELETE_FORBIDDEN', 'Quotations with status Re Open cannot be deleted. Complete re-closing instead.');
    }
    if (existing.status === 'Closed' || existing.closing_status === 'Closed') {
      throw new AppError(422, 'ERR_QUOTATION_CLOSED_LOCKED', 'Quotation berstatus Closed tidak dapat dihapus. Lakukan Rollback terlebih dahulu.');
    }
    try {
      await conn.query(
        'UPDATE quotation_records SET is_active = 0, deleted_at = NOW(), deleted_by = ?, delete_reason = ?, updated_by = ? WHERE company_id = ? AND id = ?',
        [userId, cleanReason, userId, companyId, id]
      );
    } catch (colErr) {
      if (colErr && colErr.code === 'ER_BAD_FIELD_ERROR') {
        await conn.query(
          'UPDATE quotation_records SET is_active = 0, deleted_at = NOW(), deleted_by = ?, updated_by = ? WHERE company_id = ? AND id = ?',
          [userId, userId, companyId, id]
        );
      } else {
        throw colErr;
      }
    }
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'underwriting',
      action: 'SOFT_DELETE_QUOTATION_RECORD',
      entityType: 'quotation_records',
      entityId: Number(id),
      transactionRef: existing.reg_no,
      beforeData: { is_active: existing.is_active, status: existing.status },
      afterData: { is_active: 0, delete_reason: cleanReason },
    });
    await conn.commit();
    return { id: Number(id), reg_no: existing.reg_no, is_active: 0, delete_reason: cleanReason };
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
    if (existing.transaction_type === 'ENDORSEMENT') {
      throw new AppError(422, 'ERR_ENDORSEMENT_REGISTRATION_LOCKED', 'Endorsement registration tidak dapat dipulihkan melalui Quotation Registration.');
    }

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
  const defaultDiscPct = Number(pd.discount_pct ?? 0);
  const defaultBrokPct = Number(pd.brokerage_pct ?? 0);
  const polFee = Number(pd.policy_fee ?? 0);
  const stamp = Number(pd.stamp_duty ?? 0);
  const pphPct = Number(pd.pph_pct ?? 0);
  const ppnPct = Number(pd.ppn_pct ?? 0);
  const defaultDiscountAmount = Number(((gross * defaultDiscPct) / 100).toFixed(2));
  const defaultBrokerageAmount = Number((((gross - defaultDiscountAmount) * defaultBrokPct) / 100).toFixed(2));
  const defaultWhtAmount = Number(((defaultBrokerageAmount * pphPct) / 100).toFixed(2));
  const defaultVatAmount = Number(((defaultBrokerageAmount * ppnPct) / 100).toFixed(2));

  const insurerName = Array.isArray(clean.insurers) && clean.insurers.length > 0
    ? clean.insurers.map((i) => i.insurer_name).filter(Boolean).join(', ').slice(0, 200)
    : 'Insurer';

  const cnInsurers = clean.co_insurance === 'Yes'
    ? clean.insurers
    : (Array.isArray(clean.insurers) ? clean.insurers.slice(0, 1) : []);
  const hasCoInsuranceShare = Array.isArray(cnInsurers)
    && cnInsurers.some((insurer) => insurer && Number(insurer.share_pct ?? insurer.share_percentage ?? 0) > 0);
  if (clean.co_insurance === 'Yes' && !hasCoInsuranceShare) {
    throw new AppError(422, 'ERR_INVALID_INSURER_SHARE', 'Co-insurance harus memiliki data insurer pada tab Insurance.');
  }
  if (clean.co_insurance === 'Yes') {
    const totalSharePct = cnInsurers.reduce((sum, insurer) => sum + Number(insurer?.share_pct ?? insurer?.share_percentage ?? 0), 0);
    if (Math.abs(totalSharePct - 100) >= 0.001) {
      throw new AppError(422, 'ERR_INVALID_INSURER_SHARE', 'Total share co-insurance harus 100%.');
    }
  }

  const baseCreditNote = {
    gross_premium: gross,
    discount_pct: defaultDiscPct,
    discount_amount: defaultDiscountAmount,
    policy_fee: polFee,
    stamp_duty: stamp,
    brokerage_pct: defaultBrokPct,
    brokerage_amount: defaultBrokerageAmount,
    pph_pct: pphPct,
    ppn_pct: ppnPct,
    wht_amount: defaultWhtAmount,
    vat_amount: defaultVatAmount,
    total_amount: calculateCreditNoteDueToUs(defaultBrokerageAmount, defaultWhtAmount),
    insurer_name: insurerName,
  };
  const creditNoteShares = splitCreditNoteByCoInsurance(baseCreditNote, cnInsurers, clean.co_insurance === 'Yes');
  const creditNoteTotals = creditNoteShares.reduce((totals, note) => ({
    discount_amount: totals.discount_amount + Number(note.discount_amount || 0),
    brokerage_amount: totals.brokerage_amount + Number(note.brokerage_amount || 0),
    wht_amount: totals.wht_amount + Number(note.wht_amount || 0),
    vat_amount: totals.vat_amount + Number(note.vat_amount || 0),
  }), { discount_amount: 0, brokerage_amount: 0, wht_amount: 0, vat_amount: 0 });
  const dnDiscountAmount = resolveDebitNoteDiscountAmount(
    creditNoteTotals.discount_amount,
    pd,
    clean.co_insurance === 'Yes'
  );
  const dnDiscountPct = gross > 0 ? Number((dnDiscountAmount / gross * 100).toFixed(4)) : 0;
  const netPremiumAfterDiscount = gross - dnDiscountAmount;
  const dnBrokeragePct = clean.co_insurance === 'Yes' && netPremiumAfterDiscount > 0
    ? Number((creditNoteTotals.brokerage_amount / netPremiumAfterDiscount * 100).toFixed(4))
    : defaultBrokPct;
  const dnTotal = Number((netPremiumAfterDiscount + polFee + stamp).toFixed(2));
  const debitNoteBase = {
    ...baseCreditNote,
    discount_pct: clean.co_insurance === 'Yes' ? dnDiscountPct : defaultDiscPct,
    discount_amount: dnDiscountAmount,
    brokerage_pct: dnBrokeragePct,
    brokerage_amount: Number(creditNoteTotals.brokerage_amount.toFixed(2)),
    wht_amount: Number(creditNoteTotals.wht_amount.toFixed(2)),
    vat_amount: Number(creditNoteTotals.vat_amount.toFixed(2)),
    total_amount: dnTotal,
  };
  const resultNotes = { CREDIT_NOTES: [] };

  for (const noteType of ['DEBIT_NOTE', 'CREDIT_NOTE']) {
    const noteRows = noteType === 'DEBIT_NOTE'
      ? [{
        ...debitNoteBase,
        insurer_id: null,
        share_percentage: null,
        insurer_name: insurerName,
        total_amount: dnTotal,
      }]
      : creditNoteShares;
    const [existingRows] = await conn.query(
      'SELECT id, note_number, version_no, insurer_id, share_percentage FROM quotation_billing_notes WHERE company_id = ? AND quotation_record_id = ? AND note_type = ? ORDER BY id FOR UPDATE',
      [companyId, quotationId, noteType]
    );
    const usedRows = new Set();
    const savedNotes = [];
    for (const item of noteRows) {
      let existing = noteType === 'DEBIT_NOTE'
        ? existingRows.find((row) => !usedRows.has(row.id))
        : existingRows.find((row) => !usedRows.has(row.id) && item.insurer_id && String(row.insurer_id) === String(item.insurer_id));
      if (!existing) {
        existing = existingRows.find((row) => !usedRows.has(row.id) && !row.insurer_id);
      }

      const sharePct = noteType === 'CREDIT_NOTE' ? item.share_percentage : null;
      const shareInsurerId = noteType === 'CREDIT_NOTE' ? (item.insurer_id || null) : null;
      const shareInsurerName = noteType === 'CREDIT_NOTE' ? (item.insurer_name || insurerName) : insurerName;
      const noteGross = item.gross_premium;
      const noteDiscountAmount = item.discount_amount;
      const noteDiscountPct = Number(item.discount_pct ?? defaultDiscPct);
      const noteBrokeragePct = Number(item.brokerage_pct ?? defaultBrokPct);
      let noteNumber;
      let versionNo;
      let noteId;

      if (existing) {
        usedRows.add(existing.id);
        versionNo = Number(existing.version_no || 1) + 1;
        noteNumber = existing.note_number;
        noteId = existing.id;
        await conn.query(
          `UPDATE quotation_billing_notes
           SET policy_no = ?, client_id = ?, insurer_id = ?, insurer_name = ?, share_percentage = ?, currency_code = ?,
               gross_premium = ?, discount_pct = ?, discount_amount = ?, policy_fee = ?, stamp_duty = ?,
               brokerage_pct = ?, brokerage_amount = ?, wht_amount = ?, vat_amount = ?, total_amount = ?,
               status = 'ISSUED', version_no = ?, print_count = 0, last_printed_at = NULL, last_printed_by = NULL,
               rolled_back_at = NULL, rolled_back_by = NULL, rollback_reason = NULL, issued_by = ?, issued_at = NOW()
           WHERE id = ?`,
          [
            clean.policy_no, clean.client_id, shareInsurerId, shareInsurerName, sharePct, clean.currency_code,
            noteGross, noteDiscountPct, noteDiscountAmount, polFee, stamp,
            noteBrokeragePct, item.brokerage_amount, item.wht_amount, item.vat_amount, item.total_amount,
            versionNo, userId, existing.id,
          ]
        );
      } else {
        noteNumber = await generateBillingNoteNumber(conn, companyId, noteType, clean.effective_date);
        versionNo = 1;
        const [insRes] = await conn.query(
          `INSERT INTO quotation_billing_notes
           (company_id, quotation_record_id, note_type, note_number, reg_no, policy_no, client_id, insurer_id, insurer_name,
            share_percentage, currency_code, gross_premium, discount_pct, discount_amount, policy_fee, stamp_duty,
            brokerage_pct, brokerage_amount, wht_amount, vat_amount, total_amount, status, version_no, issued_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ISSUED', 1, ?)`,
          [
            companyId, quotationId, noteType, noteNumber, regNo, clean.policy_no, clean.client_id, shareInsurerId,
            shareInsurerName, sharePct, clean.currency_code, noteGross, noteDiscountPct, noteDiscountAmount, polFee, stamp,
            noteBrokeragePct, item.brokerage_amount, item.wht_amount, item.vat_amount, item.total_amount, userId,
          ]
        );
        noteId = insRes.insertId;
      }

      savedNotes.push({
        id: noteId,
        note_type: noteType,
        note_number: noteNumber,
        policy_no: clean.policy_no,
        insurer_id: shareInsurerId,
        insurer_name: shareInsurerName,
        share_percentage: sharePct,
        currency_code: clean.currency_code,
        discount_pct: noteDiscountPct,
        discount_amount: noteDiscountAmount,
        brokerage_pct: noteBrokeragePct,
        brokerage_amount: item.brokerage_amount,
        wht_amount: item.wht_amount,
        vat_amount: item.vat_amount,
        total_amount: item.total_amount,
        version_no: versionNo,
        print_count: 0,
        status: 'ISSUED',
      });
    }

    if (noteType === 'DEBIT_NOTE') resultNotes[noteType] = savedNotes[0];
    else {
      resultNotes.CREDIT_NOTES = savedNotes;
      resultNotes.CREDIT_NOTE = savedNotes[0] || null;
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

async function rollbackEndorsementRegistration(conn, companyId, userId, registration, reason) {
  const [endorsements] = await conn.query(
    `SELECT pe.id, pe.endorsement_number, pe.status, pe.endorsement_details_json,
            pe.policy_id, pol.sum_insured, pol.gross_premium
     FROM policy_endorsements pe
     LEFT JOIN policies pol ON pol.id = pe.policy_id AND pol.company_id = pe.company_id
     WHERE pe.company_id = ? AND pe.id = ?
     FOR UPDATE`,
    [companyId, registration.endorsement_id]
  );
  if (endorsements.length === 0) {
    throw new AppError(404, 'ERR_NOT_FOUND', 'Endorsement terkait pendaftaran tidak ditemukan.');
  }
  const endorsement = endorsements[0];
  if (endorsement.status !== 'APPROVED') {
    throw new AppError(409, 'ERR_INVALID_STATE', 'Hanya endorsement Closed yang dapat di-rollback.');
  }

  const details = safeParseJson(endorsement.endorsement_details_json, null);
  if (!details?.policy_snapshot || !details.calculation) {
    throw new AppError(500, 'ERR_INVALID_SOURCE_DATA', 'Snapshot endorsement tidak lengkap untuk rollback.');
  }
  const currentPolicyValues = {
    sum_insured: endorsement.policy_id ? Number(endorsement.sum_insured) : Number(details.policy_snapshot.sum_insured),
    gross_premium: endorsement.policy_id ? Number(endorsement.gross_premium) : Number(details.policy_snapshot.gross_premium),
  };
  if (!Number.isFinite(currentPolicyValues.sum_insured) || !Number.isFinite(currentPolicyValues.gross_premium)) {
    throw new AppError(500, 'ERR_INVALID_SOURCE_DATA', 'Nilai polis terkait endorsement tidak valid.');
  }

  const [notes] = await conn.query(
    `SELECT id, note_number, note_type, status
     FROM debit_credit_notes
     WHERE company_id = ? AND endorsement_id = ?
     FOR UPDATE`,
    [companyId, endorsement.id]
  );
  const noteIds = notes.map((note) => note.id);
  if (noteIds.length) {
    const [receivables] = await conn.query(
      `SELECT id, dn_cn_id, paid_amount, status
       FROM premium_receivables
       WHERE company_id = ? AND dn_cn_id IN (?)
       FOR UPDATE`,
      [companyId, noteIds]
    );
    const [payables] = await conn.query(
      `SELECT id, dn_cn_id, remitted_amount, status
       FROM premium_payables
       WHERE company_id = ? AND dn_cn_id IN (?)
       FOR UPDATE`,
      [companyId, noteIds]
    );
    const [collections] = await conn.query(
      `SELECT ca.id
       FROM collection_allocations ca
       JOIN premium_receivables ar ON ar.id = ca.receivable_id
       WHERE ar.company_id = ? AND ar.dn_cn_id IN (?)
       LIMIT 1 FOR UPDATE`,
      [companyId, noteIds]
    );
    const [remittances] = await conn.query(
      `SELECT ri.id
       FROM remittance_items ri
       JOIN premium_payables ap ON ap.id = ri.payable_id
       WHERE ap.company_id = ? AND ap.dn_cn_id IN (?)
       LIMIT 1 FOR UPDATE`,
      [companyId, noteIds]
    );
    const isSettled = receivables.some((row) => Number(row.paid_amount || 0) > 0
      || ['PARTIAL', 'PAID', 'SETTLED'].includes(String(row.status || '').toUpperCase()))
      || payables.some((row) => Number(row.remitted_amount || 0) > 0
        || ['PARTIAL', 'PAID', 'SETTLED'].includes(String(row.status || '').toUpperCase()))
      || collections.length > 0
      || remittances.length > 0;
    if (isSettled) {
      throw new AppError(409, 'ERR_ENDORSEMENT_SETTLED', 'Endorsement tidak dapat di-rollback karena DN/CN sudah memiliki pembayaran atau remitansi.');
    }

    await conn.query(
      `UPDATE debit_credit_notes
       SET status = 'ROLLED_BACK', updated_by = ?
       WHERE company_id = ? AND endorsement_id = ?`,
      [userId, companyId, endorsement.id]
    );
    await conn.query(
      `UPDATE premium_receivables
       SET status = 'ROLLED_BACK', outstanding_amount = 0
       WHERE company_id = ? AND dn_cn_id IN (?)`,
      [companyId, noteIds]
    );
    await conn.query(
      `UPDATE premium_payables
       SET status = 'ROLLED_BACK', outstanding_amount = 0
       WHERE company_id = ? AND dn_cn_id IN (?)`,
      [companyId, noteIds]
    );
    await recordAudit(conn, {
      companyId,
      userId,
      module: 'underwriting',
      action: 'ROLLBACK_ENDORSEMENT_NOTES',
      entityType: 'debit_credit_notes',
      entityId: Number(endorsement.id),
      transactionRef: endorsement.endorsement_number,
      beforeData: { notes: notes.map((note) => ({ note_number: note.note_number, status: note.status })) },
      afterData: { notes: notes.map((note) => ({ note_number: note.note_number, status: 'ROLLED_BACK' })), reason },
    });
  }

  details.reopened_policy_values = currentPolicyValues;
  const nextVersion = Number(registration.version_no || 1) + 1;
  await conn.query(
    `UPDATE policy_endorsements
     SET status = 'PENDING_INSURER', endorsement_details_json = ?
     WHERE company_id = ? AND id = ?`,
    [JSON.stringify(details), companyId, endorsement.id]
  );
  await conn.query(
    `UPDATE quotation_records
     SET closing_status = 'Closed', status = 'Re Open', version_no = ?, updated_by = ?
     WHERE company_id = ? AND id = ?`,
    [nextVersion, userId, companyId, registration.id]
  );
  const updated = {
    id: Number(registration.id),
    endorsement_id: Number(endorsement.id),
    reg_no: registration.reg_no,
    endorsement_number: endorsement.endorsement_number,
    closing_status: 'Closed',
    status: 'Re Open',
    version_no: nextVersion,
    rolled_back_notes: notes.map((note) => ({
      id: Number(note.id),
      note_type: note.note_type,
      note_number: note.note_number,
      before_status: note.status,
      after_status: 'ROLLED_BACK',
    })),
  };
  await recordAudit(conn, {
    companyId,
    userId,
    module: 'underwriting',
    action: 'ROLLBACK_ENDORSEMENT',
    entityType: 'policy_endorsements',
    entityId: Number(endorsement.id),
    transactionRef: endorsement.endorsement_number,
    beforeData: { status: endorsement.status },
    afterData: {
      status: 'PENDING_INSURER',
      registration_status: 'Re Open',
      reason,
      policy_values_unchanged: currentPolicyValues,
      version_no: nextVersion,
    },
  });
  return updated;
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
    const cleanReason = String(reason || '').trim() || 'Correction requested';
    if (existing.transaction_type === 'ENDORSEMENT') {
      const result = await rollbackEndorsementRegistration(conn, companyId, userId, existing, cleanReason);
      await conn.commit();
      return result;
    }
    const nextVersion = Number(existing.version_no || 1) + 1;
    await conn.query(
      `UPDATE quotation_records
       SET closing_status = 'Closed', status = 'Re Open', version_no = ?, updated_by = ?
       WHERE company_id = ? AND id = ?`,
      [nextVersion, userId, companyId, id]
    );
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
      `SELECT qbn.*,
              c.name AS client_name,
              c.address AS client_address,
              qr.client_qq AS client_qq,
              qr.address AS risk_address,
              qr.inception_date AS inception_date,
              qr.expiry_date AS expiry_date,
              qr.wpc_client AS wpc_client,
              qr.wpc_insurance AS wpc_insurance,
              qr.quotation_year AS quotation_year,
              qr.vehicle_breakdown_json AS vehicle_breakdown_json,
              qr.installments_json AS installments_json,
              l.name AS cob_name,
              l.code AS cob_code,
              sl.name AS sub_cob_name,
              sl.code AS sub_cob_code,
              comp.name AS company_name,
              comp.legal_name AS company_legal_name,
              comp.bank_name AS company_bank_name,
              comp.bank_account AS company_bank_account
       FROM quotation_billing_notes qbn
       LEFT JOIN customers c ON c.id = qbn.client_id
       LEFT JOIN quotation_records qr ON qr.id = qbn.quotation_record_id
       LEFT JOIN lines_of_business l ON l.id = qr.cob_id
       LEFT JOIN sub_lines_of_business sl ON sl.id = qr.sub_cob_id
       LEFT JOIN companies comp ON comp.id = qbn.company_id
       WHERE qbn.company_id = ? AND qbn.id = ? FOR UPDATE`,
      [companyId, noteId]
    );
    if (rows.length > 0) {
      try {
        const [[bankRow]] = await conn.query(
          'SELECT bank_account_idr, bank_account_usd, bank_name, bank_account, bank_opex_name, bank_opex_account_idr, bank_opex_account_usd FROM companies WHERE id = ? LIMIT 1',
          [companyId]
        );
        if (bankRow) {
          rows[0].company_bank_account_idr = String(bankRow.bank_account_idr || '').trim() || String(bankRow.bank_account || '').trim() || '7032278285';
          rows[0].company_bank_account_usd = String(bankRow.bank_account_usd || '').trim() || '7034944827';
          if (bankRow.bank_name) rows[0].company_bank_name = bankRow.bank_name;
          rows[0].company_bank_opex_name = bankRow.bank_opex_name || '';
          rows[0].company_bank_opex_account_idr = bankRow.bank_opex_account_idr || '';
          rows[0].company_bank_opex_account_usd = bankRow.bank_opex_account_usd || '';
        }
      } catch {
        rows[0].company_bank_account_idr = rows[0].company_bank_account || '7032278285';
        rows[0].company_bank_account_usd = '7034944827';
      }
      try {
        if (rows[0].insurer_name) {
          const [[insRow]] = await conn.query(
            'SELECT address FROM insurance_companies WHERE company_id = ? AND name = ? LIMIT 1',
            [companyId, rows[0].insurer_name]
          );
          if (insRow && insRow.address) rows[0].insurer_address = insRow.address;
        }
      } catch {}
    }
    if (rows.length === 0) {
      throw new AppError(404, 'ERR_NOT_FOUND', 'Debit/Credit Note not found.');
    }
    const note = rows[0];
    if (String(note.status || '').toUpperCase() === 'ROLLED_BACK') {
      throw new AppError(422, 'ERR_BILLING_NOTE_ROLLED_BACK', 'Cannot print a rolled-back Debit/Credit Note.');
    }
    if (note.note_type === 'CREDIT_NOTE') {
      note.total_amount = calculateCreditNoteDueToUs(note.brokerage_amount, note.wht_amount);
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
    const sigBundle = buildDocumentSignatureBundle({
      doc_type: note.note_type,
      doc_no: note.note_number,
      policy_no: note.policy_no,
      party_name: note.note_type === 'DEBIT_NOTE' ? note.client_name : note.insurer_name,
      currency_code: note.currency_code,
      total_amount: note.total_amount,
      doc_year: note.quotation_year || (note.inception_date ? String(note.inception_date).slice(0, 4) : new Date().getFullYear()),
      version_no: note.version_no || 1,
    });
    return {
      signature_security_code: sigBundle.security_code,
      signature_qr_data_url: sigBundle.qr_data_url,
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


async function initiateRenewalDraft(companyId, userId, { source_id = null, policy_no = null } = {}) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    let source = null;
    if (source_id) {
      const [rows] = await conn.query(
        "SELECT * FROM quotation_records WHERE company_id = ? AND id = ? AND transaction_type = 'QUOTATION' LIMIT 1",
        [companyId, Number(source_id)]
      );
      source = rows[0] || null;
    }
    if (!source && policy_no) {
      const [rows] = await conn.query(
        "SELECT * FROM quotation_records WHERE company_id = ? AND policy_no = ? AND transaction_type = 'QUOTATION' ORDER BY id DESC LIMIT 1",
        [companyId, String(policy_no).trim()]
      );
      source = rows[0] || null;
    }
    if (!source) {
      throw new AppError(404, 'ERR_NOT_FOUND', 'Source closed quotation untuk renewal tidak ditemukan.');
    }

    // Idempotent check: if an active renewal draft already exists for this source, return it
    try {
      const [existingDrafts] = await conn.query(
        'SELECT * FROM quotation_records WHERE company_id = ? AND is_active = 1 AND (renewal_source_id = ? OR renewal_source_reg_no = ?) ORDER BY id DESC LIMIT 1',
        [companyId, source.id, source.reg_no]
      );
      if (existingDrafts.length > 0) {
        await conn.commit();
        const ex = existingDrafts[0];
        return {
          ...ex,
          already_exists: true,
          vehicle_breakdown: safeParseJson(ex.vehicle_breakdown_json, []),
          coverage_breakdown: safeParseJson(ex.coverage_breakdown_json, []),
          installments: safeParseJson(ex.installments_json, []),
          insurers: safeParseJson(ex.insurers_json, []),
          premium_details: safeParseJson(ex.premium_details_json, {}),
          wording_clauses: safeParseJson(ex.wording_clauses_json, {}),
          attachments: safeParseJson(ex.attachments_json, []),
        };
      }
    } catch {}

    const [[cobRow]] = await conn.query('SELECT code FROM lines_of_business WHERE id = ?', [source.cob_id]);
    const [[subRow]] = await conn.query('SELECT code FROM sub_lines_of_business WHERE id = ?', [source.sub_cob_id]);

    const todayIso = new Date().toISOString().slice(0, 10);
    let newInception = todayIso;
    if (source.expiry_date) {
      const expIso = String(source.expiry_date).slice(0, 10);
      const m = expIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (m) {
        const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
        dt.setUTCDate(dt.getUTCDate() + 1);
        newInception = dt.toISOString().slice(0, 10);
      }
    }
    const incM = newInception.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const expDt = incM ? new Date(Date.UTC(Number(incM[1]) + 1, Number(incM[2]) - 1, Number(incM[3]))) : new Date();
    const newExpiry = expDt.toISOString().slice(0, 10);
    const newRegNo = await generateRegNo(conn, companyId, cobRow?.code, subRow?.code, todayIso);
    const newYear = String(newInception).slice(0, 4);

    const [insRes] = await conn.query(
      `INSERT INTO quotation_records
       (company_id, reg_no, quotation_year, type_ins, cob_id, sub_cob_id, endors, client_id, client_qq, address,
        marketing_id, agent_id, payment_type, accept_flag, inception_date, expiry_date, currency_code, rate_pct,
        policy_no, effective_date, wpc_client, quotation_late, closing_status, status, premium_amount, tsi_amount,
        rate_type, endors_nota, wpc_insurance, risk_type, vehicle_breakdown_json, coverage_breakdown_json,
        installments_json, co_insurance, insurers_json, premium_details_json, wording_clauses_json, attachments_json,
        renewal_source_id, renewal_source_reg_no, version_no, is_active, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)`,
      [
        companyId, newRegNo, newYear, source.type_ins || 'GI', source.cob_id, source.sub_cob_id, 'RENEWAL',
        source.client_id, source.client_qq, source.address, source.marketing_id, source.agent_id,
        source.payment_type || 'Direct', null, newInception, newExpiry, source.currency_code || 'IDR',
        source.rate_pct || 0, null, todayIso, null, '0 hari', 'Not Closed', 'Not Closed',
        source.premium_amount || 0, source.tsi_amount || 0, source.rate_type || 'Flat', null, null,
        source.risk_type || 'vehicle', source.vehicle_breakdown_json, source.coverage_breakdown_json,
        source.installments_json, source.co_insurance || 'No', source.insurers_json,
        source.premium_details_json, source.wording_clauses_json, source.attachments_json,
        source.id, source.reg_no, userId,
      ]
    );

    const [createdRows] = await conn.query('SELECT * FROM quotation_records WHERE id = ?', [insRes.insertId]);
    const created = createdRows[0];

    await recordAudit(conn, {
      companyId,
      userId,
      module: 'underwriting',
      action: 'INITIATE_RENEWAL_QUOTATION',
      entityType: 'quotation_records',
      entityId: insRes.insertId,
      transactionRef: newRegNo,
      beforeData: { source_id: source.id, source_reg_no: source.reg_no, source_policy_no: source.policy_no },
      afterData: { reg_no: newRegNo, status: 'Not Closed', renewal_source_id: source.id },
    });

    await conn.commit();
    return {
      ...created,
      already_exists: false,
      vehicle_breakdown: safeParseJson(created.vehicle_breakdown_json, []),
      coverage_breakdown: safeParseJson(created.coverage_breakdown_json, []),
      installments: safeParseJson(created.installments_json, []),
      insurers: safeParseJson(created.insurers_json, []),
      premium_details: safeParseJson(created.premium_details_json, {}),
      wording_clauses: safeParseJson(created.wording_clauses_json, {}),
      attachments: safeParseJson(created.attachments_json, []),
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = {
  calculateCreditNoteDueToUs,
  resolveDebitNoteDiscountAmount,
  splitCreditNoteByCoInsurance,
  validateQuotationRecordPayload,
  listQuotationRecords,
  createQuotationRecord,
  updateQuotationRecord,
  softDeleteQuotationRecord,
  restoreQuotationRecord,
  rollbackQuotationRecord,
  listQuotationBillingNotes,
  recordBillingNotePrint,
  initiateRenewalDraft,
};
