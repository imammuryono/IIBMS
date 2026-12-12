-- MIGRATION 020: EXTEND COVERAGES WITH SUB_LOB_ID & GOVERNANCE COLUMNS
SET NAMES utf8mb4;
SET @db_name = DATABASE();

SET @sql_sub_lob = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE coverages ADD COLUMN sub_lob_id BIGINT UNSIGNED NULL AFTER lob_id',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'coverages' AND COLUMN_NAME = 'sub_lob_id'
);
PREPARE stmt_sub_lob FROM @sql_sub_lob; EXECUTE stmt_sub_lob; DEALLOCATE PREPARE stmt_sub_lob;

SET @sql_ver = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE coverages ADD COLUMN version_no INT UNSIGNED NOT NULL DEFAULT 1 AFTER is_active',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'coverages' AND COLUMN_NAME = 'version_no'
);
PREPARE stmt_ver FROM @sql_ver; EXECUTE stmt_ver; DEALLOCATE PREPARE stmt_ver;

SET @sql_delat = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE coverages ADD COLUMN deleted_at TIMESTAMP NULL AFTER version_no',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'coverages' AND COLUMN_NAME = 'deleted_at'
);
PREPARE stmt_delat FROM @sql_delat; EXECUTE stmt_delat; DEALLOCATE PREPARE stmt_delat;

SET @sql_delby = (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE coverages ADD COLUMN deleted_by BIGINT UNSIGNED NULL AFTER deleted_at',
    'SELECT 1'
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'coverages' AND COLUMN_NAME = 'deleted_by'
);
PREPARE stmt_delby FROM @sql_delby; EXECUTE stmt_delby; DEALLOCATE PREPARE stmt_delby;
