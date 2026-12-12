const pool = require('../../config/database');

async function recordAudit(connOrPool, {
  companyId, userId, module, action, entityType, entityId = null,
  transactionRef = null, beforeData = null, afterData = null, ipAddress = null, userAgent = null
}) {
  const executor = connOrPool || pool;
  await executor.query(
    `INSERT INTO audit_logs
     (company_id, user_id, module, action, entity_type, entity_id, transaction_ref, before_data, after_data, ip_address, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      companyId, userId, module, action, entityType, entityId, transactionRef,
      beforeData ? JSON.stringify(beforeData) : null,
      afterData ? JSON.stringify(afterData) : null,
      ipAddress, userAgent
    ]
  );
}

module.exports = { recordAudit };
