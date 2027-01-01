-- MIGRATION 031: ADD IDR & USD BANK ACCOUNT COLUMNS ON COMPANIES FOR DN/CN PRINTOUT (IDEMPOTENT)
SET NAMES utf8mb4;

SET @col_bank_idr := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'companies' AND COLUMN_NAME = 'bank_account_idr'
);
SET @sql_bank_idr := IF(
  @col_bank_idr = 0,
  'ALTER TABLE companies ADD COLUMN bank_account_idr VARCHAR(80) NULL AFTER bank_account',
  'SELECT 1'
);
PREPARE stmt_bi FROM @sql_bank_idr;
EXECUTE stmt_bi;
DEALLOCATE PREPARE stmt_bi;

SET @col_bank_usd := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'companies' AND COLUMN_NAME = 'bank_account_usd'
);
SET @sql_bank_usd := IF(
  @col_bank_usd = 0,
  'ALTER TABLE companies ADD COLUMN bank_account_usd VARCHAR(80) NULL AFTER bank_account_idr',
  'SELECT 1'
);
PREPARE stmt_bu FROM @sql_bank_usd;
EXECUTE stmt_bu;
DEALLOCATE PREPARE stmt_bu;

UPDATE companies
SET
  bank_account_idr = COALESCE(NULLIF(TRIM(bank_account_idr), ''), NULLIF(TRIM(bank_account), ''), '7032278285'),
  bank_account_usd = COALESCE(NULLIF(TRIM(bank_account_usd), ''), '7034944827'),
  bank_name = COALESCE(NULLIF(TRIM(bank_name), ''), 'Bank Syariah Mandiri Cabang BSD')
WHERE id IS NOT NULL;
