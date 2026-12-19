/**
 * Helper filter & pengurutan tabel Policies & Renewal Schedule (Renewal Schedule)
 * Menu: Transactions -> Renewal Quotation & Placement
 * Aturan:
 * 1. Hanya menampilkan polis berstatus Closed (status === 'Closed' atau closing_status === 'Closed', dan is_active !== 0).
 * 2. Diurutkan dari periode jatuh tempo paling dekat / overdue di paling atas (ascending expiry/due date).
 * 3. Baris tanpa tanggal jatuh tempo diletakkan di paling bawah.
 */
function resolvePolicyDueDate(row = {}) {
  const candidates = [
    row.expiry_date,
    row.conversion_to,
    row.end_date,
    row.due_date,
    row.period_end,
  ];
  for (const val of candidates) {
    if (!val) continue;
    const raw = String(val).trim();
    if (!raw || raw === '-' || raw === 'null' || raw === 'undefined') continue;
    const isoMatch = raw.match(/^(\d{4}-\d{2}-\d{2})/);
    const dt = new Date(isoMatch ? `${isoMatch[1]}T00:00:00` : raw);
    if (!Number.isNaN(dt.getTime())) return dt;
  }
  return null;
}

function isClosedPolicyRecord(row = {}) {
  if (row.is_active === 0 || row.is_active === '0' || row.is_active === false) return false;
  const statusVal = String(row.status || '').trim().toLowerCase();
  const closingVal = String(row.closing_status || '').trim().toLowerCase();
  return statusVal === 'closed' || statusVal === 'active' || closingVal === 'closed';
}

function getRenewalPlacementCandidates(rows = [], referenceDate = new Date(), thresholdDays = 45) {
  const refDay = new Date(referenceDate);
  refDay.setHours(0, 0, 0, 0);
  return filterAndSortRenewalSchedule(rows, refDay).filter((row) =>
    row.days_until_due !== null && row.days_until_due < thresholdDays
  );
}

function getRenewalScheduleRows(rows = [], referenceDate = new Date(), thresholdDays = 45) {
  const refDay = new Date(referenceDate);
  refDay.setHours(0, 0, 0, 0);
  return filterAndSortRenewalSchedule(rows, refDay).filter((row) =>
    row.days_until_due === null || row.days_until_due >= thresholdDays
  );
}

function isLapsedRenewal(row = {}) {
  return row.days_until_due !== null
    && row.days_until_due !== undefined
    && Number(row.days_until_due) < 1;
}

function filterAndSortRenewalSchedule(rows = [], referenceDate = new Date()) {
  const list = Array.isArray(rows) ? rows : [];
  const closedRows = list.filter(isClosedPolicyRecord);

  const refDay = new Date(referenceDate);
  refDay.setHours(0, 0, 0, 0);
  const msPerDay = 24 * 60 * 60 * 1000;

  return closedRows
    .map((row) => {
      const dueDate = resolvePolicyDueDate(row);
      const dueMs = dueDate ? dueDate.getTime() : Number.POSITIVE_INFINITY;
      const daysUntilDue = dueDate ? Math.round((dueMs - refDay.getTime()) / msPerDay) : null;
      return { row, dueMs, daysUntilDue };
    })
    .sort((a, b) => a.dueMs - b.dueMs)
    .map(({ row, daysUntilDue }) => ({
      ...row,
      days_until_due: daysUntilDue,
      is_overdue: daysUntilDue !== null && daysUntilDue < 0,
    }));
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    resolvePolicyDueDate,
    isClosedPolicyRecord,
    getRenewalPlacementCandidates,
    getRenewalScheduleRows,
    isLapsedRenewal,
    filterAndSortRenewalSchedule,
  };
}
