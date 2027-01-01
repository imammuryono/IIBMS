-- MIGRATION 030: ADD DELETE REASON & RENEWAL SOURCE TRACKING ON QUOTATION_RECORDS (IDEMPOTENT)
SET NAMES utf8mb4;

SET @col_delete_reason := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotation_records' AND COLUMN_NAME = 'delete_reason'
);
SET @sql_delete_reason := IF(
  @col_delete_reason = 0,
  'ALTER TABLE quotation_records ADD COLUMN delete_reason VARCHAR(500) NULL AFTER deleted_by',
  'SELECT 1'
);
PREPARE stmt_dr FROM @sql_delete_reason;
EXECUTE stmt_dr;
DEALLOCATE PREPARE stmt_dr;

SET @col_renewal_src_id := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotation_records' AND COLUMN_NAME = 'renewal_source_id'
);
SET @sql_renewal_src_id := IF(
  @col_renewal_src_id = 0,
  'ALTER TABLE quotation_records ADD COLUMN renewal_source_id BIGINT UNSIGNED NULL AFTER delete_reason',
  'SELECT 1'
);
PREPARE stmt_rsi FROM @sql_renewal_src_id;
EXECUTE stmt_rsi;
DEALLOCATE PREPARE stmt_rsi;

SET @col_renewal_src_reg := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotation_records' AND COLUMN_NAME = 'renewal_source_reg_no'
);
SET @sql_renewal_src_reg := IF(
  @col_renewal_src_reg = 0,
  'ALTER TABLE quotation_records ADD COLUMN renewal_source_reg_no VARCHAR(80) NULL AFTER renewal_source_id',
  'SELECT 1'
);
PREPARE stmt_rsr FROM @sql_renewal_src_reg;
EXECUTE stmt_rsr;
DEALLOCATE PREPARE stmt_rsr;
