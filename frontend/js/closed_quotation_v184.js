/**
 * Helper konsolidasi & deduplikasi daftar polis berstatus Closed
 * Menu: Transactions -> Closed Quotation
 * Aturan:
 * 1. Mengambil semua record aktif berstatus Closed (status === 'Closed' atau closing_status === 'Closed', is_active !== 0).
 * 2. Menggabungkan quotation_records (status_filter=CLOSED) dan legacy policies secara deduplicated berdasarkan nomor polis.
 * 3. Mempertahankan field tampilan (Policy No., Insured + QQ, LoB name, Gross Premium, Currency, Status).
 */
function isClosedQuotationRecord(row = {}) {
  if (!row || typeof row !== 'object') return false;
  if (row.is_active === 0 || row.is_active === '0' || row.is_active === false) return false;
  const statusVal = String(row.status || '').trim().toLowerCase();
  const closingVal = String(row.closing_status || '').trim().toLowerCase();
  return statusVal === 'closed' || closingVal === 'closed';
}

function formatClosedInsuredDisplay(nameVal, qqVal) {
  const baseName = String(nameVal || '-').trim() || '-';
  const qq = String(qqVal || '').trim();
  return qq && qq !== '-' ? `${baseName} QQ ${qq}` : baseName;
}

function resolveClosedGrossPremium(rec = {}) {
  const pd = rec.premium_details && typeof rec.premium_details === 'object'
    ? rec.premium_details
    : {};
  if (pd.gross_premium !== undefined && pd.gross_premium !== null && String(pd.gross_premium).trim() !== '') {
    const n = Number(pd.gross_premium);
    if (Number.isFinite(n)) return n;
  }
  const fallback = Number(rec.premium_amount ?? rec.gross_premium ?? 0);
  return Number.isFinite(fallback) ? fallback : 0;
}

function buildClosedQuotationRows(closedQuotRecords = [], legacyPolicies = []) {
  const quotList = Array.isArray(closedQuotRecords) ? closedQuotRecords : [];
  const polList = Array.isArray(legacyPolicies) ? legacyPolicies : [];
  const map = new Map();

  for (const rec of quotList) {
    if (!isClosedQuotationRecord(rec)) continue;
    const polNo = String(rec.policy_no || rec.policy_number || rec.reg_no || '').trim();
    if (!polNo || polNo === '-') continue;
    const key = polNo.toUpperCase();
    const pd = rec.premium_details && typeof rec.premium_details === 'object'
      ? rec.premium_details
      : {};
    map.set(key, {
      id: rec.id,
      reg_no: rec.reg_no || '-',
      policy_no: polNo,
      client_name: formatClosedInsuredDisplay(rec.client_name || rec.customer_name, rec.client_qq),
      lob_name: rec.cob_name || rec.cob_code || rec.lob_name || rec.lob_code || '-',
      inception_date: rec.inception_date || null,
      expiry_date: rec.expiry_date || rec.conversion_to || null,
      currency_code: String(rec.currency_code || 'IDR').trim().toUpperCase(),
      tsi_amount: Number(rec.tsi_amount ?? pd.sum_insured ?? 0),
      gross_premium: resolveClosedGrossPremium(rec),
      discount_pct: Number(pd.discount_pct ?? 0),
      status: 'Closed',
      source: 'quotation_records',
    });
  }

  for (const pol of polList) {
    const polNo = String(pol.policy_number || pol.policy_no || '').trim();
    if (!polNo || polNo === '-') continue;
    const statusVal = String(pol.status || '').trim().toLowerCase();
    const isClosedLegacy = statusVal === 'closed' || statusVal === 'active';
    if (!isClosedLegacy) continue;
    const key = polNo.toUpperCase();
    if (!map.has(key)) {
      map.set(key, {
        id: pol.id,
        reg_no: pol.reg_no || '-',
        policy_no: polNo,
        client_name: formatClosedInsuredDisplay(pol.customer_name || pol.client_name, pol.client_qq),
        lob_name: pol.lob_name || pol.lob_code || '-',
        inception_date: pol.inception_date || null,
        expiry_date: pol.expiry_date || pol.end_date || null,
        currency_code: String(pol.currency_code || 'IDR').trim().toUpperCase(),
        tsi_amount: Number(pol.sum_insured ?? 0),
        gross_premium: resolveClosedGrossPremium(pol),
        discount_pct: 0,
        status: pol.status === 'Closed' ? 'Closed' : (pol.status || 'Closed'),
        source: 'policies',
      });
    }
  }

  return Array.from(map.values());
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    isClosedQuotationRecord,
    formatClosedInsuredDisplay,
    resolveClosedGrossPremium,
    buildClosedQuotationRows,
  };
}
