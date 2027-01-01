SET NAMES utf8mb4;

SET @has_transaction_type := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'quotation_records'
    AND COLUMN_NAME = 'transaction_type'
);
SET @sql_transaction_type := IF(
  @has_transaction_type = 0,
  "ALTER TABLE quotation_records ADD COLUMN transaction_type VARCHAR(30) NOT NULL DEFAULT 'QUOTATION'",
  'SELECT 1'
);
PREPARE stmt_transaction_type FROM @sql_transaction_type;
EXECUTE stmt_transaction_type;
DEALLOCATE PREPARE stmt_transaction_type;

SET @has_endorsement_id := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'quotation_records'
    AND COLUMN_NAME = 'endorsement_id'
);
SET @sql_endorsement_id := IF(
  @has_endorsement_id = 0,
  'ALTER TABLE quotation_records ADD COLUMN endorsement_id BIGINT UNSIGNED NULL',
  'SELECT 1'
);
PREPARE stmt_endorsement_id FROM @sql_endorsement_id;
EXECUTE stmt_endorsement_id;
DEALLOCATE PREPARE stmt_endorsement_id;

SET @has_endorsement_unique := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'quotation_records'
    AND INDEX_NAME = 'uq_quotation_record_endorsement'
);
SET @sql_endorsement_unique := IF(
  @has_endorsement_unique = 0,
  'ALTER TABLE quotation_records ADD UNIQUE KEY uq_quotation_record_endorsement (company_id, endorsement_id)',
  'SELECT 1'
);
PREPARE stmt_endorsement_unique FROM @sql_endorsement_unique;
EXECUTE stmt_endorsement_unique;
DEALLOCATE PREPARE stmt_endorsement_unique;

SET @has_endorsement_status_index := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'quotation_records'
    AND INDEX_NAME = 'idx_quotation_records_type_status'
);
SET @sql_endorsement_status_index := IF(
  @has_endorsement_status_index = 0,
  'ALTER TABLE quotation_records ADD KEY idx_quotation_records_type_status (company_id, transaction_type, is_active, status)',
  'SELECT 1'
);
PREPARE stmt_endorsement_status_index FROM @sql_endorsement_status_index;
EXECUTE stmt_endorsement_status_index;
DEALLOCATE PREPARE stmt_endorsement_status_index;

SET @has_endorsement_fk := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE()
    AND TABLE_NAME = 'quotation_records'
    AND CONSTRAINT_NAME = 'fk_quotation_records_endorsement'
);
SET @sql_endorsement_fk := IF(
  @has_endorsement_fk = 0,
  'ALTER TABLE quotation_records ADD CONSTRAINT fk_quotation_records_endorsement FOREIGN KEY (endorsement_id) REFERENCES policy_endorsements(id)',
  'SELECT 1'
);
PREPARE stmt_endorsement_fk FROM @sql_endorsement_fk;
EXECUTE stmt_endorsement_fk;
DEALLOCATE PREPARE stmt_endorsement_fk;
