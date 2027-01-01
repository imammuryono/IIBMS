/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.07:
 * 1. Closed Quotation Read-Only Lock (Frontend + Backend):
 *    - Clicking Reg No on any Closed quotation (Queries Risk Register & globally) opens
 *      openQuotationFormHistoryModal(rec) (Read-Only). Editing requires Rollback first.
 *    - Backend updateQuotationRecord & softDeleteQuotationRecord reject direct edits/deletes
 *      on Closed quotations with ERR_QUOTATION_CLOSED_LOCKED.
 * 2. Renewal Schedule (< 90 days) button guard:
 *    - In Transactions -> Renewal Quotation -> Policies & Renewal Schedule, the Renewal button
 *      is active ONLY when Renewal Due < 90 days; otherwise disabled and non-clickable.
 * 3. Submit Renewal Quotation to Insurer -> Quotation List workflow:
 *    - Clicking Reg No (or Renewal) on Submit Renewal Quotation to Insurer calls
 *      POST /master/quotation-records/initiate-renewal to persist a Renewal draft linked via
 *      renewal_source_id, removes the source Reg No from Submit Renewal Quotation to Insurer,
 *      and opens the new draft in Transactions -> Registration Quotation (visible in Quotation List).
 * 4. Transactions -> Closed Quotation Dual Pie Charts + Filters + Metric Toggle:
 *    - Adds Year, Marketing, Agent filters + Policy Count / Gross Premium toggle below
 *      #closedQuotationTable with:
 *      (4.a) Class of Business (COB) Pie Chart
 *      (4.b) Client Segment Pie Chart (Corporate, Individual, Government, Others)
 * 5. Transactions -> Deleted Quotation (12 cols + Mandatory Reason + Read-Only Audit Modal):
 *    - Headers: No | Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Quotation Late | Status | Reason | Actions
 *    - Requires deletion reason modal before soft-delete; clicking Reg No opens Read-Only
 *      Form History with Audit Info (User Entry, User Update, Deleted By, Deleted At, Delete Reason).
 * 6. Transactions -> Rollback (11 cols with No before Reg No):
 *    - Headers: No | Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Quotation Late | Status | Actions
 */
const fs = require('node:fs');
const path = require('node:path');

const cwd = process.cwd();

function readNormalized(filePath) {
  if (!fs.existsSync(filePath)) {
    console.error('ERROR: File not found:', filePath);
    process.exit(1);
  }
  const original = fs.readFileSync(filePath, 'utf8');
  return {
    original,
    usesCrlf: original.includes('\r\n'),
    text: original.replace(/\r\n/g, '\n'),
  };
}

function writeWithBackup(filePath, original, usesCrlf, updatedText) {
  const backupPath = `${filePath}.bak.v207`;
  if (!fs.existsSync(backupPath)) {
    fs.writeFileSync(backupPath, original, 'utf8');
  }
  const finalContent = usesCrlf ? updatedText.replace(/\n/g, '\r\n') : updatedText;
  fs.writeFileSync(filePath, finalContent, 'utf8');
}

function replaceBetween(source, startMarker, endMarker, replacement, label) {
  const sIdx = source.indexOf(startMarker);
  if (sIdx === -1) {
    console.error(`ERROR: Could not find start anchor for [${label}]`);
    process.exit(1);
  }
  const eIdx = source.indexOf(endMarker, sIdx);
  if (eIdx === -1) {
    console.error(`ERROR: Could not find end anchor for [${label}]`);
    process.exit(1);
  }
  return source.slice(0, sIdx) + replacement + source.slice(eIdx);
}

// ============================================================================
// PART A: BACKEND — backend/modules/underwriting/quotation_slip.service.js
// ============================================================================
const qsPath = path.join(cwd, 'backend', 'modules', 'underwriting', 'quotation_slip.service.js');
{
  const { original, usesCrlf, text } = readNormalized(qsPath);
  let code = text;

  // A1. Enrich listQuotationRecords SELECT with customer_type, user_delete_name, has_renewal_draft
  if (!code.includes('AS user_delete_name')) {
    const oldSelectUser = 'u3.full_name AS user_close_name';
    const newSelectUser = `u3.full_name AS user_close_name,
            u4.full_name AS user_delete_name,
            c.customer_type AS client_type,
            m.name AS marketing_name,
            a.name AS agent_name,
            EXISTS(
              SELECT 1 FROM quotation_records qr_ren
              WHERE qr_ren.company_id = qr.company_id
                AND qr_ren.is_active = 1
                AND (qr_ren.renewal_source_id = qr.id OR (qr.reg_no IS NOT NULL AND qr_ren.renewal_source_reg_no = qr.reg_no))
            ) AS has_renewal_draft`;
    if (code.includes(oldSelectUser)) {
      code = code.replace(oldSelectUser, newSelectUser);
    }
    const oldJoinU3 = 'LEFT JOIN users u3 ON u3.id = qr.closed_by';
    const newJoinU3 = `LEFT JOIN users u3 ON u3.id = qr.closed_by
     LEFT JOIN users u4 ON u4.id = qr.deleted_by
     LEFT JOIN customers m ON m.id = qr.marketing_id
     LEFT JOIN customers a ON a.id = qr.agent_id`;
    if (code.includes(oldJoinU3)) {
      code = code.replace(oldJoinU3, newJoinU3);
    }
  }

  // A2. Lock updateQuotationRecord if existing record is already Closed
  if (!code.includes('ERR_QUOTATION_CLOSED_LOCKED')) {
    const updAnchor = `    const existing = rows[0];\n    const nextVersion = Number(existing.version_no || 1) + 1;`;
    const updReplacement = `    const existing = rows[0];
    if (existing.status === 'Closed' || existing.closing_status === 'Closed') {
      throw new AppError(422, 'ERR_QUOTATION_CLOSED_LOCKED', 'Quotation berstatus Closed bersifat read-only. Lakukan Rollback terlebih dahulu untuk mengubah data.');
    }
    const nextVersion = Number(existing.version_no || 1) + 1;`;
    if (code.includes(updAnchor)) {
      code = code.replace(updAnchor, updReplacement);
    } else {
      console.error('ERROR: Could not locate updateQuotationRecord existing check in quotation_slip.service.js');
      process.exit(1);
    }
  }

  // A3. Update softDeleteQuotationRecord to require reason, block Closed, and persist delete_reason
  if (!code.includes('ERR_DELETE_REASON_REQUIRED')) {
    const sdStart = code.indexOf('async function softDeleteQuotationRecord(');
    const sdEnd = code.indexOf('async function restoreQuotationRecord(', sdStart);
    if (sdStart === -1 || sdEnd === -1) {
      console.error('ERROR: Could not locate softDeleteQuotationRecord in quotation_slip.service.js');
      process.exit(1);
    }
    const newSoftDelete = `async function softDeleteQuotationRecord(companyId, userId, id, reason = '') {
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

`;
    code = code.slice(0, sdStart) + newSoftDelete + code.slice(sdEnd);
  }

  // A4. Add initiateRenewalDraft(companyId, userId, sourceId, sourcePolicyNo)
  if (!code.includes('async function initiateRenewalDraft(')) {
    const initRenewalFn = `
async function initiateRenewalDraft(companyId, userId, { source_id = null, policy_no = null } = {}) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    let source = null;
    if (source_id) {
      const [rows] = await conn.query(
        'SELECT * FROM quotation_records WHERE company_id = ? AND id = ? LIMIT 1',
        [companyId, Number(source_id)]
      );
      source = rows[0] || null;
    }
    if (!source && policy_no) {
      const [rows] = await conn.query(
        'SELECT * FROM quotation_records WHERE company_id = ? AND policy_no = ? ORDER BY id DESC LIMIT 1',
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
      const m = expIso.match(/^(\\d{4})-(\\d{2})-(\\d{2})$/);
      if (m) {
        const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
        dt.setUTCDate(dt.getUTCDate() + 1);
        newInception = dt.toISOString().slice(0, 10);
      }
    }
    const incM = newInception.match(/^(\\d{4})-(\\d{2})-(\\d{2})$/);
    const expDt = incM ? new Date(Date.UTC(Number(incM[1]) + 1, Number(incM[2]) - 1, Number(incM[3]))) : new Date();
    const newExpiry = expDt.toISOString().slice(0, 10);
    const newRegNo = await generateRegNo(conn, companyId, cobRow?.code, subRow?.code, todayIso);
    const newYear = String(newInception).slice(0, 4);

    const [insRes] = await conn.query(
      \`INSERT INTO quotation_records
       (company_id, reg_no, quotation_year, type_ins, cob_id, sub_cob_id, endors, client_id, client_qq, address,
        marketing_id, agent_id, payment_type, accept_flag, inception_date, expiry_date, currency_code, rate_pct,
        policy_no, effective_date, wpc_client, quotation_late, closing_status, status, premium_amount, tsi_amount,
        rate_type, endors_nota, wpc_insurance, risk_type, vehicle_breakdown_json, coverage_breakdown_json,
        installments_json, co_insurance, insurers_json, premium_details_json, wording_clauses_json, attachments_json,
        renewal_source_id, renewal_source_reg_no, version_no, is_active, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)\`,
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
`;
    const expAnchor = 'module.exports = {';
    const expIdx = code.lastIndexOf(expAnchor);
    if (expIdx === -1) {
      console.error('ERROR: Could not locate module.exports in quotation_slip.service.js');
      process.exit(1);
    }
    code = code.slice(0, expIdx) + initRenewalFn + '\n' + code.slice(expIdx);
    code = code.replace(
      'recordBillingNotePrint,\n};',
      'recordBillingNotePrint,\n  initiateRenewalDraft,\n};'
    );
  }

  writeWithBackup(qsPath, original, usesCrlf, code);
  console.log('SUCCESS: Updated backend/modules/underwriting/quotation_slip.service.js (v2.07)');
}

// ============================================================================
// PART B: BACKEND ROUTES — backend/modules/master/master.routes.js
// ============================================================================
const mrPath = path.join(cwd, 'backend', 'modules', 'master', 'master.routes.js');
{
  const { original, usesCrlf, text } = readNormalized(mrPath);
  let code = text;

  // B1. Pass req.body?.reason to softDeleteQuotationRecord
  code = code.replace(
    /quotationSlipService\.softDeleteQuotationRecord\(\s*req\.user\.company_id\s*,\s*req\.user\.id\s*,\s*req\.params\.id\s*\)/g,
    'quotationSlipService.softDeleteQuotationRecord(req.user.company_id, req.user.id, req.params.id, req.body?.reason)'
  );

  // B2. Add POST /quotation-records/initiate-renewal route
  if (!code.includes("'/quotation-records/initiate-renewal'")) {
    const routeAnchor = "router.patch('/quotation-records/:id/soft-delete'";
    const newRoute = `router.post('/quotation-records/initiate-renewal', requirePermission('uw.create'), async (req, res, next) => {
  try {
    const data = await quotationSlipService.initiateRenewalDraft(req.user.company_id, req.user.id, req.body || {});
    return res.status(data.already_exists ? 200 : 201).json({
      success: true,
      message: data.already_exists ? 'Existing renewal draft loaded.' : 'Renewal draft quotation created.',
      data,
    });
  } catch (err) { return next(err); }
});
`;
    if (code.includes(routeAnchor)) {
      code = code.replace(routeAnchor, newRoute + routeAnchor);
    } else {
      console.error('ERROR: Could not locate /quotation-records/:id/soft-delete route in master.routes.js');
      process.exit(1);
    }
  }

  writeWithBackup(mrPath, original, usesCrlf, code);
  console.log('SUCCESS: Updated backend/modules/master/master.routes.js (v2.07)');
}

// ============================================================================
// PART C: FRONTEND — frontend/js/app.js
// ============================================================================
const appPath = path.join(cwd, 'frontend', 'js', 'app.js');
{
  const { original, usesCrlf, text } = readNormalized(appPath);
  let code = text;

  // C1. Insert shared v2.07 helpers (Closed Quotation analytics, Client Segment classifier,
  //     Delete Reason modal, and Renewal <90d guard) right before renderTxnRenewalQuotationView
  if (!code.includes('function normalizeClientSegmentCategory(')) {
    const v207Helpers = `let closedChartYearFilter = '';
let closedChartMarketingFilter = '';
let closedChartAgentFilter = '';
let closedChartMetricMode = 'COUNT';

function isClosedQuotationLocked(rec) {
  if (!rec) return false;
  return String(rec.status || '').trim().toLowerCase() === 'closed'
    || String(rec.closing_status || '').trim().toLowerCase() === 'closed';
}

function isRenewalActionEnabled(dueDays) {
  return dueDays !== null && dueDays !== undefined && !Number.isNaN(Number(dueDays)) && Number(dueDays) < 90;
}

function normalizeClientSegmentCategory(clientTypeRaw, clientNameRaw = '') {
  const raw = String(clientTypeRaw || '').trim().toUpperCase();
  if (raw.includes('GOV') || raw.includes('PEMERINTAH') || raw.includes('INSTANSI') || raw.includes('BUMN')) return 'Government';
  if (raw.includes('INDIV') || raw.includes('PERSON') || raw.includes('PRIBADI')) return 'Individual';
  if (raw.includes('CORP') || raw.includes('COMPANY') || raw.includes('BADAN') || raw.includes('PT') || raw.includes('CV')) return 'Corporate';

  const nm = String(clientNameRaw || '').trim().toUpperCase();
  if (/\\b(KEMENTERIAN|PEMDA|PEMKOT|PEMKAB|DINAS|BADAN|INSTANSI|GOVERNMENT|MINISTRY|BUMN)\\b/.test(nm)) return 'Government';
  if (/^(PT\\.?|CV\\.?|UD\\.?|FIRMA|YAYASAN|KOPERASI|BANK|PERUM|PD\\.?)\\s+/.test(nm)) return 'Corporate';
  if (raw === '' && nm) return 'Others';
  return 'Others';
}

function buildClosedQuotationChartStats(records = [], customersMaster = [], filters = {}) {
  const { year = '', marketing = '', agent = '', metric = 'COUNT' } = filters;
  const custById = new Map();
  (Array.isArray(customersMaster) ? customersMaster : []).forEach((c) => {
    if (c && c.id !== undefined && c.id !== null) custById.set(String(c.id), c);
  });

  const filtered = (Array.isArray(records) ? records : []).filter((r) => {
    const recYear = String(r.inception_date || r.effective_date || r.created_at || '').slice(0, 4);
    const mktName = String(r.marketing_name || custById.get(String(r.marketing_id))?.name || '').trim();
    const agtName = String(r.agent_name || custById.get(String(r.agent_id))?.name || '').trim();
    if (year && recYear !== String(year)) return false;
    if (marketing && mktName !== String(marketing)) return false;
    if (agent && agtName !== String(agent)) return false;
    return true;
  });

  const cobMap = new Map();
  const segMap = new Map([
    ['Corporate', { label: 'Corporate', count: 0, premium: 0 }],
    ['Individual', { label: 'Individual', count: 0, premium: 0 }],
    ['Government', { label: 'Government', count: 0, premium: 0 }],
    ['Others', { label: 'Others', count: 0, premium: 0 }],
  ]);

  filtered.forEach((r) => {
    const pd = r.premium_details || {};
    const grossPrem = Number(pd.gross_premium ?? r.premium_amount ?? r.gross_premium ?? 0) || 0;
    const cobLabel = String(r.cob_name || r.cob_code || r.lob_name || r.lob_code || 'Other COB').trim() || 'Other COB';
    if (!cobMap.has(cobLabel)) cobMap.set(cobLabel, { label: cobLabel, count: 0, premium: 0 });
    const cobEntry = cobMap.get(cobLabel);
    cobEntry.count += 1;
    cobEntry.premium += grossPrem;

    const cust = custById.get(String(r.client_id));
    const segKey = normalizeClientSegmentCategory(r.client_type || cust?.customer_type || cust?.type, r.client_name || r.customer_name || '');
    const segEntry = segMap.get(segKey) || segMap.get('Others');
    segEntry.count += 1;
    segEntry.premium += grossPrem;
  });

  const valueKey = metric === 'PREMIUM' ? 'premium' : 'count';
  const cobSeries = Array.from(cobMap.values()).sort((a, b) => b[valueKey] - a[valueKey]);
  const segmentSeries = Array.from(segMap.values());

  return {
    filteredCount: filtered.length,
    totalPremium: filtered.reduce((acc, r) => acc + (Number((r.premium_details || {}).gross_premium ?? r.premium_amount ?? r.gross_premium ?? 0) || 0), 0),
    cobSeries,
    segmentSeries,
  };
}

function renderClosedQuotationPieSvg(series = [], metric = 'COUNT', palette = null) {
  const colors = palette || ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4', '#ec4899', '#64748b'];
  const valueKey = metric === 'PREMIUM' ? 'premium' : 'count';
  const nonZero = series.filter((s) => Number(s[valueKey] || 0) > 0);
  const total = nonZero.reduce((acc, s) => acc + Number(s[valueKey] || 0), 0);

  if (total <= 0) {
    return \`<div class="flex flex-col items-center justify-center py-8 text-xs text-slate-400">
      <div class="w-32 h-32 rounded-full border-8 border-slate-100 flex items-center justify-center mb-2">No Data</div>
      <span>No closed quotation data for selected filters.</span>
    </div>\`;
  }

  let cumulative = 0;
  const radius = 56;
  const cx = 72;
  const cy = 72;
  const slices = nonZero.map((item, idx) => {
    const val = Number(item[valueKey] || 0);
    const pct = val / total;
    const startAngle = cumulative * 2 * Math.PI - Math.PI / 2;
    cumulative += pct;
    const endAngle = cumulative * 2 * Math.PI - Math.PI / 2;
    const color = colors[idx % colors.length];
    if (pct >= 0.9999) {
      return \`<circle cx="\${cx}" cy="\${cy}" r="\${radius}" fill="\${color}"><title>\${escapeHtml(item.label)}: 100%</title></circle>\`;
    }
    const x1 = cx + radius * Math.cos(startAngle);
    const y1 = cy + radius * Math.sin(startAngle);
    const x2 = cx + radius * Math.cos(endAngle);
    const y2 = cy + radius * Math.sin(endAngle);
    const largeArc = pct > 0.5 ? 1 : 0;
    return \`<path d="M \${cx} \${cy} L \${x1.toFixed(2)} \${y1.toFixed(2)} A \${radius} \${radius} 0 \${largeArc} 1 \${x2.toFixed(2)} \${y2.toFixed(2)} Z" fill="\${color}" stroke="#ffffff" stroke-width="1.5"><title>\${escapeHtml(item.label)}: \${(pct * 100).toFixed(1)}%</title></path>\`;
  }).join('');

  const legendHtml = series.map((item, idx) => {
    const val = Number(item[valueKey] || 0);
    const pct = total > 0 ? ((val / total) * 100).toFixed(1) : '0.0';
    const color = colors[idx % colors.length];
    const displayVal = metric === 'PREMIUM' ? formatCurrency(val, 'IDR') : \`\${val} policy\${val === 1 ? '' : 's'}\`;
    return \`
      <div class="flex items-center justify-between gap-2 text-xs py-1 border-b border-slate-100 last:border-b-0">
        <div class="flex items-center gap-2 min-w-0">
          <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:\${color};"></span>
          <span class="text-slate-700 font-medium truncate" title="\${escapeHtml(item.label)}">\${escapeHtml(item.label)}</span>
        </div>
        <div class="flex items-center gap-2 shrink-0 font-mono text-[11px]">
          <span class="text-slate-600">\${escapeHtml(displayVal)}</span>
          <span class="font-bold text-slate-800 w-12 text-right">\${pct}%</span>
        </div>
      </div>
    \`;
  }).join('');

  return \`
    <div class="flex flex-col sm:flex-row items-center gap-5">
      <svg viewBox="0 0 144 144" class="w-36 h-36 shrink-0" role="img" aria-label="Closed Quotation Pie Chart">
        \${slices}
        <circle cx="\${cx}" cy="\${cy}" r="26" fill="#ffffff"></circle>
        <text x="\${cx}" y="\${cy + 4}" text-anchor="middle" font-size="11" font-weight="700" fill="#1e293b">\${metric === 'PREMIUM' ? 'PREM' : total}</text>
      </svg>
      <div class="flex-1 w-full max-h-44 overflow-y-auto pr-1">
        \${legendHtml}
      </div>
    </div>
  \`;
}

function openDeleteQuotationReasonModal(quotId, regNoLabel, onDeletedCallback) {
  const modal = document.getElementById('modal-container');
  if (!modal) return;
  modal.innerHTML = \`
    <div class="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
      <div class="bg-white rounded-xl max-w-md w-full shadow-2xl overflow-hidden">
        <div class="px-5 py-3.5 bg-red-700 text-white flex justify-between items-center">
          <h3 class="text-sm font-bold"><i class="fas fa-trash-alt mr-2"></i>Delete Quotation — Mandatory Reason</h3>
          <button type="button" id="btnCloseDelReasonX" class="text-white/80 hover:text-white text-xl font-bold leading-none">&times;</button>
        </div>
        <div class="p-5 space-y-3">
          <p class="text-xs text-slate-600">Quotation <strong class="font-mono text-slate-800">\${escapeHtml(regNoLabel || '#' + quotId)}</strong> akan dipindahkan ke <strong>Transactions — Deleted Quotation</strong>. Wajib masukkan alasan penghapusan untuk jejak audit:</p>
          <div>
            <label class="form-label" for="deleteQuotationReasonInput">Reason for Deletion *</label>
            <textarea id="deleteQuotationReasonInput" rows="3" class="form-input text-xs w-full" placeholder="Contoh: Salah input data tertanggung / dibatalkan oleh nasabah..."></textarea>
            <p id="deleteQuotationReasonErr" class="hidden text-[11px] text-red-600 mt-1">Alasan penghapusan wajib diisi.</p>
          </div>
        </div>
        <div class="px-5 py-3 bg-slate-50 border-t flex justify-end gap-2">
          <button type="button" id="btnCancelDelReason" class="px-3.5 py-1.5 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-100 rounded-lg">Cancel</button>
          <button type="button" id="btnConfirmDelReason" class="px-3.5 py-1.5 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-lg"><i class="fas fa-trash mr-1"></i>Confirm Delete</button>
        </div>
      </div>
    </div>
  \`;
  const closeModal = () => { modal.innerHTML = ''; };
  document.getElementById('btnCloseDelReasonX').onclick = closeModal;
  document.getElementById('btnCancelDelReason').onclick = closeModal;
  document.getElementById('btnConfirmDelReason').onclick = async () => {
    const reasonVal = String(document.getElementById('deleteQuotationReasonInput')?.value || '').trim();
    const errEl = document.getElementById('deleteQuotationReasonErr');
    if (!reasonVal) {
      if (errEl) errEl.classList.remove('hidden');
      return;
    }
    try {
      await apiRequest(\`/master/quotation-records/\${quotId}/soft-delete\`, {
        method: 'PATCH',
        body: JSON.stringify({ reason: reasonVal }),
      });
      closeModal();
      showToast('Quotation deleted with audit reason recorded.');
      if (typeof onDeletedCallback === 'function') await onDeletedCallback();
    } catch (err) {
      showToast(\`[\${err.code}] \${err.message}\`, 'error');
    }
  };
}

`;
    const anchorHelpers = 'function calculateRenewalDueDays(';
    if (!code.includes(anchorHelpers)) {
      console.error('ERROR: Could not locate calculateRenewalDueDays anchor in frontend/js/app.js');
      process.exit(1);
    }
    code = code.replace(anchorHelpers, v207Helpers + anchorHelpers);
  }

  // C2. Enhance openQuotationFormHistoryModal to also display Deleted By / Deleted At / Delete Reason in Audit Info
  if (!code.includes('Delete Reason') && code.includes('function openQuotationFormHistoryModal(rec) {')) {
    const histStart = code.indexOf('function openQuotationFormHistoryModal(rec) {');
    const histEnd = code.indexOf('async function renderTxnQueriesView(container) {', histStart);
    if (histStart !== -1 && histEnd !== -1) {
      let histBlock = code.slice(histStart, histEnd);
      const auditMarker = `User Close`;
      if (histBlock.includes(auditMarker)) {
        histBlock = histBlock.replace(
          /(roField\('User Close',[\s\S]*?\)\})/,
          `$1
            \${Number(rec.is_active) === 0 ? \`
              \${roField('Deleted By', rec.user_delete_name || rec.deleted_by || '-')}
              \${roField('Deleted At', rec.deleted_at ? String(rec.deleted_at).slice(0, 19).replace('T', ' ') : '-')}
              \${roField('Delete Reason', rec.delete_reason || '-')}
            \` : ''}`
        );
        code = code.slice(0, histStart) + histBlock + code.slice(histEnd);
      }
    }
  }

  // C3. Requirement 1 — Queries Risk Register: clicking Reg No on Closed quotation opens Read-Only History Modal
  {
    const qStart = code.indexOf('async function renderTxnQueriesView(container) {');
    const qEnd = code.indexOf('// ==================== QUOTATION MANAGEMENT', qStart);
    if (qStart === -1 || qEnd === -1) {
      console.error('ERROR: Could not locate renderTxnQueriesView boundaries.');
      process.exit(1);
    }
    let qBlock = code.slice(qStart, qEnd);

    if (!qBlock.includes('if (isClosedQuotationLocked(rec))')) {
      const clickHookRe = /(document\.querySelectorAll\('\.btn-edit-query-reg'\)\.forEach\(\(btn\)\s*=>\s*\{\s*btn\.onclick\s*=\s*(?:async\s*)?\(\)\s*=>\s*\{)/;
      if (clickHookRe.test(qBlock)) {
        qBlock = qBlock.replace(
          clickHookRe,
          `$1
      const rec = allQuotRecords.find((x) => String(x.id) === String(btn.dataset.editQueryReg));
      if (isClosedQuotationLocked(rec)) {
        openQuotationFormHistoryModal(rec);
        return;
      }`
        );
      } else {
        console.error('ERROR: Could not locate .btn-edit-query-reg click handler in renderTxnQueriesView.');
        process.exit(1);
      }
    }
    code = code.slice(0, qStart) + qBlock + code.slice(qEnd);
  }

  // C4. Global Read-Only Guard in loadQuotationRecordIntoForm + Mandatory Delete Reason in Registration Quotation
  {
    const regStart = code.indexOf('async function renderTxnRegistrationQuotationView(container) {');
    const regEnd = code.indexOf('async function renderTxnRenewalQuotationView(container) {', regStart);
    if (regStart !== -1 && regEnd !== -1) {
      let regBlock = code.slice(regStart, regEnd);

      // Guard loadQuotationRecordIntoForm against Closed records
      const loadFnAnchor = 'const loadQuotationRecordIntoForm = (item, openSlipAfter = false) => {';
      if (regBlock.includes(loadFnAnchor) && !regBlock.includes('if (isClosedQuotationLocked(item))')) {
        regBlock = regBlock.replace(
          loadFnAnchor,
          `${loadFnAnchor}
    if (isClosedQuotationLocked(item)) {
      showToast('Quotation berstatus Closed bersifat Read-Only. Gunakan menu Transactions — Rollback terlebih dahulu untuk mengubah data.', 'error');
      openQuotationFormHistoryModal(item);
      return;
    }`
        );
      }

      // Wire mandatory Delete Reason modal for toolbar delete button
      const oldToolbarDel = `    try {
      await apiRequest(\`/master/quotation-records/\${editId}/soft-delete\`, { method: 'PATCH' });
      showToast('Quotation soft-deleted successfully.');
      await renderTxnRegistrationQuotationView(container);
    } catch (err) {
      showToast(\`[\${err.code}] \${err.message}\`, 'error');
    }`;
      const newToolbarDel = `    const regNoLbl = document.getElementById('regNo')?.value || '';
    openDeleteQuotationReasonModal(editId, regNoLbl, async () => {
      await renderTxnRegistrationQuotationView(container);
    });`;
      if (regBlock.includes(oldToolbarDel)) {
        regBlock = regBlock.replace(oldToolbarDel, newToolbarDel);
      }

      // Wire mandatory Delete Reason modal for Quotation List row Delete button
      const oldRowDelRe = /await apiRequest\(`\/master\/quotation-records\/\$\{btn\.dataset\.delQuot\}\/soft-delete`,\s*\{\s*method:\s*'PATCH'\s*\}\);[\s\S]*?await renderTxnRegistrationQuotationView\(container\);/;
      if (oldRowDelRe.test(regBlock) && !regBlock.includes('openDeleteQuotationReasonModal(btn.dataset.delQuot')) {
        regBlock = regBlock.replace(
          oldRowDelRe,
          `const delRec = rows.find((r) => String(r.id) === String(btn.dataset.delQuot));
      openDeleteQuotationReasonModal(btn.dataset.delQuot, delRec?.reg_no || '', async () => {
        await renderTxnRegistrationQuotationView(container);
      });`
        );
      }

      code = code.slice(0, regStart) + regBlock + code.slice(regEnd);
    }
  }

  // C5. Requirements 2 & 3 — Renewal Quotation:
  //     - Exclude policies that already have an initiated renewal draft (has_renewal_draft) from Submit Renewal Quotation to Insurer
  //     - Make Reg No clickable in Submit Renewal Quotation to Insurer -> calls POST /master/quotation-records/initiate-renewal -> opens Registration Quotation
  //     - Disable Renewal button on Policies & Renewal Schedule when Renewal Due >= 90 days
  {
    const renStart = code.indexOf('async function renderTxnRenewalQuotationView(container) {');
    const renEnd = code.indexOf('async function renderTxnEndorsementView(container) {', renStart);
    if (renStart === -1 || renEnd === -1) {
      console.error('ERROR: Could not locate renderTxnRenewalQuotationView boundaries.');
      process.exit(1);
    }
    let renBlock = code.slice(renStart, renEnd);

    // Carry has_renewal_draft into renewalPolicyMap
    if (!renBlock.includes('has_renewal_draft:')) {
      renBlock = renBlock.replace(
        'source_quotation: rec,',
        'source_quotation: rec,\n      has_renewal_draft: Boolean(Number(rec.has_renewal_draft || 0)),'
      );
    }

    // Filter out already-initiated renewals from v206SubmitRows
    if (!renBlock.includes('!pol.has_renewal_draft')) {
      renBlock = renBlock.replace(
        'const filteredPlacementCandidates = v206SubmitRows.filter(',
        'const v207ActiveSubmitRows = v206SubmitRows.filter((pol) => !pol.has_renewal_draft);\n  const filteredPlacementCandidates = v207ActiveSubmitRows.filter('
      );
      renBlock = renBlock.replace(/\bv206SubmitRows\.length\b/g, 'v207ActiveSubmitRows.length');
    }

    // Make Reg No clickable in top table (Submit Renewal Quotation to Insurer)
    const oldTopRegTd = `<td class="px-4 py-2.5 font-mono font-bold text-blue-900 whitespace-nowrap">\${escapeHtml(pol.reg_no || '-')}</td>`;
    const newTopRegTd = `<td class="px-4 py-2.5 font-mono font-bold text-blue-900 whitespace-nowrap">
                    <button type="button" data-renewal-policy="\${escapeHtml(pol.policy_number)}" data-renewal-source-id="\${escapeHtml(pol.source_quotation_id || '')}" data-renewal-expiry="\${escapeHtml(expDisplay)}" class="btn-renewal-policy text-blue-800 hover:underline font-mono font-bold" title="Initiate Renewal Quotation Draft">
                      \${escapeHtml(pol.reg_no || '-')}
                    </button>
                  </td>`;
    if (renBlock.includes(oldTopRegTd)) {
      renBlock = renBlock.replace(oldTopRegTd, newTopRegTd);
    }

    // Requirement 2: Disable Renewal button in Policies & Renewal Schedule if Renewal Due >= 90 days
    const oldSchedBtnTd = `<td class="px-4 py-3 text-xs whitespace-nowrap">
                  <button type="button" data-renewal-policy="\${escapeHtml(pol.policy_number)}" data-renewal-source-id="\${escapeHtml(pol.source_quotation_id || '')}" data-renewal-expiry="\${escapeHtml(expDisplay)}" class="btn-renewal-policy text-blue-700 hover:underline font-semibold">
                    <i class="fas fa-sync-alt mr-1"></i>Renewal
                  </button>
                </td>`;
    const newSchedBtnTd = `<td class="px-4 py-3 text-xs whitespace-nowrap">
                  \${isRenewalActionEnabled(dueDays) ? \`
                    <button type="button" data-renewal-policy="\${escapeHtml(pol.policy_number)}" data-renewal-source-id="\${escapeHtml(pol.source_quotation_id || '')}" data-renewal-expiry="\${escapeHtml(expDisplay)}" class="btn-renewal-policy text-blue-700 hover:underline font-semibold">
                      <i class="fas fa-sync-alt mr-1"></i>Renewal
                    </button>
                  \` : \`
                    <button type="button" disabled title="Renewal available when Renewal Due < 90 days" class="text-slate-400 cursor-not-allowed font-semibold opacity-60">
                      <i class="fas fa-sync-alt mr-1"></i>Renewal
                    </button>
                  \`}
                </td>`;
    if (renBlock.includes(oldSchedBtnTd)) {
      renBlock = renBlock.replace(oldSchedBtnTd, newSchedBtnTd);
    } else if (!renBlock.includes('isRenewalActionEnabled(dueDays)')) {
      console.error('ERROR: Could not locate Renewal button cell in Policies & Renewal Schedule.');
      process.exit(1);
    }

    // Wire .btn-renewal-policy click to initiate persisted renewal draft via API -> open Registration Quotation
    if (!renBlock.includes('/master/quotation-records/initiate-renewal')) {
      const renBtnBindRe = /document\.querySelectorAll\('\.btn-renewal-policy'\)\.forEach\(\(btn\)\s*=>\s*\{[\s\S]*?\}\);/;
      const newRenBtnBind = `document.querySelectorAll('.btn-renewal-policy').forEach((btn) => {
    btn.onclick = async () => {
      const srcId = btn.dataset.renewalSourceId || '';
      const polNo = btn.dataset.renewalPolicy || '';
      try {
        const res = await apiRequest('/master/quotation-records/initiate-renewal', {
          method: 'POST',
          body: JSON.stringify({ source_id: srcId ? Number(srcId) : null, policy_no: polNo || null }),
        });
        const draft = res.data;
        if (draft && draft.id) {
          window.__pendingEditQuotationId = draft.id;
          showToast(\`Renewal draft (\${draft.reg_no}) moved to Quotation List.\`);
          if (typeof navigateToView === 'function') {
            navigateToView('txn_registration_quotation');
          } else {
            await renderTxnRegistrationQuotationView(container);
          }
          return;
        }
      } catch (err) {
        showToast(\`[\${err.code || 'ERR'}] \${err.message || 'Failed to initiate renewal draft.'}\`, 'error');
      }
    };
  });`;
      if (renBtnBindRe.test(renBlock)) {
        renBlock = renBlock.replace(renBtnBindRe, newRenBtnBind);
      }
    }

    code = code.slice(0, renStart) + renBlock + code.slice(renEnd);
  }

  // C6. Requirement 4 — Closed Quotation Dual Pie Charts + Year/Marketing/Agent Filters + Policy Count/Gross Premium Toggle
  {
    const clStart = code.indexOf('async function renderTxnClosedQuotationView(container) {');
    const clEnd = code.indexOf('async function renderTxnDeletedQuotationView(container) {', clStart);
    if (clStart === -1 || clEnd === -1) {
      console.error('ERROR: Could not locate renderTxnClosedQuotationView boundaries.');
      process.exit(1);
    }
    let clBlock = code.slice(clStart, clEnd);

    if (!clBlock.includes('id="closedQuotationAnalyticsSection"')) {
      const pagEndMarker = `<div id="closedQuotationPagination"`;
      const pagIdx = clBlock.indexOf(pagEndMarker);
      if (pagIdx === -1) {
        console.error('ERROR: Could not locate #closedQuotationPagination in renderTxnClosedQuotationView.');
        process.exit(1);
      }
      // Find the closing `</div>\n  `;` of container.innerHTML after #closedQuotationPagination
      const closeHtmlIdx = clBlock.indexOf('`;', pagIdx);
      if (closeHtmlIdx === -1) {
        console.error('ERROR: Could not locate end of container.innerHTML in renderTxnClosedQuotationView.');
        process.exit(1);
      }

      // Compute chart options & initial chart stats right before container.innerHTML =
      const htmlAssignMarker = '  container.innerHTML = `';
      const analyticsPrep = `  const customersMasterForCharts = Array.isArray(lookups?.customers) ? lookups.customers : [];
  const closedChartYears = Array.from(new Set(
    closedQuotRecords
      .map((r) => String(r.inception_date || r.effective_date || r.created_at || '').slice(0, 4))
      .filter((y) => /^\\d{4}$/.test(y))
  )).sort((a, b) => Number(b) - Number(a));
  const closedChartMarketingOpts = Array.from(new Set(
    closedQuotRecords
      .map((r) => String(r.marketing_name || customersMasterForCharts.find((c) => String(c.id) === String(r.marketing_id))?.name || '').trim())
      .filter(Boolean)
  )).sort();
  const closedChartAgentOpts = Array.from(new Set(
    closedQuotRecords
      .map((r) => String(r.agent_name || customersMasterForCharts.find((c) => String(c.id) === String(r.agent_id))?.name || '').trim())
      .filter(Boolean)
  )).sort();
  const closedChartStats = buildClosedQuotationChartStats(closedQuotRecords, customersMasterForCharts, {
    year: closedChartYearFilter,
    marketing: closedChartMarketingFilter,
    agent: closedChartAgentFilter,
    metric: closedChartMetricMode,
  });

`;
      if (clBlock.includes(htmlAssignMarker)) {
        clBlock = clBlock.replace(htmlAssignMarker, analyticsPrep + htmlAssignMarker);
      }

      // Recompute closeHtmlIdx after insertion
      const newCloseHtmlIdx = clBlock.indexOf('`;', clBlock.indexOf(pagEndMarker));
      const analyticsHtml = `
    <div id="closedQuotationAnalyticsSection" class="bg-white rounded-xl shadow p-6 mt-6">
      <div class="flex flex-wrap justify-between items-center gap-3 mb-5 pb-3 border-b border-slate-100">
        <div>
          <h3 class="text-base font-bold text-gray-800"><i class="fas fa-chart-pie text-blue-600 mr-2"></i>Closed Quotation Distribution Analytics</h3>
          <p class="text-xs text-slate-500">Closed policies summary: <strong>\${closedChartStats.filteredCount}</strong> policies | Total Gross Premium: <strong class="font-mono">\${formatCurrency(closedChartStats.totalPremium, 'IDR')}</strong></p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <div class="inline-flex rounded-lg border border-slate-200 overflow-hidden text-xs font-semibold" role="group" aria-label="Chart Metric Toggle">
            <button type="button" id="closedChartMetricCount" class="px-3 py-1.5 \${closedChartMetricMode === 'COUNT' ? 'bg-blue-700 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}">Policy Count</button>
            <button type="button" id="closedChartMetricPremium" class="px-3 py-1.5 \${closedChartMetricMode === 'PREMIUM' ? 'bg-blue-700 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}">Gross Premium</button>
          </div>
          <select id="closedChartYearSelect" class="form-input py-1.5 text-xs w-28">
            <option value="">All Years</option>
            \${closedChartYears.map((y) => \`<option value="\${y}" \${String(closedChartYearFilter) === String(y) ? 'selected' : ''}>\${y}</option>\`).join('')}
          </select>
          <select id="closedChartMarketingSelect" class="form-input py-1.5 text-xs w-40">
            <option value="">All Marketing</option>
            \${closedChartMarketingOpts.map((m) => \`<option value="\${escapeHtml(m)}" \${closedChartMarketingFilter === m ? 'selected' : ''}>\${escapeHtml(m)}</option>\`).join('')}
          </select>
          <select id="closedChartAgentSelect" class="form-input py-1.5 text-xs w-40">
            <option value="">All Agents</option>
            \${closedChartAgentOpts.map((a) => \`<option value="\${escapeHtml(a)}" \${closedChartAgentFilter === a ? 'selected' : ''}>\${escapeHtml(a)}</option>\`).join('')}
          </select>
        </div>
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div class="border border-slate-200 rounded-lg p-4">
          <h4 class="text-xs font-bold uppercase tracking-wide text-slate-700 mb-3"><i class="fas fa-layer-group text-blue-600 mr-1.5"></i>COB (Class of Business) Comparison</h4>
          <div id="closedChartCobContainer">\${renderClosedQuotationPieSvg(closedChartStats.cobSeries, closedChartMetricMode)}</div>
        </div>
        <div class="border border-slate-200 rounded-lg p-4">
          <h4 class="text-xs font-bold uppercase tracking-wide text-slate-700 mb-3"><i class="fas fa-building text-emerald-600 mr-1.5"></i>Client Type Comparison (Corporate / Individual / Government / Others)</h4>
          <div id="closedChartClientSegmentContainer">\${renderClosedQuotationPieSvg(closedChartStats.segmentSeries, closedChartMetricMode, ['#1d4ed8', '#059669', '#d97706', '#64748b'])}</div>
        </div>
      </div>
    </div>
  `;
      clBlock = clBlock.slice(0, newCloseHtmlIdx) + analyticsHtml + clBlock.slice(newCloseHtmlIdx);

      // Attach filter & toggle event listeners at the end of renderTxnClosedQuotationView
      const lastBrace = clBlock.lastIndexOf('}');
      const analyticsListeners = `
  document.getElementById('closedChartYearSelect')?.addEventListener('change', (e) => {
    closedChartYearFilter = e.target.value;
    renderTxnClosedQuotationView(container);
  });
  document.getElementById('closedChartMarketingSelect')?.addEventListener('change', (e) => {
    closedChartMarketingFilter = e.target.value;
    renderTxnClosedQuotationView(container);
  });
  document.getElementById('closedChartAgentSelect')?.addEventListener('change', (e) => {
    closedChartAgentFilter = e.target.value;
    renderTxnClosedQuotationView(container);
  });
  document.getElementById('closedChartMetricCount')?.addEventListener('click', () => {
    closedChartMetricMode = 'COUNT';
    renderTxnClosedQuotationView(container);
  });
  document.getElementById('closedChartMetricPremium')?.addEventListener('click', () => {
    closedChartMetricMode = 'PREMIUM';
    renderTxnClosedQuotationView(container);
  });
`;
      clBlock = clBlock.slice(0, lastBrace) + analyticsListeners + clBlock.slice(lastBrace);
    }

    code = code.slice(0, clStart) + clBlock + code.slice(clEnd);
  }

  // C7. Requirement 5 — Transactions -> Deleted Quotation (12 cols: No + Reason + clickable Reg No Read-Only Audit Modal)
  {
    const delStart = code.indexOf('async function renderTxnDeletedQuotationView(container) {');
    const delEnd = code.indexOf('async function renderTxnRollbackView(container) {', delStart);
    if (delStart === -1 || delEnd === -1) {
      console.error('ERROR: Could not locate renderTxnDeletedQuotationView boundaries.');
      process.exit(1);
    }
    let delBlock = code.slice(delStart, delEnd);

    const newDeletedQuotTable = `<table class="min-w-full divide-y divide-gray-200 text-sm" id="deletedQuotationTable">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap w-12">No</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Reg No</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Policy No.</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Client</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">QQ Name</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">COB</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Inception date</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Expiry date</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Quotation Late</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Status</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Reason</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200">
            \${pageRows.length === 0 ? \`<tr><td colspan="12" class="px-4 py-6 text-center text-gray-400 text-xs">No deleted quotations found.</td></tr>\` : pageRows.map((q, idx) => {
              const rowNo = (typeof deletedQuotationPage !== 'undefined' ? (deletedQuotationPage - 1) * 10 : 0) + idx + 1;
              const qqVal = String(q.client_qq || '').trim() || '-';
              const cobVal = q.cob_name || q.cob_code || '-';
              const incVal = q.inception_date ? String(q.inception_date).slice(0, 10) : '-';
              const expVal = (q.expiry_date || q.conversion_to) ? String(q.expiry_date || q.conversion_to).slice(0, 10) : '-';
              const lateVal = q.created_at ? computeQuotationAgeText(q.created_at, 'Deleted', q.deleted_at || q.closed_at) : '-';
              const reasonVal = String(q.delete_reason || '').trim() || '-';
              return \`
              <tr class="hover:bg-slate-50">
                <td class="px-4 py-3 text-xs text-slate-500 tabular-nums">\${rowNo}</td>
                <td class="px-4 py-3 font-mono text-xs font-bold text-blue-900 whitespace-nowrap">
                  <button type="button" data-deleted-reg-id="\${q.id}" class="btn-deleted-reg-history text-blue-800 hover:text-blue-600 hover:underline font-mono font-bold" title="View Deleted Quotation Form & Audit Info (Read-Only)">
                    \${escapeHtml(q.reg_no || '-')}
                  </button>
                </td>
                <td class="px-4 py-3 font-mono text-xs font-semibold text-emerald-800 whitespace-nowrap">\${escapeHtml(q.policy_no || '-')}</td>
                <td class="px-4 py-3 text-xs font-semibold text-slate-800">\${escapeHtml(q.client_name || q.customer_name || '-')}</td>
                <td class="px-4 py-3 text-xs text-slate-700">\${escapeHtml(qqVal)}</td>
                <td class="px-4 py-3 text-xs text-slate-700">\${escapeHtml(cobVal)}</td>
                <td class="px-4 py-3 font-mono text-xs whitespace-nowrap">\${escapeHtml(incVal)}</td>
                <td class="px-4 py-3 font-mono text-xs whitespace-nowrap">\${escapeHtml(expVal)}</td>
                <td class="px-4 py-3 font-mono text-xs text-amber-800 font-semibold whitespace-nowrap">\${escapeHtml(lateVal)}</td>
                <td class="px-4 py-3">\${renderStatusBadge('DELETED')}</td>
                <td class="px-4 py-3 text-xs text-slate-700 max-w-xs break-words">\${escapeHtml(reasonVal)}</td>
                <td class="px-4 py-3 whitespace-nowrap">
                  <button type="button" data-restore-quotation="\${q.id}" class="btn-restore-deleted-quotation px-3 py-1.5 rounded-md border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-700 hover:bg-emerald-100">
                    <i class="fas fa-undo mr-1"></i>Restore
                  </button>
                </td>
              </tr>
              \`;
            }).join('')}
          </tbody>
        </table>`;

    delBlock = replaceBetween(
      delBlock,
      '<table class="min-w-full divide-y divide-gray-200 text-sm"',
      '\n      </div>\n      <div id="deletedQuotationPagination"',
      newDeletedQuotTable,
      'Table 5: Transactions — Deleted Quotation'
    );

    if (!delBlock.includes('.btn-deleted-reg-history')) {
      const lastBrace = delBlock.lastIndexOf('}');
      const delHistoryHook = `
  document.querySelectorAll('.btn-deleted-reg-history').forEach((btn) => {
    btn.onclick = () => {
      const rec = pageRows.find((x) => String(x.id) === String(btn.dataset.deletedRegId));
      if (rec) openQuotationFormHistoryModal(rec);
    };
  });
`;
      delBlock = delBlock.slice(0, lastBrace) + delHistoryHook + delBlock.slice(lastBrace);
    }

    code = code.slice(0, delStart) + delBlock + code.slice(delEnd);
  }

  // C8. Requirement 6 — Transactions -> Rollback (11 cols with No before Reg No)
  {
    const rbStart = code.indexOf('async function renderTxnRollbackView(container) {');
    const rbEnd = code.indexOf('async function renderTxnInvoiceView(container) {', rbStart);
    if (rbStart === -1 || rbEnd === -1) {
      console.error('ERROR: Could not locate renderTxnRollbackView boundaries.');
      process.exit(1);
    }
    let rbBlock = code.slice(rbStart, rbEnd);

    if (!rbBlock.includes('id="rollbackQuotationTable"')) {
      // Locate the first table in renderTxnRollbackView (closed quotations eligible for rollback)
      const firstTblStart = rbBlock.indexOf('<table ');
      const firstTblEnd = rbBlock.indexOf('</table>', firstTblStart);
      if (firstTblStart !== -1 && firstTblEnd !== -1 && rbBlock.slice(firstTblStart, firstTblEnd).includes('btn-rollback-quot')) {
        const oldRbTbl = rbBlock.slice(firstTblStart, firstTblEnd + 8);
        // Detect array variable mapped in the rollback table (e.g. closedQuots / closedRows)
        const arrMatch = oldRbTbl.match(/\$\{([a-zA-Z_$][\w$]*)\.length\s*===\s*0/);
        const arrVar = arrMatch ? arrMatch[1] : 'closedQuots';
        const btnAttrMatch = oldRbTbl.match(/data-rollback-quot="([^"]+)"/);
        const btnIdExpr = btnAttrMatch ? btnAttrMatch[1] : '${q.id}';
        const btnRegMatch = oldRbTbl.match(/data-rollback-reg="([^"]+)"/);
        const btnRegAttr = btnRegMatch ? ` data-rollback-reg="${btnRegMatch[1]}"` : ' data-rollback-reg="${escapeHtml(q.reg_no || \'\')}"';

        const newRbTbl = `<table id="rollbackQuotationTable" class="min-w-full divide-y divide-gray-200 text-sm">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap w-12">No</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Reg No</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Policy No.</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Client</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">QQ Name</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">COB</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Inception date</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Expiry date</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Quotation Late</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Status</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200">
            \${${arrVar}.length === 0 ? \`<tr><td colspan="11" class="px-4 py-6 text-center text-gray-400 text-xs">No closed quotations available for rollback.</td></tr>\` : ${arrVar}.map((q, idx) => {
              const qqVal = String(q.client_qq || '').trim() || '-';
              const cobVal = q.cob_name || q.cob_code || '-';
              const incVal = q.inception_date ? String(q.inception_date).slice(0, 10) : '-';
              const expVal = (q.expiry_date || q.conversion_to) ? String(q.expiry_date || q.conversion_to).slice(0, 10) : '-';
              const lateVal = q.created_at ? computeQuotationAgeText(q.created_at, q.status || 'Closed', q.closed_at) : '-';
              return \`
              <tr class="hover:bg-slate-50">
                <td class="px-4 py-3 text-xs text-slate-500 tabular-nums">\${idx + 1}</td>
                <td class="px-4 py-3 font-mono text-xs font-bold text-blue-900 whitespace-nowrap">
                  <button type="button" data-rb-reg-id="\${q.id}" class="btn-rb-reg-history text-blue-800 hover:underline font-mono font-bold" title="View Closed Quotation History (Read-Only)">
                    \${escapeHtml(q.reg_no || '-')}
                  </button>
                </td>
                <td class="px-4 py-3 font-mono text-xs font-semibold text-emerald-800 whitespace-nowrap">\${escapeHtml(q.policy_no || '-')}</td>
                <td class="px-4 py-3 text-xs font-semibold text-slate-800">\${escapeHtml(q.client_name || '-')}</td>
                <td class="px-4 py-3 text-xs text-slate-700">\${escapeHtml(qqVal)}</td>
                <td class="px-4 py-3 text-xs text-slate-700">\${escapeHtml(cobVal)}</td>
                <td class="px-4 py-3 font-mono text-xs whitespace-nowrap">\${escapeHtml(incVal)}</td>
                <td class="px-4 py-3 font-mono text-xs whitespace-nowrap">\${escapeHtml(expVal)}</td>
                <td class="px-4 py-3 font-mono text-xs text-amber-800 font-semibold whitespace-nowrap">\${escapeHtml(lateVal)}</td>
                <td class="px-4 py-3">\${renderStatusBadge(q.status || 'Closed')}</td>
                <td class="px-4 py-3 whitespace-nowrap">
                  <button type="button" data-rollback-quot="${btnIdExpr}"${btnRegAttr} class="btn-rollback-quot px-3 py-1.5 rounded-md border border-amber-200 bg-amber-50 text-xs font-semibold text-amber-800 hover:bg-amber-100">
                    <i class="fas fa-undo-alt mr-1"></i>Rollback
                  </button>
                </td>
              </tr>
              \`;
            }).join('')}
          </tbody>
        </table>`;

        rbBlock = rbBlock.slice(0, firstTblStart) + newRbTbl + rbBlock.slice(firstTblEnd + 8);

        // Bind read-only click on Reg No in Rollback table too
        const rbLastBrace = rbBlock.lastIndexOf('}');
        const rbHistHook = `
  document.querySelectorAll('.btn-rb-reg-history').forEach((btn) => {
    btn.onclick = () => {
      const rec = ${arrVar}.find((x) => String(x.id) === String(btn.dataset.rbRegId));
      if (rec) openQuotationFormHistoryModal(rec);
    };
  });
`;
        rbBlock = rbBlock.slice(0, rbLastBrace) + rbHistHook + rbBlock.slice(rbLastBrace);
      }
    }

    code = code.slice(0, rbStart) + rbBlock + code.slice(rbEnd);
  }

  writeWithBackup(appPath, original, usesCrlf, code);
  console.log(`SUCCESS: Updated frontend/js/app.js for v2.07 (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v207).`);
}
