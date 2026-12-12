-- MIGRATION 018: IDEMPOTENT COLUMN ENSURE FOR CURRENCIES TABLE
SET NAMES utf8mb4;

SET @db_name = DATABASE();

SET @sql_iso = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE currencies ADD COLUMN iso_alpha_3 VARCHAR(10) NULL AFTER code',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'currencies' AND COLUMN_NAME = 'iso_alpha_3'
);
PREPARE stmt_iso FROM @sql_iso; EXECUTE stmt_iso; DEALLOCATE PREPARE stmt_iso;

SET @sql_country = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE currencies ADD COLUMN country_name VARCHAR(100) NULL AFTER iso_alpha_3',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'currencies' AND COLUMN_NAME = 'country_name'
);
PREPARE stmt_country FROM @sql_country; EXECUTE stmt_country; DEALLOCATE PREPARE stmt_country;

SET @sql_ccode = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE currencies ADD COLUMN currency_code VARCHAR(20) NULL AFTER country_name',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'currencies' AND COLUMN_NAME = 'currency_code'
);
PREPARE stmt_ccode FROM @sql_ccode; EXECUTE stmt_ccode; DEALLOCATE PREPARE stmt_ccode;

SET @sql_note = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE currencies ADD COLUMN note TEXT NULL AFTER symbol',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'currencies' AND COLUMN_NAME = 'note'
);
PREPARE stmt_note FROM @sql_note; EXECUTE stmt_note; DEALLOCATE PREPARE stmt_note;

SET @sql_ver = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE currencies ADD COLUMN version_no INT UNSIGNED NOT NULL DEFAULT 1 AFTER is_active',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'currencies' AND COLUMN_NAME = 'version_no'
);
PREPARE stmt_ver FROM @sql_ver; EXECUTE stmt_ver; DEALLOCATE PREPARE stmt_ver;

SET @sql_delat = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE currencies ADD COLUMN deleted_at TIMESTAMP NULL AFTER version_no',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'currencies' AND COLUMN_NAME = 'deleted_at'
);
PREPARE stmt_delat FROM @sql_delat; EXECUTE stmt_delat; DEALLOCATE PREPARE stmt_delat;

SET @sql_delby = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE currencies ADD COLUMN deleted_by BIGINT UNSIGNED NULL AFTER deleted_at',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'currencies' AND COLUMN_NAME = 'deleted_by'
);
PREPARE stmt_delby FROM @sql_delby; EXECUTE stmt_delby; DEALLOCATE PREPARE stmt_delby;
