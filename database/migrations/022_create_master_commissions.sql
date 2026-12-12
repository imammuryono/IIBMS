-- MIGRATION 022: CREATE MASTER_COMMISSIONS TABLE & SEED BASELINE RECORDS
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS master_commissions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
  comm_code VARCHAR(30) NOT NULL,
  marketing_name VARCHAR(150) NOT NULL,
  lower_range DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  upper_range DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  year_1 DECIMAL(7,2) NOT NULL DEFAULT 0.00,
  year_2 DECIMAL(7,2) NOT NULL DEFAULT 0.00,
  year_3 DECIMAL(7,2) NOT NULL DEFAULT 0.00,
  version_no INT UNSIGNED NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  deleted_at TIMESTAMP NULL,
  deleted_by BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  updated_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_comm_company_code (company_id, comm_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO master_commissions (company_id, comm_code, marketing_name, lower_range, upper_range, year_1, year_2, year_3, version_no, is_active)
VALUES
  (1, 'COM-001', 'Budi Santoso (Motor & Property)', 0.00, 1000000000.00, 15.00, 12.50, 10.00, 1, 1),
  (1, 'COM-002', 'Siti Rahmawati (Corporate Commercial)', 1000000000.00, 10000000000.00, 12.50, 10.00, 8.50, 1, 1),
  (1, 'COM-003', 'Rina Kusuma (Key Account & Fleet)', 10000000000.00, 100000000000.00, 10.00, 8.50, 7.50, 1, 1)
ON DUPLICATE KEY UPDATE
  marketing_name = VALUES(marketing_name),
  lower_range = VALUES(lower_range),
  upper_range = VALUES(upper_range),
  year_1 = VALUES(year_1),
  year_2 = VALUES(year_2),
  year_3 = VALUES(year_3),
  is_active = 1;
