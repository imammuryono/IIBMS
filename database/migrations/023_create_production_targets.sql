-- MIGRATION 023: CREATE PRODUCTION_TARGETS TABLE & SEED BASELINE RECORDS
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS production_targets (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
  target_code VARCHAR(30) NOT NULL,
  lob_id BIGINT UNSIGNED NOT NULL,
  premium DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  brokerage DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  version_no INT UNSIGNED NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  deleted_at TIMESTAMP NULL,
  deleted_by BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  updated_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_target_company_code (company_id, target_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO production_targets (company_id, target_code, lob_id, premium, brokerage, version_no, is_active)
SELECT 1, 'TGT-001', l.id, 15000000000.00, 2250000000.00, 1, 1
FROM lines_of_business l WHERE l.company_id = 1 AND l.code = 'MOTOR' LIMIT 1
ON DUPLICATE KEY UPDATE premium = VALUES(premium), brokerage = VALUES(brokerage), is_active = 1;

INSERT INTO production_targets (company_id, target_code, lob_id, premium, brokerage, version_no, is_active)
SELECT 1, 'TGT-002', l.id, 10000000000.00, 1500000000.00, 1, 1
FROM lines_of_business l WHERE l.company_id = 1 AND l.code = 'PROPERTY' LIMIT 1
ON DUPLICATE KEY UPDATE premium = VALUES(premium), brokerage = VALUES(brokerage), is_active = 1;
