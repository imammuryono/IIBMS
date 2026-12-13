-- MIGRATION 024: ENHANCE QUOTATIONS & POLICIES FOR FULL TRANSACTIONS WORKFLOW
SET NAMES utf8mb4;
SET @db_name = DATABASE();

SET @sql_q_type = (
  SELECT IF(COUNT(*) = 0,
    "ALTER TABLE quotations ADD COLUMN quotation_type VARCHAR(20) NOT NULL DEFAULT 'NEW' AFTER revision_no",
    "SELECT 1"
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'quotations' AND COLUMN_NAME = 'quotation_type'
);
PREPARE stmt_q_type FROM @sql_q_type; EXECUTE stmt_q_type; DEALLOCATE PREPARE stmt_q_type;

SET @sql_q_parent = (
  SELECT IF(COUNT(*) = 0,
    "ALTER TABLE quotations ADD COLUMN parent_quotation_id BIGINT UNSIGNED NULL AFTER quotation_type",
    "SELECT 1"
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'quotations' AND COLUMN_NAME = 'parent_quotation_id'
);
PREPARE stmt_q_parent FROM @sql_q_parent; EXECUTE stmt_q_parent; DEALLOCATE PREPARE stmt_q_parent;

SET @sql_q_reason = (
  SELECT IF(COUNT(*) = 0,
    "ALTER TABLE quotations ADD COLUMN status_reason VARCHAR(255) NULL AFTER status",
    "SELECT 1"
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'quotations' AND COLUMN_NAME = 'status_reason'
);
PREPARE stmt_q_reason FROM @sql_q_reason; EXECUTE stmt_q_reason; DEALLOCATE PREPARE stmt_q_reason;

SET @sql_q_ver = (
  SELECT IF(COUNT(*) = 0,
    "ALTER TABLE quotations ADD COLUMN version_no INT UNSIGNED NOT NULL DEFAULT 1 AFTER status_reason",
    "SELECT 1"
  )
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'quotations' AND COLUMN_NAME = 'version_no'
);
PREPARE stmt_q_ver FROM @sql_q_ver; EXECUTE stmt_q_ver; DEALLOCATE PREPARE stmt_q_ver;
