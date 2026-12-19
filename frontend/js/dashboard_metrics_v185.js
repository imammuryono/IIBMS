/**
 * Helper kalkulator metrik Dashboard IIBMS (v1.85)
 * Aturan:
 * 1. Total Policies: jumlah quotation aktif (is_active !== 0) berstatus Closed (status === 'Closed' atau closing_status === 'Closed').
 * 2. Active Clients: jumlah semua quotation aktif (is_active !== 0).
 * 3. Pending Quotations: jumlah quotation aktif (is_active !== 0) berstatus Not Closed.
 * 4. Renewals Due: jumlah renewal jatuh tempo < 45 hari termasuk yang berstatus Lapse (atau overdue).
 * 5. Sub-label Renewals Due: 'within 45 days'.
 */
const RENEWAL_DUE_WINDOW_DAYS = 45;
const RENEWAL_DUE_LABEL = 'within 45 days';

function isActiveQuotationRecord(row = {}) {
  if (!row || typeof row !== 'object') return false;
  return row.is_active !== 0 && row.is_active !== '0' && row.is_active !== false;
}

function isClosedQuotationRecord(row = {}) {
  if (!isActiveQuotationRecord(row)) return false;
  const statusVal = String(row.status || '').trim().toLowerCase();
  const closingVal = String(row.closing_status || '').trim().toLowerCase();
  return statusVal === 'closed' || closingVal === 'closed';
}

function isNotClosedQuotationRecord(row = {}) {
  if (!isActiveQuotationRecord(row)) return false;
  if (isClosedQuotationRecord(row)) return false;
  const statusVal = String(row.status || '').trim().toLowerCase();
  return statusVal === '' || statusVal === 'not closed' || statusVal === 'open' || statusVal === 're open' || statusVal === 'reopen';
}

function resolveExpiryDate(row = {}) {
  const candidates = [row.expiry_date, row.conversion_to, row.end_date, row.due_date];
  for (const val of candidates) {
    if (!val) continue;
    const raw = String(val).trim();
    if (!raw || raw === '-' || raw === 'null' || raw === 'undefined') continue;
    const m = raw.match(/^(\d{4}-\d{2}-\d{2})/);
    const dt = new Date(m ? `${m[1]}T00:00:00` : raw);
    if (!Number.isNaN(dt.getTime())) return dt;
  }
  return null;
}

function isRenewalDueWithin45OrLapse(row = {}, referenceDate = new Date()) {
  if (!isActiveQuotationRecord(row)) return false;
  const statusVal = String(row.status || row.renewal_status || '').trim().toLowerCase();
  if (statusVal === 'lapse' || statusVal === 'lapsed') return true;

  const dueDate = resolveExpiryDate(row);
  if (!dueDate) return false;

  const refDay = new Date(referenceDate);
  refDay.setHours(0, 0, 0, 0);
  const msPerDay = 24 * 60 * 60 * 1000;
  const daysUntilDue = Math.round((dueDate.getTime() - refDay.getTime()) / msPerDay);
  return daysUntilDue < RENEWAL_DUE_WINDOW_DAYS;
}

function computeDashboardMetrics(quotations = [], renewals = [], referenceDate = new Date()) {
  const qList = Array.isArray(quotations) ? quotations : [];
  const rList = Array.isArray(renewals) ? renewals : [];

  const activeQuotations = qList.filter(isActiveQuotationRecord);
  const closedQuotations = activeQuotations.filter(isClosedQuotationRecord);
  const pendingQuotations = activeQuotations.filter(isNotClosedQuotationRecord);

  const renewalSource = rList.length > 0 ? rList : closedQuotations;
  const renewalsDue = renewalSource.filter((row) => isRenewalDueWithin45OrLapse(row, referenceDate));

  return {
    totalPolicies: closedQuotations.length,
    activeClients: activeQuotations.length,
    pendingQuotations: pendingQuotations.length,
    renewalsDue: renewalsDue.length,
    renewalsDueLabel: RENEWAL_DUE_LABEL,
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    RENEWAL_DUE_WINDOW_DAYS,
    RENEWAL_DUE_LABEL,
    isActiveQuotationRecord,
    isClosedQuotationRecord,
    isNotClosedQuotationRecord,
    isRenewalDueWithin45OrLapse,
    computeDashboardMetrics,
  };
}
