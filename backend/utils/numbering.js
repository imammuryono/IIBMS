const TABLE_SEQ_MAP = {
  CUSTOMER: { table: 'customers', col: 'customer_code' },
  INSURER: { table: 'insurance_companies', col: 'insurer_code' },
  RISK_MOTOR: { table: 'risks', col: 'risk_number' },
  RISK_PROP: { table: 'risks', col: 'risk_number' },
  QUOTATION: { table: 'quotations', col: 'quotation_number' },
  PLACEMENT: { table: 'placements', col: 'placement_number' },
  ENDORSEMENT: { table: 'policy_endorsements', col: 'endorsement_number' },
  DEBIT_NOTE: { table: 'debit_credit_notes', col: 'note_number' },
  CREDIT_NOTE: { table: 'debit_credit_notes', col: 'note_number' },
  LOB: { table: 'lines_of_business', col: 'code' },
};

async function getMaxExistingSequence(conn, companyId, docCode, prefix, periodKey) {
  const meta = TABLE_SEQ_MAP[docCode];
  if (!meta) return 0;
  const pattern = `${prefix}-${periodKey}-%`;
  const [rows] = await conn.query(
    `SELECT MAX(CAST(SUBSTRING_INDEX(${meta.col}, '-', -1) AS UNSIGNED)) AS max_seq
     FROM ${meta.table}
     WHERE company_id = ? AND ${meta.col} LIKE ?`,
    [companyId, pattern]
  );
  return Number(rows[0]?.max_seq || 0);
}

async function generateDocumentNumber(conn, companyId, docCode, prefix) {
  const now = new Date();
  const yyyy = String(now.getFullYear());
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const periodKey = `${yyyy}${mm}`;

  const [rows] = await conn.query(
    'SELECT id, last_number, padding_length FROM document_sequences WHERE company_id = ? AND doc_code = ? AND period_key = ? FOR UPDATE',
    [companyId, docCode, periodKey]
  );

  const existingMax = await getMaxExistingSequence(conn, companyId, docCode, prefix, periodKey);
  let nextNum = 1;
  let padLen = 4;

  if (rows.length === 0) {
    nextNum = existingMax + 1;
    await conn.query(
      'INSERT INTO document_sequences (company_id, doc_code, period_key, prefix, last_number, padding_length) VALUES (?, ?, ?, ?, ?, 4)',
      [companyId, docCode, periodKey, prefix, nextNum]
    );
  } else {
    nextNum = Math.max(Number(rows[0].last_number), existingMax) + 1;
    padLen = Number(rows[0].padding_length) || 4;
    await conn.query(
      'UPDATE document_sequences SET last_number = ? WHERE id = ?',
      [nextNum, rows[0].id]
    );
  }

  const seqStr = String(nextNum).padStart(padLen, '0');
  return `${prefix}-${periodKey}-${seqStr}`;
}

module.exports = { generateDocumentNumber };
