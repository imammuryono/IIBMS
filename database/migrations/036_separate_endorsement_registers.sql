SET NAMES utf8mb4;

SET @has_source_quotation_id := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'policy_endorsements'
    AND COLUMN_NAME = 'source_quotation_id'
);
SET @sql_source_quotation_id := IF(
  @has_source_quotation_id = 0,
  'ALTER TABLE policy_endorsements ADD COLUMN source_quotation_id BIGINT UNSIGNED NULL',
  'SELECT 1'
);
PREPARE stmt_source_quotation_id FROM @sql_source_quotation_id;
EXECUTE stmt_source_quotation_id;
DEALLOCATE PREPARE stmt_source_quotation_id;

SET @has_source_quotation_index := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'policy_endorsements'
    AND INDEX_NAME = 'idx_endorsements_source_quotation'
);
SET @sql_source_quotation_index := IF(
  @has_source_quotation_index = 0,
  'ALTER TABLE policy_endorsements ADD KEY idx_endorsements_source_quotation (company_id, source_quotation_id)',
  'SELECT 1'
);
PREPARE stmt_source_quotation_index FROM @sql_source_quotation_index;
EXECUTE stmt_source_quotation_index;
DEALLOCATE PREPARE stmt_source_quotation_index;

SET @has_source_quotation_fk := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE()
    AND TABLE_NAME = 'policy_endorsements'
    AND CONSTRAINT_NAME = 'fk_endorsements_source_quotation'
);
SET @sql_source_quotation_fk := IF(
  @has_source_quotation_fk = 0,
  'ALTER TABLE policy_endorsements ADD CONSTRAINT fk_endorsements_source_quotation FOREIGN KEY (source_quotation_id) REFERENCES quotation_records(id)',
  'SELECT 1'
);
PREPARE stmt_source_quotation_fk FROM @sql_source_quotation_fk;
EXECUTE stmt_source_quotation_fk;
DEALLOCATE PREPARE stmt_source_quotation_fk;

SET @policy_endorsement_policy_id_not_null := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'policy_endorsements'
    AND COLUMN_NAME = 'policy_id'
    AND IS_NULLABLE = 'NO'
);
SET @sql_policy_endorsement_policy_id := IF(
  @policy_endorsement_policy_id_not_null > 0,
  'ALTER TABLE policy_endorsements MODIFY policy_id BIGINT UNSIGNED NULL',
  'SELECT 1'
);
PREPARE stmt_policy_endorsement_policy_id FROM @sql_policy_endorsement_policy_id;
EXECUTE stmt_policy_endorsement_policy_id;
DEALLOCATE PREPARE stmt_policy_endorsement_policy_id;

SET @dn_policy_id_not_null := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'debit_credit_notes'
    AND COLUMN_NAME = 'policy_id'
    AND IS_NULLABLE = 'NO'
);
SET @sql_dn_policy_id := IF(
  @dn_policy_id_not_null > 0,
  'ALTER TABLE debit_credit_notes MODIFY policy_id BIGINT UNSIGNED NULL',
  'SELECT 1'
);
PREPARE stmt_dn_policy_id FROM @sql_dn_policy_id;
EXECUTE stmt_dn_policy_id;
DEALLOCATE PREPARE stmt_dn_policy_id;
