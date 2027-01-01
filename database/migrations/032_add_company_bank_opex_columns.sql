-- MIGRATION 032: ADD BANK OPEX (NAME, IDR, USD) COLUMNS ON COMPANIES FOR CN PRINTOUT (IDEMPOTENT)
SET NAMES utf8mb4;

SET @col_opex_name := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'companies' AND COLUMN_NAME = 'bank_opex_name'
);
SET @sql_opex_name := IF(
  @col_opex_name = 0,
  'ALTER TABLE companies ADD COLUMN bank_opex_name VARCHAR(150) NULL AFTER bank_account_usd',
  'SELECT 1'
);
PREPARE stmt_on FROM @sql_opex_name;
EXECUTE stmt_on;
DEALLOCATE PREPARE stmt_on;

SET @col_opex_idr := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'companies' AND COLUMN_NAME = 'bank_opex_account_idr'
);
SET @sql_opex_idr := IF(
  @col_opex_idr = 0,
  'ALTER TABLE companies ADD COLUMN bank_opex_account_idr VARCHAR(80) NULL AFTER bank_opex_name',
  'SELECT 1'
);
PREPARE stmt_oi FROM @sql_opex_idr;
EXECUTE stmt_oi;
DEALLOCATE PREPARE stmt_oi;

SET @col_opex_usd := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'companies' AND COLUMN_NAME = 'bank_opex_account_usd'
);
SET @sql_opex_usd := IF(
  @col_opex_usd = 0,
  'ALTER TABLE companies ADD COLUMN bank_opex_account_usd VARCHAR(80) NULL AFTER bank_opex_account_idr',
  'SELECT 1'
);
PREPARE stmt_ou FROM @sql_opex_usd;
EXECUTE stmt_ou;
DEALLOCATE PREPARE stmt_ou;
