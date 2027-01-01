-- MIGRATION 031: ADDITIVE ACQUISITION COST FIELDS ON QUOTATION_RECORDS (v1.89)
SET NAMES utf8mb4;
SET @db_name = DATABASE();

SET @sql_commission_scheme = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE quotation_records ADD COLUMN commission_scheme_id BIGINT UNSIGNED NULL',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'quotation_records' AND COLUMN_NAME = 'commission_scheme_id'
);
PREPARE stmt_commission_scheme FROM @sql_commission_scheme; EXECUTE stmt_commission_scheme; DEALLOCATE PREPARE stmt_commission_scheme;

SET @sql_acquisition_pct = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE quotation_records ADD COLUMN acquisition_cost_pct DECIMAL(10,4) NULL DEFAULT NULL',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'quotation_records' AND COLUMN_NAME = 'acquisition_cost_pct'
);
PREPARE stmt_acquisition_pct FROM @sql_acquisition_pct; EXECUTE stmt_acquisition_pct; DEALLOCATE PREPARE stmt_acquisition_pct;

SET @sql_acquisition_amount = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE quotation_records ADD COLUMN acquisition_cost_amount DECIMAL(18,2) NULL DEFAULT NULL',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'quotation_records' AND COLUMN_NAME = 'acquisition_cost_amount'
);
PREPARE stmt_acquisition_amount FROM @sql_acquisition_amount; EXECUTE stmt_acquisition_amount; DEALLOCATE PREPARE stmt_acquisition_amount;

SET @sql_acquisition_override = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE quotation_records ADD COLUMN acquisition_cost_is_override TINYINT(1) NOT NULL DEFAULT 0',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'quotation_records' AND COLUMN_NAME = 'acquisition_cost_is_override'
);
PREPARE stmt_acquisition_override FROM @sql_acquisition_override; EXECUTE stmt_acquisition_override; DEALLOCATE PREPARE stmt_acquisition_override;
