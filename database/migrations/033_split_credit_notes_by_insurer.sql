-- MIGRATION 033: SUPPORT ONE CREDIT NOTE PER CO-INSURER
SET NAMES utf8mb4;
SET @db_name = DATABASE();

SET @sql_qbn_insurer_id = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE quotation_billing_notes ADD COLUMN insurer_id BIGINT UNSIGNED NULL AFTER client_id',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'quotation_billing_notes' AND COLUMN_NAME = 'insurer_id'
);
PREPARE stmt_qbn_iid FROM @sql_qbn_insurer_id; EXECUTE stmt_qbn_iid; DEALLOCATE PREPARE stmt_qbn_iid;

SET @sql_qbn_share = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE quotation_billing_notes ADD COLUMN share_percentage DECIMAL(10,4) NULL AFTER insurer_name',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'quotation_billing_notes' AND COLUMN_NAME = 'share_percentage'
);
PREPARE stmt_qbn_share FROM @sql_qbn_share; EXECUTE stmt_qbn_share; DEALLOCATE PREPARE stmt_qbn_share;

SET @sql_qbn_unique = (
  SELECT IF(COUNT(*) > 0,
    'ALTER TABLE quotation_billing_notes DROP INDEX uq_qbn_quot_type',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'quotation_billing_notes' AND INDEX_NAME = 'uq_qbn_quot_type'
);
PREPARE stmt_qbn_uq FROM @sql_qbn_unique; EXECUTE stmt_qbn_uq; DEALLOCATE PREPARE stmt_qbn_uq;

SET @sql_qbn_quote_idx = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE quotation_billing_notes ADD INDEX idx_qbn_quote_type (company_id, quotation_record_id, note_type)',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'quotation_billing_notes' AND INDEX_NAME = 'idx_qbn_quote_type'
);
PREPARE stmt_qbn_idx FROM @sql_qbn_quote_idx; EXECUTE stmt_qbn_idx; DEALLOCATE PREPARE stmt_qbn_idx;
