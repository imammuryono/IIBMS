-- MIGRATION 027: EXTEND QUOTATION_BILLING_NOTES WITH PRINT TRACKING (REPRINT) & ROLLBACK METADATA
SET NAMES utf8mb4;
SET @db_name = DATABASE();

SET @sql_print_cnt = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE quotation_billing_notes ADD COLUMN print_count INT UNSIGNED NOT NULL DEFAULT 0 AFTER version_no',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'quotation_billing_notes' AND COLUMN_NAME = 'print_count'
);
PREPARE stmt_pc FROM @sql_print_cnt; EXECUTE stmt_pc; DEALLOCATE PREPARE stmt_pc;

SET @sql_last_pa = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE quotation_billing_notes ADD COLUMN last_printed_at TIMESTAMP NULL AFTER print_count',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'quotation_billing_notes' AND COLUMN_NAME = 'last_printed_at'
);
PREPARE stmt_lpa FROM @sql_last_pa; EXECUTE stmt_lpa; DEALLOCATE PREPARE stmt_lpa;

SET @sql_last_pb = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE quotation_billing_notes ADD COLUMN last_printed_by BIGINT UNSIGNED NULL AFTER last_printed_at',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'quotation_billing_notes' AND COLUMN_NAME = 'last_printed_by'
);
PREPARE stmt_lpb FROM @sql_last_pb; EXECUTE stmt_lpb; DEALLOCATE PREPARE stmt_lpb;

SET @sql_rb_at = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE quotation_billing_notes ADD COLUMN rolled_back_at TIMESTAMP NULL AFTER last_printed_by',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'quotation_billing_notes' AND COLUMN_NAME = 'rolled_back_at'
);
PREPARE stmt_rba FROM @sql_rb_at; EXECUTE stmt_rba; DEALLOCATE PREPARE stmt_rba;

SET @sql_rb_by = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE quotation_billing_notes ADD COLUMN rolled_back_by BIGINT UNSIGNED NULL AFTER rolled_back_at',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'quotation_billing_notes' AND COLUMN_NAME = 'rolled_back_by'
);
PREPARE stmt_rbb FROM @sql_rb_by; EXECUTE stmt_rbb; DEALLOCATE PREPARE stmt_rbb;

SET @sql_rb_rsn = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE quotation_billing_notes ADD COLUMN rollback_reason VARCHAR(255) NULL AFTER rolled_back_by',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'quotation_billing_notes' AND COLUMN_NAME = 'rollback_reason'
);
PREPARE stmt_rbr FROM @sql_rb_rsn; EXECUTE stmt_rbr; DEALLOCATE PREPARE stmt_rbr;
